import { addDays, isToday, startOfDay } from 'date-fns'
import { create } from 'zustand'

export type TabId = 'overview' | 'sleep' | 'recovery' | 'strain' | 'coach'

interface UiState {
  tab: TabId
  date: Date
  notice: string | null
  journalOpen: boolean
  workoutId: string | null
  setJournalOpen: (open: boolean) => void
  openWorkout: (id: string | null) => void
  setTab: (tab: TabId) => void
  notify: (msg: string) => void
  shiftDate: (days: number) => void
  resetDate: () => void
}

export const useUi = create<UiState>((set) => ({
  tab: 'overview',
  date: startOfDay(new Date()),
  notice: null,
  journalOpen: false,
  workoutId: null,
  setJournalOpen: (journalOpen) => set({ journalOpen }),
  openWorkout: (workoutId) => set({ workoutId }),
  setTab: (tab) => set({ tab }),
  notify: (msg) => {
    set({ notice: msg })
    setTimeout(() => set((s) => (s.notice === msg ? { notice: null } : s)), 2200)
  },
  // nie in die Zukunft blättern
  shiftDate: (days) =>
    set((s) => {
      const next = addDays(s.date, days)
      return next > startOfDay(new Date()) ? s : { date: next }
    }),
  resetDate: () => set({ date: startOfDay(new Date()) }),
}))

export const isTodaySelected = (d: Date) => isToday(d)
