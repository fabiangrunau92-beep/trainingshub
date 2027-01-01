import { create } from 'zustand'
import { persist } from 'zustand/middleware'

/** Journal-Eintrag eines Tages (Datum YYYY-MM-DD) */
export interface JournalEntry {
  /** Morning-Check-in: Gefühl 1–5 */
  feeling: number | null
  stress: number | null
  alcohol: boolean
  lateCaffeine: boolean
  lateMeal: boolean
  screenLate: boolean
  note: string
}

export const emptyEntry: JournalEntry = {
  feeling: null,
  stress: null,
  alcohol: false,
  lateCaffeine: false,
  lateMeal: false,
  screenLate: false,
  note: '',
}

/** Boolesche Gewohnheiten für Journal-Analyse */
export const HABITS = [
  { key: 'alcohol', label: 'Alkohol' },
  { key: 'lateCaffeine', label: 'Koffein nach 14 Uhr' },
  { key: 'lateMeal', label: 'Spät gegessen' },
  { key: 'screenLate', label: 'Bildschirm im Bett' },
] as const
export type HabitKey = (typeof HABITS)[number]['key']

interface JournalState {
  entries: Record<string, JournalEntry>
  save: (date: string, e: JournalEntry) => void
  replaceAll: (entries: Record<string, JournalEntry>) => void
}

export const useJournal = create<JournalState>()(
  persist(
    (set) => ({
      entries: {},
      save: (date, e) => set((s) => ({ entries: { ...s.entries, [date]: e } })),
      replaceAll: (entries) => set({ entries }),
    }),
    { name: 'fh-journal', version: 1 },
  ),
)
