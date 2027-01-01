import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import { EMPTY_LOG, markSeen, pickFact, type FactData, type FactLog } from '../lib/factPick'
import type { FactTopic } from '../lib/facts'

interface FactState {
  log: FactLog
  /** Auswahl des Tages anlegen (next: anderen Eintrag nehmen) */
  choose: (slot: string, topics: FactTopic[] | null, f: FactData | null, day: string, next?: boolean) => void
  seen: (id: string) => void
}

export const useFacts = create<FactState>()(
  persist(
    (set) => ({
      log: EMPTY_LOG,
      choose: (slot, topics, f, day, next) => set((s) => ({ log: pickFact(s.log, slot, topics, f, day, next).log })),
      seen: (id) => set((s) => ({ log: markSeen(s.log, id) })),
    }),
    { name: 'fh-facts', version: 1 },
  ),
)
