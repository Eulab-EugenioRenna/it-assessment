import { jsonrepair } from 'jsonrepair'
import { z } from 'zod'
import type {
  AcceptanceCriterion,
  AnswerImprovement,
  CriterionAssessment,
  OllamaConnectionStatus,
  OllamaSettings,
  OpenAnswerEvaluation,
  OpenQuestion,
  QuizPack,
  Topic,
} from '../types'
import { humanizeLabel, uid } from './utils'

interface GroundingSnippet {
  source: string
  text: string
}

const multipleSchema = z.object({
  id: z.string(),
  skillType: z.enum(['base', 'comprehension']),
  questionType: z.literal('multiple_choice'),
  weight: z.number(),
  text: z.string(),
  options: z.array(z.string()).length(4),
  correctIndex: z.number().min(0).max(3),
  explanation: z.string(),
})

const openSchema = z.object({
  id: z.string(),
  skillType: z.enum(['application', 'troubleshooting']),
  questionType: z.literal('open'),
  weight: z.number(),
  text: z.string(),
  expectedAnswer: z.string(),
  keywordsRequired: z.array(z.string()).min(1),
  keywordsOptional: z.array(z.string()),
  coreConcepts: z.array(z.string()).min(1),
  detailConcepts: z.array(z.string()),
  acceptanceCriteria: z.array(z.object({
    id: z.string(),
    description: z.string(),
    required: z.boolean(),
    weight: z.number(),
    acceptedEvidence: z.array(z.string()),
  })).min(2),
  criticalMistakes: z.array(z.string()),
  schemaVersion: z.number(),
  rubric: z.object({
    full: z.string(),
    partial: z.string(),
    none: z.string(),
  }),
})

const questionPackSchema = z.object({
  topicId: z.string(),
  topicLabel: z.string(),
  questions: z.tuple([multipleSchema, multipleSchema, openSchema, openSchema]),
})

const evaluationSchema = z.object({
  conceptRelation: z.enum(['equivalent', 'related', 'different']),
  criteriaResults: z.array(z.object({
    criterionId: z.string(),
    status: z.enum(['entailed', 'partial', 'not_entailed', 'contradicted']),
    confidence: z.number().min(0).max(1),
    evidence: z.string(),
  })),
  criticalMistakesFound: z.array(z.string()),
  summary: z.string(),
})

const legacyEvaluationSchema = z.object({
  evaluation: z.enum(['full', 'partial', 'none']),
  conceptRelation: z.enum(['equivalent', 'related', 'different']).optional(),
  coefficient: z.number(),
  awardedScore: z.number(),
  semanticScore: z.number().min(0).max(1),
  correctnessScore: z.number().min(0).max(1),
  completenessScore: z.number().min(0).max(1),
  feedbackShort: z.string(),
  feedbackDetailed: z.string(),
  matchedRequiredKeywords: z.array(z.string()),
  matchedOptionalKeywords: z.array(z.string()),
  missingConcepts: z.array(z.string()),
  missingCoreConcepts: z.array(z.string()).optional(),
  missingDetailConcepts: z.array(z.string()).optional(),
})

const answerImprovementSchema = z.object({
  markedAnswer: z.string(),
  finalAnswer: z.string(),
  whyTheseChanges: z.array(z.string()),
})

const DETAIL_CONCEPT_PATTERNS = [
  'declarations',
  'selector',
  'parent template',
  'ng generate component',
  'package.json',
  'package-lock',
  'yarn.lock',
  'npm install',
  'browsermodule',
  'app.module.ts',
]

const looseQuestionPackSchema = z.object({
  topicId: z.string().optional(),
  topicLabel: z.string().optional(),
  questions: z.array(z.record(z.string(), z.unknown())).length(4),
})

const GENERIC_PATTERN_REGEXES = [
  /concetto tecnico/i,
  /usato nel capitolo/i,
  /va interpretato nel contesto/i,
  /va compreso insieme/i,
  /argomento del capitolo/i,
  /tema tecnico/i,
]

const TOOL_HINTS = ['server', 'proxy', 'database', 'protocol', 'servizio', 'modulo', 'web', 'http', 'dns']

class QuizGenerationError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'QuizGenerationError'
  }
}

async function getJson(url: string) {
  const response = await fetch(url)
  if (!response.ok) {
    throw new Error(`HTTP ${response.status}`)
  }
  return response.json()
}

async function postJson(url: string, payload: object) {
  const response = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  })

  if (!response.ok) {
    throw new Error(`HTTP ${response.status}`)
  }

  return response.json()
}

export async function checkOllamaConnection(settings: OllamaSettings): Promise<OllamaConnectionStatus> {
  try {
    const data = await getJson(`${settings.baseUrl}/api/tags`)
    const count = Array.isArray(data.models) ? data.models.length : 0
    return {
      ok: true,
      message: `Connessione OK. ${count} modelli disponibili.`,
      checkedAt: new Date().toISOString(),
    }
  } catch (error) {
    return {
      ok: false,
      message: error instanceof Error ? error.message : 'Connessione non disponibile.',
      checkedAt: new Date().toISOString(),
    }
  }
}

export async function listOllamaModels(settings: OllamaSettings): Promise<string[]> {
  const data = await getJson(`${settings.baseUrl}/api/tags`)
  return Array.isArray(data.models) ? data.models.map((model: { name?: string }) => model.name).filter(Boolean) : []
}

function extractJson(raw: string): string {
  const cleaned = raw.replace(/```json|```/gi, '').trim()
  const start = cleaned.indexOf('{')
  const end = cleaned.lastIndexOf('}')
  if (start === -1 || end === -1) {
    throw new Error('JSON non trovato nella risposta Ollama.')
  }
  return cleaned.slice(start, end + 1)
}

function parseOllamaJson<T>(raw: string): T {
  const extracted = extractJson(raw)

  try {
    return JSON.parse(extracted) as T
  } catch {
    try {
      return JSON.parse(jsonrepair(extracted)) as T
    } catch (repairError) {
      throw new Error(
        repairError instanceof Error
          ? `JSON Ollama non riparabile: ${repairError.message}`
          : 'JSON Ollama non riparabile.',
      )
    }
  }
}

function buildGenerationPromptWithGrounding(
  topic: Topic,
  grounding: string,
  attempt: number,
  previousError?: string,
): string {
  const topicLabel = humanizeLabel(topic.label)
  const chapterLabel = humanizeLabel(topic.chapter)
  const macroAreaLabel = humanizeLabel(topic.macroArea)
  const topicKind = TOOL_HINTS.some((hint) => topic.id.toLowerCase().includes(hint) || topic.label.toLowerCase().includes(hint))
    ? 'tool/protocollo/servizio tecnico concreto'
    : 'concetto tecnico'

  return [
    'Sei un generatore di quiz tecnici rigoroso in lingua italiana.',
    'Devi restituire solo JSON valido, senza markdown e senza testo extra.',
    `Topic ID: ${topic.id}`,
    `Label topic: ${topicLabel}`,
    `Macro area: ${macroAreaLabel}`,
    `Capitolo: ${chapterLabel}`,
    `Sotto capitolo: ${topic.subchapter ?? 'nessuno'}`,
    `Il topic va trattato come: ${topicKind}.`,
    'Genera esattamente 4 domande progressive:',
    '- base -> multiple_choice',
    '- comprehension -> multiple_choice',
    '- application -> open',
    '- troubleshooting -> open',
    'Regole qualitative obbligatorie:',
    '- Le risposte corrette devono contenere fatti tecnici concreti, verificabili e specifici del topic.',
    '- Evita domande troppo semplici, scolastiche o definizioni banali se il topic consente casi d\'uso reali.',
    '- Almeno una multiple choice deve confrontare il topic con tecnologie alternative, componenti collegati o comportamenti reali.',
    '- Le domande application e troubleshooting devono richiedere passaggi, verifiche, configurazioni o diagnosi operative.',
    '- Se il topic e\' un tool o servizio, includi funzione reale, uso tipico, configurazione, componenti o troubleshooting reale.',
    '- Se il topic e\' un concetto, definiscilo in modo tecnico-operativo e non meta-descrittivo.',
    '- Sono vietate risposte corrette generiche o tautologiche come: "e\' un concetto tecnico", "usato nel capitolo", "va interpretato nel contesto", "va compreso insieme a".',
    '- Le 4 opzioni delle multiple devono essere plausibili ma distinguibili; una sola e\' corretta.',
    '- Le domande aperte devono avere risposta attesa concreta, non generica.',
    '- Gli id delle domande devono essere descrittivi e stabili, ad esempio apache.q1, apache.q2, apache.q3, apache.q4.',
    '- keywordsRequired deve contenere concetti tecnici davvero utili a valutare la risposta, non parole burocratiche generiche.',
    '- Per ogni domanda aperta devi anche definire coreConcepts, detailConcepts, acceptanceCriteria e criticalMistakes.',
    '- acceptanceCriteria deve scomporre la risposta corretta in criteri verificabili; i required identificano cosa serve davvero per il 100.',
    '- explanation deve spiegare perche\' la risposta multipla corretta e\' giusta dal punto di vista tecnico.',
    'Esempio NON valido per Apache:',
    '{"text":"Quale definizione descrive meglio Apache?","options":["Apache e\' un concetto tecnico usato nel capitolo Web Servers", "..."],"correctIndex":0}',
    'Esempio valido per Apache:',
    '{"text":"Quale definizione descrive meglio Apache HTTP Server?","options":["E\' un web server open source che gestisce richieste HTTP/HTTPS e supporta moduli come mod_ssl","..."],"correctIndex":0}',
    grounding ? 'Usa anche questi riferimenti web come contesto fattuale, senza copiarli parola per parola:' : '',
    grounding,
    'Rispetta esattamente questo schema:',
    '{"topicId":"string","topicLabel":"string","questions":[{"id":"string","skillType":"base","questionType":"multiple_choice","weight":0.65,"text":"string","options":["string","string","string","string"],"correctIndex":0,"explanation":"string"},{"id":"string","skillType":"comprehension","questionType":"multiple_choice","weight":1.0,"text":"string","options":["string","string","string","string"],"correctIndex":0,"explanation":"string"},{"id":"string","skillType":"application","questionType":"open","weight":1.5,"text":"string","expectedAnswer":"string","keywordsRequired":["string"],"keywordsOptional":["string"],"coreConcepts":["string"],"detailConcepts":["string"],"acceptanceCriteria":[{"id":"string","description":"string","required":true,"weight":1,"acceptedEvidence":["string"]}],"criticalMistakes":["string"],"schemaVersion":2,"rubric":{"full":"string","partial":"string","none":"string"}},{"id":"string","skillType":"troubleshooting","questionType":"open","weight":1.85,"text":"string","expectedAnswer":"string","keywordsRequired":["string"],"keywordsOptional":["string"],"coreConcepts":["string"],"detailConcepts":["string"],"acceptanceCriteria":[{"id":"string","description":"string","required":true,"weight":1,"acceptedEvidence":["string"]}],"criticalMistakes":["string"],"schemaVersion":2,"rubric":{"full":"string","partial":"string","none":"string"}}]}',
    attempt > 1 && previousError ? `Correggi l'errore del tentativo precedente: ${previousError}` : '',
  ]
    .filter(Boolean)
    .join('\n')
}

function buildEvaluationPrompt(question: OpenQuestion, answer: string, grounding: string): string {
  return [
    'Sei un valutatore tecnico rigoroso ma equo.',
    'Restituisci solo JSON valido.',
    `Domanda: ${question.text}`,
    `Risposta attesa: ${question.expectedAnswer}`,
    `Keyword obbligatorie: ${question.keywordsRequired.join(', ')}`,
    `Keyword opzionali: ${question.keywordsOptional.join(', ')}`,
    `Rubrica full: ${question.rubric.full}`,
    `Rubrica partial: ${question.rubric.partial}`,
    `Rubrica none: ${question.rubric.none}`,
    `Core concepts: ${question.coreConcepts.join(', ')}`,
    `Detail concepts: ${question.detailConcepts.join(', ')}`,
    `Acceptance criteria: ${question.acceptanceCriteria.map((criterion) => `${criterion.id}|${criterion.required ? 'required' : 'detail'}|${criterion.description}|${criterion.acceptedEvidence.join('/')}`).join(' ; ')}`,
    `Critical mistakes: ${question.criticalMistakes.join(', ') || 'nessuno'}`,
    `Risposta utente: ${answer}`,
    `Peso: ${question.weight}`,
    'Valuta la risposta per criteri, non per somiglianza lessicale con la risposta attesa.',
    'Accetta sinonimi, parafrasi corrette, snippet di codice equivalenti e ordine diverso dei passaggi.',
    'Una risposta puo\' ottenere 100 anche se non coincide letteralmente con la risposta attesa.',
    'Per ogni acceptance criterion restituisci uno stato: entailed, partial, not_entailed, contradicted.',
    'equivalent = tutti o quasi tutti i required criteria coperti senza errori critici; related = concetto giusto ma copertura incompleta; different = concetto errato o fuori tema.',
    'Restituisci solo questo schema JSON: {"conceptRelation":"equivalent|related|different","criteriaResults":[{"criterionId":"string","status":"entailed|partial|not_entailed|contradicted","confidence":0.0,"evidence":"string"}],"criticalMistakesFound":["string"],"summary":"string"}',
    grounding ? 'Contesto web di supporto:' : '',
    grounding,
  ]
    .filter(Boolean)
    .join('\n')
}

function buildGroundingQueries(topic: Topic): string[] {
  const label = humanizeLabel(topic.label)
  const chapter = humanizeLabel(topic.chapter)
  const macro = humanizeLabel(topic.macroArea)
  const queries = [
    `${label} ${chapter}`,
    `${label} ${macro}`,
    label,
  ]

  if (topic.label.toLowerCase() === 'apache') {
    queries.unshift('Apache HTTP Server')
  }

  if (topic.label.toLowerCase() === 'nginx') {
    queries.unshift('Nginx web server')
  }

  return Array.from(new Set(queries))
}

async function fetchWikipediaSnippet(query: string): Promise<GroundingSnippet | null> {
  try {
    const searchUrl = `https://en.wikipedia.org/w/api.php?action=opensearch&limit=1&namespace=0&format=json&origin=*&search=${encodeURIComponent(query)}`
    const searchResponse = await fetch(searchUrl)
    if (!searchResponse.ok) return null
    const searchData = (await searchResponse.json()) as [string, string[]]
    const title = searchData[1]?.[0]
    if (!title) return null
    const summaryUrl = `https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(title)}`
    const summaryResponse = await fetch(summaryUrl)
    if (!summaryResponse.ok) return null
    const summaryData = (await summaryResponse.json()) as { extract?: string; title?: string }
    if (!summaryData.extract) return null
    return {
      source: `Wikipedia:${summaryData.title ?? title}`,
      text: summaryData.extract,
    }
  } catch {
    return null
  }
}

async function fetchDuckDuckGoSnippet(query: string): Promise<GroundingSnippet | null> {
  try {
    const url = `https://api.duckduckgo.com/?q=${encodeURIComponent(query)}&format=json&no_redirect=1&no_html=1&skip_disambig=1&t=it-skill-app`
    const response = await fetch(url)
    if (!response.ok) return null
    const data = (await response.json()) as {
      AbstractText?: string
      Heading?: string
      RelatedTopics?: Array<{ Text?: string }>
    }

    const text = data.AbstractText || data.RelatedTopics?.find((item) => item.Text)?.Text
    if (!text) return null
    return {
      source: `DuckDuckGo:${data.Heading || query}`,
      text,
    }
  } catch {
    return null
  }
}

async function fetchGroundingContext(topic: Topic, enabled: boolean): Promise<string> {
  if (!enabled) return ''

  const snippets: GroundingSnippet[] = []
  for (const query of buildGroundingQueries(topic).slice(0, 2)) {
    const [wiki, ddg] = await Promise.all([fetchWikipediaSnippet(query), fetchDuckDuckGoSnippet(query)])
    if (wiki) snippets.push(wiki)
    if (ddg) snippets.push(ddg)
    if (snippets.length >= 2) break
  }

  return snippets
    .slice(0, 2)
    .map((snippet, index) => `[Fonte ${index + 1} - ${snippet.source}] ${snippet.text}`)
    .join('\n')
}

function normalizeQuestionPack(raw: unknown, topic: Topic): z.infer<typeof questionPackSchema> {
  const parsed = looseQuestionPackSchema.parse(raw)
  const topicId = parsed.topicId?.trim() || topic.id
  const topicLabel = parsed.topicLabel?.trim() || humanizeLabel(topic.label)

  const normalizedQuestions = parsed.questions.map((question, index) => {
    const keywordsRequired = Array.isArray(question.keywordsRequired)
      ? question.keywordsRequired.filter((item): item is string => typeof item === 'string')
      : []
    const keywordsOptional = Array.isArray(question.keywordsOptional)
      ? question.keywordsOptional.filter((item): item is string => typeof item === 'string')
      : []
    const coreConcepts = Array.isArray(question.coreConcepts)
      ? question.coreConcepts.filter((item): item is string => typeof item === 'string')
      : keywordsRequired.slice(0, 6)
    const detailConcepts = Array.isArray(question.detailConcepts)
      ? question.detailConcepts.filter((item): item is string => typeof item === 'string')
      : keywordsOptional.slice(0, 6)
    const acceptanceCriteria = Array.isArray(question.acceptanceCriteria)
      ? question.acceptanceCriteria
      : [...coreConcepts, ...detailConcepts].map((concept, criterionIndex) => ({
          id: `${topic.id}.criterion.${criterionIndex + 1}`,
          description: concept,
          required: criterionIndex < coreConcepts.length,
          weight: criterionIndex < coreConcepts.length ? 1 : 0.35,
          acceptedEvidence: [concept],
        }))

    const base = {
      ...question,
      id:
        typeof question.id === 'string' && question.id.trim().length >= 3
          ? question.id.trim()
          : `${topic.id}.q${index + 1}`,
      weight:
        typeof question.weight === 'number'
          ? question.weight
          : index === 0
            ? 0.65
            : index === 1
              ? 1
              : index === 2
                ? 1.5
                : 1.85,
      keywordsRequired,
      keywordsOptional,
      coreConcepts,
      detailConcepts,
      acceptanceCriteria,
      criticalMistakes: Array.isArray(question.criticalMistakes)
        ? question.criticalMistakes.filter((item): item is string => typeof item === 'string')
        : [],
      schemaVersion: typeof question.schemaVersion === 'number' ? question.schemaVersion : 2,
    }

    return base
  })

  return questionPackSchema.parse({
    topicId,
    topicLabel,
    questions: normalizedQuestions,
  })
}

function clamp01(value: number): number {
  return Math.max(0, Math.min(1, value))
}

function scoreToEvaluation(score: number): OpenAnswerEvaluation['evaluation'] {
  if (score >= 0.85) return 'full'
  if (score >= 0.25) return 'partial'
  return 'none'
}

function scoreToShortFeedback(score: number): string {
  if (score >= 0.85) return 'Risposta semanticamente corretta e ben allineata.'
  if (score >= 0.55) return 'Risposta semanticamente corretta ma incompleta.'
  if (score >= 0.25) return 'Risposta parzialmente corretta: idea giusta ma copertura limitata.'
  return 'Risposta errata, fuori tema o troppo debole.'
}

function inferConceptRelation(score: number, correctnessScore: number): OpenAnswerEvaluation['conceptRelation'] {
  if (score >= 0.85 || correctnessScore >= 0.82) return 'equivalent'
  if (score >= 0.25 || correctnessScore >= 0.35) return 'related'
  return 'different'
}

function isDetailConcept(concept: string): boolean {
  const normalized = normalizeText(concept)
  return DETAIL_CONCEPT_PATTERNS.some((pattern) => normalized.includes(normalizeText(pattern)))
}

function splitMissingConcepts(concepts: string[]): Pick<OpenAnswerEvaluation, 'missingCoreConcepts' | 'missingDetailConcepts'> {
  const missingCoreConcepts = concepts.filter((concept) => !isDetailConcept(concept))
  const missingDetailConcepts = concepts.filter((concept) => isDetailConcept(concept))
  return { missingCoreConcepts, missingDetailConcepts }
}

function scoreToDetailedFeedback(score: number): string {
  if (score >= 0.85) return 'Copre correttamente i concetti chiave con buona equivalenza semantica rispetto alla risposta attesa.'
  if (score >= 0.55) return 'Il nucleo tecnico e\' corretto, ma mancano alcuni passaggi o dettagli utili a renderla completa.'
  if (score >= 0.25) return 'La risposta intercetta solo una parte del significato tecnico richiesto e va completata.'
  return 'Non emergono abbastanza elementi tecnicamente corretti per considerarla valida.'
}

function normalizeText(value: string): string {
  return value
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
}

function significantTokens(value: string): string[] {
  return normalizeText(value)
    .split(' ')
    .filter((token) => token.length >= 4)
}

function conceptCoveredByAnswer(answer: string, concept: string): boolean {
  const normalizedAnswer = normalizeText(answer)
  const conceptTokens = significantTokens(concept)

  if (conceptTokens.length === 0) {
    return normalizedAnswer.includes(normalizeText(concept))
  }

  const matchedTokens = conceptTokens.filter((token) => normalizedAnswer.includes(token)).length
  return matchedTokens / conceptTokens.length >= 0.6
}

function deriveHeuristicCoverage(question: OpenQuestion, answer: string) {
  const normalizedAnswer = normalizeText(answer)
  const matchedRequiredKeywords = question.keywordsRequired.filter((keyword) => conceptCoveredByAnswer(answer, keyword))
  const matchedOptionalKeywords = question.keywordsOptional.filter((keyword) => conceptCoveredByAnswer(answer, keyword))
  const requiredCoverage = matchedRequiredKeywords.length / Math.max(1, question.keywordsRequired.length)
  const optionalCoverage = matchedOptionalKeywords.length / Math.max(1, Math.max(question.keywordsOptional.length, 1))
  const hasSubstantiveAnswer = normalizedAnswer.length >= 25
  const expectedTokens = significantTokens(question.expectedAnswer)
  const matchedExpectedTokens = expectedTokens.filter((token) => normalizedAnswer.includes(token)).length
  const expectedCoverage = matchedExpectedTokens / Math.max(1, expectedTokens.length)

  return {
    normalizedAnswer,
    matchedRequiredKeywords,
    matchedOptionalKeywords,
    requiredCoverage,
    optionalCoverage,
    hasSubstantiveAnswer,
    expectedCoverage,
  }
}

function buildCriteriaResultsFromHeuristics(question: OpenQuestion, answer: string): CriterionAssessment[] {
  return question.acceptanceCriteria.map((criterion) => {
    const matched = criterion.acceptedEvidence.filter((evidence) => conceptCoveredByAnswer(answer, evidence)).length
    const ratio = matched / Math.max(1, criterion.acceptedEvidence.length)
    let status: CriterionAssessment['status'] = 'not_entailed'
    if (ratio >= 0.75) status = 'entailed'
    else if (ratio >= 0.34) status = 'partial'

    return {
      criterionId: criterion.id,
      status,
      confidence: ratio,
      evidence: matched > 0 ? criterion.acceptedEvidence.filter((evidence) => conceptCoveredByAnswer(answer, evidence)).join(', ') : '',
    }
  })
}

function scoreCriteriaEvaluation(
  question: OpenQuestion,
  criteriaResults: CriterionAssessment[],
  criticalMistakesFound: string[],
  summary: string,
): OpenAnswerEvaluation {
  const resultMap = new Map(criteriaResults.map((item) => [item.criterionId, item]))
  const requiredCriteria = question.acceptanceCriteria.filter((criterion) => criterion.required)
  const detailCriteria = question.acceptanceCriteria.filter((criterion) => !criterion.required)

  const scoreCriterion = (criterion: AcceptanceCriterion): number => {
    const result = resultMap.get(criterion.id)
    if (!result) return 0
    if (result.status === 'entailed') return criterion.weight
    if (result.status === 'partial') return criterion.weight * 0.6
    if (result.status === 'contradicted') return 0
    return 0
  }

  const requiredTotal = requiredCriteria.reduce((sum, criterion) => sum + criterion.weight, 0)
  const requiredEarned = requiredCriteria.reduce((sum, criterion) => sum + scoreCriterion(criterion), 0)
  const detailTotal = detailCriteria.reduce((sum, criterion) => sum + criterion.weight, 0)
  const detailEarned = detailCriteria.reduce((sum, criterion) => sum + scoreCriterion(criterion), 0)
  const correctnessScore = clamp01(requiredEarned / Math.max(1, requiredTotal))
  const detailCoverageScore = detailTotal > 0 ? clamp01(detailEarned / detailTotal) : 1
  const completenessScore = clamp01(correctnessScore * 0.7 + detailCoverageScore * 0.3)
  const missingCoreConcepts = requiredCriteria
    .filter((criterion) => (resultMap.get(criterion.id)?.status ?? 'not_entailed') !== 'entailed')
    .map((criterion) => criterion.description)
  const missingDetailConcepts = detailCriteria
    .filter((criterion) => {
      const status = resultMap.get(criterion.id)?.status ?? 'not_entailed'
      return status !== 'entailed'
    })
    .map((criterion) => criterion.description)
  const missingConcepts = [...missingCoreConcepts, ...missingDetailConcepts]
  const contradictedRequired = requiredCriteria.some(
    (criterion) => (resultMap.get(criterion.id)?.status ?? 'not_entailed') === 'contradicted',
  )

  let conceptRelation: OpenAnswerEvaluation['conceptRelation']
  if (criticalMistakesFound.length > 0 || contradictedRequired) {
    conceptRelation = 'different'
  } else if (correctnessScore >= 0.99 && missingCoreConcepts.length === 0) {
    conceptRelation = 'equivalent'
  } else if (correctnessScore >= 0.7) {
    conceptRelation = 'related'
  } else {
    conceptRelation = 'different'
  }

  let semanticScore = 0
  if (conceptRelation === 'equivalent') {
    semanticScore = detailCoverageScore >= 0.85 ? 1 : detailCoverageScore >= 0.55 ? 0.99 : 0.97
  } else if (conceptRelation === 'related') {
    semanticScore = clamp01(0.55 + correctnessScore * 0.3 + detailCoverageScore * 0.1)
  } else {
    semanticScore = clamp01(correctnessScore * 0.35)
  }

  return {
    evaluation: scoreToEvaluation(semanticScore),
    conceptRelation,
    coefficient: semanticScore,
    awardedScore: question.weight * semanticScore,
    semanticScore,
    correctnessScore: conceptRelation === 'equivalent' ? semanticScore : correctnessScore,
    completenessScore,
    detailCoverageScore,
    feedbackShort: scoreToShortFeedback(semanticScore),
    feedbackDetailed: summary || scoreToDetailedFeedback(semanticScore),
    matchedRequiredKeywords: question.coreConcepts.filter((concept) => !missingCoreConcepts.includes(concept)),
    matchedOptionalKeywords: question.detailConcepts.filter((concept) => !missingDetailConcepts.includes(concept)),
    missingConcepts,
    missingCoreConcepts,
    missingDetailConcepts,
    criteriaResults,
    criticalMistakesFound,
  }
}

function buildFallbackEvaluation(question: OpenQuestion, answer: string): OpenAnswerEvaluation {
  const coverage = deriveHeuristicCoverage(question, answer)
  const criteriaResults = buildCriteriaResultsFromHeuristics(question, answer)
  const criticalMistakesFound = question.criticalMistakes.filter((mistake) => conceptCoveredByAnswer(answer, mistake))
  return scoreCriteriaEvaluation(
    question,
    criteriaResults,
    criticalMistakesFound,
    coverage.hasSubstantiveAnswer
      ? 'Valutazione fallback basata sui criteri strutturati della domanda.'
      : 'Risposta troppo breve o senza evidenze sufficienti per coprire i criteri richiesti.',
  )
}

function recalibrateEvaluation(question: OpenQuestion, evaluation: OpenAnswerEvaluation): OpenAnswerEvaluation {
  const normalizedCriteriaResults = question.acceptanceCriteria.map((criterion) => {
    const existing = evaluation.criteriaResults.find((item) => item.criterionId === criterion.id)
    return existing ?? {
      criterionId: criterion.id,
      status: 'not_entailed' as const,
      confidence: 0,
      evidence: '',
    }
  })
  const normalizedCriticalMistakes = evaluation.criticalMistakesFound.filter(Boolean)
  return scoreCriteriaEvaluation(question, normalizedCriteriaResults, normalizedCriticalMistakes, evaluation.feedbackDetailed)
}

function ensurePackQuality(pack: z.infer<typeof questionPackSchema>, topic: Topic): void {
  if (pack.topicId !== topic.id) {
    throw new QuizGenerationError(`Topic ID non coerente. Atteso ${topic.id}, ricevuto ${pack.topicId}.`)
  }

  pack.questions.forEach((question, index) => {
    if (question.id.trim().length < 3) {
      throw new QuizGenerationError(`Domanda ${index + 1}: id mancante o troppo corto.`)
    }

    if (question.questionType === 'multiple_choice') {
      const options = question.options.map((option) => option.trim())
      const correctOption = options[question.correctIndex] ?? ''
      const uniqueOptions = new Set(options.map((option) => option.toLowerCase()))

      if (uniqueOptions.size !== 4) {
        throw new QuizGenerationError(`Domanda ${index + 1}: le opzioni non sono abbastanza distinte.`)
      }

      if (correctOption.length < 18) {
        throw new QuizGenerationError(`Domanda ${index + 1}: risposta corretta troppo corta o poco informativa.`)
      }

      if (GENERIC_PATTERN_REGEXES.some((regex) => regex.test(correctOption) || regex.test(question.explanation))) {
        throw new QuizGenerationError(`Domanda ${index + 1}: contenuto troppo generico o tautologico.`)
      }
    }

    if (question.questionType === 'open') {
      if (question.expectedAnswer.trim().length < 45) {
        throw new QuizGenerationError(`Domanda ${index + 1}: risposta attesa troppo generica.`)
      }

      if (GENERIC_PATTERN_REGEXES.some((regex) => regex.test(question.expectedAnswer))) {
        throw new QuizGenerationError(`Domanda ${index + 1}: risposta attesa meta-descrittiva.`)
      }

      const normalizedRequired = question.keywordsRequired.map((keyword) => keyword.toLowerCase())
      const forbiddenRequired = ['concetto', 'capitolo', 'contesto', 'argomento']
      if (normalizedRequired.some((keyword) => forbiddenRequired.includes(keyword))) {
        throw new QuizGenerationError(`Domanda ${index + 1}: keywordRequired troppo generiche.`)
      }

      if (question.acceptanceCriteria.filter((criterion) => criterion.required).length === 0) {
        throw new QuizGenerationError(`Domanda ${index + 1}: mancano acceptance criteria required.`)
      }
    }
  })
}

export async function generateQuizPack(topic: Topic, settings: OllamaSettings): Promise<QuizPack> {
  let lastError = 'Errore sconosciuto durante la generazione.'
  const grounding = await fetchGroundingContext(topic, settings.webGroundingEnabled)

  for (let attempt = 1; attempt <= 3; attempt += 1) {
    try {
      const response = await postJson(`${settings.baseUrl}/api/generate`, {
        model: settings.model,
        stream: false,
        options: { temperature: settings.temperature },
        prompt: buildGenerationPromptWithGrounding(topic, grounding, attempt, lastError),
      })
      const raw = typeof response.response === 'string' ? response.response : JSON.stringify(response)
      const parsed = normalizeQuestionPack(parseOllamaJson(raw), topic)
      ensurePackQuality(parsed, topic)

      return {
        id: uid('pack'),
        topicId: parsed.topicId,
        topicLabel: parsed.topicLabel,
        questions: parsed.questions.map((question) => ({
          ...question,
          topicId: parsed.topicId,
        })),
        source: 'ollama',
        generatedAt: new Date().toISOString(),
      }
    } catch (error) {
      lastError = error instanceof Error ? error.message : 'Errore non classificato.'
    }
  }

  throw new QuizGenerationError(
    `Generazione quiz non valida per ${humanizeLabel(topic.label)} dopo 3 tentativi. Ultimo errore: ${lastError}`,
  )
}

export async function evaluateOpenAnswer(
  question: OpenQuestion,
  answer: string,
  settings: OllamaSettings,
): Promise<OpenAnswerEvaluation> {
  const topic: Topic = {
    id: question.topicId,
    label: question.topicId.split('.').at(-1) ?? question.topicId,
    macroArea: question.topicId.split('.')[0] ?? 'general',
    chapter: question.topicId.split('.')[1] ?? 'general',
    subchapter: null,
    path: question.topicId.split('.'),
    displayPath: question.topicId.split('.').map(humanizeLabel),
  }
  const grounding = await fetchGroundingContext(topic, settings.webGroundingEnabled)
  const prompt = buildEvaluationPrompt(question, answer, grounding)

  try {
    const response = await postJson(`${settings.baseUrl}/api/generate`, {
      model: settings.model,
      stream: false,
      options: { temperature: 0.2 },
      prompt,
    })
    const raw = typeof response.response === 'string' ? response.response : JSON.stringify(response)
    const parsedJson = parseOllamaJson<unknown>(raw)
    const parsed = evaluationSchema.safeParse(parsedJson)
    if (parsed.success) {
      return scoreCriteriaEvaluation(question, parsed.data.criteriaResults, parsed.data.criticalMistakesFound, parsed.data.summary)
    }

    const legacy = legacyEvaluationSchema.parse(parsedJson)
    return recalibrateEvaluation(question, {
      ...legacy,
      conceptRelation: legacy.conceptRelation ?? inferConceptRelation(clamp01(legacy.semanticScore), clamp01(legacy.correctnessScore)),
      semanticScore: clamp01(legacy.semanticScore),
      correctnessScore: clamp01(legacy.correctnessScore),
      completenessScore: clamp01(legacy.completenessScore),
      coefficient: clamp01(legacy.coefficient ?? legacy.semanticScore),
      evaluation: scoreToEvaluation(clamp01(legacy.semanticScore)),
      awardedScore: question.weight * clamp01(legacy.coefficient ?? legacy.semanticScore),
      missingCoreConcepts: legacy.missingCoreConcepts ?? splitMissingConcepts(legacy.missingConcepts).missingCoreConcepts,
      missingDetailConcepts: legacy.missingDetailConcepts ?? splitMissingConcepts(legacy.missingConcepts).missingDetailConcepts,
      criteriaResults: buildCriteriaResultsFromHeuristics(question, answer),
      criticalMistakesFound: [],
      detailCoverageScore: clamp01(legacy.completenessScore),
    })
  } catch {
    return buildFallbackEvaluation(question, answer)
  }
}

export function buildSuggestedModelList(packSource: QuizPack['source']): string {
  return packSource === 'ollama' ? 'Domande generate da Ollama.' : 'Domande non disponibili.'
}

export async function improveAnswerToPerfect(
  input: {
    question: OpenQuestion
    userAnswer: string
    missingCoreConcepts?: string[]
    missingDetailConcepts?: string[]
  },
  settings: OllamaSettings,
): Promise<AnswerImprovement> {
  function buildPrompt(previousFailure?: string) {
    return [
      'Sei un tutor tecnico che migliora una risposta utente senza riscriverla da zero.',
      'Restituisci solo JSON valido.',
      `Domanda: ${input.question.text}`,
      `Risposta utente: ${input.userAnswer}`,
      `Risposta corretta attesa: ${input.question.expectedAnswer}`,
      `Concetti core mancanti: ${(input.missingCoreConcepts ?? []).join(', ') || 'nessuno'}`,
      `Dettagli aggiuntivi utili: ${(input.missingDetailConcepts ?? []).join(', ') || 'nessuno'}`,
      'Obiettivo: produrre una versione da 100 partendo dalla risposta utente.',
      'Regole:',
      '- Mantieni il testo dell\'utente il piu\' possibile.',
      '- Aggiungi o correggi solo il minimo necessario per arrivare a una risposta eccellente.',
      '- La risposta finale deve superare una valutazione semantica molto severa.',
      '- Evidenzia SOLO le aggiunte/correzioni con il marcatore [[+ testo aggiunto +]].',
      '- Non usare HTML.',
      '- finalAnswer deve essere la versione pulita finale senza marcatori.',
      '- whyTheseChanges deve spiegare in 1-3 punti cosa mancava davvero.',
      previousFailure ? `Correggi il tentativo precedente: ${previousFailure}` : '',
      'Schema JSON: {"markedAnswer":"string","finalAnswer":"string","whyTheseChanges":["string"]}',
    ].filter(Boolean).join('\n')
  }

  let lastFailure = ''
  for (let attempt = 1; attempt <= 3; attempt += 1) {
    try {
      const response = await postJson(`${settings.baseUrl}/api/generate`, {
        model: settings.model,
        stream: false,
        options: { temperature: 0.2 },
        prompt: buildPrompt(lastFailure),
      })
      const raw = typeof response.response === 'string' ? response.response : JSON.stringify(response)
      const parsed = answerImprovementSchema.parse(parseOllamaJson(raw))
      const validation = await evaluateOpenAnswer(input.question, parsed.finalAnswer, settings)
      const validatedAsPerfect =
        validation.conceptRelation === 'equivalent' &&
        validation.semanticScore >= 0.98 &&
        validation.missingCoreConcepts.length === 0

      if (validatedAsPerfect) {
        return {
          ...parsed,
          validatedSemanticScore: validation.semanticScore,
          validatedConceptRelation: validation.conceptRelation,
          validatedAsPerfect: true,
          validationSummary: `Validata come risposta da 100 (${Math.round(validation.semanticScore * 100)}%).`,
        }
      }

      lastFailure = `La risposta migliorata non e' ancora da 100. Score ${Math.round(validation.semanticScore * 100)}%, relazione ${validation.conceptRelation}, core mancanti: ${validation.missingCoreConcepts.join(', ') || 'nessuno'}. Dettagli: ${validation.missingDetailConcepts.join(', ') || 'nessuno'}.`

      if (attempt === 3) {
        return {
          ...parsed,
          validatedSemanticScore: validation.semanticScore,
          validatedConceptRelation: validation.conceptRelation,
          validatedAsPerfect: false,
          validationSummary: `Risposta migliorata ma non ancora perfetta (${Math.round(validation.semanticScore * 100)}%).`,
        }
      }
    } catch (error) {
      lastFailure = error instanceof Error ? error.message : 'Errore durante il miglioramento.'
    }
  }

  const additions = [...(input.missingCoreConcepts ?? []), ...(input.missingDetailConcepts ?? [])].slice(0, 3)
  const suffix = additions.length > 0 ? ` [[+ Aggiungi anche: ${additions.join(', ')}. +]]` : ''
  const markedAnswer = `${input.userAnswer.trim()}${suffix}`.trim()
  const finalAnswer = markedAnswer.replace(/\[\[\+\s*/g, '').replace(/\s*\+\]\]/g, '')
  const validation = await evaluateOpenAnswer(input.question, finalAnswer, settings)

  return {
    markedAnswer,
    finalAnswer,
    whyTheseChanges:
      additions.length > 0
        ? [`Per arrivare a 100 conviene esplicitare anche: ${additions.join(', ')}.`]
        : ['La risposta e\' gia\' molto forte; servono solo minime rifiniture formali.'],
    validatedSemanticScore: validation.semanticScore,
    validatedConceptRelation: validation.conceptRelation,
    validatedAsPerfect:
      validation.conceptRelation === 'equivalent' && validation.semanticScore >= 0.98 && validation.missingCoreConcepts.length === 0,
    validationSummary:
      validation.conceptRelation === 'equivalent' && validation.semanticScore >= 0.98 && validation.missingCoreConcepts.length === 0
        ? `Validata come risposta da 100 (${Math.round(validation.semanticScore * 100)}%).`
        : `Risposta migliorata ma non ancora perfetta (${Math.round(validation.semanticScore * 100)}%).`,
  }
}
