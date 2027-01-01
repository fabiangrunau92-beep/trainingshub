import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import type { HrGaps } from '../utils/hrWarning'
import type { Checked } from '../utils/vo2train'

/** geprüfte Aufzeichnungen für die VO2max-Schätzung, je Einheit einmal geladen */
interface Vo2State {
  m: Record<string, Checked>
  /** Pulsausfälle der letzten zwei Wochen, für die Warnung */
  g: HrGaps
  add: (m: Record<string, Checked>, g: HrGaps) => void
}
export const useVo2Store = create<Vo2State>()(
  persist((set) => ({ m: {}, g: {}, add: (m, g) => set((s) => ({ m: { ...s.m, ...m }, g: { ...s.g, ...g } })) }), { name: 'fh-vo2', version: 3, migrate: (s, v) => ({ m: v === 2 ? (s as Vo2State).m : {}, g: {} }), partialize: (s) => ({ m: s.m, g: s.g }) }),
)
