import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import type { Focus } from '../utils/stabi'

interface StabiState {
  /** beendete Routinen, neueste zuletzt */
  done: { date: string; focus: Focus }[]
  add: (date: string, focus: Focus) => void
  /** Übungen werden angesagt */
  voice: boolean
  setVoice: (v: boolean) => void
}

export const useStabi = create<StabiState>()(
  persist(
    (set) => ({
      done: [],
      add: (date, focus) => set((s) => ({ done: [...s.done.slice(-199), { date, focus }] })),
      voice: true,
      setVoice: (voice) => set({ voice }),
    }),
    { name: 'fh-stabi', version: 1 },
  ),
)
