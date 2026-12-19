import { createSyncStoragePersister } from '@tanstack/query-sync-storage-persister'
import { QueryClient, useQuery } from '@tanstack/react-query'
import { useMemo } from 'react'
import { useSettings } from '../store/settingsStore'
import { addDaysIso, computeDay, type Activity, type DayMetrics, type WellnessDay } from '../utils/biometricsEngine'
import { fetchIntervals, IntervalsError, isoDay } from './intervals'

const WEEK = 7 * 86400000

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 10 * 60000, // innerhalb 10 min kein erneuter Abruf
      gcTime: WEEK, // Offline-Cache 7 Tage
      refetchOnWindowFocus: true,
      networkMode: 'offlineFirst',
      retry: (count, err) => !(err instanceof IntervalsError && ['nokey', 'badkey'].includes(err.code)) && count < 2,
    },
  },
})

export const persister = createSyncStoragePersister({
  storage: typeof window !== 'undefined' ? window.localStorage : undefined,
  key: 'fh-query-cache',
})
export const persistMaxAge = WEEK

/** Rohdaten – Auto-Sync beim Start, da persistierter Cache als stale gilt */
export function useIntervals() {
  const key = useSettings((s) => s.apiKey)
  const athleteId = useSettings((s) => s.athleteId)
  return useQuery({
    queryKey: ['intervals', athleteId, key.slice(-4)],
    queryFn: ({ signal }) => fetchIntervals(key, athleteId, signal),
    enabled: !!key,
  })
}

/** Kennzahlen für einen Tag */
export function useDayMetrics(date: Date): DayMetrics | null {
  const { data } = useIntervals()
  const day = isoDay(date)
  return useMemo(() => (data ? computeDay(data.wellness, data.activities, day) : null), [data, day])
}

/** Kennzahlen für `days` Tage bis einschließlich `date` (älteste zuerst) */
export function useSeries(date: Date, days: number): DayMetrics[] {
  const { data } = useIntervals()
  const end = isoDay(date)
  return useMemo(() => {
    if (!data) return []
    const out: DayMetrics[] = []
    for (let i = days - 1; i >= 0; i--) out.push(computeDay(data.wellness, data.activities, addDaysIso(end, -i)))
    return out
  }, [data, end, days])
}

/** Aktivitäten eines Tages (neueste zuerst) */
export function useDayActivities(date: Date): Activity[] {
  const { data } = useIntervals()
  const day = isoDay(date)
  return useMemo(() => (data ? data.activities.filter((a) => a.date === day).reverse() : []), [data, day])
}

export function useWellnessDay(date: Date): WellnessDay | null {
  const { data } = useIntervals()
  const day = isoDay(date)
  return useMemo(() => data?.wellness.find((w) => w.date === day) ?? null, [data, day])
}
