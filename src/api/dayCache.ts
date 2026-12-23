/**
 * Schneller, gecachter Tagesrechner: Alle Tageswerte schauen höchstens ~40 Tage zurück.
 * Statt jedes Mal die ganze Historie (seit 2010) zu durchsuchen, wird ein 60-Tage-Fenster
 * per Binärsuche ausgeschnitten und das Ergebnis je Datensatz + Tag gemerkt.
 */
import { addDaysIso, computeDay, recoveryWeightsVersion, type Activity, type DayMetrics, type WellnessDay } from '../utils/biometricsEngine'

interface Index {
  w: WellnessDay[]
  wd: string[]
  a: Activity[]
  ad: string[]
  memo: Map<string, DayMetrics>
}
const cache = new WeakMap<object, Index>()
const LOOKBACK = 60

function lower(arr: string[], x: string): number {
  let lo = 0
  let hi = arr.length
  while (lo < hi) {
    const m = (lo + hi) >> 1
    if (arr[m] < x) lo = m + 1
    else hi = m
  }
  return lo
}

function index(data: { wellness: WellnessDay[]; activities: Activity[] }): Index {
  let ix = cache.get(data)
  if (!ix) {
    const w = [...data.wellness].sort((x, y) => (x.date < y.date ? -1 : x.date > y.date ? 1 : 0))
    const a = [...data.activities].sort((x, y) => (x.date < y.date ? -1 : x.date > y.date ? 1 : 0))
    ix = { w, wd: w.map((x) => x.date), a, ad: a.map((x) => x.date), memo: new Map() }
    cache.set(data, ix)
  }
  return ix
}

export function dayOf(data: { wellness: WellnessDay[]; activities: Activity[] }, date: string): DayMetrics {
  const ix = index(data)
  const key = `${date}|${recoveryWeightsVersion()}`
  let m = ix.memo.get(key)
  if (!m) {
    const from = addDaysIso(date, -LOOKBACK)
    const to = addDaysIso(date, 1)
    const w = ix.w.slice(lower(ix.wd, from), lower(ix.wd, to))
    const a = ix.a.slice(lower(ix.ad, from), lower(ix.ad, to))
    m = computeDay(w, a, date)
    ix.memo.set(key, m)
  }
  return m
}

/** Vorberechnung im Leerlauf, damit Reiterwechsel sofort gehen */
export function prewarm(data: { wellness: WellnessDay[]; activities: Activity[] }, end: string, days = 400) {
  let i = 0
  const step = (dl?: { timeRemaining: () => number }) => {
    const until = performance.now() + 12
    while (i < days && (dl ? dl.timeRemaining() > 2 : performance.now() < until)) dayOf(data, addDaysIso(end, -i++))
    if (i < days) schedule()
  }
  const ric = (window as unknown as { requestIdleCallback?: (cb: (d: { timeRemaining: () => number }) => void) => void }).requestIdleCallback
  const schedule = () => (ric ? ric(step) : setTimeout(step, 16))
  schedule()
}
