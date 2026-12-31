/**
 * VO2max aus eigenen Läufen und Radfahrten, wie es Sportuhren machen: Sauerstoffbedarf der Leistung (ACSM) geteilt durch
 * die Auslastung des Herzens. % der Herzfrequenzreserve ≈ % der VO2-Reserve (Swain & Leutholtz 1997).
 *   Rad:  VO2 = 10,8 · NP / kg + 7      Lauf: VO2 = 0,2 · m/min + 3,5 (Ruhe = 3,5)
 *   VO2max = (VO2 − 3,5) / HFR + 3,5
 * Submaximale Formeln liegen bei einer Person oft gleichbleibend zu hoch oder zu tief. Gibt es VO2max-Werte einer Uhr,
 * wird deshalb je Sportart mit dem mittleren Verhältnis Uhr/Formel an denselben Tagen geeicht.
 * Rückblick 2026 (61 Tage mit Garmin-Wert, Eichung jeweils nur aus Werten, die mindestens 28 Tage alt waren):
 * im Schnitt 3 Punkte daneben, bei 9 von 10 Tagen höchstens 5. Ohne Eichung wären es knapp 8 gewesen.
 */
import { addDaysIso, type Activity, type WellnessDay } from './biometricsEngine'
import { phi } from './leagues'

/** so lange gilt ein Uhrwert als aktuell */
export const WATCH_FRESH = 30
/** Einheiten der letzten 6 Wochen, höchstens die 8 jüngsten, mindestens 3 */
export const WIN = 42
const MAX_N = 8
const MIN_N = 3
/** Eichung: Uhrwerte aus dem halben Jahr vor dem letzten Uhrwert */
const CAL_DAYS = 180
const MIN_PAIRS = 5
/** Spanne: geeicht aus dem Rückblick oben, sonst Molina-Garcia 2022 (95 % innerhalb ± 9,8) */
export const HALF_CAL = 5 // gilt für 8 Einheiten, bei weniger wächst sie mit √(8/n)
export const HALF_RAW = 10

export type Way = 'ride' | 'run'
/** geprüfte Aufzeichnung: Ø-Puls ohne Aussetzer, Leistung (W) bzw. Tempo (m/s) derselben Sekunden; null = Puls unbrauchbar */
export type Checked = { hr: number; x: number } | null
export interface Point { id: string; date: string; way: Way; raw: number }
export interface Vo2Train {
  value: number
  half: number
  n: number
  /** Zahl der Tage mit Uhrwert, an denen geeicht wurde; 0 = nicht geeicht */
  cal: number
  way: Way
  last: string
}

const med = (l: number[]) => {
  const s = [...l].sort((a, b) => a - b)
  const m = s.length >> 1
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2
}

export const wayOf = (type: string): Way | null =>
  /^(Ride|VirtualRide|GravelRide|MountainBikeRide|TrackRide|Cyclocross)$/.test(type) ? 'ride' : /^(Run|VirtualRun|TrailRun)$/.test(type) ? 'run' : null

/** taugt die Einheit überhaupt? Dauer, Leistung bzw. Tempo, wenig Höhenmeter beim Laufen */
export function usable(a: Activity): Way | null {
  const w = wayOf(a.type)
  const min = (a.durationSec ?? 0) / 60
  if (!w || !a.avgHr || a.hrIssue || min > 180) return null
  if (w === 'ride') return min >= 20 && (a.np ?? 0) > 50 ? w : null
  const flat = !a.elevationM || !a.distanceM || a.elevationM / (a.distanceM / 1000) <= 15
  // unter 1,5 m/s oder 70 Schritten je Bein wird überwiegend gegangen: dafür gilt die Laufformel nicht
  return min >= 12 && (a.avgSpeed ?? 0) >= 1.5 && (a.cadence == null || a.cadence >= 70) && flat ? w : null
}

/** VO2max aus einer Einheit, ungeeicht */
export function fromEffort(way: Way, x: number, hr: number, kg: number, rest: number, max: number): number | null {
  const hrr = (hr - rest) / (max - rest)
  // darunter ist die Hochrechnung zu weit, darüber stimmt der Maximalpuls nicht
  if (!(hrr >= 0.45 && hrr <= 1)) return null
  return ((way === 'ride' ? (10.8 * x) / kg + 3.5 : 12 * x) / hrr) + 3.5
}

export interface Ctx {
  acts: Activity[]
  wellness: WellnessDay[]
  maxHr: number | null
  weight: (day: string) => number | null
  checked: Record<string, Checked>
}

export function points({ acts, wellness, maxHr, weight, checked }: Ctx): Point[] {
  if (!maxHr) return []
  const rest = wellness.filter((w) => w.restingHR != null)
  const out: Point[] = []
  for (const a of acts) {
    const way = usable(a)
    if (!way) continue
    const c = checked[a.id]
    if (c === null) continue
    const from = addDaysIso(a.date, -30)
    const r = rest.filter((w) => w.date > from && w.date <= a.date).map((w) => w.restingHR as number)
    const kg = weight(a.date)
    if (!r.length || (way === 'ride' && !kg)) continue
    const raw = fromEffort(way, c?.x ?? (way === 'ride' ? a.np! : a.avgSpeed!), c?.hr ?? a.avgHr!, kg ?? 0, med(r), maxHr)
    if (raw != null) out.push({ id: a.id, date: a.date, way, raw })
  }
  return out.sort((a, b) => (a.date < b.date ? -1 : 1))
}

export interface Cal { k: Record<Way, number>; n: number }

export function calibrateVo2(pts: Point[], wellness: WellnessDay[]): Cal {
  const watch = new Map(wellness.filter((w) => (w.vo2max ?? 0) > 10).map((w) => [w.date, w.vo2max as number]))
  const last = [...watch.keys()].sort().at(-1)
  const from = last && addDaysIso(last, -CAL_DAYS)
  const pairs = from ? pts.filter((p) => p.date >= from && watch.has(p.date)).map((p) => ({ way: p.way, date: p.date, f: watch.get(p.date)! / p.raw })) : []
  if (pairs.length < MIN_PAIRS) return { k: { ride: 1, run: 1 }, n: 0 }
  const of = (w: Way) => {
    const own = pairs.filter((p) => p.way === w)
    return med((own.length >= MIN_PAIRS ? own : pairs).map((p) => p.f))
  }
  return { k: { ride: of('ride'), run: of('run') }, n: new Set(pairs.map((p) => p.date)).size }
}

export function vo2Train(pts: Point[], cal: Cal, day: string): Vo2Train | null {
  const from = addDaysIso(day, -WIN)
  const l = pts.filter((p) => p.date > from && p.date <= day).slice(-MAX_N)
  if (l.length < MIN_N) return null
  const v = l.map((p) => p.raw * cal.k[p.way])
  const value = med(v)
  const spread = 1.4826 * med(v.map((x) => Math.abs(x - value)))
  const rides = l.filter((p) => p.way === 'ride').length
  return { value, half: Math.max((cal.n ? HALF_CAL : HALF_RAW) * Math.sqrt(MAX_N / l.length), spread), n: l.length, cal: cal.n, way: rides * 2 >= l.length ? 'ride' : 'run', last: l.at(-1)!.date }
}

/* --------------------------- Vergleich mit Sportlern --------------------------- */

/**
 * Im Labor gemessene Ausdauersportler (Warschau 2013–2021): Männer Wiecha 2023, eLife 12:e86291,
 * Frauen Wiecha 2023, PLOS ONE (PMC9876283). Nach Jahrgängen getrennte Werte veröffentlichen beide nicht.
 */
const ATHLETES: Record<'M' | 'F', Record<Way, { mean: number; sd: number; n: number }>> = {
  M: { ride: { mean: 51.7, sd: 8.0, n: 1094 }, run: { mean: 53.8, sd: 6.7, n: 3330 } },
  F: { ride: { mean: 49.1, sd: 6.6, n: 130 }, run: { mean: 48.8, sd: 6.7, n: 671 } },
}
/** Männer im Schnitt 36 (Lauf) und 37 Jahre (Rad), Streuung rund 9: außerhalb passt der Vergleich nicht */
const AGES = [20, 55]

export interface AthleteRank { mean: number; sd: number; n: number; way: Way; /** so viele von 100 liegen darunter */ below: number }
export function athleteRank(vo2: number | null, age: number | null, sex: 'M' | 'F', way: Way): AthleteRank | null {
  if (vo2 == null || age == null || age < AGES[0] || age > AGES[1]) return null
  const a = ATHLETES[sex][way]
  return { ...a, way, below: Math.min(99, Math.max(1, Math.round(phi((vo2 - a.mean) / a.sd) * 100))) }
}

/**
 * Alle gesunden Menschen je Jahrzehnt ab 20, Laufband, gemessen (FRIEND, Kaminsky 2015, PMC4919021):
 * Wert, unter dem 5, 10, 25, 50, 75, 90 und 95 von 100 liegen
 */
const PCT = [5, 10, 25, 50, 75, 90, 95]
const FRIEND: Record<'M' | 'F', number[][]> = {
  M: [[29.0, 32.1, 40.1, 48.0, 55.2, 61.8, 66.3], [27.2, 30.2, 35.9, 42.4, 49.2, 56.5, 59.8], [24.2, 26.8, 31.9, 37.8, 45.0, 52.1, 55.6], [20.9, 22.8, 27.1, 32.6, 39.7, 45.6, 50.7], [17.4, 19.8, 23.7, 28.2, 34.5, 40.3, 43.0], [16.3, 17.1, 20.4, 24.4, 30.4, 36.6, 39.7]],
  F: [[21.7, 23.9, 30.5, 37.6, 44.7, 51.3, 56.0], [19.0, 20.9, 25.3, 30.2, 36.1, 41.4, 45.8], [17.0, 18.8, 22.1, 26.7, 32.4, 38.4, 41.7], [16.0, 17.3, 19.9, 23.4, 27.6, 32.0, 35.9], [13.4, 14.6, 17.2, 20.0, 23.8, 27.0, 29.4], [13.1, 13.6, 15.6, 18.3, 20.8, 23.1, 24.1]],
}

export interface PeerRank { median: number; /** Streuung aus dem mittleren Bereich, nur für die Zeichnung */ sd: number; from: number; /** 5 bis 95, dazwischen geradlinig */ below: number }
export function peers(vo2: number | null, age: number | null, sex: 'M' | 'F'): PeerRank | null {
  const i = age == null ? -1 : Math.floor(age / 10) - 2
  if (vo2 == null || i < 0 || i > 5) return null
  const t = FRIEND[sex][i]
  let below = vo2 <= t[0] ? 5 : 95
  for (let j = 1; j < t.length; j++) if (vo2 > t[j - 1] && vo2 <= t[j]) below = Math.round(PCT[j - 1] + ((vo2 - t[j - 1]) / (t[j] - t[j - 1])) * (PCT[j] - PCT[j - 1]))
  return { median: t[3], sd: (t[4] - t[2]) / 1.349, from: (i + 2) * 10, below }
}
