import { create } from 'zustand'
import { persist } from 'zustand/middleware'

import type { HcDay } from '../native/health'

/** Daten aus Health Connect (nur lokal gespeichert) */
export interface SleepSession {
  date: string
  /** Minuten seit 0 Uhr */
  startMin: number
  endMin: number
  /** Dauer in Minuten (Hauptschlaf) */
  min: number
  /** weitere Schlafblöcke am selben Tag (Nickerchen, Tagschlaf) in Minuten */
  napMin?: number
  napCount?: number
}

interface HealthState {
  enabled: boolean
  setEnabled: (v: boolean) => void
  sleeps: SleepSession[]
  lastSleep: SleepSession | null
  setSleeps: (l: SleepSession[]) => void
  lastSync: number
  setSync: (t: number) => void
  /** Werte je Typ der letzten 7 Tage (-1 = keine Freigabe) */
  probe: Record<string, number>
  setProbe: (p: Record<string, number>) => void
  /** Tageswerte je Datum */
  daily: Record<string, HcDay>
  setDaily: (d: Record<string, HcDay>) => void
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
      probe: {},
      setProbe: (probe) => set({ probe }),
      daily: {},
      setDaily: (daily) => set({ daily }),
    }),
    { name: 'fh-health', version: 1 },
  ),
)
