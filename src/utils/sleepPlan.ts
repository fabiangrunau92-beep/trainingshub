/**
 * Schlafplan: Zubettgehzeit = Weckzeit − Schlafbedarf − Einschlafzeit (15 min).
 * Ausschlafen an freien Tagen: Schuld abbauen, aber max. +2 h über der üblichen Weckzeit,
 * damit der Rhythmus nicht kippt („sozialer Jetlag“, Wittmann 2006).
 */
export const LATENCY_MIN = 15
const MAX_SLEEP_IN_MIN = 120

export const toMin = (t: string) => {
  const [h, m] = t.split(':').map(Number)
  return h * 60 + (m || 0)
}
export const toClock = (min: number) => {
  const x = ((Math.round(min) % 1440) + 1440) % 1440
  return `${String(Math.floor(x / 60)).padStart(2, '0')}:${String(x % 60).padStart(2, '0')}`
}

/** übliche Weckzeit (Median der Arbeitstage), Fallback 06:00 */
export function usualWake(wake: string[]): number {
  const l = wake.filter(Boolean).map(toMin).sort((a, b) => a - b)
  return l.length ? l[Math.floor(l.length / 2)] : 360
}

export interface Bedtime {
  wakeMin: number
  free: boolean
  bedMin: number
  needMin: number
}

/** Zubettgehzeit für die Nacht vor `wakeDay` (0 = So … 6 = Sa) */
export function bedtime(wake: string[], wakeDay: number, needH: number, debtH: number): Bedtime {
  const base = usualWake(wake)
  const free = !wake[wakeDay]
  const sleepIn = free ? Math.min(MAX_SLEEP_IN_MIN, Math.max(60, Math.round(debtH * 60))) : 0
  const wakeMin = free ? base + sleepIn : toMin(wake[wakeDay])
  const needMin = Math.round(needH * 60)
  return { wakeMin, free, bedMin: wakeMin - needMin - LATENCY_MIN, needMin }
}

/** Schlaf (min) bei Zubettgehen um `bed` (min seit 0 Uhr) */
export const sleepIfBed = (b: Bedtime, bed: number) => ((((b.wakeMin - bed) % 1440) + 1440) % 1440) - LATENCY_MIN
/** Saldo (h; negativ = neue Schuld) bei Zubettgehen um `bed` */
export const deltaIfBed = (b: Bedtime, bed: number) => (sleepIfBed(b, bed) - b.needMin) / 60
