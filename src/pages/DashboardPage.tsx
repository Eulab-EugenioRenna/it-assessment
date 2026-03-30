import { Link } from 'react-router-dom'
import { StatusPill } from '../components/StatusPill'
import { useAppContext } from '../context/useAppContext'
import { formatDate } from '../lib/utils'

export function DashboardPage() {
  const { dashboard, sessions, reports } = useAppContext()

  return (
    <section className="page-grid">
      <div className="section-header">
        <div>
          <p className="eyebrow">Dashboard utente</p>
          <h2>Progressi locali</h2>
        </div>
        <p className="muted">Monitoraggio di sessioni, report ed aree da consolidare.</p>
      </div>

      <div className="stats-grid">
        <article className="card"><span className="metric">{dashboard.averageScore.toFixed(1)}</span><p>Score medio</p></article>
        <article className="card"><span className="metric">{dashboard.completedSessions}</span><p>Quiz completati</p></article>
        <article className="card"><span className="metric">{dashboard.inProgressSessions}</span><p>Quiz in corso</p></article>
        <article className="card"><span className="metric">{dashboard.completedReports}</span><p>Report disponibili</p></article>
      </div>

      <div className="card split-card">
        <div>
          <p className="section-title">Area piu' forte</p>
          <h3>{dashboard.strongestArea ?? '-'}</h3>
        </div>
        <div>
          <p className="section-title">Area da migliorare</p>
          <h3>{dashboard.weakestArea ?? '-'}</h3>
        </div>
      </div>

      <div className="card">
        <div className="section-header compact">
          <h3>Sessioni recenti</h3>
          <Link className="button secondary" to="/chapters">Nuovo quiz</Link>
        </div>
        <table className="table">
          <thead>
            <tr><th>Sessione</th><th>Stato</th><th>Topic</th><th>Aggiornata</th><th></th></tr>
          </thead>
          <tbody>
            {sessions.slice(0, 8).map((session) => (
              <tr key={session.id}>
                <td>{session.title}</td>
                <td>
                  <StatusPill tone={session.status === 'completed' ? 'good' : session.status === 'in_progress' ? 'warn' : 'neutral'}>
                    {session.status}
                  </StatusPill>
                </td>
                <td>{session.selectedTopicIds.length}</td>
                <td>{formatDate(session.updatedAt)}</td>
                <td><Link to={`/quiz/${session.id}`}>Apri</Link></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="card">
        <h3>Report recenti</h3>
        <table className="table">
          <thead>
            <tr><th>Titolo</th><th>Score</th><th>Livello</th><th>Creato il</th><th></th></tr>
          </thead>
          <tbody>
            {reports.slice(0, 8).map((report) => (
              <tr key={report.id}>
                <td>{report.title}</td>
                <td>{report.finalScore.toFixed(1)}</td>
                <td>{report.finalLevel}</td>
                <td>{formatDate(report.createdAt)}</td>
                <td><Link to={`/results/${report.id}`}>Vedi</Link></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  )
}
