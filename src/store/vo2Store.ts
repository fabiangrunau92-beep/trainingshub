import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import type { Checked } from '../utils/vo2train'

/** geprüfte Aufzeichnungen für die VO2max-Schätzung, je Einheit einmal geladen */
interface Vo2State {
  m: Record<string, Checked>
  add: (m: Record<string, Checked>) => void
}
export const useVo2Store = create<Vo2State>()(
  persist((set) => ({ m: {}, add: (m) => set((s) => ({ m: { ...s.m, ...m } })) }), { name: 'fh-vo2', version: 2, migrate: () => ({ m: {} }), partialize: (s) => ({ m: s.m }) }),
)
