/**
 * Wirst du am Rad besser? Zwei Blicke: die geschätzte Schwelle aus Intervals (eFTP) heute gegen vor sechs Wochen,
 * und die Watt bei gleichem Puls (coach/performance, strenge Auswahl vergleichbarer Fahrten).
 */
import { addDaysIso, type Activity, type WellnessDay } from '../utils/biometricsEngine'
import { SPORT_RE } from '../utils/sport'
import { perfTrend, type PerfTrend } from './performance'
import { isHardKind } from './sessions'
import type { WeekPlan } from './weekPlan'

export const RIDE_WEEKS = 6
/** darunter ist ein Unterschied der Schätzung nicht der Rede wert (eigene Grenze) */
const SAME_W = 3

export interface RideGoal {
  /** geschätzte Schwelle in Watt und Veränderung in sechs Wochen */
  ftp: number | null
  delta: number | null
  series: (number | null)[]
  trend: PerfTrend | null
  rides: number
  hard: number
  long: number
  minutes: number
}

export function rideGoal(acts: Activity[], wellness: WellnessDay[], w: WeekPlan, day: string): RideGoal | null {
  if (!acts.some((a) => SPORT_RE.ride.test(a.type) && a.date > addDaysIso(day, -365))) return null
  const list = wellness.filter((x) => x.date <= day && x.date > addDaysIso(day, -180))
  const at = (d: string) => list.findLast((x) => x.eftp != null && x.date <= d && x.date > addDaysIso(d, -14))?.eftp ?? null
  const now = at(day), old = at(addDaysIso(day, -RIDE_WEEKS * 7))
  const trends = (['rideOut', 'rideIn'] as const).map((g) => perfTrend(acts, day, g)).sort((a, b) => b.n[1] - a.n[1])
  const plan = w.days.filter((d) => d.sport === 'ride')
  return {
    ftp: now == null ? null : Math.round(now),
    delta: now == null || old == null ? null : Math.round(now) - Math.round(old),
    series: list.map((x) => x.eftp ?? null),
    trend: trends.find((t) => t.verdict !== 'open') ?? null,
    rides: plan.length,
    hard: plan.filter((d) => isHardKind(d.kind)).length,
    long: plan.filter((d) => d.kind === 'long').length,
    minutes: plan.reduce((s, d) => s + d.minutes, 0),
  }
}

export function rideText(g: RideGoal): string[] {
  const out: string[] = []
  if (g.delta != null) out.push(Math.abs(g.delta) < SAME_W ? 'Deine geschätzte Schwelle ist seit sechs Wochen gleich geblieben.' : `Deine geschätzte Schwelle ist in sechs Wochen um ${Math.abs(g.delta)} Watt ${g.delta > 0 ? 'gestiegen' : 'gesunken'}.`)
  else out.push('Für einen Vergleich deiner Schwelle fehlen noch Werte aus den letzten sechs Wochen.')
  const t = g.trend, pct = t?.pct != null ? Math.abs(t.pct * 100).toFixed(0) : null
  if (t?.verdict === 'up') out.push(`Bei gleichem Puls trittst du ${pct} % mehr Watt als in den drei Monaten davor.`)
  else if (t?.verdict === 'down') out.push(`Bei gleichem Puls trittst du ${pct} % weniger Watt als in den drei Monaten davor.`)
  else if (t?.verdict === 'flat') out.push('Bei gleichem Puls trittst du so viel Watt wie in den drei Monaten davor.')
  const part = [g.hard ? (g.hard === 1 ? 'eine harte' : `${g.hard} harte`) : null, g.long ? (g.long === 1 ? 'eine lange' : `${g.long} lange`) : null].filter(Boolean).join(' und ')
  out.push(g.rides ? `In deiner Woche ${g.rides === 1 ? 'steht eine Fahrt' : `stehen ${g.rides} Fahrten`}${part && g.rides > 1 ? `, davon ${part}` : part ? `, und zwar ${part}` : ''}.` : 'In dieser Woche ist gerade keine Fahrt eingeplant.')
  return out
}
