/**
 * Alle Quellen gemeinsam auswerten: was deine Werte am Morgen bewegt und was für morgen zu erwarten ist.
 * 1. links(): jedes Signal gegen jeden Zielwert, bereinigt um Schlaf, Training und den Wert vom Vortag. Viele Vergleiche finden
 *    immer auch Zufälle, deshalb Benjamini-Hochberg (5 %) über alle Vergleiche und gleiche Richtung in beiden Hälften.
 * 2. forecast(): Ridge-Regression für die Erholung am nächsten Morgen. Sie prüft sich selbst: Jeder frühere Morgen wird nur aus den
 *    Tagen davor berechnet. Ist sie dabei nicht besser als der eigene Durchschnitt, gibt es keine Vorhersage.
 * Zusammenhänge sind keine Ursachen.
 */
import type { DailyRow } from '../api/queries'
import type { Activity } from './biometricsEngine'
import { actSpan, solveLinear } from './dayHours'
import { pearson } from './drivers'
import type { ShiftKind } from './shifts'

export type Target = 'recovery' | 'hrv' | 'rhr' | 'sleepH'
export type SignalKey = 'sleep' | 'bed' | 'nap' | 'load' | 'load2' | 'week' | 'late' | 'steps' | 'frueh' | 'spaet' | 'nacht' | 'feel' | 'stress' | 'tension'

export interface BrainInput {
  /** Tageszeilen, ältester zuerst, ohne Lücken */
  rows: DailyRow[]
  acts: Activity[]
  /** Dienste je Tag und Zeitraum, für den der Kalender gelesen wurde */
  shifts?: { day: string; kind: ShiftKind }[]
  covered?: (day: string) => boolean
  /** Beginn des Hauptschlafs und Nickerchen je Tag des Aufwachens, Minuten seit 0 Uhr */
  sleeps?: { date: string; startMin: number; napMin?: number }[]
  /** Mittleres getipptes Gefühl (1–5) je Tag */
  feel?: Map<string, number>
  /** Stress des Tages: Anteil „gestresst“ oder eigene Angabe, 0–1 */
  stress?: Map<string, number>
  /** Puls ohne Bewegung: Anteil der ruhigen Stunden mit deutlich erhöhtem Puls, 0–1 */
  tension?: Map<string, number>
}

const DAY = 86400000
const avg = (l: number[]) => l.reduce((a, b) => a + b, 0) / l.length
const ok = (v: number | null | undefined): v is number => v != null && Number.isFinite(v)

/** Abstand zum Schnitt der 30 Tage davor, nur dieselbe Uhr, ab 7 Werten. Nimmt langsame Trends und den Uhrenwechsel heraus. */
export function relative(rows: DailyRow[], key: Target | 'steps'): (number | null)[] {
  return rows.map((r, i) => {
    const v = r[key]
    if (!ok(v)) return null
    const l: number[] = []
    for (let k = Math.max(0, i - 30); k < i; k++) if (rows[k].era === r.era && ok(rows[k][key])) l.push(rows[k][key] as number)
    return l.length >= 7 ? v - avg(l) : null
  })
}

/* ---------------------------- Signale ---------------------------- */

export interface Signal {
  key: SignalKey
  /** Satzanfang: „Nach … “ */
  after: string
  name: string
  /** ja/nein statt Zahl */
  bin?: boolean
  /** je Tageszeile: Wert, der auf den Morgen dieses Tages wirkt */
  v: (number | null)[]
}

export function signals(o: BrainInput): Signal[] {
  const { rows } = o
  const at = (i: number) => (i >= 0 ? rows[i] : undefined)
  const each = (f: (i: number) => number | null | undefined) => rows.map((_, i) => { const x = f(i); return ok(x) ? x : null })
  const relSteps = relative(rows, 'steps')
  const relSleep = relative(rows, 'sleepH')
  const lateDays = new Set(o.acts.filter((a) => a.start.length >= 16 && (a.load ?? 0) >= 15 && actSpan(a)[1] >= 20 * 60).map((a) => a.date))
  const sl = new Map((o.sleeps ?? []).map((s) => [s.date, s]))
  const duty = new Map((o.shifts ?? []).map((s) => [s.day, s.kind]))
  const isDuty = (k: ShiftKind) => each((i) => { const d = at(i - 1)?.date; return d && o.covered?.(d) ? +(duty.get(d) === k) : null })
  const S = (key: SignalKey, name: string, after: string, v: (number | null)[], bin = false): Signal => ({ key, name, after, v, bin })
  return [
    S('sleep', 'Schlafdauer', 'langen Nächten', relSleep),
    S('bed', 'Einschlafzeit', 'späten Einschlafzeiten', each((i) => { const s = sl.get(rows[i].date); const m = s && (s.startMin > 720 ? s.startMin - 1440 : s.startMin); return m != null && m >= -300 && m <= 300 ? m : null })),
    S('nap', 'Nickerchen am Vortag', 'einem Nickerchen am Vortag', each((i) => { const d = at(i - 1)?.date; const s = d && sl.get(d); return s ? +((s.napMin ?? 0) >= 10) : null }), true),
    S('load', 'Training am Vortag', 'viel Training am Vortag', each((i) => at(i - 1)?.load)),
    S('load2', 'Training vor zwei Tagen', 'viel Training vor zwei Tagen', each((i) => at(i - 2)?.load)),
    S('week', 'Training der letzten 7 Tage', 'Wochen mit viel Training', each((i) => (i >= 7 ? avg(rows.slice(i - 7, i).map((r) => r.load)) : null))),
    S('late', 'Training bis nach 20 Uhr', 'Training bis nach 20 Uhr', each((i) => { const d = at(i - 1); return d && d.load >= 15 ? +lateDays.has(d.date) : null }), true),
    S('steps', 'Schritte am Vortag', 'vielen Schritten am Vortag', each((i) => (i ? relSteps[i - 1] : null))),
    S('frueh', 'Frühdienst am Vortag', 'einem Frühdienst', isDuty('frueh'), true),
    S('spaet', 'Spätdienst am Vortag', 'einem Spätdienst', isDuty('spaet'), true),
    S('nacht', 'Nachtdienst', 'einem Nachtdienst', isDuty('nacht'), true),
    S('feel', 'Gefühl am Vortag', 'Tagen mit gutem Gefühl', each((i) => { const d = at(i - 1); return d && o.feel?.get(d.date) })),
    S('stress', 'Stress am Vortag', 'Tagen mit Stress', each((i) => { const d = at(i - 1); return d && o.stress?.get(d.date) })),
    S('tension', 'Erhöhter Puls ohne Bewegung am Vortag', 'Tagen mit erhöhtem Puls ohne Bewegung', each((i) => { const d = at(i - 1); return d && o.tension?.get(d.date) })),
  ]
}

/* ---------------------------- Zusammenhänge ---------------------------- */

export interface Link {
  target: Target
  key: SignalKey
  name: string
  after: string
  bin: boolean
  /** Unterschied des Zielwerts in seiner Einheit: ja gegen nein bzw. oberes gegen unteres Drittel, bereinigt */
  diff: number
  r: number
  p: number
  n: number
  /** Mittlere Werte des Signals im oberen und unteren Drittel (nur Zahlen-Signale) */
  hi: number
  lo: number
  /** hält der Prüfung gegen Zufall stand */
  sure: boolean
}

const solve = (A: number[][], b: number[]): number[] => solveLinear(A, b) ?? b.map(() => 0)

/** Rest von y, nachdem die Störgrößen (Spalten von C) herausgerechnet sind */
function residual(y: number[], C: number[][]): number[] {
  const X = y.map((_, i) => [1, ...C.map((c) => c[i])])
  const k = C.length + 1
  const A = Array.from({ length: k }, (_, a) => Array.from({ length: k }, (_, b) => X.reduce((s, r) => s + r[a] * r[b], 0) + (a === b && a ? 1e-6 : 0)))
  const w = solve(A, Array.from({ length: k }, (_, a) => X.reduce((s, r, i) => s + r[a] * y[i], 0)))
  return y.map((v, i) => v - X[i].reduce((s, x, j) => s + x * w[j], 0))
}

/** zweiseitige Wahrscheinlichkeit für t bei großem n (Normalnäherung nach Wallace) */
function pOfT(t: number, df: number): number {
  const z = ((8 * df + 1) / (8 * df + 3)) * Math.sqrt(df * Math.log(1 + (t * t) / df))
  const q = 1 / (1 + 0.2316419 * z)
  return Math.min(1, 2 * 0.3989423 * Math.exp((-z * z) / 2) * q * (0.3193815 + q * (-0.3565638 + q * (1.781478 + q * (-1.821256 + q * 1.330274)))))
}

export const LINK_MIN = 30
const LINK_GROUP = 8
const FDR = 0.05
/** steckt im Zielwert selbst oder ist er selbst: sonst Zirkelschluss */
const SELF: Partial<Record<Target, SignalKey[]>> = { sleepH: ['sleep'], recovery: ['sleep'] }
const BASE: SignalKey[] = ['sleep', 'load', 'load2']

export function links(o: BrainInput, targets: Target[] = ['recovery', 'hrv', 'rhr', 'sleepH']): Link[] {
  const sig = signals(o)
  const by = new Map(sig.map((s) => [s.key, s]))
  const out: Link[] = []
  // Nachtdienst verkürzt den Schlaf und verschiebt die Messung: sonst sähe er wie eine Wirkung des Schlafs aus
  const nights = new Set((o.shifts ?? []).filter((s) => s.kind === 'nacht').map((s) => s.day))
  const night = o.rows.map((_, i) => +(i > 0 && nights.has(o.rows[i - 1].date)))
  for (const target of targets) {
    const y = relative(o.rows, target)
    for (const s of sig) {
      if (SELF[target]?.includes(s.key)) continue
      const ctrl = BASE.filter((k) => k !== s.key && !SELF[target]?.includes(k) && !(s.key === 'week' && k !== 'sleep')).map((k) => by.get(k)!.v)
      const idx = y.flatMap((v, i) => (v != null && s.v[i] != null && i && y[i - 1] != null && ctrl.every((c) => c[i] != null) ? [i] : []))
      if (idx.length < LINK_MIN) continue
      const x = idx.map((i) => s.v[i]!)
      const ones = x.filter((v) => v > 0).length
      if (s.bin ? Math.min(ones, x.length - ones) < LINK_GROUP : new Set(x).size < 5) continue
      const C = [...ctrl.map((c) => idx.map((i) => c[i]!)), idx.map((i) => y[i - 1]!)]
      const nn = idx.reduce((a, i) => a + night[i], 0)
      if (s.key !== 'nacht' && nn >= 3 && nn <= idx.length - 3) C.push(idx.map((i) => night[i]))
      const ry = residual(idx.map((i) => y[i]!), C)
      const rx = residual(x, C)
      const r = pearson(rx, ry)
      const df = idx.length - C.length - 2
      const t = r * Math.sqrt(df / Math.max(1e-9, 1 - r * r))
      const h = idx.length >> 1
      const same = Math.sign(pearson(rx.slice(0, h), ry.slice(0, h))) === Math.sign(r) && Math.sign(pearson(rx.slice(h), ry.slice(h))) === Math.sign(r)
      const slope = rx.reduce((a, v, i) => a + v * ry[i], 0) / Math.max(1e-9, rx.reduce((a, v) => a + v * v, 0))
      const sorted = [...x].sort((a, b) => a - b)
      const k = Math.floor(sorted.length / 3)
      const lo = s.bin ? 0 : avg(sorted.slice(0, k))
      const hi = s.bin ? 1 : avg(sorted.slice(-k))
      out.push({ target, key: s.key, name: s.name, after: s.after, bin: !!s.bin, diff: slope * (hi - lo), r, p: pOfT(t, df), n: idx.length, hi, lo, sure: same })
    }
  }
  // Benjamini-Hochberg über alle Vergleiche
  const ps = out.map((l) => l.p).sort((a, b) => a - b)
  let cut = 0
  ps.forEach((p, i) => { if (p <= (FDR * (i + 1)) / ps.length) cut = p })
  for (const l of out) l.sure = l.sure && l.p <= cut
  return out.sort((a, b) => a.p - b.p)
}

/* ---------------------------- Vorhersage der Erholung ---------------------------- */

const LAMBDA = 15
export const FC_TRAIN = 30
export const FC_TESTS = 20
/** So viel kleiner muss der quadratische Fehler gegenüber „immer der Durchschnitt“ mindestens sein */
export const FC_GAIN = 0.08

interface Fit { mu: number[]; sd: number[]; w: number[]; m: number }
/** fortlaufende Summen: Jeder Tag kommt einmal dazu, das Nachrechnen aller früheren Morgen bleibt schnell */
class Ridge {
  n = 0
  private s: number[]
  private S: number[][]
  private sy = 0
  private sxy: number[]
  private k: number
  constructor(k: number) {
    this.k = k
    this.s = new Array(k).fill(0)
    this.S = Array.from({ length: k }, () => new Array(k).fill(0))
    this.sxy = new Array(k).fill(0)
  }
  add(x: number[], y: number) {
    this.n++
    this.sy += y
    for (let a = 0; a < this.k; a++) {
      this.s[a] += x[a]
      this.sxy[a] += x[a] * y
      for (let b = 0; b < this.k; b++) this.S[a][b] += x[a] * x[b]
    }
  }
  fit(): Fit {
    const { n, k } = this
    const mu = this.s.map((v) => v / n)
    const m = this.sy / n
    const sd = mu.map((v, a) => Math.sqrt(Math.max(0, this.S[a][a] / n - v * v)) || 1)
    const A = Array.from({ length: k }, (_, a) => Array.from({ length: k }, (_, b) => (this.S[a][b] - n * mu[a] * mu[b]) / (sd[a] * sd[b]) + (a === b ? LAMBDA : 0)))
    return { mu, sd, m, w: solve(A, this.sxy.map((v, a) => (v - n * mu[a] * m) / sd[a])) }
  }
}
const run = (f: Fit, x: number[]) => f.m + x.reduce((s, v, j) => s + ((v - f.mu[j]) / f.sd[j]) * f.w[j], 0)
const lim = (v: number) => Math.min(99, Math.max(1, v))

export interface Check {
  /** nachgerechnete Morgen */
  n: number
  /** mittlerer Fehler in Punkten, mit Vorhersage und mit dem Durchschnitt */
  err: number
  errMean: number
  gain: number
  /** 80 % der Morgen lagen innerhalb von ± */
  band: number
  ok: boolean
}
export interface Forecast {
  /** erwartete Erholung am nächsten Morgen */
  p: number
  low: number
  high: number
  /** vor der Nacht geprüft */
  check: Check
  mean: number
  /** Beitrag der Vortage, des Trainings und des Schlafs in Punkten gegenüber einem durchschnittlichen Tag */
  parts: { key: 'before' | 'train' | 'sleep'; v: number }[]
  /** dieselbe Rechnung mit anderem Schlaf bzw. Training */
  bySleep: { h: number; p: number }[]
  byLoad: { load: number; p: number }[]
}
export interface Expected {
  p: number
  low: number
  high: number
  real: number
  check: Check
}

/** Merkmale für den Morgen i, aus den Zeilen davor; sleep = Schlaf der Nacht auf diesen Morgen */
function feat(rows: DailyRow[], i: number, base: number, sleep: number | null, load?: number): number[] | null {
  const a = rows[i - 1]
  if (i < 8 || !ok(a?.recovery)) return null
  const b = rows[i - 2]
  const l1 = load ?? a.load
  const week = (rows.slice(i - 7, i - 1).reduce((s, r) => s + r.load, 0) + l1) / 7
  const x = [a.recovery, ok(b?.recovery) ? b.recovery : a.recovery, Math.sqrt(l1), Math.sqrt(b.load), week, ok(a.sleepH) ? a.sleepH : base]
  return sleep == null ? x : [...x, sleep]
}
const avgSleep = (rows: DailyRow[], i: number): number | null => {
  const l = rows.slice(Math.max(0, i - 30), i).map((r) => r.sleepH).filter(ok)
  return l.length >= 7 ? avg(l) : null
}

/** Jeden früheren Morgen nur aus den Tagen davor berechnen */
function walk(rows: DailyRow[], end: number, withSleep: boolean): { fit: Fit | null; check: Check } {
  const m = new Ridge(withSleep ? 7 : 6)
  const e: number[] = []
  const e0: number[] = []
  let sum = 0
  for (let i = 8; i < end; i++) {
    const y = rows[i].recovery
    const base = avgSleep(rows, i)
    if (!ok(y) || base == null || (withSleep && !ok(rows[i].sleepH))) continue
    const x = feat(rows, i, base, withSleep ? rows[i].sleepH : null)
    if (!x) continue
    if (m.n >= FC_TRAIN) {
      e.push(y - lim(run(m.fit(), x)))
      e0.push(y - sum / m.n)
    }
    m.add(x, y)
    sum += y
  }
  const sq = (l: number[]) => l.reduce((a, v) => a + v * v, 0)
  const gain = e.length ? 1 - sq(e) / Math.max(1e-9, sq(e0)) : 0
  const abs = e.map(Math.abs).sort((a, b) => a - b)
  const check: Check = { n: e.length, err: e.length ? avg(abs) : 0, errMean: e0.length ? avg(e0.map(Math.abs)) : 0, gain, band: abs.length ? abs[Math.min(abs.length - 1, Math.ceil(abs.length * 0.8) - 1)] : 0, ok: e.length >= FC_TESTS && gain >= FC_GAIN }
  return { fit: m.n >= FC_TRAIN ? m.fit() : null, check }
}

const DAY_ISO = (iso: string, d: number) => new Date(Date.parse(iso) + d * DAY).toISOString().slice(0, 10)

/** Erholung am Morgen nach der letzten Zeile. null ohne heutigen Wert oder ohne bestandene Prüfung */
export function forecast(rows: DailyRow[]): Forecast | null {
  const n = rows.length
  const last = rows[n - 1]
  if (n < FC_TRAIN + 8 || !ok(last.recovery)) return null
  const a = walk(rows, n, false)
  if (!a.check.ok || !a.fit) return null
  const next = [...rows, { ...last, date: DAY_ISO(last.date, 1), recovery: null, sleepH: null, load: 0 }]
  const base = avgSleep(next, n)
  if (base == null) return null
  const x = feat(next, n, base, null)!
  const f = a.fit
  const p = lim(run(f, x))
  const part = (l: number[]) => l.reduce((s, j) => s + ((x[j] - f.mu[j]) / f.sd[j]) * f.w[j], 0)
  const b = walk(rows, n, true)
  const withS = b.fit && b.check.ok ? b.fit : null
  // nur Schlafdauern und Lasten zeigen, die in den eigenen Daten vorkommen
  const hs = rows.map((r) => r.sleepH).filter(ok).sort((q, w) => q - w)
  const q = (l: number[], s: number) => l[Math.min(l.length - 1, Math.max(0, Math.round((l.length - 1) * s)))]
  const ls = rows.slice(-90).map((r) => r.load).filter((l) => l >= 15).sort((c, d) => c - d)
  const loads = ls.length >= 8 ? [0, q(ls, 0.5), q(ls, 0.9)].filter((l) => l === 0 || l > last.load) : []
  return {
    p: Math.round(p),
    low: Math.round(lim(p - a.check.band)),
    high: Math.round(lim(p + a.check.band)),
    check: a.check,
    mean: f.m,
    parts: [{ key: 'before', v: part([0, 1]) }, { key: 'train', v: part([2, 3, 4]) }, { key: 'sleep', v: part([5]) }],
    bySleep: withS ? [5, 6, 7, 8, 9].filter((h) => h >= q(hs, 0.05) && h <= q(hs, 0.95)).map((h) => ({ h, p: Math.round(lim(run(withS, feat(next, n, base, h)!))) })) : [],
    byLoad: loads.filter((l) => l >= last.load).map((l) => ({ load: Math.round(l), p: Math.round(lim(run(f, feat(next, n, base, null, l)!))) })),
  }
}

/** Was für den letzten Morgen nach den Vortagen und der Nacht zu erwarten war */
export function expected(rows: DailyRow[]): Expected | null {
  const i = rows.length - 1
  const t = rows[i]
  if (i < FC_TRAIN + 8 || !ok(t.recovery) || !ok(t.sleepH)) return null
  const w = walk(rows, i, true)
  const base = avgSleep(rows, i)
  const x = base != null ? feat(rows, i, base, t.sleepH) : null
  if (!w.fit || !w.check.ok || !x) return null
  const p = lim(run(w.fit, x))
  return { p: Math.round(p), low: Math.round(lim(p - w.check.band)), high: Math.round(lim(p + w.check.band)), real: t.recovery, check: w.check }
}
