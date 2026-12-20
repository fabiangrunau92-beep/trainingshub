import { create } from 'zustand'
import { persist } from 'zustand/middleware'

interface SettingsState {
  apiKey: string
  athleteId: string
  setApiKey: (k: string) => void
  /** eigene Angaben, falls Intervals.icu sie nicht liefert */
  manual: { name?: string; birthYear?: number; heightCm?: number; sex?: 'M' | 'F'; weight?: number; bodyFat?: number; stepGoal?: number; sleepGoalH?: number }
  setManual: (m: SettingsState['manual']) => void
  haptics: boolean
  reduceMotion: boolean
  setFlag: (k: 'haptics' | 'reduceMotion', v: boolean) => void
}

/** Key aus alter v2-App übernehmen (localStorage 'th2-key', JSON-String) */
function legacyKey(): string {
  try {
    const v = localStorage.getItem('th2-key')
    const k = v ? JSON.parse(v) : ''
    return typeof k === 'string' ? k : ''
  } catch {
    return ''
  }
}

export const useSettings = create<SettingsState>()(
  persist(
    (set) => ({
      apiKey: legacyKey(),
      athleteId: '0', // 0 = Besitzer des Keys
      setApiKey: (apiKey) => set({ apiKey: apiKey.trim() }),
      manual: {},
      setManual: (manual) => set({ manual }),
      haptics: true,
      reduceMotion: false,
      setFlag: (k, v) => set({ [k]: v }),
    }),
    { name: 'fh-settings', version: 1 },
  ),
)
