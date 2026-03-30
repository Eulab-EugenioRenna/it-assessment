import { useContext } from 'react'
import { AppContext, type AppContextValue } from './app-context-store'

export function useAppContext(): AppContextValue {
  const context = useContext(AppContext)
  if (!context) {
    throw new Error('useAppContext must be used inside AppProvider')
  }
  return context
}
