/**
 * Status-Stufen aus Fitnesspunkten (= CTL aus Intervals, 42-Tage-Schnitt der Trainingslast).
 * Grenzen grob an typischen CTL-Werten orientiert: Freizeit 20–40, ambitionierte Amateure 50–80,
 * Lizenz-/Elite 80–110, Profis 120+ (Coggan/Allen, Training and Racing with a Power Meter).
 */
import { addDaysIso, type Activity, type WellnessDay } from './biometricsEngine'

export interface Rank {
  id: number
  name: string
  min: number
  motto: string
}

export const RANKS: Rank[] = [
  { id: 0, name: 'Einsteiger', min: 0, motto: 'Jede Einheit zählt' },
  { id: 1, name: 'Freizeitsportler', min: 15, motto: 'Die Basis steht' },
  { id: 2, name: 'Amateursportler', min: 30, motto: 'Regelmäßig im Training' },
  { id: 3, name: 'Ambitionierter Sportler', min: 50, motto: 'Struktur und Ausdauer' },
  { id: 4, name: 'Leistungssportler', min: 70, motto: 'Wettkampfniveau' },
  { id: 5, name: 'Elite', min: 90, motto: 'Lizenzklasse' },
  { id: 6, name: 'Profi', min: 120, motto: 'Worldtour-Umfang' },
]

export const rankOf = (ctl: number) => [...RANKS].reverse().find((r) => ctl >= r.min) ?? RANKS[0]

export interface Progress {
  rank: Rank
  next: Rank | null
  /** 0..1 innerhalb der Stufe */
  pct: number
  toNext: number | null
  /** Wochen bis zur nächsten Stufe beim Tempo der letzten 4 Wochen (null = kein Anstieg) */
  etaWeeks: number | null
  /** Wochenlast (TSS), um CTL zu halten bzw. +2 Punkte/Woche zu sammeln */
  holdLoad: number
  gainLoad: number
  /** Allzeit-Bestwert (höchste Fitnessform) und Datum */
  best: number
  bestDate: string
  bestRank: Rank
  /** Trainingstage in Folge (heute oder gestern beginnend) und Wochen in Folge mit ≥ 3 Einheiten */
  dayStreak: number
  weekStreak: number
  /** CTL je Monatsende für den Aufstiegsverlauf (gesamte Historie) */
  path: { date: string; ctl: number }[]
}

/**
 * Last für +g CTL in 7 Tagen: CTL_t ≈ CTL·e^(−7/42) + L̄·(1−e^(−7/42)) → L̄ = (CTL+g − CTL·k)/(1−k), Woche = 7·L̄
 */
export function weeklyLoadFor(ctl: number, gain: number) {
  const k = Math.exp(-7 / 42)
  return Math.max(0, Math.round((7 * (ctl + gain - ctl * k)) / (1 - k)))
}

export function progress(days: WellnessDay[], acts: Activity[], date: string): Progress | null {
  const upto = days.filter((d) => d.date <= date && d.ctl != null)
  const cur = upto.at(-1)?.ctl
  if (cur == null) return null
  const rank = rankOf(cur)
  const next = RANKS[rank.id + 1] ?? null
  const pct = next ? (cur - rank.min) / (next.min - rank.min) : 1
  const ago = upto.find((d) => d.date >= addDaysIso(date, -28))?.ctl ?? null
  const perWeek = ago != null ? (cur - ago) / 4 : null
  const toNext = next ? Math.round((next.min - cur) * 10) / 10 : null
  const etaWeeks = toNext != null && perWeek != null && perWeek > 0.1 ? Math.ceil(toNext / perWeek) : null
  const yr = upto
  const peak = upto.reduce((m, d) => ((d.ctl as number) > (m.ctl as number) ? d : m), upto[0])
  const best = peak.ctl as number
  const trainDays = new Set(acts.filter((a) => (a.durationSec ?? 0) >= 600).map((a) => a.date))
  let dayStreak = 0
  let d = trainDays.has(date) ? date : addDaysIso(date, -1)
  while (trainDays.has(d)) {
    dayStreak++
    d = addDaysIso(d, -1)
  }
  let weekStreak = 0
  for (let w = 1; w < 52; w++) {
    const from = addDaysIso(date, -7 * w)
    const n = [...trainDays].filter((x) => x > from && x <= addDaysIso(from, 7)).length
    if (n >= 3) weekStreak++
    else break
  }
  const path = yr.filter((x, i) => i === yr.length - 1 || x.date.slice(0, 7) !== yr[i + 1].date.slice(0, 7)).map((x) => ({ date: x.date, ctl: Math.round(x.ctl as number) }))
  return {
    rank,
    next,
    pct: Math.max(0, Math.min(1, pct)),
    toNext,
    etaWeeks,
    holdLoad: weeklyLoadFor(cur, 0),
    gainLoad: weeklyLoadFor(cur, 2),
    best: Math.round(best * 10) / 10,
    bestDate: peak.date,
    bestRank: rankOf(best),
    dayStreak,
    weekStreak,
    path,
  }
}
