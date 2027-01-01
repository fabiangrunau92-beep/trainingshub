import { HABITS, type HabitKey, type JournalEntry } from '../store/journalStore'
import type { DayMetrics } from './biometricsEngine'

export interface HabitImpact {
  key: HabitKey
  label: string
  withN: number
  withoutN: number
  /** Differenz Ø-Erholung mit − ohne (Prozentpunkte), null bei zu wenig Daten */
  delta: number | null
}

export const MIN_HABIT_N = 3

/** Erholung an Tagen mit vs. ohne Gewohnheit (Eintrag am Tag D beschreibt den Vorabend) */
export function habitImpact(days: DayMetrics[], entries: Record<string, JournalEntry>): HabitImpact[] {
  return HABITS.map(({ key, label }) => {
    const yes: number[] = []
    const no: number[] = []
    for (const d of days) {
      const e = entries[d.date]
      if (!e || d.recovery == null) continue
      ;(e[key] ? yes : no).push(d.recovery)
    }
    const mean = (v: number[]) => v.reduce((a, b) => a + b, 0) / v.length
    const delta = yes.length >= MIN_HABIT_N && no.length >= MIN_HABIT_N ? Math.round(mean(yes) - mean(no)) : null
    return { key, label, withN: yes.length, withoutN: no.length, delta }
  })
}
