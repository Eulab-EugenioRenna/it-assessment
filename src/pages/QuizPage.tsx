import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { useAppContext } from '../context/useAppContext'
import { generateQuizPack } from '../lib/ollama'
import { evaluateSession } from '../lib/scoring'
import {
  deleteQuizPacks,
  getQuizPack,
  getSession,
  saveLastSessionId,
  saveQuizPack,
  saveReport,
  saveSession,
} from '../lib/storage'
import type { OpenQuestion, QuizPack, QuizSession } from '../types'

function cleanHintText(value: string): string {
  return value
    .replace(/^\s*\d+[.):-]?\s*/g, '')
    .replace(/^\s*[-*]\s*/g, '')
    .replace(/`/g, '')
    .replace(/\s+/g, ' ')
    .trim()
}

function buildExpectedPreview(expectedAnswer: string): string | null {
  const normalized = expectedAnswer
    .replace(/\r/g, ' ')
    .split(/\n|[.!?]/)
    .map(cleanHintText)
    .find((part) => part.length >= 18)

  if (!normalized) return null

  const compact = normalized.replace(/^direzione attesa\s*:?/i, '').trim()
  return compact.length > 140 ? `${compact.slice(0, 137).trim()}...` : compact
}

function buildQuestionStructureHint(question: OpenQuestion): string | null {
  const text = question.text.toLowerCase()

  if (question.skillType === 'troubleshooting') {
    return 'Organizza la risposta in: sintomo, cause probabili, controlli da eseguire e priorita\'.'
  }

  if (text.includes('passaggi') || text.includes('configur') || text.includes('creare') || text.includes('descrivi')) {
    return 'Organizza la risposta in passaggi chiari e ordinati, senza fermarti alla sola definizione.'
  }

  if (question.skillType === 'application') {
    return 'Collega il concetto a un caso pratico, indica come si usa e quale risultato o verifica ti aspetti.'
  }

  return null
}

function buildOpenQuestionHints(question: OpenQuestion): string[] {
  const hints: string[] = []
  const primaryKeywords = question.coreConcepts.map(cleanHintText).filter(Boolean).slice(0, 4)
  const secondaryKeywords = question.detailConcepts.map(cleanHintText).filter(Boolean).slice(0, 3)

  if (primaryKeywords.length > 0) {
    hints.push(`Concetti chiave da coprire: ${primaryKeywords.join(', ')}`)
  }

  if (secondaryKeywords.length > 0) {
    hints.push(`Per una risposta piu' forte puoi citare anche: ${secondaryKeywords.join(', ')}`)
  }

  const structureHint = buildQuestionStructureHint(question)
  if (structureHint) {
    hints.push(structureHint)
  }

  const expectedPreview = buildExpectedPreview(question.expectedAnswer)

  if (expectedPreview) {
    hints.push(`Direzione attesa: ${expectedPreview}`)
  }

  return hints.slice(0, 4)
}

export function QuizPage() {
  const { sessionId } = useParams()
  const navigate = useNavigate()
  const { topics, settings, refreshAll } = useAppContext()
  const [session, setSession] = useState<QuizSession | null>(null)
  const [packs, setPacks] = useState<QuizPack[]>([])
  const [loading, setLoading] = useState(true)
  const [generationError, setGenerationError] = useState<string | null>(null)
  const [currentIndex, setCurrentIndex] = useState(0)
  const [submitting, setSubmitting] = useState(false)
  const [retrySeed, setRetrySeed] = useState(0)
  const [regenerating, setRegenerating] = useState(false)
  const [generationProgress, setGenerationProgress] = useState({
    current: 0,
    total: 0,
    topicLabel: '',
    source: '' as '' | 'cache' | 'ollama',
  })
  const [generationLog, setGenerationLog] = useState<Array<{ topicLabel: string; source: 'cache' | 'ollama' }>>([])

  useEffect(() => {
    async function load() {
      if (!sessionId) return
      setLoading(true)
      setGenerationError(null)
      const storedSession = await getSession(sessionId)
      if (!storedSession) {
        setLoading(false)
        return
      }

      const generatedPacks: QuizPack[] = []
      setGenerationProgress({
        current: 0,
        total: storedSession.selectedTopicIds.length,
        topicLabel: '',
        source: '',
      })
      setGenerationLog([])
      try {
        for (const [index, topicId] of storedSession.selectedTopicIds.entries()) {
          const topic = topics.find((item) => item.id === topicId)
          if (!topic) continue
          const cached = await getQuizPack(topicId)
          setGenerationProgress({
            current: index + 1,
            total: storedSession.selectedTopicIds.length,
            topicLabel: topic.label,
            source: cached ? 'cache' : 'ollama',
          })
          const pack = cached ?? (await generateQuizPack(topic, settings))
          if (!cached) {
            await saveQuizPack(pack)
          }
          generatedPacks.push(pack)
          setGenerationLog((current) => [
            ...current,
            { topicLabel: topic.label, source: cached ? 'cache' : 'ollama' },
          ])
        }
      } catch (error) {
        setGenerationError(error instanceof Error ? error.message : 'Errore durante la generazione del quiz.')
        setLoading(false)
        return
      }

      const questionIds = generatedPacks.flatMap((pack) => pack.questions.map((question) => question.id))
      const nextSession = {
        ...storedSession,
        quizPackIds: generatedPacks.map((pack) => pack.id),
        questionIds,
        status: storedSession.status === 'completed' ? 'completed' : 'in_progress',
        updatedAt: new Date().toISOString(),
      } satisfies QuizSession

      await saveSession(nextSession)
      saveLastSessionId(nextSession.id)
      setSession(nextSession)
      setPacks(generatedPacks)
      setCurrentIndex(0)
      setGenerationProgress({ current: 0, total: 0, topicLabel: '', source: '' })
      setLoading(false)
    }

    void load()
  }, [retrySeed, sessionId, settings, topics])

  const questions = useMemo(() => packs.flatMap((pack) => pack.questions), [packs])
  const currentQuestion = questions[currentIndex]

  async function persistAnswer(questionId: string, answer: string | number) {
    if (!session) return
    const nextSession = {
      ...session,
      answers: { ...session.answers, [questionId]: answer },
      status: 'in_progress' as const,
      updatedAt: new Date().toISOString(),
    }
    setSession(nextSession)
    await saveSession(nextSession)
  }

  async function handleSubmit() {
    if (!session) return
    setSubmitting(true)
    const report = await evaluateSession(session, topics, packs, settings)
    const completedSession = {
      ...session,
      status: 'completed' as const,
      completedAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    }
    await saveSession(completedSession)
    await saveReport(report)
    await refreshAll()
    navigate(`/results/${report.id}`)
  }

  async function handleRegenerateQuiz() {
    if (!session) return

    setRegenerating(true)
    try {
      await deleteQuizPacks(session.selectedTopicIds)

      const resetSession = {
        ...session,
        answers: {},
        quizPackIds: [],
        questionIds: [],
        status: 'draft' as const,
        completedAt: undefined,
        updatedAt: new Date().toISOString(),
      }

      await saveSession(resetSession)
      setSession(resetSession)
      setPacks([])
      setCurrentIndex(0)
      setGenerationError(null)
      setGenerationLog([])
      setRetrySeed((value) => value + 1)
    } finally {
      setRegenerating(false)
    }
  }

  if (loading) {
    const loadProgress =
      generationProgress.total > 0
        ? Math.round((generationProgress.current / generationProgress.total) * 100)
        : 8

    return (
      <section className="page-grid">
        <div className="card loading-card">
          <p className="eyebrow">Generazione quiz</p>
          <h2>Preparazione domande in corso</h2>
          <p className="muted">
            {generationProgress.topicLabel
              ? `Sto preparando il topic ${generationProgress.topicLabel} (${generationProgress.current}/${generationProgress.total}).`
              : 'Bootstrap della sessione e recupero delle domande da cache o da Ollama.'}
          </p>
          <div className="loading-source-row">
            <span className={`pill ${generationProgress.source === 'cache' ? 'good' : generationProgress.source === 'ollama' ? 'warn' : 'neutral'}`}>
              {generationProgress.source === 'cache'
                ? 'Da cache locale'
                : generationProgress.source === 'ollama'
                  ? 'Generazione Ollama'
                  : 'Avvio'}
            </span>
            <span className="spinner" aria-hidden="true" />
          </div>
          <div className="loading-progress-meta">
            <span>{loadProgress}%</span>
            <span>
              {generationProgress.total > 0
                ? `${generationProgress.current} di ${generationProgress.total} topic`
                : 'Avvio sessione'}
            </span>
          </div>
          <div className="progress-bar wide">
            <span style={{ width: `${loadProgress}%` }} />
          </div>
          {generationLog.length > 0 ? (
            <div className="loading-log">
              {generationLog.slice(-5).map((entry, index) => (
                <div key={`${entry.topicLabel}-${index}`} className="loading-log-row">
                  <span>{entry.topicLabel}</span>
                  <span className="muted">{entry.source === 'cache' ? 'cache' : 'ollama'}</span>
                </div>
              ))}
            </div>
          ) : null}
        </div>
      </section>
    )
  }

  if (generationError) {
    return (
      <section className="page-grid">
        <div className="card">
          <p className="eyebrow">Errore generazione</p>
          <h2>Il quiz non supera i controlli di qualita'</h2>
          <p className="muted">{generationError}</p>
          <div className="hero-actions">
            <button className="button primary" onClick={() => void (async () => {
              setGenerationError(null)
              setRetrySeed((value) => value + 1)
            })()} disabled={regenerating}>
              Riprova generazione
            </button>
            <Link className="button secondary" to="/settings">Controlla Ollama</Link>
            <Link className="button secondary" to="/chapters">Torna ai capitoli</Link>
          </div>
        </div>
      </section>
    )
  }

  if (!session || !currentQuestion) {
    return (
      <section className="page-grid">
        <p>Sessione non trovata.</p>
        <Link className="button secondary" to="/chapters">Torna ai capitoli</Link>
      </section>
    )
  }

  const answer = session.answers[currentQuestion.id]
  const progress = ((currentIndex + 1) / questions.length) * 100

  return (
    <section className="page-grid">
      <div className="section-header">
        <div>
          <p className="eyebrow">Domande</p>
          <h2>{session.title}</h2>
          <p className="muted">{session.selectedTopicIds.length} topic selezionati</p>
        </div>
        <div className="progress-wrap">
          <span>{currentIndex + 1} / {questions.length}</span>
          <div className="progress-bar"><span style={{ width: `${progress}%` }} /></div>
        </div>
      </div>

      <div className="card split-card">
        <div>
          <p className="section-title">Generazione quiz</p>
          <p className="muted">Puoi rigenerare l'intera sessione: la cache dei quiz del blocco viene svuotata e le domande vengono richieste di nuovo a Ollama.</p>
        </div>
        <div className="hero-actions">
          <button className="button secondary" onClick={() => void handleRegenerateQuiz()} disabled={regenerating || loading || submitting}>
            {regenerating ? 'Rigenerazione...' : 'Rigenera quiz'}
          </button>
        </div>
      </div>

      <article className="card question-card">
        <p className="section-title">{currentQuestion.skillType}</p>
        <h3>{currentQuestion.text}</h3>
        {currentQuestion.questionType === 'multiple_choice' ? (
          <div className="choice-list">
            {currentQuestion.options.map((option, index) => (
              <label key={option} className={`choice-item ${answer === index ? 'selected' : ''}`}>
                <input
                  type="radio"
                  name={currentQuestion.id}
                  checked={answer === index}
                  onChange={() => void persistAnswer(currentQuestion.id, index)}
                />
                <span>{option}</span>
              </label>
            ))}
          </div>
        ) : (
          <div className="open-answer-wrap">
            <div className="open-answer-hints">
              <p className="section-title">Suggerimenti</p>
              <ul className="hint-list">
                {buildOpenQuestionHints(currentQuestion).map((hint) => (
                  <li key={hint}>{hint}</li>
                ))}
              </ul>
            </div>
            <textarea
              className="text-answer"
              value={typeof answer === 'string' ? answer : ''}
              onChange={(event) => void persistAnswer(currentQuestion.id, event.target.value)}
              placeholder="Scrivi una risposta chiara, concreta e semanticamente allineata alla soluzione attesa..."
              rows={8}
            />
          </div>
        )}
      </article>

      <div className="question-nav">
        <button className="button secondary" onClick={() => setCurrentIndex((value) => Math.max(0, value - 1))} disabled={currentIndex === 0}>
          Indietro
        </button>
        {currentIndex < questions.length - 1 ? (
          <button className="button primary" onClick={() => setCurrentIndex((value) => Math.min(questions.length - 1, value + 1))}>
            Avanti
          </button>
        ) : (
          <button className="button primary" onClick={() => void handleSubmit()} disabled={submitting}>
            {submitting ? 'Valutazione...' : 'Concludi e valuta'}
          </button>
        )}
      </div>
    </section>
  )
}
