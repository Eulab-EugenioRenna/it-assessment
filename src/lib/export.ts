import type { FinalReport, QuizSession } from '../types'

function downloadBlob(filename: string, content: BlobPart, type: string): void {
  const blob = new Blob([content], { type })
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = filename
  anchor.click()
  URL.revokeObjectURL(url)
}

export function exportJson(filename: string, data: unknown): void {
  downloadBlob(filename, JSON.stringify(data, null, 2), 'application/json')
}

export function exportReportHtml(session: QuizSession, report: FinalReport): void {
  const html = `<!doctype html>
<html lang="it">
<head>
  <meta charset="utf-8" />
  <title>${report.title}</title>
  <style>
    body { font-family: Georgia, serif; margin: 40px; color: #1d2a33; }
    h1, h2, h3 { color: #102531; }
    .muted { color: #53636f; }
    .card { border: 1px solid #d7dee4; border-radius: 12px; padding: 16px; margin: 12px 0; }
    table { width: 100%; border-collapse: collapse; }
    th, td { text-align: left; padding: 8px; border-bottom: 1px solid #e4eaee; }
  </style>
</head>
<body>
  <h1>${report.title}</h1>
  <p class="muted">Assessment interno/autovalutazione. Sessione ${session.id}.</p>
  <div class="card">
    <h2>Executive Summary</h2>
    <p>${report.executiveSummary}</p>
    <p><strong>Score finale:</strong> ${report.finalScore.toFixed(1)} - ${report.finalLevel}</p>
  </div>
  <div class="card">
    <h2>Macro Aree</h2>
    <table>
      <thead><tr><th>Macro area</th><th>Score</th><th>Livello</th><th>Topic</th></tr></thead>
      <tbody>
        ${report.macroAreaScores.map((item) => `<tr><td>${item.label}</td><td>${item.score.toFixed(1)}</td><td>${item.level}</td><td>${item.topicCount}</td></tr>`).join('')}
      </tbody>
    </table>
  </div>
  <div class="card">
    <h2>Punti di forza</h2>
    <p>${report.strengths.join(', ') || '-'}</p>
    <h2>Aree da migliorare</h2>
    <p>${report.improvementAreas.join(', ') || '-'}</p>
  </div>
</body>
</html>`

  downloadBlob(`${report.title}.html`, html, 'text/html')
}
