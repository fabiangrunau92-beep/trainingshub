/**
 * Schlafplan: Zubettgehzeit = Weckzeit − Schlafbedarf − Einschlafzeit (15 min).
 * Schlafschuld: abends früher ins Bett (höchstens 60 min extra pro Nacht, Schuld über ~3 Nächte verteilt).
 * Ausschlafen an freien Tagen: höchstens +60 min über der üblichen Aufstehzeit,
 * damit der Rhythmus nicht kippt („sozialer Jetlag“, Wittmann 2006; Roenneberg 2012).
 */
export const LATENCY_MIN = 15
const MAX_SLEEP_IN_MIN = 60
const MAX_PAYBACK_MIN = 60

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

/** Weckzeit an einem Datum: die eigene des Wochentags, sonst die übliche */
export function wakeAt(wake: string[], day: string): number {
  const w = wake[new Date(day + 'T12:00:00Z').getUTCDay()]
  return w ? toMin(w) : usualWake(wake)
}

/**
 * Nächste Bettzeit als Zeitpunkt. `bedMin` zählt ab 0 Uhr des Aufstehtags und ist oft negativ (−135 = 21:45 am Vorabend).
 * Nach Kalender gerechnet, damit sie auch bei der Zeitumstellung stimmt. Bis 3 Stunden nach ihr gilt noch dieselbe Nacht.
 */
export function nextBed(now: number, bedMin: number): number {
  const d = new Date(now)
  const at = (n: number) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n, 0, bedMin).getTime()
  return at(0) < now - 3 * 3600000 ? at(1) : at(0)
}

export interface Bedtime {
  wakeMin: number
  free: boolean
  /** ideale Bettzeit inkl. Schuldabbau */
  bedMin: number
  /** spätestens, um den Bedarf (ohne Schuldabbau) zu decken */
  latestMin: number
  needMin: number
  /** zusätzlicher Schlaf zum Abbau der Schuld (min) */
  paybackMin: number
  /** Ausschlafen über die übliche Aufstehzeit hinaus (min) */
  sleepInMin: number
}

/** Zubettgehzeit für die Nacht vor `wakeDay` (0 = So … 6 = Sa) */
export function bedtime(wake: string[], wakeDay: number, needH: number, debtH: number): Bedtime {
  const base = usualWake(wake)
  const free = !wake[wakeDay]
  const debtMin = Math.max(0, debtH * 60)
  const sleepIn = free ? Math.min(MAX_SLEEP_IN_MIN, Math.round(debtMin / 15) * 15) : 0
  const wakeMin = free ? base + sleepIn : toMin(wake[wakeDay])
  const needMin = Math.round(needH * 60)
  // Schuld über ~3 Nächte verteilen; was das Ausschlafen schon abdeckt, zählt mit
  // (Zusatzschlaf = Ausschlafen plus früher ins Bett; die spätere Weckzeit darf die Bettzeit nicht mit nach hinten ziehen)
  const payback = Math.max(sleepIn, Math.min(MAX_PAYBACK_MIN, Math.round(debtMin / 3 / 15) * 15))
  const latestMin = wakeMin - needMin - LATENCY_MIN
  return { wakeMin, free, bedMin: latestMin - payback, latestMin, needMin, paybackMin: payback, sleepInMin: sleepIn }
}

/** Schlaf (min) bei Zubettgehen um `bed` (min seit 0 Uhr) */
export const sleepIfBed = (b: Bedtime, bed: number) => ((((b.wakeMin - bed) % 1440) + 1440) % 1440) - LATENCY_MIN
/** Saldo (h; negativ = neue Schuld) bei Zubettgehen um `bed` */
export const deltaIfBed = (b: Bedtime, bed: number) => (sleepIfBed(b, bed) - b.needMin) / 60
