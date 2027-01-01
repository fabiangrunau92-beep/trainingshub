import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import type { Memo } from '../coach/about'
import type { Insight } from '../coach/learn'
import type { PlanEdit, Planned } from '../coach/weekPlan'

/** Rückmeldung zu einer Einheit; jede Frage darf offen bleiben */
export interface SessionNote {
  /** Kennung der Einheit */
  id: string
  day: string
  t: number
  /** 1 leicht … 4 sehr hart */
  effort?: number
  /** 1 frisch … 3 schwer */
  legs?: number
  /** 1 nichts mehr übrig … 3 viel Reserve */
  reserve?: number
  /** 1 keine Lust … 3 gern */
  drive?: number
  /** hat die Einheit gepasst? */
  fit?: 0 | 1
  /** −1 leichter, 0 wie erwartet, 1 härter als erwartet */
  harder?: -1 | 0 | 1
  skip?: 1
}
export type NoteKey = 'effort' | 'legs' | 'reserve' | 'drive' | 'fit' | 'harder'

export interface ChatMsg {
  t: number
  by: 'you' | 'coach'
  text: string
  /** Thema der Antwort, damit „Warum?“ weiß, worum es ging */
  topic?: string
  /** worauf die Antwort beruht */
  data?: string[]
}

const MAX_CHAT = 120
const MAX_DAYS = 400
const trim = <T>(o: Record<string, T>, n: number) => Object.fromEntries(Object.entries(o).sort(([a], [b]) => a.localeCompare(b)).slice(-n))

interface CoachState {
  notes: Record<string, SessionNote>
  note: (id: string, day: string, p: Partial<SessionNote>) => void
  dropNote: (id: string) => void
  /** gelernte Erkenntnisse mit erstem und letztem Prüfdatum */
  insights: Insight[]
  setInsights: (l: Insight[]) => void
  /** gelöschte Erkenntnisse: werden nicht mehr gezeigt und nicht mehr benutzt, bis sie wieder erlaubt sind */
  banned: string[]
  ban: (id: string) => void
  allow: (id: string) => void
  chat: ChatMsg[]
  say: (...m: ChatMsg[]) => void
  clearChat: () => void
  /** Gespräch auf dem Gerät behalten */
  keepChat: boolean
  setKeepChat: (v: boolean) => void
  /** Wünsche zum Plan */
  edits: PlanEdit[]
  edit: (e: PlanEdit) => void
  undo: (day: string) => void
  /** ausdrücklich zum Merken Gesagtes */
  memos: Memo[]
  memo: (m: Memo) => void
  dropMemo: (t: number) => void
  /** Plan je Tag, wie er an diesem Tag stand */
  planned: Record<string, Planned>
  plan: (day: string, p: Planned) => void
  /** Hinweis-Art → Tag, an dem sie zuletzt als Mitteilung geplant war */
  told: Record<string, string>
  tell: (id: string, day: string) => void
  /** alles löschen, was der Coach gespeichert hat */
  forget: () => void
}

const EMPTY = { notes: {}, insights: [], banned: [], chat: [], edits: [], planned: {}, told: {}, memos: [] }

export const useCoachStore = create<CoachState>()(
  persist(
    (set) => ({
      ...EMPTY,
      keepChat: true,
      note: (id, day, p) => set((s) => ({ notes: { ...s.notes, [id]: { ...s.notes[id], id, day, t: Date.now(), ...p } } })),
      dropNote: (id) => set((s) => { const notes = { ...s.notes }; delete notes[id]; return { notes } }),
      setInsights: (insights) => set({ insights }),
      ban: (id) => set((s) => ({ banned: [...s.banned.filter((x) => x !== id), id] })),
      allow: (id) => set((s) => ({ banned: s.banned.filter((x) => x !== id) })),
      say: (...m) => set((s) => ({ chat: [...s.chat, ...m].slice(-MAX_CHAT) })),
      clearChat: () => set({ chat: [] }),
      setKeepChat: (keepChat) => set({ keepChat }),
      edit: (e) => set((s) => ({ edits: [...s.edits.filter((x) => !(x.day === e.day && x.a === e.a)), e].slice(-60) })),
      undo: (day) => set((s) => ({ edits: s.edits.filter((x) => x.day !== day && x.to !== day) })),
      memo: (m) => set((s) => ({ memos: [...s.memos.filter((x) => x.text !== m.text), m].slice(-40) })),
      dropMemo: (t) => set((s) => ({ memos: s.memos.filter((x) => x.t !== t) })),
      plan: (day, p) => set((s) => ({ planned: trim({ ...s.planned, [day]: p }, MAX_DAYS) })),
      tell: (id, day) => set((s) => ({ told: { ...s.told, [id]: day } })),
      forget: () => set({ ...EMPTY }),
    }),
    {
      name: 'fh-coach',
      version: 2,
      // v2: die Härte legt der Plan fest, früher selbst gewählte fällt weg
      migrate: (p) => { const s = p as CoachState; return { ...s, edits: (s.edits ?? []).filter((e) => !['easy', 'mid', 'hard'].includes(e.a)) } },
      // ausgeschaltetes Merken: das Gespräch lebt nur, solange die App offen ist
      partialize: (s) => ({ ...s, chat: s.keepChat ? s.chat : [] }) as CoachState,
    },
  ),
)
