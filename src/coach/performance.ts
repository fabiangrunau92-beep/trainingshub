/**
 * Leistungs-Detektiv: Wirst du bei gleichem Puls stärker, und woran liegt es, wenn nicht?
 *
 * Verglichen werden nur Einheiten, die vergleichbar sind: gleiche Gruppe (Rad draußen, Rolle, Laufen), ab 20 min,
 * Ø Puls höchstens ±8 Schläge auseinander, Läufe mit ähnlich viel Anstieg, keine Hitze, kein Puls-Ausreißer.
 * Maß ist die Effizienz aus utils/effect (Watt bzw. Tempo je Herzschlag). Keine neue Formel, nur strengere Auswahl.
 * „Stillstand“ gilt erst, wenn die Streuung klein genug ist, um einen Fortschritt überhaupt zu sehen (eigene Grenzen).
 */
import { addDaysIso, type Activity } from '../utils/biometricsEngine'
import { effOf, groupOf, type EffGroup } from '../utils/effect'
import { buckets, distribution, zonesOf, type Distribution } from '../utils/load'
import { nightEndingOn, type Shift } from '../utils/shifts'
import type { HrGaps } from '../utils/hrWarning'
import { SPORT_RE } from '../utils/sport'
import { hrFaulty } from '../utils/streamAnalysis'

export const NOW_DAYS = 42
export const BEFORE_DAYS = 90
export const MIN_EACH = 4
const HR_TOL = 8
const STEP = 0.02
const MAX_SE = 0.015

const mean = (l: number[]) => (l.length ? l.reduce((a, b) => a + b, 0) / l.length : 0)
const median = (l: number[]) => { const s = [...l].sort((a, b) => a - b), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2 }
const sd = (l: number[]) => { const m = mean(l); return Math.sqrt(l.reduce((s, x) => s + (x - m) ** 2, 0) / Math.max(1, l.length - 1)) }

/** Rolle auch dann, wenn nur das Häkchen „Trainer“ gesetzt ist */
export const effGroup = (a: Activity): EffGroup | null => { const g = groupOf(a); return g === 'rideOut' && a.indoor ? 'rideIn' : g }
const climb = (a: Activity) => (a.elevationM && a.distanceM ? a.elevationM / (a.distanceM / 1000) : 0)

export interface PerfTrend {
  group: EffGroup
  /** open = zu wenig vergleichbare Einheiten oder zu große Streuung */
  verdict: 'up' | 'flat' | 'down' | 'open'
  /** Anteil, 0,03 = 3 % mehr Leistung bei gleichem Puls */
  pct: number | null
  n: [number, number]
  /** Vergleichspuls */
  hr: number | null
  /** Watt bzw. m/s bei diesem Puls: früher, jetzt */
  at: [number, number] | null
  /** verschiedene Wochen je Zeitraum */
  weeks: [number, number]
  /** Abstand der mittleren Temperaturen in °C; null = zu selten gemessen */
  dTemp: number | null
  /** beide Zeiträume überwiegend aus derselben Quelle */
  sameSource: boolean
  /** Standardfehler des Unterschieds */
  se: number | null
}

/** ohne Einheiten am Tag nach einer Dienstnacht: müde gegen ausgeruht wäre kein fairer Vergleich */
export const rested = (acts: Activity[], shifts: Shift[]) => (shifts.length ? acts.filter((a) => !nightEndingOn(shifts, a.date)) : acts)

export function perfTrend(acts: Activity[], day: string, group: EffGroup): PerfTrend {
  const from = addDaysIso(day, -NOW_DAYS), back = addDaysIso(from, -BEFORE_DAYS)
  const list = acts.flatMap((a) => {
    if (a.date > day || a.date <= back || effGroup(a) !== group || !a.avgHr || (a.avgTemp ?? 15) >= 28) return []
    const e = effOf(a)
    return e == null ? [] : [{ a, e, now: a.date > from }]
  })
  const recent = list.filter((x) => x.now)
  const open = (n: [number, number], hr: number | null = null): PerfTrend => ({ group, verdict: 'open', pct: null, n, hr, at: null, weeks: [0, 0], dTemp: null, sameSource: true, se: null })
  if (!recent.length) return open([0, list.length])
  const hr = median(recent.map((x) => x.a.avgHr!))
  const up = median(recent.map((x) => climb(x.a)))
  const same = list.filter((x) => Math.abs(x.a.avgHr! - hr) <= HR_TOL && (group !== 'run' || Math.abs(climb(x.a) - up) <= 8))
  const now = same.filter((x) => x.now).map((x) => x.e), old = same.filter((x) => !x.now).map((x) => x.e)
  const n: [number, number] = [old.length, now.length]
  if (now.length < MIN_EACH || old.length < MIN_EACH) return open(n, Math.round(hr))
  const a = median(old), b = median(now), pct = b / a - 1
  const se = Math.hypot(sd(old) / a / Math.sqrt(old.length), sd(now) / a / Math.sqrt(now.length))
  const k = group === 'run' ? hr / 60 : hr
  const verdict = Math.abs(pct) >= STEP && Math.abs(pct) > 2 * se ? (pct > 0 ? 'up' : 'down') : Math.abs(pct) < STEP && se <= MAX_SE ? 'flat' : 'open'
  const side = (now: boolean) => same.filter((x) => x.now === now).map((x) => x.a)
  const weeks = (l: Activity[]) => new Set(l.map((x) => Math.floor(Date.parse(x.date) / 6048e5))).size
  const temp = (l: Activity[]) => { const t = l.flatMap((x) => (x.avgTemp == null ? [] : [x.avgTemp])); return t.length >= l.length / 2 ? mean(t) : null }
  const src = (l: Activity[]) => { const c = new Map<string, number>(); l.forEach((x) => c.set(x.source ?? '', (c.get(x.source ?? '') ?? 0) + 1)); return [...c].sort((x, y) => y[1] - x[1])[0]?.[0] }
  const [l0, l1] = [side(false), side(true)], [t0, t1] = [temp(l0), temp(l1)]
  return { group, verdict, pct, n, hr: Math.round(hr), at: [a * k, b * k], weeks: [weeks(l0), weeks(l1)], dTemp: t0 == null || t1 == null ? null : Math.abs(t1 - t0), sameSource: src(l0) === src(l1), se }
}

export interface Effort {
  level: 'easy' | 'mid' | 'hard'
  /** Minuten im mittleren und im harten Bereich */
  mid: number
  high: number
  /** woran gemessen */
  by: 'Leistung' | 'Puls' | 'Last'
}
/**
 * Wie hart war die Einheit wirklich? Aus den Zonenzeiten (Leistung, wo gemessen, sonst Puls), null = nicht messbar (z. B. Kraft).
 * Eigene Faustregel: hart ab 8 min im harten Bereich oder 20 min ab Zone 4, zügig ab 20 min im mittleren und harten Bereich.
 */
export function effort(a: Activity): Effort | null {
  const z = zonesOf(a)
  if (!z) return null
  const [m, h] = buckets(z.length)
  const sum = (l: number[]) => l.reduce((s, x) => s + x, 0)
  const high = sum(z.slice(h)), mid = sum(z.slice(m)) - high
  const level = high >= 480 || (z.length >= 5 && sum(z.slice(3)) >= 1200) ? 'hard' : mid + high >= 1200 ? 'mid' : 'easy'
  return { level, mid: Math.round(mid / 60), high: Math.round(high / 60), by: z === a.powerZoneSecs ? 'Leistung' : 'Puls' }
}
/** Fiel der Puls aus, sind die Zonenzeiten nach Puls zu niedrig: Dann bleibt die Härte offen, statt fälschlich „locker“ zu heißen */
export const withoutGaps = (acts: Activity[], gaps: HrGaps): Activity[] =>
  acts.map((a) => { const g = gaps[a.id]; return g && hrFaulty(g[0], g[1]) && effort(a)?.by === 'Puls' ? { ...a, hrZoneSecs: null, hrIssue: 'Puls ausgefallen' } : a })
const group = (a: Activity) => (['run', 'ride', 'strength'] as const).find((k) => SPORT_RE[k].test(a.type)) ?? a.type
/**
 * Ohne Zonenzeiten (z. B. Kraft) geschätzt: Trainingslast gegen die üblichen Einheiten derselben Sportart der 90 Tage davor.
 * Eigene Faustregel: hart ab 30 % über, locker ab 25 % unter dem mittleren Wert. Nur zum Anzeigen, der Plan rechnet mit Gemessenem.
 */
export function guessEffort(a: Activity, acts: Activity[]): Effort | null {
  if (a.hrIssue || !a.load) return null
  const from = addDaysIso(a.date, -90), g = group(a)
  const l = acts.filter((x) => x.date < a.date && x.date >= from && x.load && !x.hrIssue && group(x) === g).map((x) => x.load!)
  if (l.length < 5) return null
  const q = a.load / median(l)
  return { level: q >= 1.3 ? 'hard' : q <= 0.75 ? 'easy' : 'mid', mid: 0, high: 0, by: 'Last' }
}
/** härteste Einheit eines Tages */
export const topEffort = (acts: Activity[]): Effort | null => {
  const l = acts.map(effort).filter((e): e is Effort => !!e), rank = { easy: 0, mid: 1, hard: 2 }
  return l.length ? l.reduce((a, b) => (rank[b.level] > rank[a.level] ? b : a)) : null
}

/** Harte Einheit im Sinn des Plans: zügig oder hart, danach braucht es Abstand */
export const isHard = (a: Activity): boolean => { const e = effort(a); return !!e && e.level !== 'easy' }

/** Ausdauer ab 45 min ohne Zonenzeiten könnte hart gewesen sein; für den Abstand im Plan zählt sie vorsichtshalber so */
export const unknownHard = (a: Activity) => isCardio(a) && !zonesOf(a) && (a.durationSec ?? 0) >= 45 * 60
export const isCardio = (a: Activity) => SPORT_RE.run.test(a.type) || SPORT_RE.ride.test(a.type)
export const isSession = (a: Activity) => (isCardio(a) || SPORT_RE.strength.test(a.type)) && (a.durationSec ?? 0) >= 15 * 60

export interface Habit {
  /** Wochen der letzten 12 mit mindestens zwei Einheiten */
  steady: number
  /** harte Einheiten pro Woche, letzte 6 Wochen */
  hardWeek: number
  dist: Distribution
  /** Zonenzeiten liegen für den größten Teil der Ausdauer vor; sonst lässt sich über harte Reize nichts sagen */
  zoned: boolean
  /** es gibt Einheiten von vor mehr als zwölf Wochen; sonst fehlt vielleicht nur die Historie */
  known: boolean
  /** Stunden pro Woche: letzte 30, 90 und 365 Tage */
  hours: [number, number, number]
}
const covered = (l: Activity[]) => { const t = (x: Activity[]) => x.reduce((s, a) => s + (a.durationSec ?? 0), 0); return l.length > 0 && t(l.filter((a) => zonesOf(a))) >= 0.8 * t(l) }
export function habit(acts: Activity[], day: string): Habit {
  const since = (n: number) => acts.filter((a) => a.date <= day && a.date > addDaysIso(day, -n) && isSession(a))
  const l84 = since(84)
  const weeks = Array.from({ length: 12 }, (_, i) => { const to = addDaysIso(day, -i * 7), from = addDaysIso(to, -7); return l84.filter((a) => a.date <= to && a.date > from).length })
  const h = (n: number) => since(n).reduce((s, a) => s + (a.durationSec ?? 0), 0) / 3600 / (n / 7)
  return { steady: weeks.filter((n) => n >= 2).length, hardWeek: since(42).filter(isHard).length / 6, dist: distribution(l84), zoned: covered(since(42).filter(isCardio)), known: acts.some((a) => a.date <= addDaysIso(day, -84)), hours: [h(30), h(90), h(365)] }
}

export type Brake = 'irregular' | 'nohard' | 'grey' | 'toohard' | 'volume' | 'tired'
/** Mögliche Bremsen bei Stillstand, wichtigste zuerst. Mögliche Gründe, keine bewiesenen Ursachen */
export function brakes(h: Habit, recovery28: number | null): Brake[] {
  const out: Brake[] = []
  if (h.known && h.steady < 9) out.push('irregular')
  if (recovery28 != null && recovery28 < 45) out.push('tired')
  if (h.dist.totalH >= 5) {
    if (h.dist.high > 0.25) out.push('toohard')
    else if (h.zoned && h.hardWeek < 0.5) out.push('nohard')
    else if (h.hardWeek >= 0.5 && h.dist.mid > 0.35) out.push('grey')
  }
  if (h.hours[0] < h.hours[2] * 0.9 || (h.hours[0] < 3 && !out.length)) out.push('volume')
  return out
}
