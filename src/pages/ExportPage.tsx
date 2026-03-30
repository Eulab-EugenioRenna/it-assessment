import { useEffect, useState } from 'react'
import { useParams } from 'react-router-dom'
import { exportJson, exportReportHtml } from '../lib/export'
import { getReport, getSession } from '../lib/storage'
import type { FinalReport, QuizSession } from '../types'

export function ExportPage() {
  const { reportId } = useParams()
  const [report, setReport] = useState<FinalReport | null>(null)
  const [session, setSession] = useState<QuizSession | null>(null)

  useEffect(() => {
    async function load() {
      if (!reportId) return
      const loadedReport = await getReport(reportId)
      setReport(loadedReport)
      if (loadedReport) {
        setSession(await getSession(loadedReport.sessionId))
      }
    }
    void load()
  }, [reportId])

  if (!report || !session) {
    return <p>Export non disponibile.</p>
  }

  return (
    <section className="page-grid">
      <div className="section-header">
        <div>
          <p className="eyebrow">Export</p>
          <h2>{report.title}</h2>
        </div>
        <p className="muted">Esporta quiz e report in locale.</p>
      </div>

      <div className="card action-stack">
        <button className="button primary" onClick={() => exportJson(`${report.id}.json`, report)}>
          Esporta report JSON
        </button>
        <button className="button secondary" onClick={() => exportJson(`${session.id}.json`, session)}>
          Esporta sessione JSON
        </button>
        <button className="button secondary" onClick={() => exportReportHtml(session, report)}>
          Esporta HTML stampabile
        </button>
      </div>
    </section>
  )
}
