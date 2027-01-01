import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import type { Focus } from '../utils/stabi'

export interface StabiDone {
  date: string
  /** power = geplantes Krafttraining */
  focus: Focus | 'power'
  /** Beginn (lokale Zeit) und geübte Sekunden ohne Pausen und Übersprungenes; fehlen bei Einträgen vor dem 01.01.2027 */
  start?: string
  sec?: number
  /** Dauer mit Pausen */
  span?: number
  name?: string
  /** abgebrochen oder viel übersprungen: Die Zeit zählt, die Routine gilt nicht als gemacht */
  part?: true
}

/** reicht für zehn Jahre, auch täglich */
const MAX = 4000
export const PER_WEEK = [2, 3, 4] as const

interface StabiState {
  /** beendete Routinen, neueste zuletzt */
  done: StabiDone[]
  /** alle beendeten, auch über die gespeicherten hinaus; fehlt bei älteren Ständen */
  total?: number
  add: (d: StabiDone) => void
  /** Eintrag löschen, erkannt am Beginn */
  remove: (start: string) => void
  /** Becken und Fuß pro Woche; fehlt bei älteren Ständen */
  perWeek?: number
  setPerWeek: (n: number) => void
  /** Übungen werden angesagt */
  voice: boolean
  setVoice: (v: boolean) => void
}

export const useStabi = create<StabiState>()(
  persist(
    (set) => ({
      done: [],
      add: (d) => set((s) => ({ done: [...s.done.slice(1 - MAX), d], total: (s.total ?? s.done.length) + (d.part ? 0 : 1) })),
      remove: (start) => set((s) => ({ done: s.done.filter((d) => d.start !== start), total: s.total ?? s.done.length })),
      setPerWeek: (perWeek) => set({ perWeek }),
      voice: true,
      setVoice: (voice) => set({ voice }),
    }),
    { name: 'fh-stabi', version: 1 },
  ),
)
