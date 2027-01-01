import { HABITS, type HabitKey, type JournalEntry } from '../store/journalStore'
import type { DayMetrics } from './biometricsEngine'
import { habitOf } from './morningAsk'
import { apart, CAUSE_Z, mean, MIN_SIDE } from './feelModel'

export interface HabitImpact {
  key: HabitKey
  label: string
  withN: number
  withoutN: number
  /** Differenz Ø-Erholung mit − ohne (Punkte), null bei zu wenig Daten */
  delta: number | null
  /** größer als die übliche Streuung der Tage */
  clear: boolean
}

/**
 * Erholung an Tagen mit und ohne Gewohnheit (der Eintrag am Tag D beschreibt den Abend davor).
 * Tage, an denen nur das Gefühl steht, zählen nicht: Dort wurde nach der Gewohnheit nie gefragt.
 * `skip`: Tage, an denen die Erholung aus anderem Grund abweicht (Nachtdienst).
 */
export function habitImpact(days: DayMetrics[], entries: Record<string, JournalEntry>, skip: (day: string) => boolean = () => false): HabitImpact[] {
  return HABITS.map(({ key, label }) => {
    const yes: number[] = []
    const no: number[] = []
    for (const d of days) {
      const e = entries[d.date]
      if (!e || d.recovery == null || skip(d.date)) continue
      const v = habitOf(e, key)
      if (v == null) continue
      ;(v ? yes : no).push(d.recovery)
    }
    const enough = yes.length >= MIN_SIDE && no.length >= MIN_SIDE
    return { key, label, withN: yes.length, withoutN: no.length, delta: enough ? Math.round(mean(yes) - mean(no)) : null, clear: enough && apart(yes, no, CAUSE_Z) }
  })
}
