import { useEffect, useMemo, useState } from 'react'
import type { PropsWithChildren } from 'react'
import type { DashboardStats, FinalReport, OllamaSettings, QuizSession, Topic } from '../types'
import { buildChapterGroups, parseBuiltInTaxonomy } from '../lib/taxonomy'
import {
  getTaxonomy,
  isTaxonomyBootstrapped,
  listReports,
  listSessions,
  loadOllamaSettings,
  markTaxonomyBootstrapped,
  saveTaxonomy,
  saveOllamaSettings,
} from '../lib/storage'
import { average } from '../lib/utils'
import { AppContext } from './app-context-store'

export function AppProvider({ children }: PropsWithChildren) {
  const [loading, setLoading] = useState(true)
  const [topics, setTopics] = useState<Topic[]>([])
  const [sessions, setSessions] = useState<QuizSession[]>([])
  const [reports, setReports] = useState<FinalReport[]>([])
  const [settings, setSettings] = useState<OllamaSettings>(loadOllamaSettings())

  async function refreshAll() {
    setLoading(true)
    try {
      const taxonomy = await getTaxonomy()
      const ensuredTaxonomy = taxonomy ?? parseBuiltInTaxonomy()

      if (!taxonomy || !isTaxonomyBootstrapped()) {
        await saveTaxonomy(ensuredTaxonomy)
        markTaxonomyBootstrapped()
      }

      setTopics(ensuredTaxonomy)
      setSessions(await listSessions())
      setReports(await listReports())
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    void refreshAll()
  }, [])

  const dashboard = useMemo<DashboardStats>(() => {
    const chapterCount = buildChapterGroups(topics).length
    const averageScore = average(reports.map((item) => item.finalScore))
    const macroRanking = reports.flatMap((report) => report.macroAreaScores)
    const strongestArea = [...macroRanking].sort((a, b) => b.score - a.score)[0]?.label
    const weakestArea = [...macroRanking].sort((a, b) => a.score - b.score)[0]?.label

    return {
      totalTopics: topics.length,
      totalChapters: chapterCount,
      completedSessions: sessions.filter((item) => item.status === 'completed').length,
      inProgressSessions: sessions.filter((item) => item.status === 'in_progress').length,
      completedReports: reports.length,
      averageScore,
      strongestArea,
      weakestArea,
    }
  }, [topics, sessions, reports])

  function updateSettings(nextSettings: OllamaSettings) {
    setSettings(nextSettings)
    saveOllamaSettings(nextSettings)
  }

  return (
    <AppContext.Provider value={{ loading, topics, sessions, reports, settings, dashboard, refreshAll, updateSettings }}>
      {children}
    </AppContext.Provider>
  )
}
