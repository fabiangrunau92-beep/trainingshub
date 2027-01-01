/**
 * Ältere Werte aus Health Connect einmal nachholen, so weit sie dort zurückreichen. Je Schritt 30 Tage, mit Pausen, damit
 * weder die App stockt noch Health Connect wegen zu vieler Abfragen sperrt. Unterbrochen geht es beim nächsten Mal weiter.
 */
import { putDays } from '../lib/archive'
import { useHealth } from '../store/healthStore'
import { addDaysIso } from '../utils/biometricsEngine'
import { localDay } from '../utils/shifts'
import { ALL_TYPES, firstSamples, readDaily, readHours, readSleeps } from './health'
import { isNative } from './native'

const STEP = 30
/** der tägliche Abgleich liest 30 Tage; zwei Tage Überlappung, damit keine Nacht an der Grenze fehlt */
const FROM = 28
const PAUSE_MS = 20000
const midnight = (iso: string) => new Date(`${iso}T00:00:00`)

/** Zeitraum des nächsten Schritts und die Typen, von denen es dort schon Werte geben kann; null = fertig */
export function nextStep(to: string, first: Record<string, number>): { from: string; types: Set<string> } | null {
  const end = midnight(to).getTime()
  const types = new Set(Object.keys(first).filter((t) => first[t] < end))
  return types.size ? { from: addDaysIso(to, -STEP), types } : null
}

let running = false
export async function importHistory(wait = (ms: number) => new Promise<void>((ok) => setTimeout(ok, ms))): Promise<void> {
  if (running || !isNative() || !useHealth.getState().enabled) return
  running = true
  const { setHist } = useHealth.getState()
  try {
    const { Health } = await import('@capgo/capacitor-health')
    const a = await Health.checkAuthorization({ read: [...ALL_TYPES], requestHistoryAccess: true })
    const access = a.historyAccessAuthorized ? 'ok' : a.historyAccessAvailable ? 'denied' : 'none'
    if (useHealth.getState().hist?.access !== access) setHist({ access })
    // ohne diese Freigabe wären ältere Zeiträume leer und gälten fälschlich als erledigt
    if (access !== 'ok') return
    const key = [...a.readAuthorized].sort().join()
    const h = useHealth.getState().hist
    if (h?.key === key && h.done) return
    if (h?.key !== key) setHist({ key, first: await firstSamples(a.readAuthorized), to: addDaysIso(localDay(Date.now()), -FROM), done: false })
    for (;;) {
      const { to, first } = useHealth.getState().hist!
      const s = nextStep(to, first)
      if (!s) return setHist({ done: true, error: null })
      if (document.visibilityState !== 'visible') return
      const end = midnight(to)
      const o = { end, only: s.types, strict: true }
      const daily = await readDaily(STEP, o)
      const { hours } = await readHours(STEP, { end, only: s.types })
      // einen Tag früher beginnen: Die Nacht auf den ersten Tag fängt am Abend davor an
      const sleeps = s.types.has('sleep') ? (await readSleeps(STEP + 1, end)).filter((x) => x.date >= s.from && x.date < to) : []
      // Stundenwerte hält die App nur 60 Tage im Arbeitsspeicher, ältere gehen direkt in den dauerhaften Speicher
      await putDays([...new Set([...Object.keys(daily), ...Object.keys(hours), ...sleeps.map((x) => x.date)])].map((d) => {
        const sleep = sleeps.find((x) => x.date === d)
        return { d, ...(daily[d] ? { daily: daily[d] } : {}), ...(hours[d] ? { hours: hours[d] } : {}), ...(sleep ? { sleep } : {}) }
      }))
      const st = useHealth.getState()
      if (Object.keys(daily).length) st.setDaily(daily, '')
      if (sleeps.length) st.setSleeps(sleeps, '')
      setHist({ to: s.from, error: null })
      await wait(PAUSE_MS)
    }
  } catch (e) {
    setHist({ error: String((e as Error)?.message ?? e).slice(0, 120) })
  } finally {
    running = false
  }
}
