/**
 * Biometrie-Engine: reine Funktionen, keine React-/API-Abhängigkeit.
 * Alle Eingaben dürfen null/undefined sein – fehlende Werte werden übersprungen.
 */

import { dropOutliers, HRV_LN_SD_MIN, hrvMethod, hrvTrend, hrvValue, type HrvMethod, type HrvTrend } from './hrv'
import { baselineQuality, qualityInfo, type Quality, type QualityInfo } from './quality'

export type Maybe<T> = T | null | undefined

/** Normalisierter Wellness-Tag (Datum = YYYY-MM-DD) */
export interface WellnessDay {
  date: string
  hrv: number | null // rMSSD
  hrvSDNN: number | null
  restingHR: number | null
  sleepSecs: number | null
  sleepScore: number | null
  respiration: number | null
  spO2: number | null
  ctl: number | null
  atl: number | null
  weight: number | null
  vo2max: number | null
  steps: number | null
  bodyFat: number | null
  /** Etagen (Intervals: nur manche Uhren, sonst aus Health Connect) */
  floors?: number | null
  /** Intervals: 1 sehr gut … 4 schlecht */
  sleepQuality?: number | null
  avgSleepingHR?: number | null
  /** Intervals-eigene Readiness (falls die Uhr sie liefert) */
  readiness?: number | null
  rampRate?: number | null
  /** eFTP Rad aus Intervals (sportInfo) */
  eftp?: number | null
  /** subjektive Intervals-Skalen 1–4 und weitere Felder */
  stress?: number | null
  fatigue?: number | null
  soreness?: number | null
  mood?: number | null
  motivation?: number | null
  injury?: number | null
  hydration?: number | null
  hydrationVolume?: number | null
  kcalConsumed?: number | null
  carbohydrates?: number | null
  protein?: number | null
  fatTotal?: number | null
  systolic?: number | null
  diastolic?: number | null
  bloodGlucose?: number | null
  lactate?: number | null
  baevskySI?: number | null
  abdomen?: number | null
  comments?: string | null
  /** Puls je Stunde vom anderen Handy (utils/pulseCode) */
  pulse?: string
}

/** Normalisierte Aktivität */
export interface Activity {
  id: string
  date: string // YYYY-MM-DD (lokal)
  start: string // ISO lokal
  type: string
  name: string
  /** Herkunft in Intervals, z. B. GARMIN_CONNECT, UPLOAD, ZWIFT */
  source?: string | null
  durationSec: number | null
  /** Dauer mit Pausen (Uhrzeit Ende − Start) */
  elapsedSec?: number | null
  distanceM: number | null
  load: number | null // icu_training_load
  hrZoneSecs: number[] | null // Sekunden je HF-Zone (Z1..Zn)
  hrZones: number[] | null // Obergrenzen der HF-Zonen in bpm (aus Intervals zum Zeitpunkt der Aktivität)
  powerZoneSecs: number[] | null // Sekunden je Leistungszone
  powerZones: number[] | null // Obergrenzen in % FTP
  /** Sekunden im Sweet Spot (überlappt mit Z3 und Z4); null = Einheit ohne Watt, fehlt in älterem Zwischenspeicher */
  sweetSec?: number | null
  ftp: number | null
  /** von Intervals geschätzte Schwellenleistung an diesem Tag (eFTP) */
  eftp?: number | null
  /** Schwelle, die allein diese Fahrt belegt (Leistungsmodell von Intervals) */
  pmFtp?: number | null
  avgHr: number | null
  maxHr: number | null
  kcal: number | null
  np?: number | null // Normalized Power (icu_weighted_avg_watts)
  avgWatts?: number | null
  intensity?: number | null // IF in %
  ef?: number | null // Efficiency Factor
  elevationM?: number | null
  avgSpeed?: number | null // m/s
  decoupling?: number | null // Pw:HR bzw. Pa:HR in %
  cadence?: number | null
  trimp?: number | null
  vi?: number | null // Variabilitätsindex NP/AP
  rpe?: number | null
  /** in Intervals als Pendelfahrt markiert */
  commute?: boolean
  /** Rolle oder Laufband; fehlt bei Einheiten aus älterem Zwischenspeicher */
  indoor?: boolean
  gearId?: string | null
  /** Intervals „Gefühl“ 1–5 */
  feel?: number | null
  /** Ø Temperatur der Uhr in °C */
  avgTemp?: number | null
  /** Puls-Ausreißer erkannt (utils/hrQuality): Grund; Pulswerte sind dann aus Trends genommen */
  hrIssue?: string | null
  /** Original-Pulswerte bei Ausreißer, nur zur Anzeige in der Einheit */
  hrRaw?: { avgHr: number | null; maxHr: number | null; ef: number | null } | null
}

export const BASELINE_DAYS = 30
/** unter dieser Zahl an Vortagen: keine Baseline */
export const BASELINE_MIN_N = 3
/** unter dieser Zahl: Baseline „im Aufbau“ */
export const BASELINE_STABLE_N = 14

const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v)
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v))
const round1 = (v: number) => Math.round(v * 10) / 10

// Datum ↔ Tageszahl gemerkt: wird beim Start zehntausendfach gebraucht, und Date-Objekte sind langsam
const dayNo = new Map<string, number>()
const dayIso = new Map<number, string>()
export function addDaysIso(iso: string, days: number): string {
  let n = dayNo.get(iso)
  if (n === undefined) dayNo.set(iso, (n = Math.floor(Date.parse(iso + 'T12:00:00Z') / 86400000)))
  const t = n + Math.trunc(days)
  let out = dayIso.get(t)
  if (out === undefined) dayIso.set(t, (out = new Date(t * 86400000).toISOString().slice(0, 10)))
  return out
}

/* ------------------------------ Baselines ------------------------------ */

export interface Baseline {
  mean: number
  sd: number
  n: number
  /** n < BASELINE_STABLE_N */
  building: boolean
  /** HRV: Mittel und Streuung von ln(rMSSD) – Grundlage des z-Werts (rechtsschiefe Verteilung) */
  ln?: { mean: number; sd: number }
}

/** HRV zählt erst ab so vielen gültigen Vortagen in die Erholung (vorher nur Ruhepuls und Schlaf) */
export const HRV_MIN_N = 7
/** Untergrenze der Streuung: ln-HRV 0,05 (≈ 5 %), Ruhepuls 1,5 Schläge – verhindert Überreaktion bei sehr stabilen Reihen */
const RHR_SD_MIN = 1.5

/** μ/σ (Stichproben-σ) – null bei n < BASELINE_MIN_N */
export function stats(values: Maybe<number>[]): Baseline | null {
  const v = values.filter(isNum)
  const n = v.length
  if (n < BASELINE_MIN_N) return null
  const mean = v.reduce((a, b) => a + b, 0) / n
  const sd = Math.sqrt(v.reduce((a, b) => a + (b - mean) ** 2, 0) / (n - 1))
  return { mean, sd, n, building: n < BASELINE_STABLE_N }
}

/** HRV-Wert eines Tages in der Methode des Fensters (rMSSD bevorzugt, nie gemischt) */
export const hrvOf = (w: Maybe<WellnessDay>, method: HrvMethod | null = 'rmssd'): number | null => hrvValue(w, method)

const rhrOf = (w: Maybe<WellnessDay>): number | null => (w && isNum(w.restingHR) && w.restingHR > 0 ? w.restingHR : null)

/** Vortage im 30-Tage-Fenster (exklusive `date`) */
function window30(days: WellnessDay[], date: string): WellnessDay[] {
  const from = addDaysIso(date, -BASELINE_DAYS)
  return days.filter((d) => d.date >= from && d.date < date)
}

/** HRV-Baseline: nutzt dieselbe Quelle (rMSSD bzw. SDNN) wie der Tageswert */
export function hrvBaseline(days: WellnessDay[], date: string): Baseline | null {
  const win = window30(days, date)
  const method = hrvMethod([...win, ...days.filter((d) => d.date === date)])
  const v = dropOutliers(win.map((d) => hrvValue(d, method)).filter(isNum)).filter((x) => x > 0)
  const b = stats(v)
  const l = stats(v.map(Math.log))
  return b && l ? { ...b, ln: { mean: l.mean, sd: l.sd } } : b
}

export function rhrBaseline(days: WellnessDay[], date: string): Baseline | null {
  return stats(dropOutliers(window30(days, date).map(rhrOf).filter(isNum)))
}

/** z-Wert der HRV im ln-Raum (Plews et al. 2012, Eur J Appl Physiol 112:3729; Buchheit 2014, Front Physiol 5:73) */
export const hrvZ = (hrv: number, b: Baseline) => (b.ln && hrv > 0 ? (Math.log(hrv) - b.ln.mean) / Math.max(b.ln.sd, HRV_LN_SD_MIN) : (hrv - b.mean) / Math.max(b.sd, 1))
/** positiv = Ruhepuls unter Normal = gut */
export const rhrZ = (rhr: number, b: Baseline) => (b.mean - rhr) / Math.max(b.sd, RHR_SD_MIN)

/* -------------------------------- Strain ------------------------------- */

/**
 * Last je Minute und HF-Zone auf der TSS-Skala (1 h an der Schwelle = 100, also 1,67/min), Stundenwerte nach
 * Friel: Z1 30, Z2 55, Z3 70, Z4 80, Z5a 100, Z5b 120, Z5c 140. Gegen die Puls-Last von Intervals nachgerechnet
 * (39/40, 76/74, 25/27). Bei 5 Zonen steht Z5 für 5a–5c (Mittel 120).
 */
const ZONE_7 = [30, 55, 70, 80, 100, 120, 140].map((x) => x / 60)
const ZONE_5 = [30, 55, 70, 80, 120].map((x) => x / 60)

/** Load aus HF-Zonen (Sekunden), nur wenn Intervals keine Last liefert */
export function zoneLoad(zoneSecs: Maybe<number[]>): number | null {
  if (!zoneSecs?.length) return null
  const wt = zoneSecs.length > 5 ? ZONE_7 : ZONE_5
  let sum = 0
  let any = false
  zoneSecs.forEach((s, i) => {
    if (!isNum(s) || s <= 0) return
    any = true
    sum += (s / 60) * wt[Math.min(i, wt.length - 1)]
  })
  return any ? sum : null
}

export function activityLoad(a: Activity): number | null {
  if (isNum(a.load) && a.load > 0) return a.load
  return zoneLoad(a.hrZoneSecs)
}

/** Strain 0,0–21,0 */
export const strainFromLoad = (load: number) => Math.min(21, round1(6.2 * Math.log(1 + Math.max(0, load) / 22)))

const dayActsLoad = (acts: Activity[], date: string) => acts.filter((a) => a.date === date).reduce((s, a) => s + (activityLoad(a) ?? 0), 0)

/** Tages-Strain nur aus aufgezeichneten Einheiten (log ist nicht additiv → erst summieren) */
export const dayStrain = (acts: Activity[], date: string): number => strainFromLoad(dayActsLoad(acts, date))

/**
 * Last je 1.000 Schritte im Alltag. Aus 48 eigenen Spaziergängen (Okt–Dez 2026, Ø-Puls 98): Median 2,4 Last je km,
 * bei 0,75 m Schrittlänge rund 1,8 je 1.000 Schritte, gerundet 2.
 */
export const LOAD_PER_1000_STEPS = 2
/** mittlere Schrittlänge in m, um die Schritte einer aufgezeichneten Einheit abzuziehen */
export const STRIDE_WALK_M = 0.75
const STRIDE_RUN_M = 1

/** Schritte, die schon in der Last einer aufgezeichneten Einheit zu Fuß stecken */
export function recordedSteps(a: Activity): number {
  return activityLoad(a) == null ? 0 : footSteps(a) // ohne Last zählt sie selbst nicht, also bleiben ihre Schritte im Alltag
}

/** geschätzte Schritte einer Einheit zu Fuß, sonst 0 */
export function footSteps(a: Activity): number {
  const run = /Run/i.test(a.type)
  if (!run && !/Walk|Hike|Snowshoe/i.test(a.type)) return 0
  if (isNum(a.distanceM) && a.distanceM > 0) return a.distanceM / (run ? STRIDE_RUN_M : STRIDE_WALK_M)
  return ((a.durationSec ?? 0) / 60) * (run ? 160 : 100)
}

/** Last aus Alltagsschritten: Tagesschritte ohne die Schritte aufgezeichneter Läufe und Spaziergänge */
export function stepLoad(steps: Maybe<number>, acts: Activity[], date: string): number {
  if (!isNum(steps) || steps <= 0) return 0
  const rec = acts.filter((a) => a.date === date).reduce((s, a) => s + recordedSteps(a), 0)
  return (Math.max(0, steps - rec) / 1000) * LOAD_PER_1000_STEPS
}

/* -------------------------------- Schlaf ------------------------------- */

export const SLEEP_BASE_H = 8
export const SLEEP_MAX_H = 10
const DEBT_NIGHTS = 3

/** Schlafschuld (h): Summe der Defizite gegenüber 8 h in den 3 Nächten vor `date`; null = keine davon gemessen */
export function sleepDebtH(days: WellnessDay[], date: string): number | null {
  let deficit: number | null = null
  for (let i = 1; i <= DEBT_NIGHTS; i++) {
    const w = days.find((d) => d.date === addDaysIso(date, -i))
    if (w && isNum(w.sleepSecs) && w.sleepSecs > 0) deficit = (deficit ?? 0) + Math.max(0, SLEEP_BASE_H - w.sleepSecs / 3600)
  }
  return deficit
}

export interface SleepNeed {
  baseH: number
  strainH: number
  debtH: number
  totalH: number
}

/** Bedarf = 8 h + 0,05 h × gestriger Strain + Schlafschuld, max 10 h */
export function sleepNeed(yesterdayStrain: number, debtH: number): SleepNeed {
  const strainH = 0.05 * Math.max(0, yesterdayStrain)
  const totalH = Math.min(SLEEP_MAX_H, SLEEP_BASE_H + strainH + Math.max(0, debtH))
  return { baseH: SLEEP_BASE_H, strainH, debtH: Math.max(0, debtH), totalH }
}

export const sleepPerformance = (sleepSecs: number, needH: number) =>
  Math.min(100, Math.round((sleepSecs / (needH * 3600)) * 100))

/** Schlaf-% → Z: 85 % = 0, ±10 % = ±1 */
export const sleepZ = (pct: number) => clamp((pct - 85) / 10, -3, 3)

/* ------------------------------- Recovery ------------------------------ */

/** Sigmoid kalibriert: Z=0 → 65 %, Z=+1,5 → 90 %, Z=−1,5 → 30 % */
const SIG_A = Math.log(64 / 34)
const SIG_B_POS = (Math.log(89 / 9) - SIG_A) / 1.5
const SIG_B_NEG = (SIG_A - Math.log(29 / 69)) / 1.5

export function recoveryFromZ(z: number): number {
  const x = SIG_A + (z >= 0 ? SIG_B_POS : SIG_B_NEG) * z
  return clamp(Math.round(1 + 98 / (1 + Math.exp(-x))), 1, 99)
}

export type Zone = 'green' | 'yellow' | 'red'
export const recoveryZone = (pct: number): Zone => (pct >= 67 ? 'green' : pct >= 34 ? 'yellow' : 'red')

/**
 * Tagesziel als Vielfaches deiner gewohnten Tageslast (CTL, mind. 20). Obergrenze Grün 2,5: Bei gleichmäßigem
 * Training hält ein einzelner Tag bis zum 2,8-Fachen die Belastungsquote (EWMA 7/28) unter 1,3.
 * Vorher fest 14–18 = Last 188–379, das passt nur zu CTL über 100.
 */
export const TARGET_FACTOR: Record<Zone, [number, number]> = {
  green: [1.5, 2.5],
  yellow: [0.75, 1.5],
  red: [0, 0.75],
}
const TARGET_CTL_MIN = 20
export function targetStrain(zone: Zone, ctl: number | null): [number, number] {
  const base = Math.max(ctl ?? 0, TARGET_CTL_MIN)
  const [lo, hi] = TARGET_FACTOR[zone]
  return [strainFromLoad(lo * base), strainFromLoad(hi * base)]
}

/* ------------------------------ Tagesbild ------------------------------ */

export type RecoveryStatus = 'ok' | 'building' | 'baseline' | 'nodata'

export interface DayMetrics {
  date: string
  hrv: number | null
  restingHR: number | null
  hrvBase: Baseline | null
  rhrBase: Baseline | null
  hrvZ: number | null
  rhrZ: number | null
  sleepSecs: number | null
  need: SleepNeed
  /** fehlender Schlaf der 3 Nächte davor (nur für das Gefühl im Coach) */
  debt3H: number | null
  sleepPct: number | null
  recovery: number | null
  /** ok = stabil · building = Baseline im Aufbau (<14 T.) · baseline = zu wenig Historie · nodata = kein HRV/RHR heute */
  status: RecoveryStatus
  zone: Zone | null
  /** Tageslast: Einheiten und Alltagsschritte */
  strain: number
  /** nur aufgezeichnete Einheiten (Schlafbedarf, Energie-Akku, aktive Tage) */
  trainStrain: number
  /** Last aus Alltagsschritten */
  stepLoad: number
  target: [number, number] | null
  respiration: number | null
  spO2: number | null
  hrvMethod: HrvMethod | null
  hrvTrend: HrvTrend | null
  /** Beitrag je Faktor zur Erholung (gewichteter z-Wert, Summe = Gesamt-z) */
  factors: RecoveryFactor[]
  quality: { recovery: QualityInfo; sleep: QualityInfo; strain: QualityInfo }
}

export interface RecoveryFactor {
  key: 'hrv' | 'rhr' | 'sleep'
  label: string
  weight: number
  z: number
  /** w·z / Σw */
  contribution: number
}

const Z_CLAMP = 3

/** persönliche Gewichtung (utils/calibrate), sonst Standard 50/35/15 */
let W_REC = { hrv: 0.5, rhr: 0.35, sleep: 0.15 }
let W_VER = 0
let W_OWN = false
export function setRecoveryWeights(w: { hrv: number; rhr: number; sleep: number } | null) {
  const n = w ?? { hrv: 0.5, rhr: 0.35, sleep: 0.15 }
  if (n.hrv === W_REC.hrv && n.rhr === W_REC.rhr && n.sleep === W_REC.sleep) return
  W_REC = n
  W_OWN = w != null
  W_VER++
}
export const recoveryWeightsVersion = () => W_VER

export function computeDay(days: WellnessDay[], acts: Activity[], date: string): DayMetrics {
  const w = days.find((d) => d.date === date)
  const method = hrvMethod([...window30(days, date), ...(w ? [w] : [])])
  const hrv = hrvOf(w, method)
  const rhr = rhrOf(w)
  const hrvBase = hrvBaseline(days, date)
  const rhrBase = rhrBaseline(days, date)
  const hz = hrv != null && hrvBase && hrvBase.n >= HRV_MIN_N ? clamp(hrvZ(hrv, hrvBase), -Z_CLAMP, Z_CLAMP) : null
  const rz = rhr != null && rhrBase ? clamp(rhrZ(rhr, rhrBase), -Z_CLAMP, Z_CLAMP) : null

  // Schlafschuld zählt NICHT in den Bedarf des Erholungswerts (sonst doppelt: Schlafkonto + Erholung); Schuld nur im Schlafkonto
  const need = sleepNeed(dayStrain(acts, addDaysIso(date, -1)), 0)
  const sleepSecs = w && isNum(w.sleepSecs) && w.sleepSecs > 0 ? w.sleepSecs : null
  const sleepPct = sleepSecs != null ? sleepPerformance(sleepSecs, need.totalH) : null

  let recovery: number | null = null
  let factors: RecoveryFactor[] = []
  let status: RecoveryStatus
  if (hrv == null && rhr == null) status = 'nodata'
  else if (hz == null && rz == null) status = 'baseline'
  else {
    // fehlende Komponenten → Gewichte renormieren (Basis 50/35/15, ohne Schlaf 60/40)
    const parts: [RecoveryFactor['key'], string, number, number][] = []
    if (sleepPct != null) {
      if (hz != null) parts.push(['hrv', 'HRV', W_REC.hrv, hz])
      if (rz != null) parts.push(['rhr', 'Ruhepuls', W_REC.rhr, rz])
      parts.push(['sleep', 'Schlaf', W_REC.sleep, sleepZ(sleepPct)])
    } else {
      // ohne Schlaf: Verhältnis HRV : Ruhepuls bleibt (Standard 60/40)
      if (hz != null) parts.push(['hrv', 'HRV', W_OWN ? W_REC.hrv : 0.6, hz])
      if (rz != null) parts.push(['rhr', 'Ruhepuls', W_OWN ? W_REC.rhr : 0.4, rz])
    }
    const wSum = parts.reduce((s, p) => s + p[2], 0)
    factors = parts.map(([key, label, weight, z]) => ({ key, label, weight: weight / wSum, z, contribution: (weight * z) / wSum }))
    const z = factors.reduce((s, f) => s + f.contribution, 0)
    recovery = recoveryFromZ(z)
    const used = [hz != null ? hrvBase : null, rz != null ? rhrBase : null].filter((b): b is Baseline => b != null)
    status = used.some((b) => b.building) ? 'building' : 'ok'
  }
  const zone = recovery != null ? recoveryZone(recovery) : null
  // Stand vom Vortag: das Ziel soll nicht mit der Einheit von heute mitwandern
  const ctl = days.reduce<WellnessDay | null>((b, d) => (d.ctl != null && d.date < date && (!b || d.date > b.date) ? d : b), null)?.ctl ?? w?.ctl ?? null
  const dayActs = acts.filter((a) => a.date === date)
  const fromSteps = stepLoad(w?.steps, acts, date)
  const methodNote = method === 'sdnn' ? 'HRV nur als SDNN vorhanden (nicht mit rMSSD vergleichbar)' : null
  const recQ: [Quality, string | null][] =
    recovery == null
      ? [['insufficient', hrv == null && rhr == null ? 'Heute keine HRV und kein Ruhepuls' : 'Noch keine persönliche Baseline (mind. 3 Vortage)']]
      : [
          [hz == null ? 'limited' : baselineQuality(hrvBase?.n), hz == null ? (hrv != null ? `HRV erst ab ${HRV_MIN_N} Messtagen (bisher ${hrvBase?.n ?? 0}): nur Ruhepuls und Schlaf` : 'Keine HRV heute: nur Ruhepuls und Schlaf') : `HRV-Baseline aus ${hrvBase?.n ?? 0} Tagen`],
          [rz == null ? 'medium' : baselineQuality(rhrBase?.n), rz == null ? 'Kein Ruhepuls heute' : `Ruhepuls-Baseline aus ${rhrBase?.n ?? 0} Tagen`],
          [sleepPct == null ? 'medium' : 'high', sleepPct == null ? 'Keine Schlafdaten: Schlaf fließt nicht ein' : null],
          [methodNote ? 'medium' : 'high', methodNote],
        ]
  const sleepQ: [Quality, string | null][] = sleepSecs == null
    ? [['insufficient', 'Keine Schlafdauer für diese Nacht']]
    : [
        ['medium', 'Ohne Bett- und Aufstehzeit: keine Schlafeffizienz, keine Schlafphasen'],
      ]
  const strainQ: [Quality, string | null][] = dayActs.length === 0
    ? [['high', null]]
    : [[dayActs.every((a) => isNum(a.load) || (a.hrZoneSecs?.length ?? 0) > 0) ? 'high' : 'limited', 'Einheit ohne Load und ohne Pulszonen: zählt nicht']]

  return {
    date,
    hrv,
    restingHR: rhr,
    hrvBase,
    rhrBase,
    hrvZ: hz,
    rhrZ: rz,
    sleepSecs,
    need,
    debt3H: sleepDebtH(days, date),
    sleepPct,
    recovery,
    status,
    zone,
    strain: strainFromLoad(dayActsLoad(acts, date) + fromSteps),
    trainStrain: dayStrain(acts, date),
    stepLoad: fromSteps,
    target: zone ? targetStrain(zone, ctl) : null,
    respiration: w && isNum(w.respiration) ? w.respiration : null,
    spO2: w && isNum(w.spO2) ? w.spO2 : null,
    hrvMethod: method,
    hrvTrend: hrvTrend(days, date),
    factors,
    quality: { recovery: qualityInfo(recQ), sleep: qualityInfo(sleepQ), strain: qualityInfo(strainQ) },
  }
}
