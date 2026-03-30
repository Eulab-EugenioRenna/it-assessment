import { openDB } from 'idb'
import type { FinalReport, OllamaSettings, OpenQuestion, QuizPack, QuizSession, Topic } from '../types'
import { DEFAULT_OLLAMA_SETTINGS, STORAGE_KEYS } from './constants'

function slugify(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '')
}

function normalizeOpenQuestion(question: OpenQuestion): OpenQuestion {
  if (question.schemaVersion >= 2 && Array.isArray(question.acceptanceCriteria) && Array.isArray(question.coreConcepts)) {
    return question
  }

  const coreConcepts = (question.keywordsRequired ?? []).slice(0, 6)
  const detailConcepts = (question.keywordsOptional ?? []).slice(0, 6)
  const acceptanceCriteria = [...coreConcepts, ...detailConcepts].map((concept, index) => ({
    id: `${slugify(question.id)}-${slugify(concept || `criterion-${index + 1}`)}`,
    description: concept,
    required: index < coreConcepts.length,
    weight: index < coreConcepts.length ? 1 : 0.35,
    acceptedEvidence: [concept],
  }))

  return {
    ...question,
    coreConcepts,
    detailConcepts,
    acceptanceCriteria,
    criticalMistakes: [],
    schemaVersion: 2,
  }
}

function normalizeQuizPack(pack: QuizPack): QuizPack {
  return {
    ...pack,
    questions: pack.questions.map((question) =>
      question.questionType === 'open' ? normalizeOpenQuestion(question) : question,
    ),
  }
}

const DB_NAME = 'it-skill-assessment-db'
const DB_VERSION = 1

async function getDb() {
  return openDB(DB_NAME, DB_VERSION, {
    upgrade(db) {
      if (!db.objectStoreNames.contains('meta')) {
        db.createObjectStore('meta')
      }
      if (!db.objectStoreNames.contains('sessions')) {
        db.createObjectStore('sessions', { keyPath: 'id' })
      }
      if (!db.objectStoreNames.contains('reports')) {
        db.createObjectStore('reports', { keyPath: 'id' })
      }
    },
  })
}

export async function saveTaxonomy(topics: Topic[]): Promise<void> {
  const db = await getDb()
  await db.put('meta', topics, 'taxonomy')
}

export async function getTaxonomy(): Promise<Topic[] | null> {
  const db = await getDb()
  return ((await db.get('meta', 'taxonomy')) as Topic[] | undefined) ?? null
}

export async function saveQuizPack(pack: QuizPack): Promise<void> {
  const db = await getDb()
  await db.put('meta', normalizeQuizPack(pack), `quizPack:${pack.topicId}`)
}

export async function getQuizPack(topicId: string): Promise<QuizPack | null> {
  const db = await getDb()
  const pack = ((await db.get('meta', `quizPack:${topicId}`)) as QuizPack | undefined) ?? null
  return pack ? normalizeQuizPack(pack) : null
}

export async function deleteQuizPack(topicId: string): Promise<void> {
  const db = await getDb()
  await db.delete('meta', `quizPack:${topicId}`)
}

export async function deleteQuizPacks(topicIds: string[]): Promise<void> {
  const db = await getDb()
  await Promise.all(topicIds.map((topicId) => db.delete('meta', `quizPack:${topicId}`)))
}

export async function saveSession(session: QuizSession): Promise<void> {
  const db = await getDb()
  await db.put('sessions', session)
}

export async function listSessions(): Promise<QuizSession[]> {
  const db = await getDb()
  return (await db.getAll('sessions')).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
}

export async function getSession(id: string): Promise<QuizSession | null> {
  const db = await getDb()
  return ((await db.get('sessions', id)) as QuizSession | undefined) ?? null
}

export async function saveReport(report: FinalReport): Promise<void> {
  const db = await getDb()
  await db.put('reports', report)
}

export async function listReports(): Promise<FinalReport[]> {
  const db = await getDb()
  return (await db.getAll('reports')).sort((a, b) => b.createdAt.localeCompare(a.createdAt))
}

export async function getReport(id: string): Promise<FinalReport | null> {
  const db = await getDb()
  return ((await db.get('reports', id)) as FinalReport | undefined) ?? null
}

export function loadOllamaSettings(): OllamaSettings {
  const raw = localStorage.getItem(STORAGE_KEYS.ollama)
  if (!raw) return DEFAULT_OLLAMA_SETTINGS

  try {
    return { ...DEFAULT_OLLAMA_SETTINGS, ...(JSON.parse(raw) as Partial<OllamaSettings>) }
  } catch {
    return DEFAULT_OLLAMA_SETTINGS
  }
}

export function saveOllamaSettings(settings: OllamaSettings): void {
  localStorage.setItem(STORAGE_KEYS.ollama, JSON.stringify(settings))
}

export function saveLastSessionId(sessionId: string): void {
  localStorage.setItem(STORAGE_KEYS.lastSessionId, sessionId)
}

export function loadLastSessionId(): string | null {
  return localStorage.getItem(STORAGE_KEYS.lastSessionId)
}

export function markTaxonomyBootstrapped(): void {
  localStorage.setItem(STORAGE_KEYS.taxonomyBootstrap, 'true')
}

export function isTaxonomyBootstrapped(): boolean {
  return localStorage.getItem(STORAGE_KEYS.taxonomyBootstrap) === 'true'
}
