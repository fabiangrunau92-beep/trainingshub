import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import type { BigId } from '../utils/bigQuestions'
import type { Answer, TopicId } from '../utils/feelAsk'
import { FEEL_V, type Tap } from '../utils/feelModel'
import { localDay } from '../utils/shifts'
import { emptyEntry, useJournal } from './journalStore'

/** So lange ersetzt eine neue Antwort auf dieselbe Frage die letzte (vertippt) */
const FIX_MS = 2 * 60000
/** Notbremse für den Gerätespeicher (≈ 60 Byte je Eingabe); reicht bei fünf Eingaben am Tag über zehn Jahre */
const MAX = 20000

interface FeelState {
  log: Tap[]
  add: (tap: Tap) => void
  remove: (t: number) => void
  /** Antworten auf Fragen, aufsteigend nach Zeit */
  answers: Answer[]
  answer: (a: Answer) => void
  unanswer: (a: Answer) => void
  /** zuletzt übersprungen je Frage */
  skips: Partial<Record<TopicId, number>>
  skip: (q: TopicId) => void
  /** früher bewertete Sätze im Profil; −1 = ausgeblendet. Neu bewerten geht nicht mehr, nur wieder anzeigen (null) */
  said: Record<string, 1 | -1>
  say: (id: string, v: 1 | -1 | null) => void
  /** eigene Einschätzung zu den fünf Fragen (utils/bigQuestions), Nummer der Antwort */
  own: Partial<Record<BigId, number>>
  setOwn: (id: BigId, v: number | null) => void
  /** Rat befolgt? Schlüssel „Tag|Rat“ (utils/adviceCheck) */
  did: Record<string, 0 | 1>
  setDid: (id: string, v: 0 | 1) => void
}

/** Die erste Eingabe des Tages bis 14 Uhr ist zugleich die Antwort am Morgen im Journal; nach einem Tagschlaf zählt auch die Morgenfrage später (b) */
export const morningOf = (day: string, log: Tap[]) => {
  const first = log.find((x) => localDay(x.t) === day)
  return first && (first.b || new Date(first.t).getHours() < 14) ? FEEL_V[first.k] : null
}
function syncJournal(day: string, old: Tap[], log: Tap[]) {
  const j = useJournal.getState()
  const before = morningOf(day, old)
  const feeling = morningOf(day, log)
  // steht im Journal etwas anderes als die bisherige Eingabe, hast du es dort selbst bewertet: das bleibt
  if (before === feeling || (j.entries[day]?.feeling ?? null) !== before) return
  j.save(day, { ...(j.entries[day] ?? emptyEntry), feeling })
}

/** Alle Eingaben „So fühle ich mich gerade“, aufsteigend nach Zeit */
export const useFeelLog = create<FeelState>()(
  persist(
    (set, get) => ({
      log: [],
      add: (tap) => {
        // jede Eingabe zählt, auch kurz nacheinander; falsche löscht man einzeln. Zeit = Kennung, daher nie doppelt
        const old = get().log
        const last = old.at(-1)
        const t = last && tap.t <= last.t && last.t - tap.t < FIX_MS ? last.t + 1 : tap.t
        const log = [...old, { ...tap, t }].slice(-MAX)
        set({ log })
        syncJournal(localDay(tap.t), old, log)
      },
      remove: (t) => {
        const old = get().log
        const log = old.filter((x) => x.t !== t)
        set({ log })
        syncJournal(localDay(t), old, log)
      },
      answers: [],
      answer: (a) => set((s) => ({ answers: [...s.answers.filter((x) => !(x.q === a.q && x.at === a.at && a.t - x.t < FIX_MS)), a].slice(-MAX) })),
      unanswer: (a) => set((s) => ({ answers: s.answers.filter((x) => !(x.t === a.t && x.q === a.q)) })),
      skips: {},
      skip: (q) => set((s) => ({ skips: { ...s.skips, [q]: Date.now() } })),
      said: {},
      say: (id, v) => set((s) => { const said = { ...s.said }; if (v) said[id] = v; else delete said[id]; return { said } }),
      own: {},
      setOwn: (id, v) => set((s) => ({ own: { ...s.own, [id]: v ?? undefined } })),
      did: {},
      setDid: (id, v) => set((s) => ({ did: { ...s.did, [id]: v } })),
    }),
    { name: 'fh-feel', version: 1 },
  ),
)
