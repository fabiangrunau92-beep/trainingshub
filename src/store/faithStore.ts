import { create } from 'zustand'
import { persist } from 'zustand/middleware'

export interface Thanks {
  date: string
  t: string
}

interface FaithState {
  thanks: Thanks[]
  stille: { date: string; min: number }[]
  addThanks: (date: string, t: string) => void
  addStille: (date: string, min: number) => void
}

/** Dankbarkeit und Stille-Minuten – nur auf dem Gerät */
export const useFaith = create<FaithState>()(
  persist(
    (set) => ({
      thanks: [],
      stille: [],
      addThanks: (date, t) => set((s) => ({ thanks: [...s.thanks, { date, t }].slice(-400) })),
      addStille: (date, min) => set((s) => ({ stille: [...s.stille, { date, min }].slice(-400) })),
    }),
    { name: 'fh-faith' },
  ),
)

/** Tage in Folge mit Eintrag bis heute/gestern */
export function streak(dates: string[], today: string): number {
  const set = new Set(dates)
  const prev = (d: string) => new Date(Date.parse(d + 'T12:00:00Z') - 864e5).toISOString().slice(0, 10)
  let d = set.has(today) ? today : prev(today)
  let n = 0
  while (set.has(d)) {
    n++
    d = prev(d)
  }
  return n
}
