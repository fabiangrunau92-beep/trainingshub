/**
 * Becken und Fuß als fester Teil der Woche: kurze Einheiten zusätzlich zum übrigen Plan, jeden Tag neu verteilt.
 * Üblich sind drei pro Woche (zwei bis vier wie in Leppänen 2024, doi 10.1136/bjsports-2023-107926); dort dauerten sie 20 bis 35 Minuten.
 * Eigene Regeln: mindestens ein Tag Abstand, möglichst nicht am Tag vor einer harten Einheit und nicht nach einer Dienstnacht,
 * gar nicht bei Krankheit, Verletzung, Trainingspause, im Urlaub und am Tag vor und während eines Wettkampfs.
 * Nach zwei Einheiten Becken und Fuß kommt eine der übrigen Stabi-Routinen (Knie oder Hüfte, je nach Hauptsport).
 * Ausgefallenes wird nicht angehängt: Die Woche wird mit den übrigen Tagen neu verteilt.
 */
import type { PhaseKind } from '../store/extrasStore'
import type { StabiDone } from '../store/stabiStore'
import type { Focus } from '../utils/stabi'
import { addDaysIso } from '../utils/biometricsEngine'
import { mondayOf } from './calendar'
import { isHardKind } from './sessions'
import type { PlanDay } from './weekPlan'

export const STAB_MIN = 15
export const STAB_WEEK = 3
const GAP = 2

/** was an einem Tag dran ist; seed = Nummer des Ablaufs (utils/stabi) */
export interface StabDay { date: string; focus: Focus; seed: number }
export interface Stab {
  /** geplante Tage, heute eingeschlossen, aufsteigend */
  days: StabDay[]
  /** Tage, an denen es gemacht wurde */
  done: string[]
  per: number
  /** warum gerade nichts geplant ist */
  off: 'sick' | 'injured' | 'pause' | null
}

export function planStab(i: { day: string; days: PlanDay[]; done: StabiDone[]; per: number; phase: PhaseKind | null; ill?: boolean; /** für heute zu spät, wie beim übrigen Plan */ late?: boolean; /** Schwerpunkt neben Becken und Fuß */ main: Focus }): Stab {
  const full = i.done.filter((d) => !d.part && d.focus !== 'power' && d.date <= i.day).sort((a, b) => a.date.localeCompare(b.date))
  const done = [...new Set(full.map((d) => d.date))], out = (days: StabDay[], off: Stab['off'] = null): Stab => ({ days, done, per: i.per, off })
  if (i.phase === 'sick') return out([], 'sick')
  if (i.phase === 'injured') return out([], 'injured')
  if (i.phase === 'rest' || i.phase === 'vacation') return out([], 'pause')
  const no = (d: PlanDay) => ['sick', 'ill', 'vacation', 'event', 'pre'].includes(d.why) || (d.date === i.day && (i.ill || i.late)) || done.includes(d.date)
  const cost = (d: PlanDay, k: number) => k * 0.05 + (isHardKind(i.days[k + 1]?.kind ?? 'rest') ? 1.5 : 0) + (d.why === 'afternight' || d.why === 'noroom' ? 2 : 0) + (d.shift?.kind === 'nacht' ? 1 : 0) + (isHardKind(d.kind) ? 0.5 : 0) + (d.kind === 'strength' ? 0.3 : 0)
  const gap = (a: string, b: string) => Math.abs(Date.parse(b) - Date.parse(a)) >= GAP * 864e5
  const inWeek = new Map<string, number>()
  for (const d of done) inWeek.set(mondayOf(d), (inWeek.get(mondayOf(d)) ?? 0) + 1)
  // höchstens 128 Möglichkeiten: so viele Tage wie erlaubt, bei Gleichstand die günstigsten
  let best: { v: number; l: string[] } = { v: 0, l: [] }
  const go = (k: number, l: string[], v: number, week: Map<string, number>) => {
    if (v > best.v) best = { v, l }
    for (let n = k; n < i.days.length; n++) {
      const d = i.days[n], w = mondayOf(d.date), have = week.get(w) ?? 0
      if (no(d) || have >= i.per || ![...done.slice(-1), ...l.slice(-1)].every((x) => gap(x, d.date))) continue
      go(n + 1, [...l, d.date], v + 10 - cost(d, n), new Map(week).set(w, have + 1))
    }
  }
  go(0, [], 0, inWeek)
  const last = full.slice(-2).map((d) => d.focus), n = { base: full.filter((d) => d.focus === 'base').length, main: full.filter((d) => d.focus !== 'base').length }
  return out(best.l.map((date) => {
    const main = last.length >= 2 && last.slice(-2).every((f) => f === 'base'), focus = main ? i.main : 'base'
    last.push(focus)
    return { date, focus, seed: main ? n.main++ : n.base++ }
  }))
}

/** gemacht in der Kalenderwoche von `day` */
export const stabWeek = (s: Stab, day: string) => s.done.filter((d) => d >= mondayOf(day) && d < addDaysIso(mondayOf(day), 7)).length
