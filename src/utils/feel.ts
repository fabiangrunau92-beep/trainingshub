/**
 * Gefühl gegen Daten: Morgens tippen, wie fit man sich fühlt, danach mit der Erholung vergleichen.
 * Drei Stufen auf beiden Seiten: Erschöpft/Müde – Okay – Gut/Top gegen rot – gelb – grün.
 *
 * Belegt: Fragen zum Befinden bilden Trainingsbelastung empfindlicher ab als Blutwerte oder Puls und stimmen mit ihnen
 * meist nicht überein (Saw, Main & Gastin 2016, Br J Sports Med 50:281, 56 Studien). Abweichungen sind also normal und
 * das Gefühl wird nicht „korrigiert“.
 * Eigene Regeln: Bilanz ab 10 Morgen; Zusammenhang ab 14 Morgen und |r| · √n > 2,6 (vier Werte im Vergleich).
 */
import type { JournalEntry } from '../store/journalStore'
import { addDaysIso, recoveryZone, type DayMetrics } from './biometricsEngine'
import { pearson } from './drivers'
import { alignEras } from './eras'

export const FEEL = ['Erschöpft', 'Müde', 'Okay', 'Gut', 'Top']
export const MIN_FEEL_N = 10
const MIN_LINK_N = 14

export type Level = 0 | 1 | 2
export const feelLevel = (f: number): Level => (f <= 2 ? 0 : f === 3 ? 1 : 2)
export const recLevel = (r: number): Level => ({ red: 0, yellow: 1, green: 2 })[recoveryZone(r)] as Level

export interface FeelVerdict {
  /** Gefühl minus Werte in Stufen: 0 = passt, > 0 = fühlt sich besser an */
  d: number
  title: string
  text: string
}

/** Auffällige Werte des Tages in Klartext */
function low(m: Pick<DayMetrics, 'hrvZ' | 'rhrZ' | 'sleepPct'>): string[] {
  return [m.hrvZ != null && m.hrvZ <= -1 && 'die HRV ist niedriger als sonst', m.rhrZ != null && m.rhrZ <= -1 && 'der Ruhepuls ist höher als sonst', m.sleepPct != null && m.sleepPct < 80 && 'die Nacht war kurz'].filter((x): x is string => !!x)
}

export function feelVerdict(feel: number, m: Pick<DayMetrics, 'recovery' | 'hrvZ' | 'rhrZ' | 'sleepPct'>): FeelVerdict | null {
  if (m.recovery == null) return null
  const f = feelLevel(feel)
  const d = f - recLevel(m.recovery)
  if (d === 0) return { d, title: 'Gefühl und Werte passen zusammen', text: f === 2 ? 'Beides spricht für einen guten Tag.' : f === 1 ? 'Beides liegt im mittleren Bereich.' : 'Beides spricht für einen ruhigen Tag.' }
  const l = low(m)
  if (d > 0) {
    const why = l.length ? ` Grund: ${l.length > 1 ? `${l.slice(0, -1).join(', ')} und ${l.at(-1)}` : l[0]}.` : ''
    return { d, title: d > 1 ? 'Du fühlst dich deutlich besser als deine Werte' : 'Du fühlst dich etwas besser als deine Werte', text: `Die Messwerte sehen weniger Erholung.${why} Bleib heute innerhalb deines Limits.` }
  }
  return { d, title: d < -1 ? 'Du fühlst dich deutlich schlechter als deine Werte' : 'Du fühlst dich etwas schlechter als deine Werte', text: 'Puls und HRV sehen nicht alles, zum Beispiel Stress oder schwere Beine. Nimm dein Gefühl ernst und fang locker an.' }
}

export interface FeelRow {
  date: string
  era?: number
  recovery: number | null
  sleepH: number | null
  hrv: number | null
  rhr: number | null
  load: number
}
export interface FeelStats {
  /** Morgen mit Gefühl und Erholungswert */
  n: number
  same: number
  better: number
  worse: number
  /** woran das Gefühl am stärksten hängt; null = nichts klar */
  link: { key: 'sleepH' | 'hrv' | 'rhr' | 'load'; r: number; n: number } | null
}

/** Bilanz über alle Morgen in `rows` (aufsteigend) */
export function feelStats(entries: Record<string, JournalEntry>, rows: FeelRow[]): FeelStats {
  const out: FeelStats = { n: 0, same: 0, better: 0, worse: 0, link: null }
  const felt = (date: string) => entries[date]?.feeling ?? null
  for (const r of rows) {
    const f = felt(r.date)
    if (f == null || r.recovery == null) continue
    const d = feelLevel(f) - recLevel(r.recovery)
    out.n++
    if (d === 0) out.same++
    else if (d > 0) out.better++
    else out.worse++
  }
  const list = alignEras(rows, ['sleepH', 'hrv', 'rhr'])
  const load = new Map(rows.map((r) => [r.date, r.load]))
  const val = { sleepH: (r: FeelRow) => r.sleepH, hrv: (r: FeelRow) => r.hrv, rhr: (r: FeelRow) => r.rhr, load: (r: FeelRow) => load.get(addDaysIso(r.date, -1)) ?? null }
  // erwartete Richtung: mehr Schlaf und HRV = besser, mehr Ruhepuls und Last vom Vortag = schlechter
  const sign = { sleepH: 1, hrv: 1, rhr: -1, load: -1 }
  for (const key of ['sleepH', 'hrv', 'rhr', 'load'] as const) {
    const p = list.flatMap((r) => { const f = felt(r.date), v = val[key](r); return f != null && v != null ? [[f, v]] : [] })
    if (p.length < MIN_LINK_N) continue
    const r = pearson(p.map((x) => x[0]), p.map((x) => x[1]))
    if (r == null || !Number.isFinite(r) || r * sign[key] <= 0 || Math.abs(r) * Math.sqrt(p.length) <= 2.6) continue
    if (!out.link || Math.abs(r) > Math.abs(out.link.r)) out.link = { key, r, n: p.length }
  }
  return out
}

const LINK = { sleepH: 'Nach längeren Nächten fühlst du dich morgens besser.', hrv: 'An Tagen mit höherer HRV fühlst du dich morgens besser.', rhr: 'An Tagen mit höherem Ruhepuls fühlst du dich morgens schlechter.', load: 'Nach Tagen mit viel Training fühlst du dich morgens schlechter.' }

export function feelSummary(s: FeelStats): string {
  if (s.n < MIN_FEEL_N) return `${s.n} von ${MIN_FEEL_N} Morgen beantwortet, danach zeigt die App, wie gut dein Gefühl zu den Werten passt.`
  const off = s.better === s.worse ? '' : s.better > s.worse ? ' Wenn nicht, fühlst du dich meist besser, als die Werte zeigen.' : ' Wenn nicht, fühlst du dich meist schlechter, als die Werte zeigen.'
  return `An ${s.same} von ${s.n} Morgen passten Gefühl und Werte zusammen.${s.same < s.n ? off : ''}${s.link ? ` ${LINK[s.link.key]}` : ''}`
}
