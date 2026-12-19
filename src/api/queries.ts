import { createSyncStoragePersister } from '@tanstack/query-sync-storage-persister'
import { QueryClient, useQuery } from '@tanstack/react-query'
import { useMemo } from 'react'
import { useSettings } from '../store/settingsStore'
import { computeDay, type DayMetrics } from '../utils/biometricsEngine'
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
