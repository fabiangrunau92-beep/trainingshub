/** Dienste aus dem Handy-Kalender holen: beim Start, bei Rückkehr in die App, höchstens alle 2 h */
import { useEffect } from 'react'
import { useShifts } from '../store/shiftStore'
import { localDay, toShifts, type CalEvent } from '../utils/shifts'
import { FhNative, isNative, nativeVersion } from './native'

const BACK = 21
const AHEAD = 28
/** einmalig weiter zurück, für den Vergleich nach Dienstarten */
const HIST = 180
/** mehr Termine liefert die native Seite nicht, der Rest fehlt dann */
const CAP = 800
const EVERY = 2 * 3600000

/** Kalender lesen gibt es erst ab dieser APK (23.12.) */
export const CAL_NATIVE = 3
/** Antwortet Android schneller, kam kein Fenster: nach früherem Ablehnen fragt es nicht mehr */
const NO_DIALOG_MS = 700

/** ok · old = APK ohne Kalender · blocked = Android fragt nicht mehr · denied = abgelehnt · error */
export type SyncResult = 'ok' | 'skip' | 'old' | 'blocked' | 'denied' | 'error'

/** Zeitraum in Tagen (von, bis, heute = 0); volle Antworten halbieren, bis nichts mehr abgeschnitten ist */
async function readCal(from: number, to: number, got?: CalEvent[]): Promise<CalEvent[]> {
  const l = got ?? (await FhNative.calendarEvents({ back: -from, ahead: to, ask: false })).events
  if (l.length < CAP || to - from <= 1) return l
  const mid = Math.floor((from + to) / 2)
  const all = [...(await readCal(from, mid)), ...(await readCal(mid, to))]
  // ein Termin über die Grenze steht in beiden Hälften
  return [...new Map(all.map((e) => [`${e.begin}|${e.end}|${e.title}`, e])).values()]
}

/** `force` = Knopf in den Einstellungen: sofort lesen und immer nach der Freigabe fragen */
export async function syncShifts(force = false): Promise<SyncResult> {
  const st = useShifts.getState()
  if (!force && Date.now() - st.at < EVERY) return 'skip'
  if ((await nativeVersion()) < CAL_NATIVE) return 'old'
  const ask = force || !st.asked
  const t0 = Date.now()
  try {
    const r = await FhNative.calendarEvents({ back: BACK, ahead: AHEAD, ask })
    if (ask) st.set({ asked: true })
    st.set({ granted: r.granted })
    if (!r.granted) return ask && Date.now() - t0 < NO_DIALOG_MS ? 'blocked' : 'denied'
    const now = Date.now()
    const current = await readCal(-BACK, AHEAD, r.events)
    // lange nicht geöffnet: die Lücke seit dem letzten Abgleich mitlesen
    const gap = !!st.to && st.to < localDay(now - BACK * 86400000)
    if (!st.hist || gap) {
      st.merge(toShifts(await readCal(-HIST, -BACK)), localDay(now - HIST * 86400000), localDay(now - BACK * 86400000), now)
      st.set({ hist: true })
    }
    st.merge(toShifts(current), localDay(now - BACK * 86400000), localDay(now + AHEAD * 86400000), now)
    return 'ok'
  } catch (e) {
    console.warn('FH-SHIFTS', e)
    return 'error'
  }
}

/** Testdaten im Browser: ?shifts=demo (gestern Nachtdienst), ?shifts=night (heute Nacht), ?shifts=plan (ohne Nachtdienst, lange Serie) */
function demo(mode: string) {
  const night = mode === 'night'
  const d = new Date()
  const at = (off: number, h: number, m = 0) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + off, h, m).getTime()
  const ev: CalEvent[] = [
    { title: 'Nachtdienst', begin: at(-3, 20), end: at(-2, 6) },
    { title: 'Nachtdienst', begin: at(-1, 20), end: at(0, 6) },
    night ? { title: 'Nachtdienst', begin: at(0, 20), end: at(1, 6) } : { title: 'Spätdienst', begin: at(0, 13), end: at(0, 20) },
    { title: 'Frühdienst', begin: at(2, 8), end: at(2, 15, 30) },
    { title: 'Z Dienst', begin: at(3, 9), end: at(3, 17) },
  ]
  // zwei Monate Wechseldienst davor, damit der Vergleich nach Dienstarten etwas zeigt
  for (let i = -60; i < -4; i++) if (((i % 7) + 7) % 7 < 5) ev.push(i % 3 === 0 ? { title: 'Spätdienst', begin: at(i, 13), end: at(i, 20) } : i % 3 === -1 ? { title: 'Frühdienst', begin: at(i, 8), end: at(i, 15, 30) } : { title: 'Z Dienst', begin: at(i, 9), end: at(i, 17) })
  if (mode === 'plan') ev.splice(0, 5, ...[-2, 0, 1, 2, 3, 4, 5].map((i) => (i % 2 ? { title: 'Spätdienst', begin: at(i, 13), end: at(i, 20) } : { title: 'Frühdienst', begin: at(i, 8), end: at(i, 15, 30) })))
  const now = Date.now()
  useShifts.getState().set({ granted: true, asked: true })
  useShifts.getState().merge(toShifts(ev), localDay(now - 61 * 86400000), localDay(now + AHEAD * 86400000), now)
}

export function useShiftSync() {
  useEffect(() => {
    const mode = typeof location !== 'undefined' ? /[?&]shifts=(demo|night|plan)/.exec(location.search)?.[1] : null
    if (mode) return demo(mode)
    if (!isNative()) return
    void syncShifts()
    let off: (() => void) | null = null
    let dead = false
    void import('@capacitor/app').then(({ App }) =>
      App.addListener('resume', () => void syncShifts()).then((h) => (dead ? void h.remove() : (off = () => void h.remove()))),
    )
    return () => {
      dead = true
      off?.()
    }
  }, [])
}
