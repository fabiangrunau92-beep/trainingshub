/**
 * Kalorienverbrauch je Tag: passiv (Grundumsatz) + aktiv (Training und Alltag).
 * - Grundumsatz: Mifflin-St Jeor 1990 (Am J Clin Nutr 51:241)
 * - Gehen 0,5 und Laufen 1,0 kcal je kg und km über dem Ruhewert: ACSM-Gleichungen (0,1 bzw. 0,2 ml O2/kg/m)
 * - Kalorien einer Einheit enthalten den Ruheanteil; er wird abgezogen, sonst zählte er doppelt
 */
import { addDaysIso, footSteps, STRIDE_WALK_M, type Activity, type WellnessDay } from './biometricsEngine'

export interface KcalBody {
  /** kg, falls kein Gewicht je Tag vorliegt */
  weight: number | null
  /** von Hand eingetragen: gilt für alle Tage */
  fixed: boolean
  heightCm: number | null
  birthYear: number | null
  sex: 'M' | 'F'
}
export interface KcalDay {
  date: string
  /** Training über dem Ruhewert */
  train: number
  /** Bewegung im Alltag; null = weder Schritte noch Uhrwert vorhanden */
  daily: number | null
  active: number | null
  passive: number
  total: number | null
  /** aktive Kalorien stammen von der Uhr */
  watch: boolean
}

export const bmr = (kg: number, cm: number, age: number, sex: 'M' | 'F') => 10 * kg + 6.25 * cm - 5 * age + (sex === 'M' ? 5 : -161)

const WALK = 0.5
const RUN = 1
/** Compendium of Physical Activities 2011, mittlere Anstrengung */
const met = (type: string) => (/Ride/i.test(type) ? 6.8 : /Run/i.test(type) ? 9 : /Walk|Hike/i.test(type) ? 3.5 : /Swim/i.test(type) ? 6 : /Yoga|Pilates/i.test(type) ? 2.5 : 3.5)

/** Kalorien einer Einheit ohne den Ruheanteil */
export function trainKcal(a: Activity, kg: number, bmrDay: number): number {
  const sec = a.durationSec ?? 0
  const rest = (bmrDay * sec) / 86400
  if (a.kcal != null && a.kcal > 0) return Math.max(0, a.kcal - rest)
  if (a.avgWatts && /Ride/i.test(a.type)) return Math.max(0, (a.avgWatts * sec) / 1000 - rest)
  const foot = /Run/i.test(a.type) ? RUN : /Walk|Hike/i.test(a.type) ? WALK : null
  if (foot && a.distanceM) return foot * kg * (a.distanceM / 1000)
  return (met(a.type) - 1) * kg * (sec / 3600)
}

/**
 * Tage von `from` bis `to` (älteste zuerst). `now`: heutiger Tag und vergangener Anteil davon, der Grundumsatz zählt dann nur bis jetzt.
 * Fehlen Gewicht, Größe oder Alter, kommt eine leere Liste.
 */
export function kcalDays(wellness: WellnessDay[], acts: Activity[], hc: Record<string, { steps?: number; kcal?: number }>, body: KcalBody, from: string, to: string, now?: { day: string; part: number }): KcalDay[] {
  const { heightCm, birthYear, sex } = body
  if (!heightCm || !birthYear) return []
  const byDay = new Map<string, Activity[]>()
  for (const a of acts) if (a.date >= from && a.date <= to) byDay.set(a.date, [...(byDay.get(a.date) ?? []), a])
  let i = 0
  let kg = body.fixed ? body.weight : null
  // vor der ersten Messung gilt die erste
  const first = wellness.find((w) => w.weight)?.weight ?? body.weight
  const out: KcalDay[] = []
  for (let d = from; d <= to; d = addDaysIso(d, 1)) {
    let w: WellnessDay | null = null
    for (; i < wellness.length && wellness[i].date <= d; i++) {
      if (!body.fixed && wellness[i].weight) kg = wellness[i].weight
      if (wellness[i].date === d) w = wellness[i]
    }
    const m = kg ?? first
    if (!m) return []
    const day = bmr(m, heightCm, Number(d.slice(0, 4)) - birthYear, sex)
    const passive = day * (now?.day === d ? now.part : 1)
    const l = byDay.get(d) ?? []
    const train = l.reduce((s, a) => s + trainKcal(a, m, day), 0)
    const steps = Math.max(w?.steps ?? 0, hc[d]?.steps ?? 0)
    const fromSteps = steps > 0 ? ((Math.max(0, steps - l.reduce((s, a) => s + footSteps(a), 0)) * STRIDE_WALK_M) / 1000) * WALK * m : null
    const dev = hc[d]?.kcal ?? 0
    // Die Uhr überträgt nicht immer den ganzen Tag, und Einheiten anderer Geräte kennt sie nicht: der höhere Wert gilt
    const calc = train + (fromSteps ?? 0)
    const watch = dev > calc
    const active = watch ? dev : fromSteps != null ? calc : null
    out.push({ date: d, train, daily: active == null ? null : active - train, active, passive, total: active == null ? null : active + passive, watch })
  }
  return out
}

export interface KcalAvg {
  /** Tage mit vollständigen Werten */
  n: number
  train: number
  daily: number
  active: number
  passive: number
  total: number
}

/** Durchschnitt pro Tag, nur aus Tagen mit vollständigen Werten */
export function kcalAvg(days: KcalDay[]): KcalAvg | null {
  const l = days.filter((d) => d.active != null)
  if (!l.length) return null
  const m = (f: (d: KcalDay) => number) => l.reduce((s, d) => s + f(d), 0) / l.length
  return { n: l.length, train: m((d) => d.train), daily: m((d) => d.daily!), active: m((d) => d.active!), passive: m((d) => d.passive), total: m((d) => d.total!) }
}

/** Zeiträume, die mehr vollständige Tage enthalten als der nächstkürzere */
export function kcalRanges(days: KcalDay[], all = [7, 30, 90, 365]): number[] {
  const n = (len: number) => days.slice(-len).filter((d) => d.active != null).length
  return all.filter((len, i) => i === 0 || n(len) > n(all[i - 1]))
}
