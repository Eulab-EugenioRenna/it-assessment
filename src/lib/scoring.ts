import type {
  AggregateScore,
  FinalReport,
  OpenQuestion,
  Question,
  QuestionResult,
  QuizPack,
  QuizSession,
  Topic,
  TopicScore,
} from '../types'
import { average, clamp, uid } from './utils'
import { evaluateOpenAnswer } from './ollama'
import type { OllamaSettings } from '../types'

export function getLevelFromScore(score: number): string {
  if (score >= 90) return 'Molto avanzato'
  if (score >= 80) return 'Avanzato'
  if (score >= 65) return 'Intermedio'
  if (score >= 45) return 'Base operativa'
  if (score >= 25) return 'Base'
  return 'Nessuna evidenza'
}

function semanticStatusFromScore(score = 0): QuestionResult['status'] {
  if (score >= 0.85) return 'correct'
  if (score >= 0.25) return 'partial'
  return 'wrong'
}

function formatCorrectAnswer(question: Question): string {
  if (question.questionType === 'multiple_choice') {
    return question.options[question.correctIndex] ?? ''
  }
  return question.expectedAnswer
}

function formatExplanation(question: Question): string {
  if (question.questionType === 'multiple_choice') {
    return question.explanation
  }
  return question.rubric.full
}

export async function evaluateSession(
  session: QuizSession,
  topics: Topic[],
  packs: QuizPack[],
  settings: OllamaSettings,
): Promise<FinalReport> {
  const topicMap = new Map(topics.map((topic) => [topic.id, topic]))
  const questionResultsByTopic = new Map<string, QuestionResult[]>()

  for (const pack of packs) {
    for (const question of pack.questions) {
      const answer = session.answers[question.id] ?? null
      let result: QuestionResult

      if (question.questionType === 'multiple_choice') {
        const isCorrect = typeof answer === 'number' && answer === question.correctIndex
        result = {
          questionId: question.id,
          topicId: question.topicId,
          skillType: question.skillType,
          questionType: question.questionType,
          questionText: question.text,
          weight: question.weight,
          answer,
          awardedScore: isCorrect ? question.weight : 0,
          maxScore: question.weight,
          status: isCorrect ? 'correct' : 'wrong',
          explanation: formatExplanation(question),
          correctAnswer: formatCorrectAnswer(question),
        }
      } else {
        const evaluation = await evaluateOpenAnswer(question as OpenQuestion, String(answer ?? ''), settings)
        result = {
          questionId: question.id,
          topicId: question.topicId,
          skillType: question.skillType,
          questionType: question.questionType,
          questionText: question.text,
          weight: question.weight,
          answer,
          awardedScore: evaluation.awardedScore,
          maxScore: question.weight,
          status: semanticStatusFromScore(evaluation.semanticScore),
          explanation: `${evaluation.feedbackShort} ${evaluation.feedbackDetailed}`,
          correctAnswer: formatCorrectAnswer(question),
          conceptRelation: evaluation.conceptRelation,
          semanticScore: evaluation.semanticScore,
          correctnessScore: evaluation.correctnessScore,
          completenessScore: evaluation.completenessScore,
          detailCoverageScore: evaluation.detailCoverageScore,
          matchedRequiredKeywords: evaluation.matchedRequiredKeywords,
          matchedOptionalKeywords: evaluation.matchedOptionalKeywords,
          missingConcepts: evaluation.missingConcepts,
          missingCoreConcepts: evaluation.missingCoreConcepts,
          missingDetailConcepts: evaluation.missingDetailConcepts,
          criteriaResults: evaluation.criteriaResults,
          criticalMistakesFound: evaluation.criticalMistakesFound,
        }
      }

      const current = questionResultsByTopic.get(question.topicId) ?? []
      current.push(result)
      questionResultsByTopic.set(question.topicId, current)
    }
  }

  const topicScores: TopicScore[] = Array.from(questionResultsByTopic.entries()).map(([topicId, questionResults]) => {
    const topic = topicMap.get(topicId)
    const rawScore = questionResults.reduce((sum, item) => sum + item.awardedScore, 0)
    const maxScore = questionResults.reduce((sum, item) => sum + item.maxScore, 0)
    const score = clamp((rawScore / Math.max(0.01, maxScore)) * 100)

    return {
      topicId,
      topicLabel: topic?.label ?? topicId,
      macroArea: topic?.macroArea ?? 'general',
      chapter: topic?.chapter ?? 'general',
      score,
      rawScore,
      maxScore,
      level: getLevelFromScore(score),
      questionResults,
    }
  })

  const chapterScores = aggregateTopicScores(topicScores, (item) => `${item.macroArea}::${item.chapter}`, (item) => item.chapter)
  const macroAreaScores = aggregateTopicScores(topicScores, (item) => item.macroArea, (item) => item.macroArea)
  const finalScore = average(topicScores.map((item) => item.score))
  const orderedTopics = [...topicScores].sort((a, b) => b.score - a.score)

  return {
    id: uid('report'),
    sessionId: session.id,
    title: session.title,
    createdAt: new Date().toISOString(),
    selectedTopicIds: session.selectedTopicIds,
    finalScore,
    finalLevel: getLevelFromScore(finalScore),
    macroAreaScores,
    chapterScores,
    topicScores,
    strengths: orderedTopics.slice(0, 3).map((item) => item.topicLabel),
    improvementAreas: orderedTopics.slice(-3).map((item) => item.topicLabel),
    executiveSummary: `Assessment completato su ${session.selectedTopicIds.length} topic con score finale ${finalScore.toFixed(1)} e livello ${getLevelFromScore(finalScore)}.`,
    cvProfile: `Profilo con competenze piu' solide in ${orderedTopics.slice(0, 3).map((item) => item.topicLabel).join(', ')}. Da consolidare ${orderedTopics.slice(-3).map((item) => item.topicLabel).join(', ')}.`,
    certificateSummary: `Valutazione interna/autovalutazione completata il ${new Intl.DateTimeFormat('it-IT', { dateStyle: 'medium' }).format(new Date())}. Livello finale: ${getLevelFromScore(finalScore)}.`,
    nextStudySuggestions: orderedTopics.slice(-3).map((item) => `Ripassa ${item.topicLabel} nel capitolo ${item.chapter}.`),
  }
}

function aggregateTopicScores(
  topics: TopicScore[],
  keyFn: (item: TopicScore) => string,
  labelFn: (item: TopicScore) => string,
): AggregateScore[] {
  const grouped = new Map<string, TopicScore[]>()

  topics.forEach((item) => {
    const key = keyFn(item)
    const current = grouped.get(key) ?? []
    current.push(item)
    grouped.set(key, current)
  })

  return Array.from(grouped.entries()).map(([id, entries]) => {
    const score = average(entries.map((item) => item.score))
    return {
      id,
      label: labelFn(entries[0]),
      score,
      level: getLevelFromScore(score),
      topicCount: entries.length,
    }
  })
}
