/**
 * Welcher Schlaf lag VOR einer Einheit? Intervals kennt zum Schlaf nur das Datum. Nach einem Nachtdienst liegt die Heimfahrt
 * aber vor dem Tagschlaf desselben Datums: Dann zählt der Schlaf des Vortags. Entscheidend ist das Schlafende aus Health Connect.
 * Ohne Schlafzeiten bleibt nach einem Nachtdienst offen, was zuerst kam: Die Einheit fällt aus dem Vergleich (null).
 */
import type { SleepSession } from '../store/healthStore'
import { addDaysIso, type Activity } from './biometricsEngine'
import { actSpan } from './dayHours'
import { localDay, type Shift } from './shifts'

export type SleepDay = (a: Activity) => string | null

export function sleepBefore(sleeps: Pick<SleepSession, 'date' | 'endMin'>[], shifts: Pick<Shift, 'kind' | 'end'>[]): SleepDay {
  const end = new Map(sleeps.map((s) => [s.date, s.endMin]))
  const night = new Set(shifts.filter((s) => s.kind === 'nacht').map((s) => localDay(s.end)))
  return (a) => {
    const e = end.get(a.date)
    if (e != null) return actSpan(a)[0] < e ? addDaysIso(a.date, -1) : a.date
    return night.has(a.date) ? null : a.date
  }
}
