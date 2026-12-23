/** Dienste aus dem Handy-Kalender holen: beim Start, bei Rückkehr in die App, höchstens alle 2 h */
import { useEffect } from 'react'
import { useShifts } from '../store/shiftStore'
import { localDay, toShifts, type CalEvent } from '../utils/shifts'
import { FhNative, isNative, nativeVersion } from './native'

const BACK = 21
const AHEAD = 28
const EVERY = 2 * 3600000

export async function syncShifts(force = false): Promise<void> {
  const st = useShifts.getState()
  if (!force && Date.now() - st.at < EVERY) return
  if ((await nativeVersion()) < 3) return
  const ask = !st.asked
  try {
    const r = await FhNative.calendarEvents({ back: BACK, ahead: AHEAD, ask })
    if (ask) st.set({ asked: true })
    st.set({ granted: r.granted })
    if (!r.granted) return
    const now = Date.now()
    st.merge(toShifts(r.events), localDay(now - BACK * 86400000), localDay(now + AHEAD * 86400000), now)
  } catch (e) {
    console.warn('FH-SHIFTS', e)
  }
}

/** Testdaten im Browser: ?shifts=demo (Nachtdienst heute, Frühdienst übermorgen) */
function demo(night = false) {
  const d = new Date()
  const at = (off: number, h: number, m = 0) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + off, h, m).getTime()
  const ev: CalEvent[] = [
    { title: 'Nachtdienst', begin: at(-3, 20), end: at(-2, 6) },
    { title: 'Nachtdienst', begin: at(-1, 20), end: at(0, 6) },
    night ? { title: 'Nachtdienst', begin: at(0, 20), end: at(1, 6) } : { title: 'Spätdienst', begin: at(0, 13), end: at(0, 20) },
    { title: 'Frühdienst', begin: at(2, 8), end: at(2, 15, 30) },
    { title: 'Z Dienst', begin: at(3, 9), end: at(3, 17) },
  ]
  const now = Date.now()
  useShifts.getState().set({ granted: true, asked: true })
  useShifts.getState().merge(toShifts(ev), localDay(now - BACK * 86400000), localDay(now + AHEAD * 86400000), now)
}

export function useShiftSync() {
  useEffect(() => {
    if (typeof location !== 'undefined' && /[?&]shifts=(demo|night)/.test(location.search)) return demo(/shifts=night/.test(location.search))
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
