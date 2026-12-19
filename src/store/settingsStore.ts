import { create } from 'zustand'
import { persist } from 'zustand/middleware'

interface SettingsState {
  apiKey: string
  athleteId: string
  setApiKey: (k: string) => void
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
    }),
    { name: 'fh-settings', version: 1 },
  ),
)
