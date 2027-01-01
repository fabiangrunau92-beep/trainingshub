import { create } from 'zustand'
import { persist } from 'zustand/middleware'

export type NotifyKind = 'morning' | 'bedtime' | 'weekly' | 'challenge' | 'restday' | 'nudge' | 'goal' | 'weather' | 'limit' | 'coach'

export const NOTIFY_INFO: Record<NotifyKind, { t: string; d: string }> = {
  morning: { t: 'Morgen-Check', d: 'nach dem Aufstehen: Bereitschaft, Schlaf, Limit' },
  limit: { t: 'Tageslimit', d: 'morgens: wie viel Sport höchstens drin ist' },
  coach: { t: 'Coach-Hinweise', d: 'nur bei Auffälligem, höchstens einer am Morgen' },
  bedtime: { t: 'Ab ins Bett', d: 'vor deiner idealen Bettzeit (mit Schlafschuld)' },
  weather: { t: 'Wetter-Fenster', d: 'morgens: beste Zeit für draußen' },
  challenge: { t: 'Herausforderungen', d: '18 Uhr, wenn du hinter dem Soll bist' },
  nudge: { t: 'Lange Pause', d: 'nach 3 Tagen ohne Einheit ein sanfter Anstoß' },
  goal: { t: 'Saisonziel', d: 'montags: Wochen bis zum Ziel und Fitness-Soll' },
  weekly: { t: 'Wochenrückblick', d: 'sonntags 19 Uhr' },
  restday: { t: 'Ruhetag-Segen', d: 'am Ruhetag morgens' },
}

interface NotifyState {
  on: boolean
  kinds: Record<NotifyKind, boolean>
  /** Minuten vor der idealen Bettzeit */
  bedLead: number
  /** Minuten nach dem Aufstehen */
  morningDelay: number
  /** Ruhezeit: keine Hinweise zwischen (außer Bettzeit) */
  quietFrom: string
  quietTo: string
  set: (p: Partial<Omit<NotifyState, 'set' | 'toggle'>>) => void
  toggle: (k: NotifyKind, v: boolean) => void
}

export const useNotify = create<NotifyState>()(
  persist(
    (set) => ({
      on: false,
      kinds: { morning: true, bedtime: true, weekly: true, challenge: true, restday: true, nudge: true, goal: true, weather: false, limit: true, coach: true },
      bedLead: 30,
      morningDelay: 20,
      quietFrom: '22:30',
      quietTo: '06:00',
      set: (p) => set(p),
      toggle: (k, v) => set((s) => ({ kinds: { ...s.kinds, [k]: v } })),
    }),
    { name: 'fh-notify', version: 3, migrate: (p) => { const s = p as NotifyState; return { ...s, kinds: { ...s.kinds, limit: s.kinds?.limit ?? true, coach: s.kinds?.coach ?? true } } } },
  ),
)
