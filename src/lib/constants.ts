import type { OllamaSettings, SkillType } from '../types'

export const QUESTION_WEIGHTS: Record<SkillType, number> = {
  base: 0.65,
  comprehension: 1,
  application: 1.5,
  troubleshooting: 1.85,
}

export const QUESTION_ORDER: SkillType[] = ['base', 'comprehension', 'application', 'troubleshooting']

export const DEFAULT_OLLAMA_SETTINGS: OllamaSettings = {
  baseUrl: 'http://localhost:11434',
  model: 'llama3.1:8b',
  temperature: 0.4,
  language: 'it',
  webGroundingEnabled: true,
}

export const STORAGE_KEYS = {
  ollama: 'quiz.ollama.config',
  lastSessionId: 'quiz.last.session.id',
  taxonomyBootstrap: 'quiz.taxonomy.bootstrap.v1',
}

export const APP_COPY = {
  name: 'IT Skill Assessment Generator',
  subtitle: 'Assessment locale, progressivo e riprendibile su capitoli e topic.',
}
