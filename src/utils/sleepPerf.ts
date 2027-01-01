/**
 * Schlaf und Leistung: Wie effizient bist du nach kurzen Nächten?
 *
 * Leistung = Effizienz (Watt bzw. Tempo je Herzschlag) gegen den eigenen Median der 42 Tage davor, je Sportart und
 * Rad drinnen/draußen getrennt (utils/calibrate dailyPerf). So steckt der Fitnessstand nicht im Vergleich.
 * Schlaf = Abweichung vom eigenen Median der 28 Tage davor, nur Nächte derselben Uhr. Kurz = mindestens 30 min weniger.
 * Zugeordnet wird der Schlaf VOR der Einheit (utils/sleepOrder), nach Nachtdiensten also nicht der Tagschlaf danach.
 * Zusammenhang, kein Beweis: Hitze, Uhrzeit und Strecke wirken auch.
 */
import type { Activity, WellnessDay } from './biometricsEngine'
import { addDaysIso } from './biometricsEngine'
import { dailyPerf } from './calibrate'
import { groupOf } from './effect'
import { eraOf } from './eras'
import { clear } from './metricInsights'
import type { SleepDay } from './sleepOrder'

export const SHORT_H = 0.5
/** so viele Trainingstage je Gruppe braucht eine Aussage */
export const PERF_MIN = 6
const BASE_DAYS = 28
const BASE_MIN = 7

interface Side {
  n: number
  /** Ø Leistung gegenüber dem eigenen Normalwert (0,02 = 2 % besser) */
  mean: number | null
}
export interface SleepPerfRow {
  key: 'night' | 'three'
  short: Side
  rest: Side
  /** Leistung nach kurzem Schlaf minus sonst; null = zu wenig Tage */
  diff: number | null
  /** Unterschied größer als 2 Standardfehler */
  sure: boolean
}

const mean = (v: number[]) => (v.length ? v.reduce((a, b) => a + b, 0) / v.length : null)
const median = (v: number[]) => {
  const s = [...v].sort((a, b) => a - b)
  const m = s.length >> 1
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2
}

export function sleepPerf(well: WellnessDay[], acts: Activity[], eras: string[], day: string, sleepDay: SleepDay = (a) => a.date, days = 365): SleepPerfRow[] {
  const from = addDaysIso(day, -days)
  const sleep = new Map(well.filter((w) => (w.sleepSecs ?? 0) > 0).map((w) => [w.date, w.sleepSecs! / 3600]))
  const perf = dailyPerf(acts.filter((a) => a.date <= day && a.date > addDaysIso(from, -42)), groupOf, sleepDay)
  /** Nächte d−a … d−b derselben Uhr wie Tag d */
  const nights = (d: string, a: number, b: number) => {
    const era = eraOf(eras, d)
    const out: number[] = []
    for (let i = a; i <= b; i++) {
      const x = addDaysIso(d, -i)
      const h = sleep.get(x)
      if (h != null && eraOf(eras, x) === era) out.push(h)
    }
    return out
  }
  const row = (key: SleepPerfRow['key'], span: number): SleepPerfRow => {
    const short: number[] = []
    const rest: number[] = []
    for (const [d, p] of perf) {
      if (d <= from) continue
      const cur = nights(d, 0, span - 1)
      const base = nights(d, span, span + BASE_DAYS - 1)
      if (cur.length < span || base.length < BASE_MIN) continue
      ;(mean(cur)! - median(base) <= -SHORT_H ? short : rest).push(p)
    }
    const enough = short.length >= PERF_MIN && rest.length >= PERF_MIN
    return { key, short: { n: short.length, mean: mean(short) }, rest: { n: rest.length, mean: mean(rest) }, diff: enough ? mean(short)! - mean(rest)! : null, sure: enough && clear(short, rest) }
  }
  return [row('night', 1), row('three', 3)]
}

const pct = (x: number) => (Math.abs(x) * 100).toFixed(1).replace('.', ',')

export function perfVerdict(rows: SleepPerfRow[]): string {
  const known = rows.filter((r) => r.diff != null)
  if (!known.length) {
    const r = rows[0]
    return `Für eine Aussage braucht es mindestens ${PERF_MIN} Trainingstage nach kurzen und ${PERF_MIN} nach normalen Nächten. Bisher sind es ${r.short.n} und ${r.rest.n}.`
  }
  const hit = known.filter((r) => r.sure).sort((a, b) => Math.abs(b.diff!) - Math.abs(a.diff!))[0]
  if (!hit) return 'Bisher kein klarer Einfluss: Nach kurzem Schlaf bist du etwa so effizient wie sonst. Der Unterschied liegt in der normalen Schwankung.'
  const when = hit.key === 'night' ? 'Nach einer kurzen Nacht' : 'Nach drei Nächten, die im Schnitt zu kurz waren,'
  return hit.diff! < 0
    ? `${when} leistest du bei gleichem Puls ${pct(hit.diff!)} % weniger. Harte Einheiten lohnen sich nach normalem Schlaf mehr.`
    : `${when} leistest du bei gleichem Puls ${pct(hit.diff!)} % mehr. Das liegt meist an anderen Umständen, etwa an Strecke, Uhrzeit oder einem Ruhetag davor.`
}
