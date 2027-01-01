/** Heute vor einem Jahr: was an dem Tag war und wie der Trainingsstand damals im Vergleich zu heute ist. Nur eigene Daten. */
import { addDaysIso, type Activity, type WellnessDay } from './biometricsEngine'

export interface YearSide {
  /** Fitnesspunkte (CTL) */
  ctl: number | null
  /** Radleistung (eFTP), höchstens 6 Wochen alt */
  eftp: number | null
  /** 7 Tage bis einschließlich dieses Tages */
  sec: number
  /** Kilometer seit dem 1. Januar */
  km: number
}
export interface YearAgo {
  day: string
  acts: Activity[]
  then: YearSide
  now: YearSide
  /** derselbe Kalendertag in noch früheren Jahren, neueste zuerst, je Jahr die längste Einheit */
  earlier: Activity[]
}

/** gleicher Tag `n` Jahre vorher; der 29.2. wird zum 28.2. */
export function yearsBefore(day: string, n: number): string {
  const y = +day.slice(0, 4) - n
  const leap = (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0
  return `${y}-${day.slice(5) === '02-29' && !leap ? '02-28' : day.slice(5)}`
}

const longest = (l: Activity[]) => l.reduce<Activity | null>((m, a) => (!m || (a.durationSec ?? 0) > (m.durationSec ?? 0) ? a : m), null)

function side(acts: Activity[], wellness: WellnessDay[], day: string): YearSide {
  const last = (k: 'ctl' | 'eftp', back: number) => wellness.findLast((w) => w.date <= day && w.date >= addDaysIso(day, -back) && w[k] != null)?.[k] ?? null
  const upTo = (from: string) => acts.filter((a) => a.date >= from && a.date <= day)
  return {
    ctl: last('ctl', 3),
    eftp: last('eftp', 42),
    sec: upTo(addDaysIso(day, -6)).reduce((s, a) => s + (a.durationSec ?? 0), 0),
    km: upTo(day.slice(0, 4) + '-01-01').reduce((s, a) => s + (a.distanceM ?? 0), 0) / 1000,
  }
}

/** `wellness` aufsteigend nach Datum; null, wenn es damals noch keine Einheiten gab */
export function yearAgo(acts: Activity[], wellness: WellnessDay[], today: string): YearAgo | null {
  const day = yearsBefore(today, 1)
  if (!acts.some((a) => a.date <= day)) return null
  const first = Math.min(...acts.map((a) => +a.date.slice(0, 4)))
  const earlier: Activity[] = []
  for (let n = 2; +today.slice(0, 4) - n >= first; n++) {
    const d = yearsBefore(today, n)
    const a = longest(acts.filter((x) => x.date === d))
    if (a) earlier.push(a)
  }
  return { day, acts: acts.filter((a) => a.date === day), then: side(acts, wellness, day), now: side(acts, wellness, today), earlier }
}

/** Ein Satz zum Trainingsstand; Fitnesspunkte messen Belastung, keine Leistung */
export function yearVerdict(y: YearAgo): string | null {
  const a = y.then.ctl, b = y.now.ctl
  if (a == null || b == null) return null
  const from = Math.round(a), to = Math.round(b), d = to - from
  if (Math.abs(d) < Math.max(3, from * 0.1)) return `Damals hattest du ${from} Fitnesspunkte, heute ${to}. Du trainierst also ungefähr so viel wie vor einem Jahr.`
  return `Damals hattest du ${from} Fitnesspunkte, heute ${to}. In den letzten Wochen hast du also ${d > 0 ? 'mehr' : 'weniger'} trainiert als vor einem Jahr.`
}
