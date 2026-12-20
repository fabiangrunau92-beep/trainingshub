import { create } from 'zustand'
import { persist } from 'zustand/middleware'

/** Daten aus Health Connect (nur lokal gespeichert) */
export interface SleepSession {
  date: string
  /** Minuten seit 0 Uhr */
  startMin: number
  endMin: number
  /** Dauer in Minuten */
  min: number
}

interface HealthState {
  enabled: boolean
  setEnabled: (v: boolean) => void
  sleeps: SleepSession[]
  lastSleep: SleepSession | null
  setSleeps: (l: SleepSession[]) => void
  lastSync: number
  setSync: (t: number) => void
}

export const useHealth = create<HealthState>()(
  persist(
    (set) => ({
      enabled: false,
      setEnabled: (enabled) => set({ enabled }),
      sleeps: [],
      lastSleep: null,
      setSleeps: (sleeps) => set({ sleeps, lastSleep: sleeps.at(-1) ?? null }),
      lastSync: 0,
      setSync: (lastSync) => set({ lastSync }),
    }),
    { name: 'fh-health', version: 1 },
  ),
)
