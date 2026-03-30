import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAppContext } from '../context/useAppContext'
import { buildChapterGroups } from '../lib/taxonomy'
import { getQuizPack, saveLastSessionId, saveSession } from '../lib/storage'
import type { ChapterGroup, QuizSession, Topic } from '../types'
import { humanizeLabel, uid } from '../lib/utils'

function sessionStatusForGroup(group: ChapterGroup, sessions: QuizSession[]): QuizSession | undefined {
  return sessions.find((session) => session.chapter === group.chapter && session.macroArea === group.macroArea)
}

function sessionStatusForTopic(topic: Topic, sessions: QuizSession[]): QuizSession | undefined {
  return sessions.find(
    (session) => session.selectedTopicIds.length === 1 && session.selectedTopicIds[0] === topic.id,
  )
}

export function ChaptersPage() {
  const { topics, sessions } = useAppContext()
  const navigate = useNavigate()
  const groups = useMemo(() => buildChapterGroups(topics), [topics])
  const [macroFilter, setMacroFilter] = useState('all')
  const [topicQuery, setTopicQuery] = useState('')
  const visibleGroups = groups.filter((group) => macroFilter === 'all' || group.macroArea === macroFilter)
  const macroAreas = Array.from(new Set(groups.map((group) => group.macroArea))).sort()
  const normalizedTopicQuery = topicQuery.trim().toLowerCase()

  const filteredGroups = visibleGroups.filter((group) => {
    if (!normalizedTopicQuery) return true

    return (
      group.title.toLowerCase().includes(normalizedTopicQuery) ||
      group.topics.some(
        (topic) =>
          topic.label.toLowerCase().includes(normalizedTopicQuery) ||
          humanizeLabel(topic.label).toLowerCase().includes(normalizedTopicQuery),
      )
    )
  })

  async function createSession(selectedTopics: Topic[], title: string, macroArea: string, chapter: string) {
    const packs = await Promise.all(selectedTopics.map((topic) => getQuizPack(topic.id)))
    const questionIds = packs.flatMap((pack) => pack?.questions.map((question) => question.id) ?? [])
    const session: QuizSession = {
      id: uid('session'),
      title,
      macroArea,
      chapter,
      selectedTopicIds: selectedTopics.map((topic) => topic.id),
      selectedTopicLabels: selectedTopics.map((topic) => topic.label),
      quizPackIds: packs.map((pack) => pack?.id).filter(Boolean) as string[],
      questionIds,
      answers: {},
      status: 'draft',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    }

    await saveSession(session)
    saveLastSessionId(session.id)
    navigate(`/quiz/${session.id}`)
  }

  async function startSession(group: ChapterGroup) {
    const selectedTopics = group.topics.slice(0, Math.min(6, group.topics.length))
    const existing = sessionStatusForGroup(group, sessions)
    if (existing && existing.status !== 'completed') {
      saveLastSessionId(existing.id)
      navigate(`/quiz/${existing.id}`)
      return
    }

    await createSession(selectedTopics, `${group.title} · Quiz breve`, group.macroArea, group.chapter)
  }

  async function startSingleTopicSession(topic: Topic) {
    const existing = sessionStatusForTopic(topic, sessions)
    if (existing && existing.status !== 'completed') {
      saveLastSessionId(existing.id)
      navigate(`/quiz/${existing.id}`)
      return
    }

    await createSession(
      [topic],
      `${humanizeLabel(topic.label)} · Quiz singolo`,
      topic.macroArea,
      topic.chapter,
    )
  }

  return (
    <section className="page-grid">
      <div className="section-header">
        <div>
          <p className="eyebrow">Lista capitoli</p>
          <h2>Seleziona un blocco di quiz</h2>
        </div>
        <select value={macroFilter} onChange={(event) => setMacroFilter(event.target.value)} className="select-control">
          <option value="all">Tutte le macro aree</option>
          {macroAreas.map((macro) => (
            <option key={macro} value={macro}>{macro}</option>
          ))}
        </select>
      </div>

      <div className="card topic-search-card">
        <div>
          <p className="section-title">Quiz su argomento singolo</p>
          <p className="muted">Cerca un topic specifico come `angular`, `nginx`, `nas` e avvia un quiz solo su quello.</p>
        </div>
        <input
          className="select-control"
          value={topicQuery}
          onChange={(event) => setTopicQuery(event.target.value)}
          placeholder="Cerca un argomento singolo..."
        />
      </div>

      <div className="chapter-grid">
        {filteredGroups.map((group) => {
          const status = sessionStatusForGroup(group, sessions)
          const matchedTopics = normalizedTopicQuery
            ? group.topics.filter(
                (topic) =>
                  topic.label.toLowerCase().includes(normalizedTopicQuery) ||
                  humanizeLabel(topic.label).toLowerCase().includes(normalizedTopicQuery),
              )
            : group.topics.slice(0, 4)

          return (
            <article key={group.id} className="card chapter-card">
              <p className="eyebrow">{group.macroArea}</p>
              <h3>{humanizeLabel(group.chapter)}</h3>
              <p className="muted">{group.topicCount} topic disponibili</p>
              <div className="topic-preview">
                {matchedTopics.slice(0, normalizedTopicQuery ? 6 : 4).map((topic) => {
                  const singleTopicSession = sessionStatusForTopic(topic, sessions)
                  return (
                    <button
                      key={topic.id}
                      className="topic-chip-button"
                      onClick={() => void startSingleTopicSession(topic)}
                      type="button"
                      title={singleTopicSession && singleTopicSession.status !== 'completed' ? 'Riprendi quiz singolo' : 'Avvia quiz singolo'}
                    >
                      <span>{humanizeLabel(topic.label)}</span>
                      {singleTopicSession && singleTopicSession.status !== 'completed' ? <strong>Riprendi</strong> : null}
                    </button>
                  )
                })}
                {matchedTopics.length === 0 ? <span>Nessun topic corrispondente nel capitolo.</span> : null}
              </div>
              <div className="chapter-actions">
                <button className="button primary" onClick={() => void startSession(group)}>
                  {status && status.status !== 'completed' ? 'Riprendi quiz' : 'Avvia quiz breve'}
                </button>
                <span className="muted small">{status ? `Stato: ${status.status}` : 'Nuovo blocco'}</span>
              </div>
            </article>
          )
        })}
      </div>
    </section>
  )
}
