import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import { addDaysIso } from '../utils/biometricsEngine'
import type { Shift } from '../utils/shifts'

interface ShiftState {
  /** erkannte Dienste, bis 180 Tage zurück (für den Vergleich nach Nachtdiensten) */
  shifts: Shift[]
  /** Zeitraum, den der Kalender abgedeckt hat (lokale Tage) */
  from: string | null
  to: string | null
  at: number
  granted: boolean | null
  asked: boolean
  /** ältere Dienste einmal nachgelesen */
  hist: boolean
  set: (p: Partial<Pick<ShiftState, 'granted' | 'asked' | 'hist'>>) => void
  merge: (fresh: Shift[], from: string, to: string, at: number) => void
}

export const useShifts = create<ShiftState>()(
  persist(
    (set) => ({
      shifts: [],
      from: null,
      to: null,
      at: 0,
      granted: null,
      asked: false,
      hist: false,
      set: (p) => set(p),
      merge: (fresh, from, to, at) =>
        set((s) => {
          const cut = new Date(at - 180 * 86400000).toISOString().slice(0, 10)
          // abgedeckten Zeitraum ersetzen (gelöschte Dienste fallen raus), ältere behalten
          const keep = s.shifts.filter((x) => (x.day < from || x.day > to) && x.day >= cut)
          // schließt der neue Zeitraum nicht an, gilt die Lücke als unbekannt, nicht als frei
          const joined = s.from && s.to && s.from < from && s.to >= addDaysIso(from, -1)
          return { shifts: [...keep, ...fresh].sort((a, b) => a.start - b.start), from: joined ? s.from : from, to, at }
        }),
    }),
    { name: 'fh-shifts', version: 1 },
  ),
)

/** Weiß die App für diesen Tag, ob Dienst ist? (Kalender hat ihn abgedeckt) */
export const covered = (day: string) => {
  const { from, to, granted } = useShifts.getState()
  return !!granted && !!from && !!to && day >= from && day <= to
}
