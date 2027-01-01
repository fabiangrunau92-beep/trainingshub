/**
 * Fitness-Alter ("Healthspan") und Alterungsgeschwindigkeit ("Pace of Aging").
 *
 * Modell: Gompertz-Gesetz – Sterblichkeit steigt um ~10 %/Jahr (c = ln 1,1).
 * Je Biomarker i: Hazard Ratio HR_i aus Dosis-Wirkungs-Kurve gegen einen Neutralpunkt,
 * Alters-Delta t_i = ln(HR_i) / c, dekorreliert mit w_i:
 *   FitnessAge = ChronoAge + Σ w_i · t_i
 *
 * Alle Kurven arbeiten im Log-Raum (lnHR), sind stetig und an den Enden gekappt.
 * Eigene Umsetzung auf Basis öffentlicher Epidemiologie, keine proprietären Daten.
 */

import type { Activity, WellnessDay } from './biometricsEngine'
import type { Quality } from './quality'
export const GOMPERTZ_C = Math.log(1.1)

export type Sex = 'M' | 'F'

export type MetricKey = 'sleep' | 'consistency' | 'steps' | 'zone13' | 'zone45' | 'strength' | 'vo2max' | 'rhr' | 'lbm'

export const METRICS: MetricKey[] = ['sleep', 'consistency', 'steps', 'zone13', 'zone45', 'strength', 'vo2max', 'rhr', 'lbm']

/** Durchschnittswerte über ein Zeitfenster (Minuten pro WOCHE bei den Trainingsmetriken) */
export interface HealthspanInputs {
  sleep: number | null // h/Nacht
  consistency: number | null // %
  steps: number | null // Schritte/Tag
  zone13: number | null // min/Woche, 40–80 % HFR
  zone45: number | null // min/Woche, 80–100 % HFR
  strength: number | null // min/Woche
  vo2max: number | null // ml/kg/min
  rhr: number | null // bpm im Schlaf
  lbm: number | null // fettfreie Masse in %
}

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v))
const lerp = (a: number, b: number, f: number) => a + (b - a) * clamp(f, 0, 1)
/** stückweise lineare Interpolation über [x, y]-Stützstellen */
function interp(pts: [number, number][], x: number): number {
  if (x <= pts[0][0]) return pts[0][1]
  for (let i = 1; i < pts.length; i++) if (x <= pts[i][0]) return lerp(pts[i - 1][1], pts[i][1], (x - pts[i - 1][0]) / (pts[i][0] - pts[i - 1][0]))
  return pts[pts.length - 1][1]
}

/* --------------------------- Neutralpunkte (t_i = 0) --------------------------- */

export function neutral(k: MetricKey, age: number, sex: Sex): number {
  switch (k) {
    case 'sleep':
      return 7
    case 'consistency':
      return 70
    case 'steps':
      return interp([[50, 8000], [60, 5600]], age)
    case 'zone13':
      return interp([[40, 85], [70, 70]], age)
    case 'zone45':
      return interp([[40, 8.5], [70, 7]], age)
    case 'strength':
      return 40
    case 'vo2max':
      return sex === 'F'
        ? interp([[25, 40], [30, 38], [40, 34], [50, 30], [60, 27], [70, 25], [80, 22], [90, 20], [100, 18]], age)
        : interp([[25, 46], [30, 44], [40, 40], [50, 36], [60, 32], [70, 29], [80, 26], [90, 23], [100, 21]], age)
    case 'rhr':
      return sex === 'F' ? 64 : 60
    case 'lbm':
      // ab 30 J. ~0,1 %-Punkte pro Jahr niedriger
      return (sex === 'F' ? 67 : 80) - 0.1 * Math.max(0, age - 30)
  }
}

/* ------------------------- Dosis-Wirkungs-Kurven (lnHR) ------------------------- */

const LN = {
  shortSleep: Math.log(1.12), // je Stunde unter 7 h
  consistency10: Math.log(1.08), // je 10 %-Punkte Abweichung
  stepsA: 3 * Math.log(0.77), // degressiv: Steigung ≈ −23 %/1.000 bei ~2.000 Schritten
  zone13B: Math.log(0.7) / Math.log(1 + 150 / 30), // 150 min ≈ −30 % vs. 0 min
  zone45C: Math.log(0.7) / Math.log(1 + 60 / 5), // steil am Anfang, 60 min ≈ −30 %
  strengthD: Math.log(0.85) / Math.log(1 + 120 / 20), // 120 min ≈ −15 %
  vo2PerMl: Math.log(0.87) / 3.5, // −13 % je MET
  rhrLin: Math.log(1.09) / 10, // +9 % je 10 bpm …
  rhrQuad: (Math.log(3) - (Math.log(1.09) / 10) * 30) / 900, // … konvex bis ~3× bei +30 bpm
  lbmPerPct: Math.log(0.98), // −2 % je %-Punkt fettfreie Masse
}

const degressive = (x: number, k: number, scale: number, cap: number) => k * Math.log(1 + clamp(x, 0, cap) / scale)

/** lnHR des Biomarkers gegenüber seinem Neutralpunkt */
export function lnHazard(k: MetricKey, v: number, age: number, sex: Sex): number {
  const n = neutral(k, age, sex)
  switch (k) {
    case 'sleep': {
      if (v < 7) return LN.shortSleep * Math.min(7 - v, 2.5)
      if (v > 9) return 0 // kein Malus für Langschläfer (Reverse Causality)
      // kleiner Bonus im Fenster, max. −0,5 J. bei 7,5–8 h
      const bonus = v <= 7.5 ? (v - 7) / 0.5 : v <= 8 ? 1 : (9 - v) / 1
      return -0.5 * GOMPERTZ_C * bonus || 0
    }
    case 'consistency':
      return (-LN.consistency10 * (clamp(v, 30, 100) - n)) / 10
    case 'steps':
      return degressive(v, LN.stepsA, 1000, 10000) - degressive(n, LN.stepsA, 1000, 10000)
    case 'zone13':
      return degressive(v, LN.zone13B, 30, 300) - degressive(n, LN.zone13B, 30, 300)
    case 'zone45':
      return degressive(v, LN.zone45C, 5, 60) - degressive(n, LN.zone45C, 5, 60)
    case 'strength':
      return degressive(v, LN.strengthD, 20, 120) - degressive(n, LN.strengthD, 20, 120)
    case 'vo2max':
      return LN.vo2PerMl * clamp(v - n, -20, 20)
    case 'rhr': {
      const d = clamp(v - n, 0, 40)
      return LN.rhrLin * d + LN.rhrQuad * d * d
    }
    case 'lbm':
      return LN.lbmPerPct * clamp(v - n, -20, 10)
  }
}

/** rohes Alters-Delta in Jahren */
export const rawDelta = (k: MetricKey, v: number, age: number, sex: Sex) => lnHazard(k, v, age, sex) / GOMPERTZ_C

/* ----------------------------- SEM-Gewichte w_i ----------------------------- */

/**
 * Basisgewichte nach geschätzter Überlappung mit den anderen Markern:
 * VO2max, Ruhepuls und Cardio-Minuten messen viel Gemeinsames (niedrig),
 * Schlaf und Kraft sind eigenständiger (hoch).
 */
const BASE_W: Record<MetricKey, number> = {
  sleep: 0.85,
  consistency: 0.8,
  steps: 0.65,
  zone13: 0.65,
  zone45: 0.7,
  strength: 0.8,
  vo2max: 0.7,
  rhr: 0.65,
  lbm: 0.75,
}

/** Referenz: 30-jähriger Mann → 28,4 Jahre (Δ −1,6) */
export const REFERENCE: { age: number; sex: Sex; inputs: HealthspanInputs; target: number } = {
  age: 30,
  sex: 'M',
  inputs: { sleep: 7, consistency: 67, steps: 10900, zone13: 141, zone45: 6, strength: 46, vo2max: 46.8, rhr: 58, lbm: 81 },
  target: -1.6,
}

/** Gemeinsamer Skalierungsfaktor κ, so dass der Referenzdatensatz exakt −1,6 Jahre ergibt */
export const KAPPA = (() => {
  const { age, sex, inputs, target } = REFERENCE
  const sum = METRICS.reduce((s, k) => s + BASE_W[k] * rawDelta(k, inputs[k] as number, age, sex), 0)
  return target / sum
})()

export const WEIGHTS: Record<MetricKey, number> = Object.fromEntries(METRICS.map((k) => [k, BASE_W[k] * KAPPA])) as Record<MetricKey, number>

/* ------------------------------ Fitness-Alter ------------------------------ */

export type Contributions = Record<MetricKey, number | null>

export function fitnessAgeFrom(inputs: HealthspanInputs, age: number, sex: Sex): { fitnessAge: number; ageDelta: number; rawDelta: number; contributions: Contributions } {
  const contributions = {} as Contributions
  let delta = 0
  for (const k of METRICS) {
    const v = inputs[k]
    if (v == null || !Number.isFinite(v)) {
      contributions[k] = null // fehlender Wert = kein Einfluss (t_i = 0)
      continue
    }
    const c = WEIGHTS[k] * rawDelta(k, v, age, sex)
    contributions[k] = Math.round(c * 100) / 100
    delta += c
  }
  return { fitnessAge: Math.round((age + delta) * 10) / 10, ageDelta: Math.round(delta * 10) / 10, rawDelta: delta, contributions }
}

/* ------------------------- Tageswerte → Fenster ------------------------- */

/** Ein Tag; Trainingsminuten sind Minuten DIESES Tages */
export interface HealthDay {
  date: string
  sleepH: number | null
  consistency: number | null
  steps: number | null
  zone13Min: number
  zone45Min: number
  strengthMin: number
  vo2max: number | null
  rhr: number | null
  lbm: number | null
}

/** gültiger Tag = Gerät getragen (Schlaf oder Ruhepuls oder Schritte vorhanden) */
export const isValidDay = (d: HealthDay) => d.sleepH != null || d.rhr != null || d.steps != null

/** Schritte, Ruhepuls und Schlaf eines Tages aus Health Connect */
export interface HcFill { steps?: number; rhr?: number; sleepMin?: number }

/** Tageswerte: Intervals zuerst, Lücken aus Health Connect. Schritte: der höhere Wert, wie in der Schritte-Kachel (ein früher Abgleich ist nur ein Teil des Tages) */
export function dayValues(w: WellnessDay | undefined, hc: HcFill | undefined): { sleepH: number | null; steps: number | null; rhr: number | null } {
  return {
    sleepH: w?.sleepSecs ? w.sleepSecs / 3600 : hc?.sleepMin ? hc.sleepMin / 60 : null,
    steps: Math.max(w?.steps ?? 0, hc?.steps ?? 0) || (w?.steps ?? hc?.steps ?? null),
    rhr: w?.restingHR ?? hc?.rhr ?? null,
  }
}

const Z1_SPREAD = 15
/**
 * Minuten einer Einheit bei 40–80 % (mod) und ab 80 % (hard) der Herzfrequenzreserve. Die Pulszonen aus Intervals haben andere
 * Grenzen, deshalb wird jede Zone anteilig auf die Reserve umgelegt (gleichmäßig innerhalb der Zone). Zone 1 hat keine
 * Untergrenze: Ihre Mitte folgt aus dem Durchschnittspuls. So zählt ein ruhiger Spaziergang unter 40 % nicht als Training.
 * Ohne Zonengrenzen, Ruhe- oder Maximalpuls bleibt die grobe Regel Zone 1–3 / ab Zone 4.
 */
export function reserveMinutes(a: Pick<Activity, 'hrZoneSecs' | 'hrZones' | 'avgHr'>, rest: number | null, max: number | null): { mod: number; hard: number } {
  const z = a.hrZoneSecs
  if (!z) return { mod: 0, hard: 0 }
  const b = a.hrZones
  if (!b || b.length < z.length - 1 || rest == null || max == null || max - rest < 40) {
    const sum = (l: number[]) => l.reduce((s, x) => s + x, 0) / 60
    return { mod: sum(z.slice(0, 3)), hard: sum(z.slice(3)) }
  }
  const L = rest + 0.4 * (max - rest)
  const H = rest + 0.8 * (max - rest)
  const top = (i: number) => Math.min(b[i] ?? max, Math.max(max, b[i - 1] ?? 0))
  const total = z.reduce((s, x) => s + x, 0)
  const above = z.slice(1).reduce((s, x, i) => s + (x * (b[i] + top(i + 1))) / 2, 0)
  const mid1 = a.avgHr && z[0] > 0 ? (a.avgHr * total - above) / z[0] : (rest + b[0]) / 2
  // eigene Annahme: In Zone 1 liegt der Puls bis zu 15 Schläge um ihre Mitte
  const low1 = clamp(mid1 - Z1_SPREAD, rest, b[0])
  const top1 = clamp(mid1 + Z1_SPREAD, rest, b[0])
  let mod = 0
  let hard = 0
  z.forEach((s, i) => {
    const lo = i ? b[i - 1] : low1
    const hi = i ? top(i) : top1
    const over = (x: number) => (hi > lo ? clamp((hi - x) / (hi - lo), 0, 1) : lo >= x ? 1 : 0)
    hard += (s * over(H)) / 60
    mod += (s * (over(L) - over(H))) / 60
  })
  return { mod, hard }
}

const mean = (v: (number | null)[]) => {
  const n = v.filter((x): x is number => x != null && Number.isFinite(x))
  return n.length ? n.reduce((a, b) => a + b, 0) / n.length : null
}

/**
 * Durchschnitte über die gültigen Tage. Trainingsminuten dagegen über ALLE Kalendertage: Einheiten stehen auch an Tagen
 * ohne Schlaf- oder Schrittwerte in den Daten, eine Messlücke darf das Wochenpensum also weder kürzen noch strecken.
 */
export function windowInputs(days: HealthDay[]): HealthspanInputs {
  const v = days.filter(isValidDay)
  const perWeek = (f: (d: HealthDay) => number) => { const sum = days.reduce((s, d) => s + f(d), 0); return v.length || sum > 0 ? (sum / days.length) * 7 : null }
  return {
    sleep: mean(v.map((d) => d.sleepH)),
    consistency: mean(v.map((d) => d.consistency)),
    steps: mean(v.map((d) => d.steps)),
    zone13: perWeek((d) => d.zone13Min),
    zone45: perWeek((d) => d.zone45Min),
    strength: perWeek((d) => d.strengthMin),
    vo2max: mean(v.map((d) => d.vo2max)),
    rhr: mean(v.map((d) => d.rhr)),
    lbm: mean(v.map((d) => d.lbm)),
  }
}

export const MIN_VALID_30 = 21
export const FULL_CONFIDENCE_DAYS = 90
export const MAX_WINDOW = 180

export type HealthspanStatus = 'OK' | 'INSUFFICIENT_DATA'

export interface HealthspanResult {
  status: HealthspanStatus
  /** bei INSUFFICIENT_DATA: Werte aus den vorhandenen Tagen */
  fitnessAge: number
  ageDelta: number
  paceOfAging: number
  contributions: Contributions
  inputs: HealthspanInputs
  inputs30: HealthspanInputs
  validDays30: number
  validDays180: number
  /** 0–1: Schlaf, Schritte und Ruhepuls zählen je zu einem Drittel, jeder voll ab 90 gemessenen Tagen */
  confidence: number
}

/**
 * Fitness-Alter aus bis zu 180 Tagen, Pace of Aging aus 30 vs. 180 Tagen.
 * `days` aufsteigend sortiert, letzter Eintrag = Stichtag.
 */
export function computeHealthspan(days: HealthDay[], age: number, sex: Sex, fallback: Partial<HealthspanInputs> = {}): HealthspanResult {
  const win180 = days.slice(-MAX_WINDOW)
  const win30 = days.slice(-30)
  const valid30 = win30.filter(isValidDay).length
  const valid180 = win180.filter(isValidDay).length
  const withFallback = (i: HealthspanInputs): HealthspanInputs => {
    const o = { ...i }
    for (const k of METRICS) if (o[k] == null && fallback[k] != null) o[k] = fallback[k] as number
    return o
  }
  const inputs = withFallback(windowInputs(win180))
  const inputs30 = withFallback(windowInputs(win30))
  const cur = fitnessAgeFrom(inputs, age, sex)
  // Projektion: 6 Monate mit den 30-Tage-Werten, chronologisch +0,5 Jahre
  const proj = fitnessAgeFrom(inputs30, age + 0.5, sex)
  const pace = clamp((0.5 + proj.rawDelta - cur.rawDelta) / 0.5, -1, 3)
  return {
    status: valid30 >= MIN_VALID_30 ? 'OK' : 'INSUFFICIENT_DATA',
    fitnessAge: cur.fitnessAge,
    ageDelta: cur.ageDelta,
    paceOfAging: Math.round(pace * 10) / 10,
    contributions: cur.contributions,
    inputs,
    inputs30,
    validDays30: valid30,
    validDays180: valid180,
    confidence: (['sleepH', 'steps', 'rhr'] as const).reduce((s, k) => s + Math.min(1, win180.filter((d) => d[k] != null).length / FULL_CONFIDENCE_DAYS), 0) / 3,
  }
}

/* ------------------------------ Schlafkonsistenz ------------------------------ */

/**
 * Ersatz-Konsistenz, solange keine Einschlaf-/Aufwachzeiten vorliegen:
 * 100 % minus relative Abweichung der Schlafdauer vom Schnitt der 4 Vornächte (×200), 0–100.
 */
export function consistencyProxy(sleepH: number | null, prev4: (number | null)[]): number | null {
  const m = mean(prev4)
  if (sleepH == null || m == null || prev4.filter((x) => x != null).length < 2) return null
  return clamp(Math.round(100 - (Math.abs(sleepH - m) / m) * 200), 0, 100)
}

/**
 * Unsicherheit des Fitness-Alters (keine Scheingenauigkeit):
 * Grundspanne ±1 Jahr, +4 Jahre bei wenig Daten (skaliert mit 1 − confidence),
 * +1,5 Jahre wenn VO2max nur geschätzt ist (Schätzfehler der Formeln ca. ±10 %).
 */
export function healthspanUncertainty(h: Pick<HealthspanResult, 'confidence' | 'status'>, vo2Measured: boolean): { spread: number; quality: Quality } {
  const spread = Math.round((1 + 4 * (1 - h.confidence) + (vo2Measured ? 0 : 1.5)) * 10) / 10
  const quality: Quality = h.status === 'INSUFFICIENT_DATA' ? 'insufficient' : h.confidence >= 1 ? (vo2Measured ? 'high' : 'medium') : h.confidence >= 0.5 ? 'medium' : 'limited'
  return { spread, quality }
}
