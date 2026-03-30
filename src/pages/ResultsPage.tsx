import { Fragment, useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { useAppContext } from '../context/useAppContext'
import { improveAnswerToPerfect } from '../lib/ollama'
import { getQuizPack, getReport, getSession } from '../lib/storage'
import type { AnswerImprovement, FinalReport, OpenQuestion, QuestionResult, QuizSession } from '../types'

function conceptRelationLabel(value?: 'equivalent' | 'related' | 'different'): string | null {
  if (value === 'equivalent') return 'concetto equivalente'
  if (value === 'related') return 'concetto inerente ma non pienamente equivalente'
  if (value === 'different') return 'concetto diverso'
  return null
}

function resultStatusLabel(value: 'correct' | 'partial' | 'wrong'): string {
  if (value === 'correct') return 'corretta'
  if (value === 'partial') return 'corretta ma incompleta'
  return 'non corretta'
}

function renderMarkedAnswer(text: string) {
  const parts = text.split(/(\[\[\+.*?\+\]\])/g).filter(Boolean)

  return parts.map((part, index) => {
    const match = part.match(/^\[\[\+\s*(.*?)\s*\+\]\]$/)
    if (match) {
      return <span key={index} className="diff-add">{match[1]}</span>
    }

    return <Fragment key={index}>{part}</Fragment>
  })
}

export function ResultsPage() {
  const { reportId } = useParams()
  const { settings } = useAppContext()
  const [report, setReport] = useState<FinalReport | null>(null)
  const [session, setSession] = useState<QuizSession | null>(null)
  const [improvements, setImprovements] = useState<Record<string, AnswerImprovement>>({})
  const [loadingImprovementId, setLoadingImprovementId] = useState<string | null>(null)
  const [questionMap, setQuestionMap] = useState<Record<string, OpenQuestion>>({})

  useEffect(() => {
    async function load() {
      if (!reportId) return
      const loadedReport = await getReport(reportId)
      setReport(loadedReport)
      if (loadedReport) {
        const loadedSession = await getSession(loadedReport.sessionId)
        setSession(loadedSession)

        if (loadedSession) {
          const packs = await Promise.all(loadedSession.selectedTopicIds.map((topicId) => getQuizPack(topicId)))
          const nextQuestionMap = packs
            .flatMap((pack) => pack?.questions ?? [])
            .filter((question): question is OpenQuestion => question.questionType === 'open')
            .reduce<Record<string, OpenQuestion>>((acc, question) => {
              acc[question.id] = question
              return acc
            }, {})
          setQuestionMap(nextQuestionMap)
        }
      }
    }
    void load()
  }, [reportId])

  if (!report || !session) {
    return <p>Report non trovato.</p>
  }

  async function handleImproveAnswer(result: QuestionResult) {
    if (typeof result.answer !== 'string' || improvements[result.questionId]) return
    const originalQuestion = questionMap[result.questionId]
    if (!originalQuestion) return

    setLoadingImprovementId(result.questionId)
    try {
      const improvement = await improveAnswerToPerfect(
        {
          question: originalQuestion,
          userAnswer: result.answer,
          missingCoreConcepts: result.missingCoreConcepts,
          missingDetailConcepts: result.missingDetailConcepts,
        },
        settings,
      )

      setImprovements((current) => ({ ...current, [result.questionId]: improvement }))
    } finally {
      setLoadingImprovementId(null)
    }
  }

  return (
    <section className="page-grid">
      <div className="hero-card compact-hero">
        <p className="eyebrow">Esito</p>
        <h2>{report.finalScore.toFixed(1)} / 100</h2>
        <p>{report.finalLevel}</p>
        <div className="hero-actions">
          <Link className="button primary" to={`/export/${report.id}`}>Export</Link>
          <Link className="button secondary" to="/dashboard">Dashboard</Link>
        </div>
      </div>

      <div className="card split-card">
        <div>
          <p className="section-title">Executive summary</p>
          <p>{report.executiveSummary}</p>
        </div>
        <div>
          <p className="section-title">Profilo CV</p>
          <p>{report.cvProfile}</p>
        </div>
      </div>

      <div className="card">
        <h3>Risultati per domanda e spiegazione</h3>
        <div className="explanations-list">
          {report.topicScores.map((topic) => (
            <article key={topic.topicId} className="explanation-card">
              <div className="section-header compact">
                <div>
                  <h4>{topic.topicLabel}</h4>
                  <p className="muted">{topic.chapter} · {topic.score.toFixed(1)} / 100</p>
                </div>
                <span className="pill neutral">{topic.level}</span>
              </div>
              {topic.questionResults.map((result) => (
                <div key={result.questionId} className="review-block">
                  <p className="review-question">{result.questionText}</p>
                  <p><strong>Tua risposta:</strong> {typeof result.answer === 'number' ? `Opzione ${result.answer + 1}` : String(result.answer ?? '-')}</p>
                  <p><strong>Risposta corretta:</strong> {result.correctAnswer}</p>
                  <p><strong>Esito:</strong> {resultStatusLabel(result.status)} · {result.awardedScore.toFixed(2)} / {result.maxScore.toFixed(2)}</p>
                  {conceptRelationLabel(result.conceptRelation) ? (
                    <p><strong>Relazione concettuale:</strong> {conceptRelationLabel(result.conceptRelation)}</p>
                  ) : null}
                  {typeof result.semanticScore === 'number' ? (
                    <p>
                      <strong>Equivalenza semantica:</strong> {(result.semanticScore * 100).toFixed(0)}%
                      {typeof result.correctnessScore === 'number' ? ` · solidita' tecnica ${(result.correctnessScore * 100).toFixed(0)}%` : ''}
                      {typeof result.detailCoverageScore === 'number' ? ` · copertura dettagli ${(result.detailCoverageScore * 100).toFixed(0)}%` : ''}
                    </p>
                  ) : null}
                  {result.criteriaResults && result.criteriaResults.length > 0 ? (
                    <p>
                      <strong>Criteri coperti:</strong> {result.criteriaResults.filter((item) => item.status === 'entailed').length}/{result.criteriaResults.length}
                      {result.criteriaResults.some((item) => item.status === 'partial')
                        ? ` · parziali ${result.criteriaResults.filter((item) => item.status === 'partial').length}`
                        : ''}
                    </p>
                  ) : null}
                  <p><strong>Spiegazione:</strong> {result.explanation}</p>
                  {result.missingCoreConcepts && result.missingCoreConcepts.length > 0 ? (
                    <p><strong>Concetti ancora da esplicitare:</strong> {result.missingCoreConcepts.join(', ')}</p>
                  ) : null}
                  {result.missingDetailConcepts && result.missingDetailConcepts.length > 0 ? (
                    <p><strong>Dettagli aggiuntivi utili:</strong> {result.missingDetailConcepts.join(', ')}</p>
                  ) : null}
                  {result.criticalMistakesFound && result.criticalMistakesFound.length > 0 ? (
                    <p><strong>Errori critici rilevati:</strong> {result.criticalMistakesFound.join(', ')}</p>
                  ) : null}

                  {result.questionType === 'open' && typeof result.answer === 'string' ? (
                    <div className="improvement-wrap">
                      <button
                        className="button secondary"
                        onClick={() => void handleImproveAnswer(result)}
                        disabled={loadingImprovementId === result.questionId || !questionMap[result.questionId]}
                      >
                        {loadingImprovementId === result.questionId ? 'Generazione risposta da 100...' : 'Vedi risposta da 100'}
                      </button>

                      {improvements[result.questionId] ? (
                        <div className="improvement-card">
                          <p>
                            <strong>Validazione:</strong> {improvements[result.questionId].validationSummary}
                            {` (${Math.round(improvements[result.questionId].validatedSemanticScore * 100)}% · ${conceptRelationLabel(improvements[result.questionId].validatedConceptRelation)})`}
                          </p>
                          <p className="section-title">La tua risposta migliorata</p>
                          <p className="improvement-text">{renderMarkedAnswer(improvements[result.questionId].markedAnswer)}</p>

                          <p className="section-title">Versione finale pulita</p>
                          <p>{improvements[result.questionId].finalAnswer}</p>

                          {improvements[result.questionId].whyTheseChanges.length > 0 ? (
                            <>
                              <p className="section-title">Perche' queste aggiunte</p>
                              <ul className="hint-list">
                                {improvements[result.questionId].whyTheseChanges.map((note) => (
                                  <li key={note}>{note}</li>
                                ))}
                              </ul>
                            </>
                          ) : null}
                        </div>
                      ) : null}
                    </div>
                  ) : null}
                </div>
              ))}
            </article>
          ))}
        </div>
      </div>
    </section>
  )
}
