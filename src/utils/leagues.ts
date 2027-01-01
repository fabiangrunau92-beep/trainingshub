/**
 * Ligen je Bereich (0–100 Punkte → 12 Stufen à 8,3 Punkte).
 * Jede Wertung nutzt einen 28-Tage-Zeitraum, damit Auf- und Abstieg Bewegung zeigen, aber nicht zappeln.
 * Grundlagen je Bereich stehen an der Funktion. Fehlen Daten, gibt es keine Wertung (null).
 */
import { addDaysIso, type Activity } from './biometricsEngine'
import { HARD_HR } from './criticalSpeed'
import { SPORT_RE } from './sport'

export const TIERS = 12
const SPORT = ['Einsteiger', 'Gelegenheitssportler', 'Freizeitsportler', 'Hobbysportler', 'Engagierter Hobbysportler', 'Ambitionierter Hobbysportler', 'Amateursportler', 'Ambitionierter Amateur', 'Wettkampfsportler', 'Leistungssportler', 'Elite', 'Profi']
const SLEEP = ['Schlafneuling', 'Unsteter Schläfer', 'Unruhiger Schläfer', 'Gelegenheitsschläfer', 'Solider Schläfer', 'Regelmäßiger Schläfer', 'Erholsamer Schläfer', 'Guter Schläfer', 'Sehr guter Schläfer', 'Schlafkünstler', 'Schlafmeister', 'Schlaf-Elite']
// Namen für die Werte, nicht für den Zustand des Körpers (Regel des Coaches: nie „ausgelaugt“ oder „gut erholt“ behaupten)
const RECOVERY = ['Ganz am Anfang', 'Erste Schritte', 'Im Kommen', 'Wechselhaft', 'Auf gutem Weg', 'Stabil', 'Solide', 'Gute Werte', 'Sehr gute Werte', 'Robust', 'Top-Werte', 'Spitzenwerte']
export const LEAGUE_COLORS = ['#8A94A6', '#7FA7B8', '#6BC3D3', '#55C2A8', '#4CC38A', '#7CC36A', '#A7C45A', '#4E9FE0', '#7D8CE8', '#A98BE8', '#D59BE0', '#E3B05F']

export type Domain = 'fitness' | 'sleep' | 'recovery' | 'training' | 'run' | 'ride'
export const DOMAIN_LABEL: Record<Domain, string> = { fitness: 'Gesamtfitness', sleep: 'Schlaf', recovery: 'Erholung', training: 'Trainingssteuerung', run: 'Laufen', ride: 'Radfahren' }
export const tierNames = (d: Domain) => (d === 'sleep' ? SLEEP : d === 'recovery' ? RECOVERY : SPORT)
/** Untergrenze (Punkte) einer Stufe */
export const tierMin = (i: number) => (i * 100) / TIERS

export interface Part {
  k: string
  label: string
  /** 0–1 */
  v: number
  w: number
  /** Anzeige des Rohwerts */
  raw: string
}

export interface Standing {
  score: number
  league: number
  name: string
  /** 0–10 innerhalb der Liga */
  inLeague: number
  zone: 'up' | 'down' | 'mid'
  parts: Part[]
}

export const clamp01 = (v: number) => Math.max(0, Math.min(1, v))
const mean = (v: number[]) => (v.length ? v.reduce((a, b) => a + b, 0) / v.length : 0)
const sd = (v: number[]) => {
  if (v.length < 2) return 0
  const m = mean(v)
  return Math.sqrt(v.reduce((a, b) => a + (b - m) ** 2, 0) / (v.length - 1))
}
/** Standardnormal-Verteilungsfunktion (Abramowitz-Stegun) */
export function phi(z: number) {
  const t = 1 / (1 + 0.2316419 * Math.abs(z))
  const d = 0.3989423 * Math.exp((-z * z) / 2)
  const p = d * t * (0.3193815 + t * (-0.3565638 + t * (1.781478 + t * (-1.821256 + t * 1.330274))))
  return z > 0 ? 1 - p : p
}

export function standing(parts: Part[], d: Domain = 'fitness'): Standing | null {
  if (!parts.length) return null
  const ws = parts.reduce((s, p) => s + p.w, 0)
  const score = Math.min(99.9, (parts.reduce((s, p) => s + clamp01(p.v) * p.w, 0) / ws) * 100)
  const step = 100 / TIERS
  const league = Math.min(TIERS - 1, Math.floor(score / step))
  const inLeague = ((score - league * step) / step) * 10
  return { score, league, name: tierNames(d)[league], inLeague, zone: inLeague >= 8 && league < TIERS - 1 ? 'up' : inLeague < 2 && league > 0 ? 'down' : 'mid', parts }
}

/** aufgerundet, damit der genannte Wert sicher reicht */
const up1 = (v: number) => f1(Math.ceil(v * 10 - 1e-9) / 10)

/** Rohwert, der zu einem Teilwert (0–1) gehört; nur für Teile, die du selbst beeinflussen kannst */
const RAW_AT: Record<string, (v: number) => string> = {
  'run.km': (v) => `${Math.ceil(v * 70)} km pro Woche`,
  'run.n': (v) => `${up1(v * 5)} Läufe pro Woche`,
  'ride.h': (v) => `${up1(v * 15)} Stunden Rad pro Woche`,
  'ride.ctl': (v) => `${Math.ceil(v * 110)} Fitnesspunkte`,
  'ride.wkg': (v) => `${up1(1.5 + v * 4)} Watt je kg`,
  'training.freq': (v) => `${up1(v * 6)} Einheiten pro Woche`,
  'training.ctl': (v) => `${Math.ceil(v * 100)} Fitnesspunkte`,
  'sleep.dur': (v) => `${Math.ceil(75 + v * 25)} % deines Schlafziels im Schnitt`,
  'sleep.hit': (v) => `${Math.ceil(v * 100)} % der Nächte im Ziel`,
}
const FITNESS = ['sport1', 'sport2', 'training', 'sleep']

/** Was genau zur nächsten Stufe fehlt, je Teil für sich gerechnet (alles andere bleibt gleich); das Nächstliegende zuerst */
export function nextSteps(s: Standing, d: Domain): string[] {
  if (s.league >= TIERS - 1) return []
  const ws = s.parts.reduce((a, p) => a + p.w, 0)
  const miss = (tierMin(s.league + 1) - s.score) / 100
  return s.parts
    .map((p) => ({ p, v: clamp01(p.v) + (miss * ws) / p.w, at: d === 'fitness' ? (FITNESS.includes(p.k) ? (v: number) => `${p.label} auf ${Math.ceil(v * 100)} Punkte` : undefined) : RAW_AT[`${d}.${p.k}`] }))
    .filter((x) => x.at && x.v <= 1)
    .sort((a, b) => a.v - a.p.v - (b.v - b.p.v))
    .slice(0, 2)
    .map((x) => x.at!(x.v))
}

/**
 * Gesamtfitness: stärkere Ausdauersportart 35 %, zweite 15 %, Trainingssteuerung 20 %,
 * Erholung 15 %, Schlaf 15 % – fehlende Bereiche werden herausgerechnet.
 */
export function fitnessParts(s: Partial<Record<Domain, Standing | null>>): Part[] {
  const sports = [s.run, s.ride].filter((x): x is Standing => !!x).sort((a, b) => b.score - a.score)
  const out: Part[] = []
  const add = (k: string, label: string, st: Standing | null | undefined, w: number) => st && out.push({ k, label, v: st.score / 100, w, raw: `${Math.round(st.score)} · ${st.name}` })
  add('sport1', sports[0] === s.run ? 'Laufen' : 'Radfahren', sports[0], 0.35)
  add('sport2', sports[1] === s.run ? 'Laufen' : 'Radfahren', sports[1], 0.15)
  add('training', 'Trainingssteuerung', s.training, 0.2)
  add('recovery', 'Erholung', s.recovery, 0.15)
  add('sleep', 'Schlaf', s.sleep, 0.15)
  return out
}

export interface Row {
  date: string
  hrv: number | null
  rhr: number | null
  sleepH: number | null
  recovery: number | null
  load: number
  ctl: number | null
}

const win = (rows: Row[], end: string, n = 28) => rows.filter((r) => r.date > addDaysIso(end, -n) && r.date <= end)
const f1 = (v: number) => v.toFixed(1).replace('.', ',')

/**
 * Schlaf: Dauer vs. Ziel (AASM: ≥ 7 h), Regelmäßigkeit (Streuung der Dauer; Phillips 2017, Windred 2024:
 * Regelmäßigkeit sagt Gesundheit stärker voraus als Dauer), Anteil Nächte ≥ Ziel.
 */
export function sleepParts(rows: Row[], end: string, goalH: number): Part[] {
  const h = win(rows, end).map((r) => r.sleepH).filter((x): x is number => x != null && x > 0)
  if (h.length < 7) return []
  const adequacy = mean(h.map((x) => Math.min(1, x / goalH)))
  const s = sd(h)
  const hit = h.filter((x) => x >= goalH - 0.25).length / h.length
  return [
    // 75 % vom Ziel = 0, 100 % = 1
    { k: 'dur', label: 'Dauer vs. Ziel', v: (adequacy - 0.75) / 0.25, w: 0.45, raw: `${Math.round(adequacy * 100)} %` },
    // Streuung 2 h = 0, 0,25 h = 1
    { k: 'reg', label: 'Regelmäßigkeit', v: 1 - (s - 0.25) / 1.75, w: 0.3, raw: `± ${f1(s)} h` },
    { k: 'hit', label: 'Nächte im Ziel', v: hit, w: 0.25, raw: `${Math.round(hit * 100)} %` },
  ]
}

/** Altersnorm nächtliche rMSSD (Median, ms) – grob nach Nunan 2010, Tegegne 2020, Wearable-Nachtwerte */
export const hrvNorm = (age: number) => Math.max(22, 62 - 0.75 * (age - 20))

/**
 * Erholung: HRV-Perzentil zur Altersnorm (log-normal, σ = 0,45), Ruhepuls-Perzentil
 * (Norm 64 ± 9 bpm, niedriger = besser), Ø Erholung und HRV-Stabilität (CV, Plews 2012).
 */
export function recoveryParts(rows: Row[], end: string, age: number | null): Part[] {
  const w = win(rows, end)
  const hrv = w.map((r) => r.hrv).filter((x): x is number => x != null && x > 0)
  const rhr = w.map((r) => r.rhr).filter((x): x is number => x != null && x > 0)
  const rec = w.map((r) => r.recovery).filter((x): x is number => x != null)
  const out: Part[] = []
  if (hrv.length >= 7) {
    const lnm = mean(hrv.map(Math.log))
    const pct = phi((lnm - Math.log(hrvNorm(age ?? 35))) / 0.45)
    out.push({ k: 'hrv', label: 'HRV zur Altersnorm', v: pct, w: 0.35, raw: `${Math.round(Math.exp(lnm))} ms · P${Math.round(pct * 100)}` })
    const cv = (sd(hrv.map(Math.log)) / lnm) * 100
    out.push({ k: 'cv', label: 'HRV-Stabilität', v: 1 - (cv - 3) / 9, w: 0.15, raw: `CV ${f1(cv)} %` })
  }
  if (rhr.length >= 7) {
    const m = mean(rhr)
    const pct = 1 - phi((m - 64) / 9)
    out.push({ k: 'rhr', label: 'Ruhepuls', v: pct, w: 0.3, raw: `${Math.round(m)} bpm · P${Math.round(pct * 100)}` })
  }
  if (rec.length >= 7) out.push({ k: 'rec', label: 'Ø Erholung', v: (mean(rec) - 20) / 70, w: 0.2, raw: `${Math.round(mean(rec))} %` })
  return out
}

/**
 * Training: Regelmäßigkeit (Einheiten/Woche, WHO 2020), Konstanz (Wochen mit ≥ 2 Einheiten) und
 * Trainingsfitness (CTL). Belastungsquote und Monotonie sind Warnsignale, keine Leistung – sie
 * zählen hier nicht (Formelprüfung 24.12.). Alle Teile auf 0–1 begrenzt.
 */
export function trainingParts(rows: Row[], acts: Activity[], end: string): Part[] {
  const w = win(rows, end)
  if (w.length < 14) return []
  const long = acts.filter((a) => a.date > addDaysIso(end, -28) && a.date <= end && (a.durationSec ?? 0) >= 900)
  const perWeek = long.length / 4
  let weeks = 0
  for (let k = 0; k < 4; k++) {
    const hi = addDaysIso(end, -7 * k)
    const lo = addDaysIso(end, -7 * (k + 1))
    if (long.filter((a) => a.date > lo && a.date <= hi).length >= 2) weeks++
  }
  const ctl = [...w].reverse().find((r) => r.ctl != null)?.ctl ?? null
  return [
    { k: 'freq', label: 'Einheiten pro Woche', v: clamp01(perWeek / 6), w: 0.3, raw: f1(perWeek) },
    { k: 'steady', label: 'Wochen mit mindestens 2 Einheiten', v: weeks / 4, w: 0.2, raw: `${weeks} von 4` },
    // ohne Messwert zählt der Teil nicht, statt als 0
    ...(ctl == null ? [] : [{ k: 'ctl', label: 'Fitnesspunkte', v: clamp01(ctl / 100), w: 0.5, raw: String(Math.round(ctl)) }]),
  ]
}

/** Daniels/Gilbert: VDOT aus Distanz (m) und Zeit (s) */
export function vdot(distM: number, sec: number): number {
  const t = sec / 60
  const v = distM / t
  const vo2 = -4.6 + 0.182258 * v + 0.000104 * v * v
  const pct = 0.8 + 0.1894393 * Math.exp(-0.012778 * t) + 0.2989558 * Math.exp(-0.1932605 * t)
  return vo2 / pct
}

/** Lauf hart genug, um etwas über die Leistung zu sagen: Ø-Puls ab 88 % der Schwelle (Regel wie beim Dauertempo) */
const isHardRun = (a: Activity, lthr: number) => !a.hrIssue && a.avgHr != null && a.avgHr >= HARD_HR * lthr

/** bester VDOT aus harten Läufen ≥ 3 km im Zeitraum (ganze Einheit, daher eher konservativ); lockere Läufe zeigen nicht, was du kannst */
export function bestVdot(acts: Activity[], end: string, lthr: number | null, days = 120): { v: number; act: Activity } | null {
  if (!lthr) return null
  let best: { v: number; act: Activity } | null = null
  for (const a of acts) {
    if (!SPORT_RE.run.test(a.type) || a.date > end || a.date <= addDaysIso(end, -days)) continue
    if (!a.distanceM || !a.durationSec || a.distanceM < 3000 || !isHardRun(a, lthr)) continue
    const v = vdot(a.distanceM, a.durationSec)
    if (v > 15 && v < 90 && (!best || v > best.v)) best = { v, act: a }
  }
  return best
}

/** Laufen: VDOT (Daniels; 30 = Einsteiger, 70 = Elite), Umfang km/Woche, Regelmäßigkeit; ohne harten Lauf keine Wertung */
export function runParts(acts: Activity[], end: string, lthr: number | null): Part[] {
  const bv = bestVdot(acts, end, lthr)?.v ?? null
  if (bv == null) return []
  const runs = acts.filter((a) => SPORT_RE.run.test(a.type) && a.date > addDaysIso(end, -28) && a.date <= end)
  const km = runs.reduce((s, a) => s + (a.distanceM ?? 0), 0) / 1000 / 4
  const out: Part[] = []
  out.push({ k: 'vdot', label: 'VDOT (Daniels)', v: (bv - 28) / 45, w: 0.65, raw: f1(bv) })
  out.push({ k: 'km', label: 'Umfang', v: km / 70, w: 0.25, raw: `${Math.round(km)} km/Wo.` })
  out.push({ k: 'n', label: 'Läufe pro Woche', v: runs.length / 4 / 5, w: 0.1, raw: f1(runs.length / 4) })
  return out
}

/** Radfahren: W/kg an der Schwelle (Coggan-Profil 1,5–5,5), Fitness (CTL), Umfang h/Woche */
export function rideParts(acts: Activity[], end: string, ftp: number | null, weight: number | null, ctl: number | null, female = false): Part[] {
  const rides = acts.filter((a) => SPORT_RE.ride.test(a.type) && a.date > addDaysIso(end, -28) && a.date <= end)
  const out: Part[] = []
  if (ftp && weight) {
    const wkg = ftp / weight / (female ? 0.86 : 1)
    out.push({ k: 'wkg', label: 'W/kg (eFTP)', v: (wkg - 1.5) / 4, w: 0.6, raw: f1(ftp / weight) })
  }
  if (ctl != null) out.push({ k: 'ctl', label: 'Fitness (CTL)', v: ctl / 110, w: 0.25, raw: String(Math.round(ctl)) })
  if (rides.length || out.length) {
    const h = rides.reduce((s, a) => s + (a.durationSec ?? 0), 0) / 3600 / 4
    out.push({ k: 'h', label: 'Umfang', v: h / 15, w: 0.15, raw: `${f1(h)} h/Wo.` })
  }
  return ftp && weight ? out : []
}

/* ------------------------------- Wochenvergleich------------------------------ */

export interface Match {
  week: string
  score: number
  prev: number
  result: 'S' | 'U' | 'N'
}

/**
 * Wochenvergleich: Wertung am Wochenende vs. Vorwoche. Sieg ab +1 Punkt, Niederlage ab −1.
 * `scoreAt(date)` liefert die Wertung zu einem Datum.
 */
export function matches(scoreAt: (d: string) => number | null, end: string, weeks = 10): Match[] {
  const out: Match[] = []
  for (let i = weeks - 1; i >= 0; i--) {
    const d = addDaysIso(end, -7 * i)
    const s = scoreAt(d)
    const p = scoreAt(addDaysIso(d, -7))
    if (s == null || p == null) continue
    const diff = s - p
    out.push({ week: d, score: s, prev: p, result: diff >= 1 ? 'S' : diff <= -1 ? 'N' : 'U' })
  }
  return out
}

export const pointsOf = (m: Match[]) => m.reduce((s, x) => s + (x.result === 'S' ? 3 : x.result === 'U' ? 1 : 0), 0)
