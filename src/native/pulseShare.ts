/**
 * Puls je Stunde zwischen zwei Handys über das eigene Intervals-Konto (Fabian 31.12.):
 * Das Handy mit Zepp und Health Connect sendet (Schalter in den Einstellungen), jedes andere liest ihn mit dem
 * normalen Abruf der Tageswerte. Nach dem Senden wird zurückgelesen: Nur was Intervals wirklich hat, gilt als gesendet.
 */
import { useEffect } from 'react'
import { ensurePulseField, IntervalsError, putPulse, readPulse } from '../api/intervals'
import { useIntervals } from '../api/queries'
import { useHealth } from '../store/healthStore'
import { useSettings } from '../store/settingsStore'
import { localDay } from '../utils/shifts'
import { pulseToSend } from '../utils/pulseCode'
import { FhNative, isNative, nativeVersion } from './native'

/** so weit zurück wird gesendet */
const DAYS = 30
/** ab dieser App-Datei kann das Handy auch bei geschlossener App senden */
const PULSE_NATIVE = 4

const why = (e: unknown) =>
  e instanceof IntervalsError
    ? { nokey: 'Es fehlt der API-Schlüssel von Intervals.', badkey: 'Intervals lehnt den API-Schlüssel ab.', rate: 'Zu viele Anfragen, die App versucht es später noch einmal.', net: 'Keine Verbindung, die App versucht es später noch einmal.', http: `Intervals hat den Puls nicht angenommen (${e.message}).` }[e.code]
    : 'Senden fehlgeschlagen.'

/** Kürzel des Kontos für Versandmarken und Hintergrund-Abruf (gleich in FhWorker.acct); der Schlüssel selbst steht nicht darin */
export const acctOf = (apiKey: string, athleteId: string) => {
  let h = 0
  for (const c of `${athleteId || '0'}|${apiKey}`) h = (h * 31 + c.charCodeAt(0)) | 0
  return (h >>> 0).toString(36)
}

let busy: Promise<void> | null = null
/** geänderte Tage senden; ohne Schalter passiert nichts */
export function sendPulse(): Promise<void> {
  return (busy ??= run().finally(() => (busy = null)))
}

async function run() {
  const h = useHealth.getState()
  const { apiKey, athleteId } = useSettings.getState()
  if (!h.pulseOut) return
  const from = localDay(Date.now() - DAYS * 864e5)
  const acct = acctOf(apiKey, athleteId)
  // ohne Kürzel stammen die Marken aus der Zeit davor und gehören zum bisherigen Konto
  const mine = !h.pulseFor || h.pulseFor === acct
  /** Schalter noch an und dasselbe Konto? */
  const still = () => {
    const s = useSettings.getState()
    return useHealth.getState().pulseOut && acctOf(s.apiKey, s.athleteId) === acct
  }
  const kept = Object.fromEntries(Object.entries(mine ? h.pulseSent : {}).filter(([d]) => d >= from))
  const todo = pulseToSend(h.hours, kept, from)
  const days = Object.keys(todo).sort()
  if (!days.length) return
  try {
    if (!Object.keys(kept).length) await ensurePulseField(apiKey, athleteId)
    if (!still()) return
    await putPulse(apiKey, athleteId, todo)
    const got = await readPulse(apiKey, athleteId, days[0], days[days.length - 1])
    if (days.some((d) => got[d] !== todo[d])) throw new IntervalsError('http', 'Werte fehlen nach dem Speichern')
    if (still()) useHealth.getState().setPulseSent({ ...kept, ...todo }, Date.now(), null, acct)
  } catch (e) {
    if (!still()) return
    // bei Ablehnung beim nächsten Mal auch das Feld neu prüfen
    const lost = e instanceof IntervalsError && e.code === 'http'
    useHealth.getState().setPulseSent(lost ? {} : kept, useHealth.getState().pulseAt, why(e), acct)
  }
}

/** Senden bei geschlossener App einrichten; ohne neue App-Datei bleibt es beim Senden beim Öffnen */
type WorkerState = 'on' | 'off' | 'old' | 'denied'
let queue: Promise<unknown> = Promise.resolve()
/** Der Reihe nach: Ein älteres Einschalten, das noch wartet, darf ein Ausschalten danach nicht überholen */
export function setPulseWorker(want: boolean, ask = false): Promise<WorkerState> {
  // erst beim Ausführen zählt, ob der Schalter noch an ist
  const r = queue.then(() => applyWorker(want && useHealth.getState().pulseOut, ask))
  queue = r.catch(() => {})
  return r
}

async function applyWorker(on: boolean, ask: boolean): Promise<WorkerState> {
  if (!isNative() || (await nativeVersion()) < PULSE_NATIVE) return 'old'
  const { apiKey, athleteId } = useSettings.getState()
  try {
    const r = await FhNative.pulseWorker({ on: on && !!apiKey, ask, cfg: JSON.stringify({ auth: btoa('API_KEY:' + apiKey), athlete: athleteId || '0' }) })
    return !on ? 'off' : r.granted ? 'on' : 'denied'
  } catch {
    return 'denied'
  }
}

/** Puls vom anderen Handy aus den Tageswerten übernehmen; auf dem sendenden Handy den Hintergrund-Lauf aktuell halten */
export function usePulseShare() {
  const { data } = useIntervals()
  const out = useHealth((s) => s.pulseOut)
  const apiKey = useSettings((s) => s.apiKey)
  const athleteId = useSettings((s) => s.athleteId)
  const wellness = data?.wellness
  useEffect(() => {
    if (out || !wellness) return
    const l = wellness.slice(-60).flatMap((w) => (w.pulse ? [[w.date, w.pulse] as const] : []))
    if (l.length) useHealth.getState().setPulseIn(Object.fromEntries(l))
  }, [out, wellness])
  useEffect(() => {
    if (out) void setPulseWorker(true)
  }, [out, apiKey, athleteId])
}
