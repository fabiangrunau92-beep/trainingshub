import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import type { BigId } from '../utils/bigQuestions'
import type { Answer, TopicId } from '../utils/feelAsk'
import { FEEL_V, type Tap } from '../utils/feelModel'
import { localDay } from '../utils/shifts'
import { emptyEntry, useJournal } from './journalStore'

/** So lange nach dem Tippen ersetzt eine neue Eingabe die letzte (vertippt) */
const FIX_MS = 2 * 60000
/** ältere Eingaben fallen weg, damit der Gerätespeicher nicht vollläuft (≈ 60 Byte je Eingabe) */
const MAX = 12000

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
  /** Urteil zu Sätzen im Profil: 1 = stimmt, -1 = stimmt nicht (Satz wird nicht mehr verwendet) */
  said: Record<string, 1 | -1>
  say: (id: string, v: 1 | -1 | null) => void
  /** eigene Einschätzung zu den fünf Fragen (utils/bigQuestions), Nummer der Antwort */
  own: Partial<Record<BigId, number>>
  setOwn: (id: BigId, v: number | null) => void
  /** Rat befolgt? Schlüssel „Tag|Rat“ (utils/adviceCheck) */
  did: Record<string, 0 | 1>
  setDid: (id: string, v: 0 | 1) => void
}

/** Die erste Eingabe des Tages bis 14 Uhr ist zugleich die Antwort am Morgen im Journal */
function syncJournal(day: string, log: Tap[]) {
  const j = useJournal.getState()
  const first = log.find((x) => localDay(x.t) === day)
  const feeling = first && new Date(first.t).getHours() < 14 ? FEEL_V[first.k] : null
  if ((j.entries[day]?.feeling ?? null) === feeling) return
  j.save(day, { ...(j.entries[day] ?? emptyEntry), feeling })
}

/** Alle Eingaben „So fühle ich mich gerade“, aufsteigend nach Zeit */
export const useFeelLog = create<FeelState>()(
  persist(
    (set, get) => ({
      log: [],
      add: (tap) => {
        const old = get().log
        const last = old.at(-1)
        // Schätzung der ersten Fassung behalten: sie stand vor dem Tippen fest
        const fix = last && tap.t >= last.t && tap.t - last.t < FIX_MS && localDay(tap.t) === localDay(last.t)
        const log = (fix ? [...old.slice(0, -1), { ...tap, g: last.g, b: last.b }] : [...old, tap]).slice(-MAX)
        set({ log })
        syncJournal(localDay(tap.t), log)
      },
      remove: (t) => {
        const log = get().log.filter((x) => x.t !== t)
        set({ log })
        syncJournal(localDay(t), log)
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
