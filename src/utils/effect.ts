/**
 * „Wirkt dein Training?“ – Trainingsbelastung (CTL, Intervals) gegen echte Leistung.
 * Leistung = Effizienz bei gleichem Puls: Rad = EF aus Intervals (Normalized Power ÷ Puls),
 * Laufen = Meter pro Herzschlag (Tempo ÷ Puls). Steigt sie, ist die aerobe Fitness gewachsen
 * (Allen & Coggan 2010, Training and Racing with a Power Meter). CTL selbst misst nur, wie viel du trainierst.
 * Drinnen und draußen getrennt, weil Rolle und Straße andere Pulswerte liefern. Ohne Puls-Ausreißer, ab 20 min.
 */
import type { Activity, WellnessDay } from './biometricsEngine'
import { SPORT_RE } from './sport'

export type EffGroup = 'rideOut' | 'rideIn' | 'run'
export const GROUP_LABEL: Record<EffGroup, string> = { rideOut: 'Rad draußen', rideIn: 'Rad drinnen', run: 'Laufen' }
const MIN_N = 4

export function groupOf(a: Activity): EffGroup | null {
  if (SPORT_RE.run.test(a.type)) return 'run'
  if (SPORT_RE.ride.test(a.type)) return a.indoor || /virtual/i.test(a.type) ? 'rideIn' : 'rideOut'
  return null
}

/** Effizienz einer Einheit oder null */
export function effOf(a: Activity): number | null {
  if (a.hrIssue || (a.durationSec ?? 0) < 20 * 60) return null
  const g = groupOf(a)
  if (!g) return null
  if (g === 'run') return a.avgSpeed && a.avgHr && a.avgHr > 80 ? (a.avgSpeed * 60) / a.avgHr : null
  return a.ef != null && a.ef > 0.3 && a.ef < 3 ? a.ef : null
}

const median = (v: number[]) => {
  const s = [...v].sort((a, b) => a - b)
  const m = s.length >> 1
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2
}
/** Standardfehler des Mittelwerts */
const sem = (v: number[]) => { const m = v.reduce((a, b) => a + b, 0) / v.length; return Math.sqrt(v.reduce((s, x) => s + (x - m) ** 2, 0) / (v.length - 1) / v.length) }
const shift = (d: string, n: number) => new Date(Date.parse(d + 'T12:00:00Z') + n * 86400000).toISOString().slice(0, 10)

export type Verdict = 'wirkt' | 'stillstand' | 'sinkt' | 'effizienter' | 'weniger' | 'schwächer' | 'gleich' | 'offen'
export interface EffRow {
  group: EffGroup
  /** Änderung der Effizienz (Anteil, 0,03 = +3 %) */
  effChange: number
  /** größer als zwei Standardfehler, also mehr als die übliche Streuung deiner Einheiten */
  clear: boolean
  n: [number, number]
}
export interface EffWindow {
  weeks: 4 | 12 | 52
  ctlChange: number | null
  rows: EffRow[]
  verdict: Verdict | null
}

function ctlAt(well: WellnessDay[], day: string): number | null {
  let best: WellnessDay | null = null
  for (const w of well) if (w.date <= day && w.ctl != null && (!best || w.date > best.date)) best = w
  return best?.ctl ?? null
}

export function trainingEffect(acts: Activity[], well: WellnessDay[], today: string, weeks: 4 | 12 | 52): EffWindow {
  const len = weeks * 7
  const from = shift(today, -len)
  const prevFrom = shift(today, -2 * len)
  const by: Record<EffGroup, [number[], number[]]> = { rideOut: [[], []], rideIn: [[], []], run: [[], []] }
  for (const a of acts) {
    if (a.date > today || a.date <= prevFrom) continue
    const e = effOf(a)
    const g = groupOf(a)
    if (e == null || !g) continue
    by[g][a.date > from ? 1 : 0].push(e)
  }
  const rows: EffRow[] = []
  for (const g of Object.keys(by) as EffGroup[]) {
    const [p, c] = by[g]
    if (p.length >= MIN_N && c.length >= MIN_N) rows.push({ group: g, effChange: median(c) / median(p) - 1, clear: Math.abs(median(c) / median(p) - 1) > 2 * Math.hypot(sem(p), sem(c)) / median(p), n: [p.length, c.length] })
  }
  const c0 = ctlAt(well, from)
  const c1 = ctlAt(well, today)
  const ctlChange = c0 != null && c1 != null ? c1 - c0 : null
  // Gesamturteil aus der Einheit mit den meisten Daten
  const main = [...rows].sort((a, b) => b.n[1] + b.n[0] - (a.n[1] + a.n[0]))[0]
  let verdict: Verdict | null = null
  if (main && ctlChange != null) {
    const up = ctlChange >= 3
    const down = ctlChange <= -3
    const e = main.effChange
    if (Math.abs(e) >= 0.02 && !main.clear) verdict = 'offen'
    else if (up) verdict = e >= 0.02 ? 'wirkt' : e <= -0.02 ? 'sinkt' : 'stillstand'
    else if (e >= 0.02) verdict = 'effizienter'
    else if (e <= -0.02) verdict = down ? 'weniger' : 'schwächer'
    else verdict = 'gleich'
  }
  return { weeks, ctlChange, rows, verdict }
}

export const VERDICT_TEXT: Record<Verdict, string> = {
  wirkt: 'Es wirkt: Du trainierst mehr und leistest bei gleichem Puls mehr.',
  stillstand: 'Mehr Training, aber gleiche Leistung bei gleichem Puls. Warum, lässt sich daraus nicht sagen. Mehr Abwechslung oder ein paar ruhigere Tage wären einen Versuch wert.',
  sinkt: 'Mehr Training, aber weniger Leistung bei gleichem Puls. Das kann an Ermüdung liegen, aber auch an Wetter oder Strecke. Achte auf Schlaf und ruhige Tage.',
  effizienter: 'Effizienter geworden, ohne mehr zu trainieren.',
  weniger: 'Weniger Training und etwas weniger Leistung – normal nach einer ruhigeren Phase.',
  schwächer: 'Gleich viel Training, aber weniger Leistung bei gleichem Puls. Hitze, Müdigkeit oder ein Infekt können das auslösen. Achte ein paar Tage auf Schlaf und lockeres Training.',
  offen: 'Deine Einheiten schwanken stärker als der Unterschied zwischen den Zeiträumen. Ob sich etwas verändert hat, lässt sich noch nicht sagen.',
  gleich: 'Belastung und Leistung sind ungefähr gleich geblieben.',
}
