import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import type { Extra } from '../lib/lumoOutfit'

export interface Goal {
  id?: string
  name: string
  date: string
  kind: GoalKind
  /** Distanz (Ultra) oder Kilometer-Ziel (Umfang) */
  km?: number
  /** Zielgewicht */
  kg?: number
  /** Beginn (Umfangsziele) */
  start?: string
}
export type EventKind = '5k' | '10k' | 'hm' | 'm' | 'ultra' | 'ride100' | 'ride160' | 'rideUltra' | 'fitness'
export type GoalKind = EventKind | 'kmRun' | 'kmRide' | 'weight'

export type PhaseKind = 'normal' | 'sick' | 'injured' | 'vacation' | 'rest' | 'stress' | 'travel' | 'build' | 'taper'
export interface Phase {
  kind: PhaseKind
  since: string
  note?: string
}

export interface ActiveChallenge {
  id: string
  start: string
}

interface ExtrasState {
  goal: Goal | null
  setGoal: (g: Goal | null) => void
  goals: Goal[]
  addGoal: (g: Goal) => void
  removeGoal: (id: string) => void
  challenges: ActiveChallenge[]
  startChallenge: (id: string, start: string) => void
  stopChallenge: (id: string) => void
  /** aktuelle Lebensphase (krank, Urlaub …) */
  phase: Phase | null
  setPhase: (p: Phase | null) => void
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
      goals: [],
      addGoal: (g) => set((s) => ({ goals: [...s.goals, { ...g, id: g.id ?? Math.random().toString(36).slice(2, 9) }].sort((a, b) => a.date.localeCompare(b.date)) })),
      removeGoal: (id) => set((s) => ({ goals: s.goals.filter((g) => g.id !== id) })),
      challenges: [],
      startChallenge: (id, start) => set((s) => ({ challenges: [...s.challenges.filter((c) => c.id !== id), { id, start }] })),
      stopChallenge: (id) => set((s) => ({ challenges: s.challenges.filter((c) => c.id !== id) })),
      phase: null,
      setPhase: (phase) => set({ phase }),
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
    {
      name: 'fh-extras',
      version: 2,
      migrate: (p, v) => {
        const st = p as { goal?: Goal | null; goals?: Goal[] }
        if (v < 2) st.goals = st.goal ? [{ ...st.goal, id: 'g1' }] : []
        return st as never
      },
    },
  ),
)
