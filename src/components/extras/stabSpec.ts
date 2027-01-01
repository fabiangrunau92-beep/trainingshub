import { create } from 'zustand'
import type { Focus } from '../../utils/stabi'

/** was die Übungsseite zeigt; beim Öffnen festgehalten, damit eine neue Rechnung nichts austauscht */
export interface StabSpec {
  title: string
  /** Tag, für den es geplant ist */
  date: string
  focus: Focus | 'power'
  /** Nummer des Ablaufs (Stabi) */
  seed?: number
  /** Übungen und Sätze (Kraft) */
  moves?: string[]
  sets?: number
}
export const useStabPage = create<{ spec: StabSpec | null; open: (spec: StabSpec | null) => void }>((set) => ({ spec: null, open: (spec) => set({ spec }) }))
