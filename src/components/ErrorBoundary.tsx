import { Component, type ReactNode } from 'react'

/** Fängt Fehler beim Zeichnen ab: statt schwarzem Bildschirm eine Meldung mit „Neu laden“ */
export class ErrorBoundary extends Component<{ children: ReactNode }, { err: Error | null }> {
  state = { err: null as Error | null }
  static getDerivedStateFromError(err: Error) {
    return { err }
  }
  componentDidCatch(err: Error, info: { componentStack?: string | null }) {
    console.error('FH-CRASH', err?.message, err?.stack, info?.componentStack)
  }
  render() {
    const e = this.state.err
    if (!e) return this.props.children
    return (
      <div className="grid min-h-dvh place-items-center bg-bg p-6 text-text">
        <div className="max-w-sm space-y-3 text-center">
          <p className="text-lg font-semibold">Da ist etwas schiefgelaufen.</p>
          <p className="text-sm text-label">Deine Daten sind sicher. Tippe auf „Neu laden“. Hilft das nicht, leere den Zwischenspeicher, die App holt dann alles neu von Intervals.</p>
          <pre className="max-h-32 overflow-auto rounded-md bg-white/5 p-2 text-left text-[12px] whitespace-pre-wrap text-label">{String(e.message).slice(0, 400)}</pre>
          <div className="flex justify-center gap-2">
            <button type="button" className="min-h-11 rounded-md bg-text px-4 text-sm font-semibold text-bg" onClick={() => location.reload()}>
              Neu laden
            </button>
            <button
              type="button"
              className="min-h-11 rounded-md border border-line px-4 text-sm"
              onClick={() => {
                try {
                  localStorage.removeItem('fh-query-cache')
                } catch {
                  /* egal */
                }
                location.reload()
              }}
            >
              Zwischenspeicher leeren
            </button>
          </div>
        </div>
      </div>
    )
  }
}
