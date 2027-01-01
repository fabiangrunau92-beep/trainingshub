import { useEffect } from 'react'
import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import { isoDay } from '../api/intervals'
import { useDayMetrics, useIntervals } from '../api/queries'
import { useToday } from '../lib/clock'
import { LOOK_GAP_MS, lookOf, type Look } from '../utils/lastLook'

interface LookState {
  /** Stand beim vorigen Blick, damit vergleicht die Karte */
  base: Look | null
  /** laufend gemerkter Stand, wird beim nächsten Öffnen zur `base` */
  last: Look | null
  begin: (now: number) => void
  keep: (l: Look) => void
}

/** nur auf dem Gerät */
export const useLook = create<LookState>()(
  persist(
    (set) => ({
      base: null,
      last: null,
      begin: (now) => set((s) => (s.last && now - s.last.t >= LOOK_GAP_MS ? { base: s.last } : s)),
      keep: (last) => set({ last }),
    }),
    { name: 'fh-look', version: 1 },
  ),
)

/** einmal in App: beginnt beim Zurückkommen einen neuen Blick und merkt sich den Stand */
export function LookSync() {
  const today = useToday()
  const { data } = useIntervals()
  const m = useDayMetrics(today)
  useEffect(() => {
    const day = isoDay(today)
    // erst den alten Stand sichern, dann den neuen merken
    const keep = () => data && useLook.getState().keep(lookOf(day, m, data.activities, Date.now()))
    const on = () => (document.visibilityState === 'visible' ? useLook.getState().begin(Date.now()) : keep())
    if (document.visibilityState === 'visible') {
      useLook.getState().begin(Date.now())
      keep()
    }
    document.addEventListener('visibilitychange', on)
    return () => document.removeEventListener('visibilitychange', on)
  }, [today, data, m])
  return null
}
