/** Fitness-Alter, VO2max, Energie-Akku und Fitnesspunkte – reine Funktionen */
import type { WellnessDay } from './biometricsEngine'
import { phi } from './leagues'

const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v)
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v))

/* ------------------------------ VO2max ------------------------------ */

export interface Vo2Input {
  sex: 'M' | 'F'
  weight: number | null
  ftp: number | null
  maxHr: number | null
  restingHR: number | null
  measured: number | null // vo2max aus Uhr/Intervals
  /** Bezeichnung der Leistungsgrundlage, z. B. 'eFTP' */
  ftpLabel?: string
  /** `measured` ist ein selbst eingetragener Laborwert */
  lab?: boolean
}

export interface Vo2Estimate {
  key: 'watch' | 'ftp' | 'uth'
  name: string
  value: number
  formula: string
}

export function vo2Estimates(p: Vo2Input): { list: Vo2Estimate[]; best: number | null } {
  const list: Vo2Estimate[] = []
  if (isNum(p.measured) && p.measured > 10) list.push({ key: 'watch', name: p.lab ? 'Aus dem Labor' : 'Von der Uhr', value: p.measured, formula: p.lab ? 'Eigene Angabe in den Einstellungen' : 'Messwert aus Intervals.icu' })
  if (isNum(p.ftp) && isNum(p.weight) && p.weight > 30) {
    const pMax = p.ftp / 0.78
    list.push({ key: 'ftp', name: 'Aus der Radleistung', value: (10.8 * pMax) / p.weight + 7, formula: `10,8 × (${p.ftpLabel ?? 'FTP'} ${Math.round(p.ftp)} W ÷ 0,78) ÷ ${p.weight.toFixed(1).replace('.', ',')} kg + 7` })
  }
  if (isNum(p.maxHr) && isNum(p.restingHR) && p.restingHR > 25)
    list.push({ key: 'uth', name: 'Aus dem Puls (Uth)', value: (15.3 * p.maxHr) / p.restingHR, formula: `15,3 × HFmax ${Math.round(p.maxHr)} ÷ Ruhepuls ${Math.round(p.restingHR)}` })
  // Uhrwert bevorzugt, sonst Median der Schätzungen
  const watch = list.find((e) => e.key === 'watch')
  if (watch) return { list, best: watch.value }
  const v = list.map((e) => e.value).sort((a, b) => a - b)
  const best = v.length ? (v.length % 2 ? v[(v.length - 1) / 2] : (v[v.length / 2 - 1] + v[v.length / 2]) / 2) : null
  return { list, best }
}

/* --------------------------- Fitness-Alter --------------------------- */

/** HUNT3-Normwerte: [Alter, Ø VO2max, SD] */
const HUNT: Record<'M' | 'F', [number, number, number][]> = {
  M: [[24, 54.4, 8.4], [34, 49.1, 7.5], [44, 47.2, 7.7], [54, 42.6, 7.4], [64, 39.2, 6.7], [75, 35.3, 6.5]],
  F: [[24, 43.0, 7.7], [34, 40.0, 6.8], [44, 38.4, 6.9], [54, 34.4, 5.7], [64, 31.1, 5.1], [75, 28.3, 5.2]],
}

export function normVo2(age: number, sex: 'M' | 'F'): { mean: number; sd: number } {
  const t = HUNT[sex]
  if (age <= t[0][0]) return { mean: t[0][1], sd: t[0][2] }
  const last = t[t.length - 1]
  if (age >= last[0]) return { mean: last[1], sd: last[2] }
  for (let i = 1; i < t.length; i++)
    if (age <= t[i][0]) {
      const [a0, v0, s0] = t[i - 1]
      const [a1, v1, s1] = t[i]
      const f = (age - a0) / (a1 - a0)
      return { mean: v0 + f * (v1 - v0), sd: s0 + f * (s1 - s0) }
    }
  return { mean: last[1], sd: last[2] }
}

export interface FitnessAge {
  fitnessAge: number
  age: number
  delta: number // positiv = jünger als echtes Alter
  percentile: number
  norm: number
}

export function fitnessAge(vo2: number | null, age: number | null, sex: 'M' | 'F'): FitnessAge | null {
  if (!isNum(vo2) || !isNum(age)) return null
  const t = HUNT[sex]
  let fa = 80
  for (let a = 20; a <= 80; a += 0.25)
    if (normVo2(a, sex).mean <= vo2) {
      fa = a
      break
    }
  if (vo2 > t[0][1]) fa = Math.max(20, 20 - (vo2 - t[0][1]) / 0.35)
  const n = normVo2(age, sex)
  const percentile = clamp(Math.round(phi((vo2 - n.mean) / n.sd) * 100), 1, 99)
  const rounded = Math.round(fa)
  return { fitnessAge: rounded, age, delta: age - rounded, percentile, norm: n.mean }
}

/* ---------------------------- Energie-Akku ---------------------------- */

export const ENERGY_DRAIN_PER_STRAIN = 2.5
export const ENERGY_DRAIN_PER_AWAKE_H = 1.2

/**
 * Eigene Schätzung (kein Messwert der Uhr): morgens = Erholung %,
 * Belastung und wache Stunden ziehen ab. Für vergangene Tage: Stand am Abend (16 h wach).
 */
export function energy(recovery: number | null, strain: number, awakeH: number): number | null {
  if (!isNum(recovery)) return null
  const v = recovery - ENERGY_DRAIN_PER_STRAIN * strain - ENERGY_DRAIN_PER_AWAKE_H * clamp(awakeH, 0, 18)
  return Math.round(clamp(v, 5, 100))
}

export interface EnergyParts {
  start: number
  strain: number
  awake: number
  value: number
}

/** Zerlegung des Energie-Akkus in Startwert und Abzüge (für die Anzeige der Faktoren) */
export function energyParts(recovery: number | null, strain: number, awakeH: number): EnergyParts | null {
  const value = energy(recovery, strain, awakeH)
  if (value == null || !isNum(recovery)) return null
  return { start: recovery, strain: -ENERGY_DRAIN_PER_STRAIN * strain, awake: -ENERGY_DRAIN_PER_AWAKE_H * clamp(awakeH, 0, 18), value }
}

/* ---------------------------- Fitnesspunkte ---------------------------- */

const CTL_TAU = 42

export interface FitnessPoints {
  points: number
  /** Veränderung zu gestern / vor 7 Tagen */
  day: number | null
  week: number | null
  /** Stand in 7 Tagen ohne Training */
  restIn7: number
  /** 42-Tage-Hoch */
  peak: number
  /** durch Training gesammelt in den letzten 7 Tagen (Σ Load / 42, ohne Abbau) */
  earned7: number
}

/** Fitnesspunkte = CTL aus Intervals.icu (gewichteter 42-Tage-Schnitt der Last) */
export function fitnessPoints(days: WellnessDay[], date: string, load7 = 0): FitnessPoints | null {
  const upto = days.filter((d) => d.date <= date && isNum(d.ctl))
  const cur = upto.at(-1)
  if (!cur || !isNum(cur.ctl)) return null
  const at = (offset: number) => {
    const d = new Date(cur.date + 'T12:00:00Z')
    d.setUTCDate(d.getUTCDate() - offset)
    const iso = d.toISOString().slice(0, 10)
    const w = upto.find((x) => x.date === iso)
    return w && isNum(w.ctl) ? w.ctl : null
  }
  const y = at(1)
  const w = at(7)
  const recent = upto.slice(-42).map((d) => d.ctl as number)
  return {
    points: Math.round(cur.ctl * 10) / 10,
    day: y != null ? Math.round((cur.ctl - y) * 10) / 10 : null,
    week: w != null ? Math.round((cur.ctl - w) * 10) / 10 : null,
    earned7: Math.round((load7 / CTL_TAU) * 10) / 10,
    restIn7: Math.round(cur.ctl * Math.exp(-7 / CTL_TAU)),
    peak: Math.round(Math.max(...recent)),
  }
}

/** letztes bekanntes Gewicht bis `date` */
export function lastWeight(days: WellnessDay[], date: string): number | null {
  for (let i = days.length - 1; i >= 0; i--) if (days[i].date <= date && isNum(days[i].weight)) return days[i].weight
  return null
}
