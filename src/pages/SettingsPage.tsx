import { useEffect, useState } from 'react'
import { useAppContext } from '../context/useAppContext'
import { checkOllamaConnection, listOllamaModels } from '../lib/ollama'
import type { OllamaConnectionStatus } from '../types'

export function SettingsPage() {
  const { settings, updateSettings } = useAppContext()
  const [draft, setDraft] = useState(settings)
  const [models, setModels] = useState<string[]>([])
  const [status, setStatus] = useState<OllamaConnectionStatus | null>(null)
  const [loading, setLoading] = useState(false)

  useEffect(() => {
    setDraft(settings)
  }, [settings])

  function handleSave() {
    updateSettings(draft)
    setStatus({
      ok: true,
      message: 'Settings Ollama salvati in locale.',
      checkedAt: new Date().toISOString(),
    })
  }

  async function handleCheck() {
    setLoading(true)
    const result = await checkOllamaConnection(draft)
    setStatus(result)
    setLoading(false)
  }

  async function handleLoadModels() {
    setLoading(true)
    try {
      const availableModels = await listOllamaModels(draft)
      setModels(availableModels)
      setStatus({ ok: true, message: `${availableModels.length} modelli caricati.`, checkedAt: new Date().toISOString() })
    } catch (error) {
      setStatus({ ok: false, message: error instanceof Error ? error.message : 'Errore caricando i modelli.' })
    } finally {
      setLoading(false)
    }
  }

  return (
    <section className="page-grid">
      <div className="section-header">
        <div>
          <p className="eyebrow">Settings</p>
          <h2>Configurazione Ollama</h2>
        </div>
      </div>

      <div className="card form-grid">
        <label>
          Base URL
          <input value={draft.baseUrl} onChange={(event) => setDraft({ ...draft, baseUrl: event.target.value })} />
        </label>
        <label>
          Modello
          <input value={draft.model} onChange={(event) => setDraft({ ...draft, model: event.target.value })} list="ollama-models" />
        </label>
        <label>
          Temperature
          <input type="number" step="0.1" value={draft.temperature} onChange={(event) => setDraft({ ...draft, temperature: Number(event.target.value) })} />
        </label>
        <label>
          Lingua
          <input value={draft.language} onChange={(event) => setDraft({ ...draft, language: event.target.value })} />
        </label>
        <label>
          Web tools per Ollama
          <select
            value={draft.webGroundingEnabled ? 'on' : 'off'}
            onChange={(event) =>
              setDraft({ ...draft, webGroundingEnabled: event.target.value === 'on' })
            }
          >
            <option value="on">Attivi</option>
            <option value="off">Disattivi</option>
          </select>
        </label>
        <div className="hero-actions">
          <button className="button primary" onClick={handleSave}>Salva settings</button>
          <button className="button secondary" onClick={() => void handleCheck()} disabled={loading}>Check connection</button>
          <button className="button secondary" onClick={() => void handleLoadModels()} disabled={loading}>Lista model</button>
        </div>
        {status ? <p className={status.ok ? 'status-ok' : 'status-bad'}>{status.message}</p> : null}
        <p className="muted">
          Con i web tools attivi, l&apos;app recupera brevi riferimenti pubblici dal web e li passa a Ollama come contesto fattuale per generazione e valutazione.
        </p>
        <datalist id="ollama-models">
          {models.map((model) => <option key={model} value={model} />)}
        </datalist>
      </div>

      <div className="card">
        <h3>Modelli disponibili</h3>
        {models.length > 0 ? (
          <div className="topic-preview">{models.map((model) => <span key={model}>{model}</span>)}</div>
        ) : (
          <p className="muted">Nessun modello caricato. Usa il pulsante lista model.</p>
        )}
      </div>
    </section>
  )
}
