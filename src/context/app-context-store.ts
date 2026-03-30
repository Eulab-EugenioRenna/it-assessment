import { createContext } from 'react'
import type { DashboardStats, FinalReport, OllamaSettings, QuizSession, Topic } from '../types'

export interface AppContextValue {
  loading: boolean
  topics: Topic[]
  sessions: QuizSession[]
  reports: FinalReport[]
  settings: OllamaSettings
  dashboard: DashboardStats
  refreshAll: () => Promise<void>
  updateSettings: (settings: OllamaSettings) => void
}

export const AppContext = createContext<AppContextValue | null>(null)
