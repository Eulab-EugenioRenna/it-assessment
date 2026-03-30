export type SkillType = 'base' | 'comprehension' | 'application' | 'troubleshooting'

export type QuestionType = 'multiple_choice' | 'open'

export interface Topic {
  id: string
  label: string
  macroArea: string
  chapter: string
  subchapter: string | null
  path: string[]
  displayPath: string[]
}

export interface ChapterGroup {
  id: string
  macroArea: string
  chapter: string
  title: string
  topicCount: number
  topics: Topic[]
}

export interface BaseQuestion {
  id: string
  topicId: string
  skillType: SkillType
  questionType: QuestionType
  weight: number
  text: string
}

export interface MultipleChoiceQuestion extends BaseQuestion {
  questionType: 'multiple_choice'
  options: string[]
  correctIndex: number
  explanation: string
}

export interface OpenQuestion extends BaseQuestion {
  questionType: 'open'
  expectedAnswer: string
  keywordsRequired: string[]
  keywordsOptional: string[]
  coreConcepts: string[]
  detailConcepts: string[]
  acceptanceCriteria: AcceptanceCriterion[]
  criticalMistakes: string[]
  schemaVersion: number
  rubric: {
    full: string
    partial: string
    none: string
  }
}

export interface AcceptanceCriterion {
  id: string
  description: string
  required: boolean
  weight: number
  acceptedEvidence: string[]
}

export interface CriterionAssessment {
  criterionId: string
  status: 'entailed' | 'partial' | 'not_entailed' | 'contradicted'
  confidence: number
  evidence: string
}

export type Question = MultipleChoiceQuestion | OpenQuestion

export interface QuizPack {
  id: string
  topicId: string
  topicLabel: string
  questions: Question[]
  source: 'ollama'
  generatedAt: string
}

export interface QuizSession {
  id: string
  title: string
  macroArea: string
  chapter: string
  selectedTopicIds: string[]
  selectedTopicLabels: string[]
  quizPackIds: string[]
  questionIds: string[]
  answers: Record<string, string | number>
  status: 'draft' | 'in_progress' | 'completed'
  createdAt: string
  updatedAt: string
  completedAt?: string
}

export interface OpenAnswerEvaluation {
  evaluation: 'full' | 'partial' | 'none'
  conceptRelation: 'equivalent' | 'related' | 'different'
  coefficient: number
  awardedScore: number
  semanticScore: number
  correctnessScore: number
  completenessScore: number
  feedbackShort: string
  feedbackDetailed: string
  matchedRequiredKeywords: string[]
  matchedOptionalKeywords: string[]
  missingConcepts: string[]
  missingCoreConcepts: string[]
  missingDetailConcepts: string[]
  criteriaResults: CriterionAssessment[]
  criticalMistakesFound: string[]
  detailCoverageScore: number
}

export interface QuestionResult {
  questionId: string
  topicId: string
  skillType: SkillType
  questionType: QuestionType
  questionText: string
  weight: number
  answer: string | number | null
  awardedScore: number
  maxScore: number
  status: 'correct' | 'partial' | 'wrong'
  explanation: string
  correctAnswer: string
  conceptRelation?: 'equivalent' | 'related' | 'different'
  semanticScore?: number
  correctnessScore?: number
  completenessScore?: number
  matchedRequiredKeywords?: string[]
  matchedOptionalKeywords?: string[]
  missingConcepts?: string[]
  missingCoreConcepts?: string[]
  missingDetailConcepts?: string[]
  criteriaResults?: CriterionAssessment[]
  criticalMistakesFound?: string[]
  detailCoverageScore?: number
}

export interface AnswerImprovement {
  markedAnswer: string
  finalAnswer: string
  whyTheseChanges: string[]
  validatedSemanticScore: number
  validatedConceptRelation: 'equivalent' | 'related' | 'different'
  validatedAsPerfect: boolean
  validationSummary: string
}

export interface TopicScore {
  topicId: string
  topicLabel: string
  macroArea: string
  chapter: string
  score: number
  rawScore: number
  maxScore: number
  level: string
  questionResults: QuestionResult[]
}

export interface AggregateScore {
  id: string
  label: string
  score: number
  level: string
  topicCount: number
}

export interface FinalReport {
  id: string
  sessionId: string
  title: string
  createdAt: string
  selectedTopicIds: string[]
  finalScore: number
  finalLevel: string
  macroAreaScores: AggregateScore[]
  chapterScores: AggregateScore[]
  topicScores: TopicScore[]
  strengths: string[]
  improvementAreas: string[]
  executiveSummary: string
  cvProfile: string
  certificateSummary: string
  nextStudySuggestions: string[]
}

export interface OllamaSettings {
  baseUrl: string
  model: string
  temperature: number
  language: string
  webGroundingEnabled: boolean
}

export interface OllamaConnectionStatus {
  ok: boolean
  message: string
  checkedAt?: string
}

export interface DashboardStats {
  totalTopics: number
  totalChapters: number
  completedSessions: number
  inProgressSessions: number
  completedReports: number
  averageScore: number
  strongestArea?: string
  weakestArea?: string
}
