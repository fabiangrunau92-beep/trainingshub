import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import { addDaysIso } from '../utils/biometricsEngine'

/** Eintrag eines Tages (Datum YYYY-MM-DD, beschreibt den Abend und Tag davor). Ältere Einträge bleiben vollständig */
export interface JournalEntry {
  /** Morning-Check-in: Gefühl 1–5 */
  feeling: number | null
  stress: number | null
  alcohol: boolean
  lateCaffeine: boolean
  lateMeal: boolean
  screenLate: boolean
  note: string
  /** Zeitpunkt der Antwort auf die Frage des Coaches; gilt nur für Alkohol und spätes Essen */
  evening?: number
  /** Morgen-Abfrage: gezeigte Fragen und gegebene Antworten; offen gelassen = nicht in `asked` */
  shown?: HabitKey[]
  asked?: Partial<Record<HabitKey, 0 | 1>>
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

/** Gewohnheiten, nach denen der Coach morgens fragt */
export const HABITS = [
  { key: 'alcohol', label: 'Alkohol' },
  { key: 'lateCaffeine', label: 'Koffein nach 14 Uhr' },
  { key: 'lateMeal', label: 'Spät gegessen' },
  { key: 'screenLate', label: 'Bildschirm im Bett' },
  { key: 'calm', label: 'Abends abgeschaltet' },
  { key: 'woken', label: 'Nachts geweckt' },
  { key: 'nap', label: 'Tagsüber geschlafen' },
  { key: 'drank', label: 'Genug getrunken' },
  { key: 'refuel', label: 'Nach dem Training gegessen' },
  { key: 'mobility', label: 'Dehnen oder Stabi' },
] as const
export type HabitKey = (typeof HABITS)[number]['key']

export const EVENINGS = [
  { t: 'Nein', alcohol: false, lateMeal: false },
  { t: 'Alkohol', alcohol: true, lateMeal: false },
  { t: 'Spät gegessen', alcohol: false, lateMeal: true },
  { t: 'Beides', alcohol: true, lateMeal: true },
] as const
/** gegebene Antwort als Nummer in EVENINGS, sonst null */
export const eveningOf = (e?: JournalEntry) => (e?.evening == null ? null : +e.alcohol + 2 * +e.lateMeal)
const OLD = ['alcohol', 'lateCaffeine', 'lateMeal', 'screenLate'] as const
/** Alter Eintrag aus dem Journal: Nur wer dort etwas angegeben hat, hat auch die Gewohnheiten gesehen */
export const filled = (e: JournalEntry) => e.evening == null && (e.stress != null || !!e.note || OLD.some((k) => e[k]))

export interface EveningSkip { day: string; n: number }
/** nach drei Mal Überspringen hintereinander eine Woche Ruhe */
const TIRED = 3
const PAUSE_DAYS = 7
export const eveningOpen = (e: JournalEntry | undefined, skip: EveningSkip | null, day: string) =>
  !(e && (e.evening != null || e.shown || filled(e))) && !(skip && (skip.day === day || (skip.n >= TIRED && addDaysIso(skip.day, PAUSE_DAYS) > day)))

interface JournalState {
  entries: Record<string, JournalEntry>
  save: (date: string, e: JournalEntry) => void
  /** Antwort auf die Frage des Coaches (Nummer in EVENINGS); null nimmt sie zurück */
  answer: (date: string, i: number | null) => void
  /** Morgen-Abfrage abschließen: merkt auch, welche Fragen offen blieben */
  morning: (date: string, shown: HabitKey[], asked: Partial<Record<HabitKey, 0 | 1>>) => void
  /** Antworten der Morgen-Abfrage löschen; gefragt wird an dem Tag nicht noch einmal */
  dropMorning: (date: string) => void
  skip: EveningSkip | null
  skipEvening: (day: string) => void
  replaceAll: (entries: Record<string, JournalEntry>) => void
}

export const useJournal = create<JournalState>()(
  persist(
    (set) => ({
      entries: {},
      save: (date, e) => set((s) => ({ entries: { ...s.entries, [date]: e } })),
      answer: (date, i) =>
        set((s) => {
          const old = s.entries[date] ?? emptyEntry
          const { t: _, ...v } = EVENINGS[i ?? 0]
          // die neuere Antwort gilt, auch gegenüber der Morgen-Abfrage
          const asked = old.asked && { ...old.asked }
          if (asked) { delete asked.alcohol; delete asked.lateMeal }
          return { entries: { ...s.entries, [date]: { ...old, ...v, ...(asked ? { asked } : {}), evening: i == null ? undefined : Date.now() } }, ...(i == null ? {} : { skip: null }) }
        }),
      morning: (date, shown, asked) => set((s) => ({ entries: { ...s.entries, [date]: { ...(s.entries[date] ?? emptyEntry), shown, asked } } })),
      dropMorning: (date) => set((s) => (s.entries[date] ? { entries: { ...s.entries, [date]: { ...s.entries[date], asked: {} } } } : s)),
      skip: null,
      skipEvening: (day) => set((s) => ({ skip: { day, n: (s.skip?.n ?? 0) + 1 } })),
      replaceAll: (entries) => set({ entries }),
    }),
    { name: 'fh-journal', version: 1 },
  ),
)
