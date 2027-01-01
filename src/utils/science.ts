/**
 * Wissenschaftliche Rechnungen, die Intervals.icu NICHT liefert.
 * Was Intervals selbst rechnet (CTL/ATL/TSB, eFTP, W', Decoupling, EF, Last) wird nur angezeigt.
 */
import type { Activity } from './biometricsEngine'

const mean = (v: number[]) => (v.length ? v.reduce((a, b) => a + b, 0) / v.length : 0)

/* ---------------- ACWR (EWMA) – Williams et al. 2017, BJSM; Zonen nach Gabbett 2016 ---------------- */
/** restart = Wiedereinstieg: Quote hoch, aber die Wochenlast ist so klein, dass sie nichts aussagt */
export type AcwrZone = 'low' | 'sweet' | 'high' | 'danger' | 'restart'
export interface Acwr {
  ratio: number
  acute: number
  chronic: number
  zone: AcwrZone
  /** Last der letzten 7 Tage gegen den Wochenschnitt der 28 Tage davor (−0,1 = 10 % weniger); null ohne 35 Tage */
  weekRel: number | null
}
/** Wirklich weniger als sonst: Quote niedrig UND Wochenlast mindestens 10 % unter dem Schnitt (sonst widersprechen sich zwei Texte) */
export const underload = (a: Acwr | null) => a?.zone === 'low' && (a.weekRel == null || a.weekRel <= -0.1)
export const acwrZone = (r: number): AcwrZone => (r < 0.8 ? 'low' : r <= 1.3 ? 'sweet' : r <= 1.5 ? 'high' : 'danger')

/** Wochenlast, ab der eine hohe Quote warnt: rund 2,5 h lockeres Training (eigene Grenze). Darunter teilt man durch fast null. */
export const ACWR_MIN_WEEK = 150

/** Ab dieser Last zählt ein Tag als Trainingstag; kurze Fußwege (Last 3–9) sind kein Training */
export const TRAIN_DAY_LOAD = 15
export const isTrainDay = (load: number) => load >= TRAIN_DAY_LOAD

/** Der laufende Tag zählt erst mit, wenn schon Last da ist: Sonst senkt die Null von heute morgens die Quote */
export const closedDays = (rows: { date: string; load: number }[], today: string): number[] => {
  const v = rows.map((r) => r.load)
  return rows.at(-1)?.date === today && v.at(-1) === 0 ? v.slice(0, -1) : v
}

/** Exponentiell gewichtetes Akut:Chronisch-Verhältnis; λ = 2/(N+1), N = 7 bzw. 28 Tage. Mind. 28 Tage. */
export function ewmaAcwr(daily: number[]): Acwr | null {
  if (daily.length < 28) return null
  const la = 2 / 8
  const lc = 2 / 29
  let a = mean(daily.slice(0, 7))
  let c = mean(daily.slice(0, 28))
  for (const x of daily) {
    a = la * x + (1 - la) * a
    c = lc * x + (1 - lc) * c
  }
  if (c <= 0.5) return null
  const ratio = Math.round((a / c) * 100) / 100
  const zone = acwrZone(ratio)
  const week = daily.slice(-7).reduce((s, x) => s + x, 0)
  const small = week < ACWR_MIN_WEEK
  const before = daily.length >= 35 ? mean(daily.slice(-35, -7)) * 7 : 0
  return { weekRel: before > 0 ? week / before - 1 : null, ratio, acute: a, chronic: c, zone: small && (zone === 'high' || zone === 'danger') ? 'restart' : zone }
}

/* ---------------- Koffein – 1-Kompartiment-Modell, t½ ≈ 5 h, tmax ≈ 45 min ---------------- */
export const CAF_HALF_H = 5
const KE = Math.LN2 / CAF_HALF_H
const KA = 5
/** Richtwert: unter ~50 mg im Blut zur Bettzeit stört Koffein den Tiefschlaf kaum (Drake 2013, Gardiner 2023) */
export const CAF_SLEEP_MG = 50

export function caffeineAt(doses: { t: number; mg: number }[], at: number): number {
  let s = 0
  for (const d of doses) {
    const h = (at - d.t) / 3600000
    if (h <= 0) continue
    s += d.mg * (KA / (KA - KE)) * (Math.exp(-KE * h) - Math.exp(-KA * h))
  }
  return Math.max(0, s)
}

/** Späteste Uhrzeit (ms) für eine weitere Dosis, damit zur Bettzeit < CAF_SLEEP_MG übrig sind */
export function lastCoffeeBefore(bedMs: number, mg = 80, doses: { t: number; mg: number }[] = []): number {
  const left = Math.max(0, CAF_SLEEP_MG - caffeineAt(doses, bedMs))
  if (left <= 0) return bedMs - 24 * 3600000
  // abfallende Seite derselben Kurve wie in caffeineAt: dort ist der erste Teil (Aufnahme) fast vorbei
  const at = (h: number) => caffeineAt([{ t: bedMs - h * 3600000, mg }], bedMs)
  let lo = Math.log(KA / KE) / (KA - KE)
  if (at(lo) <= left) return bedMs
  let hi = 24
  for (let i = 0; i < 40; i++) {
    const h = (lo + hi) / 2
    if (at(h) > left) lo = h
    else hi = h
  }
  return bedMs - hi * 3600000
}

/* ---------------- Hitze/Kälte – Ely 2007 (MSSE), El Helou 2012 (PLoS One) ---------------- */
/** Leistungs-/Pace-Verlust in % gegenüber optimalen ~10–15 °C (Ausdauerlauf) */
export function heatPenaltyPct(tempC: number): number {
  if (tempC > 15) return Math.round((tempC - 15) * 0.35 * 10) / 10
  if (tempC < 0) return Math.round(-tempC * 0.15 * 10) / 10
  return 0
}
/** Puls-Zuschlag bei Hitze, Richtwert ~1 Schlag/min je °C über 20 °C (kardiovaskulärer Drift) */
export const heatHrBpm = (tempC: number) => Math.max(0, Math.round(tempC - 20))

/* ---------------- Durchhaltevermögen – Maunder 2021 (Sports Med): Decoupling langer Einheiten ---------------- */
export interface Durability {
  n: number
  median: number
  prevMedian: number | null
  rating: 'gut' | 'mittel' | 'schwach'
  list: { date: string; dec: number; min: number; type: string }[]
}
const median = (v: number[]) => {
  const s = [...v].sort((a, b) => a - b)
  return s.length ? (s.length % 2 ? s[(s.length - 1) / 2] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2) : 0
}
/** Decoupling (von Intervals) aller Einheiten ≥ 90 min; < 5 % = gut (Friel) */
export function durability(acts: Activity[], end: string, minSec = 5400): Durability | null {
  const long = acts
    .filter((a) => a.date <= end && (a.durationSec ?? 0) >= minSec && a.decoupling != null && Math.abs(a.decoupling) < 40)
    .sort((a, b) => b.date.localeCompare(a.date))
  if (long.length < 2) return null
  const now = long.slice(0, 6)
  const prev = long.slice(6, 12)
  const m = median(now.map((a) => a.decoupling as number))
  return {
    n: now.length,
    median: Math.round(m * 10) / 10,
    prevMedian: prev.length >= 2 ? Math.round(median(prev.map((a) => a.decoupling as number)) * 10) / 10 : null,
    rating: m < 5 ? 'gut' : m < 8 ? 'mittel' : 'schwach',
    list: now.map((a) => ({ date: a.date, dec: a.decoupling as number, min: Math.round((a.durationSec ?? 0) / 60), type: a.type })),
  }
}

/* ---------------- Critical Speed – Jones & Vanhatalo 2017: Distanz = CS·t + D' (3–20 min) ---------------- */
export function criticalSpeed(dist: number[], secs: number[]): { cs: number; dPrime: number; r2: number } | null {
  const pts: [number, number][] = []
  for (let i = 0; i < dist.length; i++) if (secs[i] >= 150 && secs[i] <= 1500 && dist[i] > 0) pts.push([secs[i], dist[i]])
  if (pts.length < 3) return null
  const mx = mean(pts.map((p) => p[0]))
  const my = mean(pts.map((p) => p[1]))
  let sxy = 0
  let sxx = 0
  let syy = 0
  for (const [x, y] of pts) {
    sxy += (x - mx) * (y - my)
    sxx += (x - mx) ** 2
    syy += (y - my) ** 2
  }
  if (sxx <= 0 || syy <= 0) return null
  const cs = sxy / sxx
  const dPrime = my - cs * mx
  if (cs <= 1 || cs > 8 || dPrime < 0 || dPrime > 800) return null
  return { cs, dPrime, r2: (sxy * sxy) / (sxx * syy) }
}

/* ---------------- Verpflegung – Jeukendrup 2014 (Sports Med) ---------------- */
export function carbsPerHour(min: number): { g: [number, number]; note: string } {
  if (min < 60) return { g: [0, 0], note: 'Wasser reicht' }
  if (min < 120) return { g: [30, 60], note: 'z. B. ein Gel oder Banane je Stunde' }
  if (min < 150) return { g: [60, 60], note: 'Glukose-Mix' }
  return { g: [60, 90], note: 'Glukose + Fruktose (2:1)' }
}

/* ---------------- Energie Gehen – Ainsworth Compendium 2011: ~3,5 MET bei 5 km/h ---------------- */
export const walkKcal = (kg: number, min: number, kmh = 5) => Math.round((kmh >= 6 ? 4.3 : kmh >= 5 ? 3.5 : 3) * kg * (min / 60))

/* ---------------- Trainingsmonotonie-Warnung + Ramp (Foster 1998; Intervals rampRate) ---------------- */
export const rampWarn = (ctlWeek: number | null) => (ctlWeek == null ? null : ctlWeek > 8 ? 'zu steil' : ctlWeek > 5 ? 'zügig' : ctlWeek < -5 ? 'Abbau' : 'stabil')

/* ---------------- Zone-2-Grenze ohne Labor – Maffetone/MAF ist umstritten; besser LT1 ≈ 0,8 × LTHR (Seiler) ---------------- */
export const lt1FromLthr = (lthr: number) => Math.round(lthr * 0.8)

/* ---------------- Vergleich zweier Zeiträume (gut/schlecht) ---------------- */
export interface Change {
  key: string
  label: string
  now: number
  prev: number
  delta: number
  pct: number
  good: boolean | null
  /** vorher mit einer anderen Uhr gemessen */
  other?: boolean
}
export function changes(defs: { key: string; label: string; now: number | null; prev: number | null; better: 'up' | 'down' | null; minPct?: number; other?: boolean }[]): Change[] {
  const out: Change[] = []
  for (const d of defs) {
    if (d.now == null || d.prev == null || d.prev === 0) continue
    const delta = d.now - d.prev
    const pct = (delta / Math.abs(d.prev)) * 100
    if (Math.abs(pct) < (d.minPct ?? 3)) continue
    out.push({ key: d.key, label: d.label, now: d.now, prev: d.prev, delta, pct, other: d.other, good: d.better == null || d.other ? null : d.better === 'up' ? delta > 0 : delta < 0 })
  }
  return out.sort((a, b) => Math.abs(b.pct) - Math.abs(a.pct))
}

/**
 * Automatischer Ruhetag (kein fester Wochentag, passt zu Schichtdienst).
 * Ruhe, wenn eins zutrifft:
 * - Belastungsampel rot (EWMA-ACWR > 1,5) UND verminderte Bereitschaft; die Quote allein ist kein belastbarer Grund
 *   (Impellizzeri 2020, J Athl Train; Schuster Brandt Frandsen 2025, Br J Sports Med), sie halbiert nur das Tageslimit
 * - Form (TSB) < −30: Hochrisiko-Bereich nach Coggan/Allen (Training and Racing with a Power Meter)
 * - Bereitschaft sehr niedrig (< 33 bzw. Stufe „Ruhe“)
 * - ≥ 6 Trainingstage am Stück: mind. 1 Ruhetag je Woche (Meeusen et al. 2013, ECSS/ACSM-Konsens Übertraining)
 */
export function autoRest(o: { daily: number[]; zone: AcwrZone | null; tsb: number | null; readiness: number | null; level?: string | null; afterNight?: boolean }): { rest: boolean; why: string; streak: number } {
  let streak = 0
  for (let i = o.daily.length - 2; i >= 0 && isTrainDay(o.daily[i]); i--) streak++
  // Tagschlaf nach Nachtdienst ist kürzer und flacher; Training verschiebt den Schlaf weiter (Åkerstedt 2003)
  if (o.afterNight) return { rest: true, why: 'Hol nach dem Nachtdienst heute lieber Schlaf nach, mehr als ein lockerer Spaziergang sollte es nicht sein.', streak }
  if (o.zone === 'danger' && o.level === 'reduced') return { rest: true, why: 'Die Last ist zuletzt stark gestiegen und dein Erholungswert ist nur mittelmäßig.', streak }
  if (o.tsb != null && o.tsb < -30) return { rest: true, why: `Rechnerisch bist du vom Training sehr müde (Form −${Math.abs(Math.round(o.tsb))}).`, streak }
  if (o.level === 'rest' || (o.readiness != null && o.readiness < 33)) return { rest: true, why: 'Dein Körper braucht heute Erholung.', streak }
  if (streak >= 6) return { rest: true, why: `Du hast ${streak} Tage am Stück trainiert, und mindestens ein freier Tag pro Woche ist eine gute Faustregel.`, streak }
  return { rest: false, why: '', streak }
}
