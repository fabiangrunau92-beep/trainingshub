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
  const units = acts.filter((a) => (a.durationSec ?? 0) >= 600)
  for (let w = 1; ; w++) {
    const from = addDaysIso(date, -7 * w)
    const n = units.filter((a) => a.date > from && a.date <= addDaysIso(from, 7)).length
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

/* ------------------------------- Liga ------------------------------- */

/**
 * Liga = Einschätzung der aktuellen Fitness (nicht des Fortschritts):
 *  • W/kg an der Schwelle (eFTP aus Intervals ÷ Gewicht) – Coggan-Leistungsprofil
 *  • Trainingsfitness (CTL)
 *  • VO₂max – nur gemessen (Uhr), da die Schätzung aus der FTP sonst doppelt zählt
 * Jeder Marker wird stufenlos auf 0…7 abgebildet, gewichtet gemittelt (W/kg 0,45, CTL 0,3, VO₂max 0,25).
 */
export const LEAGUES = ['Einsteiger', 'Hobbysportler', 'Ambitionierter Hobbysportler', 'Amateur-Wettkämpfer', 'Leistungssportler', 'Elite', 'Profi'] as const

const T_WKG = [0, 2.0, 2.6, 3.2, 3.8, 4.4, 5.0, 5.8]
const T_CTL = [0, 15, 30, 50, 70, 90, 120, 160]
const T_VO2 = [0, 35, 42, 48, 55, 62, 70, 80]

/** Wert → 0…7 stufenlos */
export function band(v: number, t: number[]): number {
  for (let i = t.length - 2; i >= 0; i--) if (v >= t[i]) return Math.min(7, i + (v - t[i]) / (t[i + 1] - t[i]))
  return 0
}

export interface LeagueInput {
  wkg: number | null
  ctl: number | null
  vo2: number | null
  sex: 'M' | 'F'
  age: number | null
}

export interface LeagueMarker {
  k: 'wkg' | 'ctl' | 'vo2'
  name: string
  value: number
  score: number
}

export interface League {
  score: number
  league: number
  name: string
  next: string | null
  pct: number
  markers: LeagueMarker[]
}

export function league(i: LeagueInput): League | null {
  const f = i.sex === 'F' ? 0.86 : 1
  const ageAdj = i.age != null && i.age > 30 ? (i.age - 30) * 0.3 : 0
  const m: (LeagueMarker & { w: number })[] = []
  if (i.wkg != null && i.wkg > 0) m.push({ k: 'wkg', name: 'W/kg', value: i.wkg, score: band(i.wkg, T_WKG.map((x) => x * f)), w: 0.45 })
  if (i.ctl != null) m.push({ k: 'ctl', name: 'Trainingsfitness', value: i.ctl, score: band(i.ctl, T_CTL), w: 0.3 })
  if (i.vo2 != null && i.vo2 > 0) m.push({ k: 'vo2', name: 'VO₂max', value: i.vo2, score: band(i.vo2, T_VO2.map((x, j) => (j ? x * (i.sex === 'F' ? 0.85 : 1) - ageAdj : 0))), w: 0.25 })
  if (!m.length) return null
  const ws = m.reduce((s, x) => s + x.w, 0)
  const score = Math.min(6.999, m.reduce((s, x) => s + x.score * x.w, 0) / ws)
  const lg = Math.floor(score)
  return {
    score,
    league: lg,
    name: LEAGUES[lg],
    next: LEAGUES[lg + 1] ?? null,
    pct: score - lg,
    markers: m.map(({ w: _w, ...x }) => x),
  }
}
