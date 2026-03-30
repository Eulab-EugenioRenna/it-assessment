import { Link } from 'react-router-dom'
import { useAppContext } from '../context/useAppContext'
import { APP_COPY } from '../lib/constants'
import { formatDate } from '../lib/utils'

export function HomePage() {
  const { dashboard, sessions, reports, loading } = useAppContext()
  const lastSession = sessions[0]
  const lastReport = reports[0]

  if (loading) {
    return <p>Bootstrap della tassonomia in corso...</p>
  }

  return (
    <section className="page-grid">
      <div className="hero-card">
        <p className="eyebrow">Home</p>
        <h2>{APP_COPY.name}</h2>
        <p>{APP_COPY.subtitle}</p>
        <div className="hero-actions">
          <Link className="button primary" to="/chapters">
            Inizia dai capitoli
          </Link>
          <Link className="button secondary" to="/dashboard">
            Apri dashboard
          </Link>
        </div>
      </div>

      <div className="stats-grid">
        <article className="card">
          <span className="metric">{dashboard.totalTopics}</span>
          <p>Topic disponibili</p>
        </article>
        <article className="card">
          <span className="metric">{dashboard.totalChapters}</span>
          <p>Capitoli navigabili</p>
        </article>
        <article className="card">
          <span className="metric">{dashboard.inProgressSessions}</span>
          <p>Quiz in corso</p>
        </article>
        <article className="card">
          <span className="metric">{dashboard.completedReports}</span>
          <p>Report salvati</p>
        </article>
      </div>

      <div className="card split-card">
        <div>
          <p className="section-title">Continua</p>
          {lastSession ? (
            <>
              <h3>{lastSession.title}</h3>
              <p className="muted">Aggiornato il {formatDate(lastSession.updatedAt)}</p>
              <Link className="button primary" to={`/quiz/${lastSession.id}`}>
                Apri sessione
              </Link>
            </>
          ) : (
            <p className="muted">Nessuna sessione ancora creata.</p>
          )}
        </div>
        <div>
          <p className="section-title">Ultimo esito</p>
          {lastReport ? (
            <>
              <h3>{lastReport.finalScore.toFixed(1)} / 100</h3>
              <p className="muted">{lastReport.finalLevel}</p>
              <Link className="button secondary" to={`/results/${lastReport.id}`}>
                Vedi report
              </Link>
            </>
          ) : (
            <p className="muted">Completa un quiz per vedere il primo report.</p>
          )}
        </div>
      </div>
    </section>
  )
}
