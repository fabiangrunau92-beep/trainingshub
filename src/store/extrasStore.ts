import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import type { Extra } from '../lib/lumoOutfit'

export interface Goal {
  name: string
  date: string
  kind: GoalKind
}
export type GoalKind = '5k' | '10k' | 'hm' | 'm' | 'ride100' | 'ride160' | 'fitness'

export interface ActiveChallenge {
  id: string
  start: string
}

interface ExtrasState {
  goal: Goal | null
  setGoal: (g: Goal | null) => void
  challenges: ActiveChallenge[]
  startChallenge: (id: string, start: string) => void
  stopChallenge: (id: string) => void
  /** Ruhetag 0 = So … 6 = Sa, null = aus */
  restDay: number | null
  setRestDay: (d: number | null) => void
  /** gewähltes Lumo-Accessoire (null = täglich überraschen) */
  wardrobe: Extra | null
  setWardrobe: (e: Extra | null) => void
  /** Ort für Wetter */
  place: { name: string; lat: number; lon: number } | null
  setPlace: (p: ExtrasState['place']) => void
  /** Morgen-Check zuletzt gezeigt (Datum) */
  briefSeen: string
  /** Morgen-Check anzeigen */
  brief: boolean
  setBrief: (v: boolean) => void
  setBriefSeen: (d: string) => void
}

export const useExtras = create<ExtrasState>()(
  persist(
    (set) => ({
      goal: null,
      setGoal: (goal) => set({ goal }),
      challenges: [],
      startChallenge: (id, start) => set((s) => ({ challenges: [...s.challenges.filter((c) => c.id !== id), { id, start }] })),
      stopChallenge: (id) => set((s) => ({ challenges: s.challenges.filter((c) => c.id !== id) })),
      restDay: null,
      setRestDay: (restDay) => set({ restDay }),
      wardrobe: null,
      setWardrobe: (wardrobe) => set({ wardrobe }),
      place: null,
      setPlace: (place) => set({ place }),
      briefSeen: '',
      brief: true,
      setBrief: (brief) => set({ brief }),
      setBriefSeen: (briefSeen) => set({ briefSeen }),
    }),
    { name: 'fh-extras', version: 1 },
  ),
)
