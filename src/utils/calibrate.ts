/**
 * Lernende Erholung: Passt die Erholung zu deinen echten Leistungen?
 *
 * Leistung eines Tages = Effizienz (EF, Leistung bzw. Tempo je Herzschlag) im Vergleich zu deinem
 * eigenen Median derselben Sportart in den 42 Tagen davor (nur Einheiten ≥ 20 min, ohne Puls-Ausreißer).
 * EF steigt mit Fitness und fällt bei Ermüdung (Allen & Coggan 2010, Training and Racing with a Power Meter), HRV-gesteuertes
 * Training wirkt individuell verschieden (Plews et al. 2013, Sports Med 43:773; Kiviniemi et al. 2007, Eur J Appl Physiol 101:743).
 *
 * Gelernt wird nur, wie stark HRV, Ruhepuls und Schlaf bei DIR mit der Tagesleistung zusammenhängen.
 * Seit 24.12. (Formelprüfung):
 * - nur Trainingstage MIT HRV, und nur aus der aktuellen Messreihe (nach der letzten Lücke > 45 Tage,
 *   damit alte Uhren nicht mit der jetzigen gemischt werden)
 * - Rangkorrelation (Spearman) statt Pearson: robust gegen Ausreißer
 * - gelernt auf den älteren zwei Dritteln, geprüft auf dem neuesten Drittel (kein Lernen und Prüfen auf
 *   denselben Tagen). Übernommen nur, wenn die neue Gewichtung die späteren Tage besser trifft und
 *   der Vorteil größer ist als in 95 % der Durchläufe mit zufällig vertauschten Leistungen (seit 01.01.2027;
 *   ohne diese Probe wurden bei reinem Zufall 31 bis 44 % übernommen)
 * - Schrumpfung zum Standard 50/35/15, frühestens ab 30 Tagen (20 zum Lernen, 10 zum Prüfen)
 */
import type { Activity, DayMetrics } from './biometricsEngine'
import type { SleepDay } from './sleepOrder'
import { SPORT_RE } from './sport'

export type FactorKey = 'hrv' | 'rhr' | 'sleep'
export type Weights = Record<FactorKey, number>
export const BASE_WEIGHTS: Weights = { hrv: 0.5, rhr: 0.35, sleep: 0.15 }
export const MIN_PAIRS = 30
/** Lücke, ab der eine neue HRV-Messreihe beginnt (andere Uhr) */
const ERA_GAP_DAYS = 45
/** Schrumpfung: so viele „Standard-Tage“ zählen mit */
const PRIOR_N = 40
const MIN_W = 0.1
const MAX_W = 0.7
const WINDOW = 42
const MIN_DUR = 20 * 60

export interface Pair {
  date: string
  z: Partial<Record<FactorKey, number>>
  /** Leistung relativ zum eigenen Median (0,03 = 3 % effizienter) */
  perf: number
}

const median = (v: number[]) => {
  const s = [...v].sort((a, b) => a - b)
  const m = s.length >> 1
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2
}
const sportOf = (t: string) => (SPORT_RE.run.test(t) ? 'run' : SPORT_RE.ride.test(t) ? 'ride' : null)

/** Tagesleistung aus EF relativ zum eigenen Median derselben Sportart; `keyOf` = Tag, dem sie zugeordnet wird (null = gar keinem) */
export function dailyPerf(acts: Activity[], group: (a: Activity) => string | null = (a) => sportOf(a.type), keyOf: (a: Activity) => string | null = (a) => a.date): Map<string, number> {
  const ok = acts
    .filter((a) => a.ef != null && a.ef > 0 && !a.hrIssue && (a.durationSec ?? 0) >= MIN_DUR && group(a))
    .sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0))
  const byDay = new Map<string, number[]>()
  for (let i = 0; i < ok.length; i++) {
    const a = ok[i]
    const day = keyOf(a)
    if (!day) continue
    const sp = group(a)
    const from = new Date(Date.parse(a.date + 'T12:00:00Z') - WINDOW * 86400000).toISOString().slice(0, 10)
    const prev: number[] = []
    for (let j = i - 1; j >= 0 && ok[j].date >= from; j--) if (ok[j].date < a.date && group(ok[j]) === sp) prev.push(ok[j].ef!)
    if (prev.length < 4) continue
    const r = a.ef! / median(prev) - 1
    if (Math.abs(r) > 0.3) continue // Messfehler, andere Strecke o. Ä.
    byDay.set(day, [...(byDay.get(day) ?? []), r])
  }
  return new Map([...byDay].map(([d, v]) => [d, v.reduce((s, x) => s + x, 0) / v.length]))
}

/** erster Tag der aktuellen HRV-Messreihe (nach der letzten großen Lücke) */
export function hrvEraStart(days: { date: string; hrv: number | null }[]): string | null {
  const d = days.filter((x) => x.hrv != null && x.hrv > 0).map((x) => x.date).sort()
  if (!d.length) return null
  let start = d[0]
  for (let i = 1; i < d.length; i++) if ((Date.parse(d[i]) - Date.parse(d[i - 1])) / 86400000 > ERA_GAP_DAYS) start = d[i]
  return start
}

/** sleepDay: Die Erholung eines Tages entsteht im Schlaf davor, eine Einheit vor dem Tagschlaf gehört zum Vortag (utils/sleepOrder) */
export function pairs(days: DayMetrics[], acts: Activity[], sleepDay?: SleepDay): Pair[] {
  const perf = dailyPerf(acts, undefined, sleepDay)
  const era = hrvEraStart(days)
  const out: Pair[] = []
  for (const m of days) {
    const p = perf.get(m.date)
    // nur Tage mit persönlichem HRV-Wert aus der aktuellen Messreihe
    if (p == null || !m.factors.length || m.hrvZ == null || (era && m.date < era)) continue
    const z: Pair['z'] = {}
    for (const f of m.factors) z[f.key as FactorKey] = f.z
    out.push({ date: m.date, z, perf: p })
  }
  return out
}

const ranks = (v: number[]) => {
  const idx = v.map((x, i) => [x, i] as const).sort((a, b) => a[0] - b[0])
  const r = new Array<number>(v.length)
  for (let i = 0; i < idx.length; ) {
    let j = i
    while (j + 1 < idx.length && idx[j + 1][0] === idx[i][0]) j++
    for (let k = i; k <= j; k++) r[idx[k][1]] = (i + j) / 2
    i = j + 1
  }
  return r
}
const spearman = (x: number[], y: number[]) => pearson(ranks(x), ranks(y))

function pearson(x: number[], y: number[]): number | null {
  const n = x.length
  if (n < 5) return null
  const mx = x.reduce((s, v) => s + v, 0) / n
  const my = y.reduce((s, v) => s + v, 0) / n
  let sxy = 0
  let sxx = 0
  let syy = 0
  for (let i = 0; i < n; i++) {
    sxy += (x[i] - mx) * (y[i] - my)
    sxx += (x[i] - mx) ** 2
    syy += (y[i] - my) ** 2
  }
  return sxx > 0 && syy > 0 ? sxy / Math.sqrt(sxx * syy) : null
}

/** gewichteter z-Wert eines Tages (fehlende Faktoren → renormieren, wie im Tagesrechner) */
export function scoreZ(z: Pair['z'], w: Weights): number | null {
  let s = 0
  let ws = 0
  for (const k of ['hrv', 'rhr', 'sleep'] as FactorKey[]) {
    if (z[k] == null) continue
    s += w[k] * z[k]!
    ws += w[k]
  }
  return ws > 0 ? s / ws : null
}

/** Unterschied der Leistung zwischen deinen erholtesten und müdesten Dritteln der Tage */
export function spread(ps: Pair[], w: Weights): number | null {
  const v = ps.map((p) => [scoreZ(p.z, w), p.perf] as const).filter((x): x is readonly [number, number] => x[0] != null)
  if (v.length < 9) return null
  v.sort((a, b) => a[0] - b[0])
  const k = Math.floor(v.length / 3)
  const avg = (a: (readonly [number, number])[]) => a.reduce((s, x) => s + x[1], 0) / a.length
  return avg(v.slice(-k)) - avg(v.slice(0, k))
}

export interface Calibration {
  n: number
  weights: Weights
  /** gelernte Gewichte übernommen? */
  applied: boolean
  /** Leistungsunterschied grün vs. müde (Anteil) mit Standard- und mit deiner Gewichtung */
  spreadBase: number | null
  spreadMine: number | null
  r: Partial<Record<FactorKey, number>>
}

const KEYS: FactorKey[] = ['hrv', 'rhr', 'sleep']
const SHUFFLES = 400
const P_MAX = 0.05

/** lernen auf den älteren zwei Dritteln, prüfen auf dem neuesten; weights null = nichts zu lernen */
function fit(ps: Pair[], test: Pair[]): { r: Calibration['r']; weights: Weights | null; base: number | null; mine: number | null } {
  const r: Calibration['r'] = {}
  for (const k of KEYS) {
    const sel = ps.filter((p) => p.z[k] != null)
    const c = spearman(
      sel.map((p) => p.z[k]!),
      sel.map((p) => p.perf),
    )
    if (c != null) r[k] = c
  }
  const base = spread(test, BASE_WEIGHTS)
  const pos = (k: FactorKey) => Math.max(0, r[k] ?? 0)
  const tot = pos('hrv') + pos('rhr') + pos('sleep')
  if (tot <= 0) return { r, weights: null, base, mine: null }
  const nl = ps.length
  const cl = (k: FactorKey) => Math.min(MAX_W, Math.max(MIN_W, (BASE_WEIGHTS[k] * PRIOR_N + (pos(k) / tot) * nl) / (PRIOR_N + nl)))
  const s = cl('hrv') + cl('rhr') + cl('sleep')
  const weights: Weights = { hrv: cl('hrv') / s, rhr: cl('rhr') / s, sleep: cl('sleep') / s }
  return { r, weights, base, mine: spread(test, weights) }
}
const gain = (f: ReturnType<typeof fit>) => (f.mine != null && f.base != null ? f.mine - f.base : 0)

/** Wie oft bringt Lernen an zufällig vertauschten Leistungen mindestens denselben Vorteil? Feste Zufallsfolge: gleiche Daten, gleiches Ergebnis */
function chance(sorted: Pair[], cut: number, seen: number): number {
  let seed = 20270101
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  const perf = sorted.map((p) => p.perf)
  let hits = 0
  for (let q = 1; q <= SHUFFLES; q++) {
    for (let i = perf.length - 1; i > 0; i--) {
      const j = Math.floor(rnd() * (i + 1))
      ;[perf[i], perf[j]] = [perf[j], perf[i]]
    }
    const l = sorted.map((p, i) => ({ ...p, perf: perf[i] }))
    if (gain(fit(l.slice(0, cut), l.slice(cut))) >= seen) hits++
    // steht schon fest, dass es Zufall sein kann
    if (hits + 1 > P_MAX * (SHUFFLES + 1)) return 1
  }
  return (hits + 1) / (SHUFFLES + 1)
}

export function calibrate(all: Pair[]): Calibration {
  const n = all.length
  const sorted = [...all].sort((a, b) => (a.date < b.date ? -1 : 1))
  const cut = Math.floor((n * 2) / 3)
  const enough = n >= MIN_PAIRS
  const f = enough ? fit(sorted.slice(0, cut), sorted.slice(cut)) : fit(sorted, sorted)
  const none: Calibration = { n, weights: BASE_WEIGHTS, applied: false, spreadBase: f.base, spreadMine: null, r: f.r }
  if (!enough || !f.weights) return none
  const g = gain(f)
  if (g > 0 && chance(sorted, cut, g) <= P_MAX) return { n, weights: f.weights, applied: true, spreadBase: f.base, spreadMine: f.mine, r: f.r }
  return { ...none, spreadMine: f.mine }
}
