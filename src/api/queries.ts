import { createSyncStoragePersister } from '@tanstack/query-sync-storage-persister'
import { QueryClient, useQuery } from '@tanstack/react-query'
import { isToday } from 'date-fns'
import { useMemo } from 'react'
import { useSettings } from '../store/settingsStore'
import { addDaysIso, computeDay, type Activity, type DayMetrics, type WellnessDay } from '../utils/biometricsEngine'
import { energy, fitnessAge, fitnessPoints, lastWeight, vo2Estimates, type FitnessAge, type FitnessPoints } from '../utils/fitness'
import { fetchIntervals, fetchProfile, IntervalsError, isoDay } from './intervals'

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

/** Athletenprofil – ändert sich selten */
export function useProfile() {
  const key = useSettings((s) => s.apiKey)
  const athleteId = useSettings((s) => s.athleteId)
  return useQuery({
    queryKey: ['profile', athleteId, key.slice(-4)],
    queryFn: ({ signal }) => fetchProfile(key, athleteId, signal),
    enabled: !!key,
    staleTime: 24 * 3600000,
  })
}

/** Stunden seit 7:00 (Annahme Aufstehen) */
const hoursSinceWake = () => {
  const now = new Date()
  return Math.max(0, now.getHours() + now.getMinutes() / 60 - 7)
}

export interface BodyMetrics {
  weight: number | null
  age: number | null
  sex: 'M' | 'F'
  vo2: ReturnType<typeof vo2Estimates>
  fitAge: FitnessAge | null
  energy: number | null
  points: FitnessPoints | null
  /** fehlende Angaben fürs Fitness-Alter */
  missing: string[]
}

/** Körperwerte: Gewicht, VO2max, Fitness-Alter, Energie-Akku, Fitnesspunkte */
export function useBody(date: Date): BodyMetrics | null {
  const { data } = useIntervals()
  const { data: prof } = useProfile()
  const manual = useSettings((s) => s.manual)
  const m = useDayMetrics(date)
  const day = isoDay(date)
  return useMemo(() => {
    if (!data || !m) return null
    const weight = manual.weight ?? lastWeight(data.wellness, day) ?? prof?.weight ?? null
    const birth = manual.birthYear ?? prof?.birthYear ?? null
    const age = birth ? Number(day.slice(0, 4)) - birth : null
    const sex = manual.sex ?? prof?.sex ?? 'M'
    // Ruhepuls: Ø der letzten 7 Tage (stabiler als Einzelwert)
    const rhrs = data.wellness.filter((w) => w.date <= day && w.date > addDaysIso(day, -7) && w.restingHR != null).map((w) => w.restingHR as number)
    const rhr = rhrs.length ? rhrs.reduce((a, b) => a + b, 0) / rhrs.length : null
    const measured = [...data.wellness].reverse().find((w) => w.date <= day && w.vo2max != null)?.vo2max ?? null
    const maxHr = prof?.maxHr ?? (Math.max(0, ...data.activities.map((a) => a.maxHr ?? 0)) || null)
    const vo2 = vo2Estimates({ sex, weight, ftp: prof?.ftp ?? null, maxHr, restingHR: rhr, measured })
    const missing = [!age && 'Geburtsjahr', vo2.best == null && 'VO2max-Grundlage (FTP + Gewicht oder HFmax)'].filter(Boolean) as string[]
    const awake = isToday(date) ? hoursSinceWake() : 16
    return { weight, age, sex, vo2, fitAge: fitnessAge(vo2.best, age, sex), energy: energy(m.recovery, m.strain, awake), points: fitnessPoints(data.wellness, day), missing }
  }, [data, prof, manual, m, day, date])
}
