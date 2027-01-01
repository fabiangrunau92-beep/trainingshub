import { useEnergyInput } from '../lib/energyInput'
import { energyRun } from '../utils/energyDay'
import { windEffect, type WindEffect } from '../utils/wind'
import type { DayPoint } from '../utils/dayChart'
import { markHrIssues, withRunEf } from '../utils/hrQuality'
import { detailOf, redoActs, streamsOf } from './actArchive'
import { cachePersister, idb } from '../lib/cacheStore'
import { defaultShouldDehydrateQuery, QueryClient, useQuery, type Query } from '@tanstack/react-query'
import { isToday } from 'date-fns'
import { useCallback, useMemo } from 'react'
import { fitFtp } from '../utils/ftp'
import { useSettings } from '../store/settingsStore'
import { ageOn } from '../utils/age'
import { dayOf, erasOf } from './dayCache'
import { cleanWeights } from '../utils/weightQuality'
import { cleanRhr } from '../utils/rhrQuality'
import { eraOf } from '../utils/eras'
import { isOwn, withOwn } from '../utils/ownSessions'
import { useStabi, type StabiDone } from '../store/stabiStore'
import { cleanFitness, mergeRemoved, uniqueActivities, uniqueDays } from '../utils/unique'
import { useCalib } from '../store/calibStore'
import { useHealth } from '../store/healthStore'
import { wakeOn, type Shift } from '../utils/shifts'
import { usualWake } from '../utils/sleepPlan'
import { activityLoad, addDaysIso, SLEEP_BASE_H, type Activity, type DayMetrics, type WellnessDay } from '../utils/biometricsEngine'
import { league, type League } from '../utils/rank'
import { fitnessParts, matches, pointsOf, recoveryParts, rideParts, runParts, sleepParts, standing, trainingParts, type Domain, type Match, type Row as LRow, type Standing } from '../utils/leagues'
import { calibrateVo2, CHECK_DAYS, inWindow, points, vo2Train, WATCH_FRESH, type Cal, type Point, type Vo2Train } from '../utils/vo2train'
import { useVo2Store } from '../store/vo2Store'
import { fitnessAge, fitnessPoints, lastWeight, vo2Estimates, type FitnessAge, type FitnessPoints } from '../utils/fitness'
import { readiness, type Readiness } from '../utils/readiness'
import { analyseStreams } from '../utils/streamAnalysis'
import { insights, type Insight } from '../utils/insights'
import { computeHealthspan, consistencyProxy, dayValues, isValidDay, MAX_WINDOW, reserveMinutes, type HealthDay, type HealthspanResult } from '../utils/healthspan'
import { fetchGear, fetchIntervals, fetchPaceCurves, fetchPowerCurves, fetchProfile, fetchRoute, fetchWindTrack, IntervalsError, isoDay, putWellness, type ActivityDetail, type IntervalsData, type SportZones } from './intervals'

const WEEK = 7 * 86400000

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 10 * 60000, // innerhalb 10 min kein erneuter Abruf
      gcTime: WEEK, // Offline-Cache 7 Tage
      refetchOnWindowFocus: true,
      networkMode: 'offlineFirst',
      // zu viele Anfragen: sofort wiederholen macht es schlimmer
      retry: (count, err) => !(err instanceof IntervalsError && ['nokey', 'badkey', 'rate'].includes(err.code)) && count < 2,
    },
  },
})

export const persister = cachePersister(idb, () => localStorage)
/** Die Historie läuft auf dem Gerät nie ab, auch wenn die App lange zu war; andere Abfragen nach einer Woche */
export const persistMaxAge = Infinity
/** Aufzeichnungen sind groß (Sekundenwerte): nur im Arbeitsspeicher, nicht im Gerätespeicher */
export const dehydrateOptions = { shouldDehydrateQuery: (q: Query) => defaultShouldDehydrateQuery(q) && (q.queryKey[0] === 'intervals' || Date.now() - q.state.dataUpdatedAt < WEEK) && q.queryKey[0] !== 'streams' && q.queryKey[0] !== 'actdetail' && q.queryKey[0] !== 'windtrack' }

/** Rohdaten – Auto-Sync beim Start, da persistierter Cache als stale gilt */
export function useIntervals() {
  const key = useSettings((s) => s.apiKey)
  const athleteId = useSettings((s) => s.athleteId)
  const queryKey = ['intervals', athleteId, key.slice(-4)]
  const done = useStabi((s) => s.done)
  const kg = useSettings((s) => s.manual.weight) ?? null
  const select = useCallback((d: IntervalsData) => cleanHr(d, done, kg), [done, kg])
  return useQuery({
    queryKey,
    queryFn: ({ signal }) => fetchIntervals(key, athleteId, signal, queryClient.getQueryData<IntervalsData>(queryKey)),
    enabled: !!key,
    // bei Rückkehr in die App holt native/autoRefresh diese Daten, sonst liefen zwei Abrufe zugleich
    refetchOnWindowFocus: false,
    gcTime: Infinity,
    select,
  })
}

/**
 * Einziger Zugang zu den Rohdaten: Sperre gegen Doppelte (utils/unique), CTL/ATL ohne Doppelte,
 * in der App geübte Einheiten dazu (utils/ownSessions), Puls-Ausreißer markieren und aus Puls-Trends nehmen, unmögliche Ruhepulswerte entfernen (Cache bleibt roh, Ergebnis gemerkt je Datenstand)
 */
let hrMemo: { k: unknown[]; v: IntervalsData } | null = null
function cleanHr(d: IntervalsData, done: StabiDone[], kg: number | null): IntervalsData {
  const k = [d, done, kg]
  if (hrMemo && k.every((x, i) => x === hrMemo!.k[i])) return hrMemo.v
  const u = uniqueActivities(d.activities)
  const removed = mergeRemoved(d.removed, u.removed)
  // Schwelle zuerst: Die Zeit über der Pulsschwelle fehlt nach dem Aussortieren der Puls-Ausreißer
  const f = fitFtp(cleanRhr(cleanWeights(cleanFitness(uniqueDays(d.wellness), removed))), u.kept)
  const out = { ...d, removed, activities: withOwn(withRunEf(markHrIssues(f.activities)), done, (day) => lastWeight(f.wellness, day) ?? kg), wellness: f.wellness }
  hrMemo = { k, v: out }
  return out
}

/** Pace-Kurven Lauf aus Intervals */
export function usePaceCurves() {
  const key = useSettings((s) => s.apiKey)
  const athleteId = useSettings((s) => s.athleteId)
  return useQuery({
    queryKey: ['pacecurves', athleteId, key.slice(-4)],
    queryFn: ({ signal }) => fetchPaceCurves(key, athleteId, signal),
    enabled: !!key,
    staleTime: 6 * 3600000,
  })
}

/** Ausrüstung aus Intervals */
export function useGear() {
  const key = useSettings((s) => s.apiKey)
  const athleteId = useSettings((s) => s.athleteId)
  return useQuery({
    queryKey: ['gear', athleteId, key.slice(-4)],
    queryFn: ({ signal }) => fetchGear(key, athleteId, signal),
    enabled: !!key,
    staleTime: 6 * 3600000,
    retry: 0,
  })
}

/** Leistungskurven Rad (42 T., 90 T., diese und letzte Saison, 1 J., gesamt) aus Intervals */
export function usePowerCurves() {
  const key = useSettings((s) => s.apiKey)
  const athleteId = useSettings((s) => s.athleteId)
  return useQuery({
    queryKey: ['powercurves2', athleteId, key.slice(-4)],
    queryFn: ({ signal }) => fetchPowerCurves(key, athleteId, signal),
    enabled: !!key,
    staleTime: 6 * 3600000,
  })
}

/** Kennzahlen für einen Tag */
export function useDayMetrics(date: Date): DayMetrics | null {
  const { data } = useIntervals()
  const day = isoDay(date)
  const ver = useCalib((s) => s.ver)
  return useMemo(() => (data ? dayOf(data, day) : null), [data, day, ver]) // eslint-disable-line react-hooks/exhaustive-deps
}

/** Kennzahlen für `days` Tage bis einschließlich `date` (älteste zuerst) */
export function useSeries(date: Date, days: number): DayMetrics[] {
  const { data } = useIntervals()
  const end = isoDay(date)
  const ver = useCalib((s) => s.ver)
  return useMemo(() => {
    if (!data) return []
    const out: DayMetrics[] = []
    for (let i = days - 1; i >= 0; i--) out.push(dayOf(data, addDaysIso(end, -i)))
    return out
  }, [data, end, days, ver]) // eslint-disable-line react-hooks/exhaustive-deps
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

/**
 * Aufstehzeit heute (Minuten seit 0 Uhr): echtes Schlafende aus Health Connect, sonst Weckzeit
 * aus dem Dienstplan, sonst die übliche Aufstehzeit aus den Einstellungen.
 */
export function wakeMinToday(day: string, sleepEnd: { date: string; endMin: number } | null, shifts: Shift[], wake: string[]): number {
  if (sleepEnd && sleepEnd.date === day && sleepEnd.endMin < 18 * 60) return sleepEnd.endMin
  const usual = usualWake(wake)
  return wakeOn(shifts, day, usual, SLEEP_BASE_H)
}

export interface BodyMetrics {
  weight: number | null
  age: number | null
  sex: 'M' | 'F'
  vo2: ReturnType<typeof vo2Estimates>
  /** Schätzung aus Einheiten mit Spanne, auch wenn ein Uhrwert gilt */
  vo2Train: Vo2Train | null
  /** Einheiten mit sauberem Puls in den letzten 6 Wochen */
  vo2Clean: number
  /** letzter Uhrwert, auch wenn er veraltet ist */
  vo2Watch: { value: number; date: string; fresh: boolean } | null
  fitAge: FitnessAge | null
  energy: number | null
  points: FitnessPoints | null
  eftp: number | null
  ftp: number | null
  rampRate: number | null
  ctl: number | null
  atl: number | null
  readinessIcu: number | null
  sleepQuality: number | null
  /** fehlende Angaben fürs Fitness-Alter */
  missing: string[]
}

type Prof = ReturnType<typeof useProfile>['data']
type Manual = ReturnType<typeof useSettings.getState>['manual']
const maxHrOf = (data: IntervalsData, prof: Prof, manual: Manual) => manual.maxHr ?? prof?.maxHr ?? (Math.max(0, ...data.activities.map((a) => a.maxHr ?? 0)) || null)

/** Punkte und Eichung für die VO2max aus Einheiten, einmal je Datenstand */
let vo2Memo: { k: unknown[]; v: { pts: Point[]; cal: Cal } } | null = null
function vo2Base(data: IntervalsData, prof: Prof, manual: Manual, maxHr: number | null) {
  const checked = useVo2Store.getState().m
  const strictFrom = addDaysIso(isoDay(new Date()), -CHECK_DAYS)
  const k = [data, prof, manual, maxHr, checked, strictFrom]
  if (vo2Memo && k.every((x, i) => x === vo2Memo!.k[i])) return vo2Memo.v
  const pts = points({ acts: data.activities, wellness: data.wellness, maxHr, checked, strictFrom, weight: (d) => lastWeight(data.wellness, d) ?? prof?.weight ?? manual.weight ?? null })
  const v = { pts, cal: calibrateVo2(pts, data.wellness) }
  vo2Memo = { k, v }
  return v
}

/** letzter Uhrwert bis zu einem Tag */
const watchAt = (data: IntervalsData, day: string) => {
  const w = data.wellness.findLast((x) => x.date <= day && x.vo2max != null)
  return w ? { value: w.vo2max as number, date: w.date, fresh: w.date > addDaysIso(day, -WATCH_FRESH) } : null
}

/** VO2max an einem Tag: Labor, aktueller Uhrwert, sonst aus den eigenen Einheiten, sonst grob aus eFTP und Puls */
function vo2At(data: IntervalsData, prof: Prof, manual: Manual, sex: 'M' | 'F', weight: number | null, maxHr: number | null, day: string) {
  const from = addDaysIso(day, -7)
  const rhrs = data.wellness.filter((w) => w.date <= day && w.date > from && w.restingHR != null).map((w) => w.restingHR as number)
  const watch = watchAt(data, day)
  const base = vo2Base(data, prof, manual, maxHr)
  const train = vo2Train(base.pts, base.cal, day)
  const measured = manual.vo2maxLab ?? (watch?.fresh ? watch.value : null)
  // eigene Angabe vor der Schätzung von Intervals
  const eftp = manual.ftp ?? data.wellness.findLast((w) => w.date <= day && w.eftp != null)?.eftp ?? null
  const vo2 = vo2Estimates({ sex, weight, ftp: eftp ?? prof?.ftp ?? null, ftpLabel: eftp != null && !manual.ftp ? 'eFTP' : 'FTP', lab: manual.vo2maxLab != null, maxHr, restingHR: rhrs.length ? rhrs.reduce((a, b) => a + b, 0) / rhrs.length : null, measured, train: train?.value })
  return { eftp, vo2, train, watch, clean: inWindow(base.pts, day).length }
}

/** Verlauf der VO2max; nur Tage, an denen sie auf demselben Weg entsteht wie heute (sonst sähe ein Wechsel wie ein Sprung aus) */
export function useVo2Series(date: Date, days: number): DayPoint[] {
  const { data } = useIntervals()
  const { data: prof } = useProfile()
  const manual = useSettings((s) => s.manual)
  const checked = useVo2Store((s) => s.m)
  const end = isoDay(date)
  return useMemo(() => {
    if (!data) return []
    const maxHr = maxHrOf(data, prof, manual)
    const at = (d: string) => vo2At(data, prof, manual, manual.sex ?? prof?.sex ?? 'M', lastWeight(data.wellness, d) ?? prof?.weight ?? manual.weight ?? null, maxHr, d)
    const way = ({ vo2: v }: ReturnType<typeof at>) => v.list[0]?.key
    const now = way(at(end))
    return Array.from({ length: days }, (_, i) => {
      const d = addDaysIso(end, i - days + 1)
      const v = at(d)
      return { date: d, v: now !== 'watch' ? (v.train?.value ?? null) : way(v) === now ? v.vo2.best : null }
    })
  }, [data, prof, manual, end, days, checked]) // eslint-disable-line react-hooks/exhaustive-deps
}

/** Körperwerte: Gewicht, VO2max, Fitness-Alter, Energie-Akku, Fitnesspunkte */
export function useBody(date: Date): BodyMetrics | null {
  const { data } = useIntervals()
  const { data: prof } = useProfile()
  const manual = useSettings((s) => s.manual)
  const m = useDayMetrics(date)
  const checked = useVo2Store((s) => s.m)
  const day = isoDay(date)
  const q = useEnergyInput(day, m, isToday(date), null)
  return useMemo(() => {
    if (!data || !m) return null
    const weight = lastWeight(data.wellness, day) ?? prof?.weight ?? manual.weight ?? null
    const age = ageOn(day, manual.birthYear, prof)
    const sex = manual.sex ?? prof?.sex ?? 'M'
    const { eftp, vo2, train, watch, clean } = vo2At(data, prof, manual, sex, weight, maxHrOf(data, prof, manual), day)
    const missing = [!age && 'Geburtsjahr', vo2.best == null && 'VO2max-Grundlage (FTP + Gewicht oder HFmax)'].filter(Boolean) as string[]
    const w = data.wellness.find((x) => x.date === day)
    return {
      weight,
      age,
      sex,
      vo2,
      vo2Train: train,
      vo2Clean: clean,
      vo2Watch: watch,
      fitAge: fitnessAge(vo2.best, age, sex),
      energy: q && energyRun(q.input).value,
      points: fitnessPoints(data.wellness, day, data.activities.filter((a) => a.date <= day && a.date > addDaysIso(day, -7)).reduce((t, a) => t + (a.load ?? 0), 0)),
      eftp,
      ftp: prof?.ftp ?? null,
      rampRate: w?.rampRate ?? null,
      ctl: w?.ctl ?? null,
      atl: w?.atl ?? null,
      readinessIcu: w?.readiness ?? null,
      sleepQuality: w?.sleepQuality ?? null,
      missing,
    }
  }, [data, prof, manual, m, day, q, checked]) // eslint-disable-line react-hooks/exhaustive-deps
}

const STRENGTH = /^(WeightTraining|Workout|Crossfit|Pilates)$/i

type Healthspan = HealthspanResult & { age: number; sex: 'M' | 'F' }
/** Ergebnis je Stichtag, solange sich keine Eingabe ändert: Kachel, Reiter, Info-Blatt und Android-Widgets rechnen sonst jeder selbst */
let hsMemo: { k: unknown[]; m: Map<string, Healthspan> } = { k: [], m: new Map() }

/** Fitness-Alter nach Healthspan-Methode aus bis zu 180 Tagen */
export function useHealthspan(date: Date): Healthspan | null {
  const { data } = useIntervals()
  const body = useBody(date)
  const { data: prof } = useProfile()
  const manual = useSettings((s) => s.manual)
  const checked = useVo2Store((s) => s.m)
  const hcOn = useHealth((s) => s.enabled)
  const daily = useHealth((s) => s.daily)
  const sleeps = useHealth((s) => s.sleeps)
  const end = isoDay(date)
  return useMemo(() => {
    if (!data || !body || body.age == null) return null
    const { age, sex } = body
    // Ruhepuls zählt im Fitness-Alter schon direkt → keine VO2max-Schätzung aus dem Ruhepuls (Uth) dazu
    const vo2 = body.vo2.list.find((e) => e.key !== 'uth')?.value ?? null
    const k = [data, prof, manual, checked, hcOn, daily, sleeps]
    if (k.some((x, i) => x !== hsMemo.k[i])) hsMemo = { k, m: new Map() }
    const id = [end, age, sex, vo2].join('|')
    let r = hsMemo.m.get(id)
    if (!r) hsMemo.m.set(id, (r = { ...healthspanOf(data, prof, manual, end, age, sex, vo2, hcOn ? { daily, sleeps } : null), age, sex }))
    return r
  }, [data, body, prof, manual, end, checked, hcOn, daily, sleeps])
}

function healthspanOf(data: IntervalsData, prof: Prof, manual: Manual, end: string, age: number, sex: 'M' | 'F', vo2: number | null, hc: Pick<ReturnType<typeof useHealth.getState>, 'daily' | 'sleeps'> | null): HealthspanResult {
  const start = addDaysIso(end, 1 - MAX_WINDOW)
  const wByDate = new Map(data.wellness.map((w) => [w.date, w]))
  const sleepBy = new Map(hc?.sleeps.map((s) => [s.date, s.min]))
  const actsBy = new Map<string, Activity[]>()
  for (const a of data.activities) if (a.date >= start && a.date <= end) actsBy.set(a.date, [...(actsBy.get(a.date) ?? []), a])
  const valuesOf = (d: string) => dayValues(wByDate.get(d), { ...hc?.daily[d], sleepMin: sleepBy.get(d) })
  const maxHr = maxHrOf(data, prof, manual)
  const base = vo2Base(data, prof, manual, maxHr)
  const dates = Array.from({ length: MAX_WINDOW }, (_, i) => addDaysIso(start, i))
  const rests = dates.flatMap((d) => valuesOf(d).rhr ?? [])
  const rest = rests.length ? rests.reduce((s, x) => s + x, 0) / rests.length : null
  const days = dates.map((d): HealthDay => {
    const w = wByDate.get(d)
    const v = valuesOf(d)
    let z13 = 0
    let z45 = 0
    let str = 0
    for (const a of actsBy.get(d) ?? []) {
      const m = reserveMinutes(a, rest, maxHr)
      z13 += m.mod
      z45 += m.hard
      if (STRENGTH.test(a.type)) str += (a.durationSec ?? 0) / 60
    }
    return {
      date: d,
      ...v,
      consistency: consistencyProxy(v.sleepH, [1, 2, 3, 4].map((k) => valuesOf(addDaysIso(d, -k)).sleepH)),
      zone13Min: z13,
      zone45Min: z45,
      strengthMin: str,
      // Tage ohne Uhrwert mit der Schätzung aus Einheiten (auf die Uhr geeicht), sonst zählte monatelang der alte Uhrwert
      vo2max: w?.vo2max ?? vo2Train(base.pts, base.cal, d)?.value ?? null,
      lbm: w?.bodyFat != null ? 100 - w.bodyFat : null,
    }
  })
  // Beginnt die Aufzeichnung erst im Fenster, zählen die Tage davor nicht als trainingsfrei
  const older = data.activities.some((a) => a.date < start) || data.wellness.some((w) => w.date < start && w.sleepSecs)
  const first = older ? 0 : Math.max(0, days.findIndex((d) => isValidDay(d) || actsBy.has(d.date)))
  return computeHealthspan(days.slice(first), age, sex, { vo2max: vo2, lbm: manual.bodyFat != null ? 100 - manual.bodyFat : null })
}

/** Zonen-Einstellungen aus Intervals.icu für eine Sportart (Ride, Run, …) */
export function useSportZones(type: string | null | undefined): SportZones | null {
  const { data } = useProfile()
  return useMemo(() => {
    const list = data?.sports ?? []
    if (!list.length) return null
    const t = type ?? ''
    return list.find((s) => s.types.includes(t)) ?? list.find((s) => s.types.some((x) => t.includes(x) || x.includes(t))) ?? list.find((s) => s.hrZones) ?? list[0]
  }, [data, type])
}

/** Trainingsbereitschaft (eigenes Modell) */
export function useReadiness(date: Date): Readiness | null {
  const { data } = useIntervals()
  const m = useDayMetrics(date)
  const day = isoDay(date)
  return useMemo(() => {
    if (!data || !m) return null
    const w = data.wellness.find((x) => x.date === day)
    return readiness({
      recovery: m.recovery,
      recoveryQuality: m.quality.recovery.level,
      hrvStatus: m.hrvTrend?.status ?? null,
      ctl: w?.ctl ?? null,
      atl: w?.atl ?? null,
    })
  }, [data, m, day])
}

/** Hinweise aus Zusammenhängen der letzten 14 Tage */
export function useInsights(date: Date): Insight[] {
  const { data } = useIntervals()
  const series = useSeries(date, 14)
  return useMemo(() => (data ? insights(series, data.wellness) : []), [data, series])
}

/** Tageszeile für Perioden- und Tiefenanalyse */
export interface DailyRow {
  date: string
  /** Nummer der Messreihe (utils/eras): ändert sich beim Uhrenwechsel */
  era?: number
  recovery: number | null
  hrv: number | null
  rhr: number | null
  sleepH: number | null
  sleepPct: number | null
  sleepScore: number | null
  strain: number
  load: number
  steps: number | null
  weight: number | null
  ctl: number | null
  atl: number | null
  tsb: number | null
  eftp?: number | null
  rampRate?: number | null
  avgSleepingHR?: number | null
  respiration?: number | null
  spO2?: number | null
  vo2max?: number | null
  bodyFat?: number | null
  floors?: number | null
}

type DayIndex = { wBy: Map<string, WellnessDay>; loadBy: Map<string, number> }
const dayIndexMemo = new WeakMap<object, DayIndex>()
/** Tageswerte und Last je Datum, einmal je Datenstand statt in jeder Karte neu */
function dayIndex(data: { wellness: WellnessDay[]; activities: Activity[] }): DayIndex {
  let x = dayIndexMemo.get(data)
  if (!x) {
    const loadBy = new Map<string, number>()
    for (const a of data.activities) loadBy.set(a.date, (loadBy.get(a.date) ?? 0) + (activityLoad(a) ?? 0))
    dayIndexMemo.set(data, (x = { wBy: new Map(data.wellness.map((w) => [w.date, w])), loadBy }))
  }
  return x
}

/** `days` Tageszeilen bis `date` (ältester zuerst) */
export function useDaily(date: Date, days: number): DailyRow[] {
  const { data } = useIntervals()
  const end = isoDay(date)
  const ver = useCalib((s) => s.ver)
  const hc = useHealth((s) => s.daily)
  return useMemo(() => {
    if (!data) return []
    const eras = erasOf(data)
    const { wBy, loadBy } = dayIndex(data)
    const out: DailyRow[] = []
    for (let i = days - 1; i >= 0; i--) {
      const d = addDaysIso(end, -i)
      const m = dayOf(data, d)
      const w = wBy.get(d)
      out.push({
        date: d,
        era: eraOf(eras, d),
        recovery: m.recovery,
        hrv: m.hrv,
        rhr: m.restingHR,
        sleepH: m.sleepSecs != null ? m.sleepSecs / 3600 : null,
        sleepPct: m.sleepPct,
        sleepScore: w?.sleepScore ?? null,
        strain: m.strain,
        load: loadBy.get(d) ?? 0,
        // wie auf der Startseite: der höhere Wert aus Intervals und Health Connect
        steps: w?.steps == null && hc[d]?.steps == null ? null : Math.max(w?.steps ?? 0, hc[d]?.steps ?? 0),
        weight: w?.weight ?? null,
        ctl: w?.ctl ?? null,
        atl: w?.atl ?? null,
        tsb: w?.ctl != null && w?.atl != null ? Math.round(w.ctl) - Math.round(w.atl) : null,
        eftp: w?.eftp ?? null,
        rampRate: w?.rampRate ?? null,
        avgSleepingHR: w?.avgSleepingHR ?? null,
        respiration: w?.respiration ?? hc[d]?.resp ?? null,
        spO2: w?.spO2 ?? hc[d]?.spo2 ?? null,
        vo2max: w?.vo2max ?? null,
        bodyFat: w?.bodyFat ?? null,
        floors: w?.floors ?? hc[d]?.floors ?? null,
      })
    }
    return out
  }, [data, end, days, ver, hc]) // eslint-disable-line react-hooks/exhaustive-deps
}

/** GPS-Strecke einer Aktivität (lazy, lange gecacht) */
export function useRoute(id: string | null) {
  const key = useSettings((s) => s.apiKey)
  return useQuery({
    queryKey: ['route', id],
    queryFn: ({ signal }) => fetchRoute(key, id as string, signal),
    enabled: !!key && !!id,
    staleTime: Infinity,
    retry: false,
  })
}

const dateOfAct = (id: string) => queryClient.getQueriesData<IntervalsData>({ queryKey: ['intervals'] }).flatMap(([, d]) => d?.activities ?? []).find((a) => a.id === id)?.date

/** Alle Einzelwerte einer Einheit, erst beim Öffnen geladen, danach vom Gerät */
export function useActivityDetail(id: string | null) {
  const key = useSettings((s) => s.apiKey)
  return useQuery({
    queryKey: ['actdetail', id],
    queryFn: ({ signal }) => detailOf(key, id as string, dateOfAct(id as string), signal),
    enabled: !!key && !!id && !isOwn({ id }),
    staleTime: 3600000,
    gcTime: 3600000,
    retry: 1,
  })
}

/** Was der Wind auf einer Radfahrt draußen gekostet hat (utils/wind); null ohne GPS oder Winddaten */
export function useWindEffect(id: string | null, ride: boolean, d: ActivityDetail | null): WindEffect | null {
  const key = useSettings((s) => s.apiKey)
  const bikeKg = useSettings((s) => s.manual.bikeKg) ?? 9
  const mps = d?.windMps ?? null
  const deg = d?.windDeg ?? null
  const { data } = useQuery({
    queryKey: ['windtrack', id],
    queryFn: ({ signal }) => fetchWindTrack(key, id as string, signal),
    enabled: !!key && !!id && ride && !d?.indoor && mps != null && deg != null,
    staleTime: 3600000,
    gcTime: 15 * 60000,
    retry: 1,
  })
  return useMemo(() => {
    if (!data || mps == null || deg == null) return null
    const w = windEffect(data, mps, deg, (d?.weight ?? 80) + bikeKg)
    // Gegenprobe: Intervals zählt den Gegenwind selbst. Passt das nicht zusammen, lieber keine Zahl.
    return w && (d?.headwindPct == null || Math.abs(w.head - d.headwindPct) <= 35) ? w : null
  }, [data, mps, deg, d, bikeKg])
}

/** Sekundenwerte einer Einheit, erst beim Öffnen geladen und ausgewertet */
export function useStreams(id: string | null) {
  const key = useSettings((s) => s.apiKey)
  return useQuery({
    queryKey: ['streams', id],
    queryFn: async ({ signal }) => {
      const raw = await streamsOf(key, id as string, dateOfAct(id as string), signal)
      return raw ? analyseStreams(raw) : null
    },
    enabled: !!key && !!id && !isOwn({ id }),
    staleTime: 3600000,
    gcTime: 15 * 60000,
    retry: 1,
  })
}

/**
 * Alles noch einmal von Intervals.icu holen, auch die ganze Historie. Die alten Werte bleiben stehen, bis die neuen da sind,
 * damit ohne Netz nichts verloren geht.
 */
export function reloadAll(): Promise<void> {
  redoActs()
  queryClient.setQueriesData<IntervalsData>({ queryKey: ['intervals'] }, (d) => d && { ...d, fullAt: undefined })
  return queryClient.invalidateQueries()
}

/** Gewicht für heute in Intervals.icu speichern, danach neu laden */
export async function saveWeight(kg: number): Promise<void> {
  const { apiKey, athleteId } = useSettings.getState()
  await putWellness(apiKey, athleteId, isoDay(new Date()), { weight: kg })
  await queryClient.invalidateQueries({ queryKey: ['intervals'] })
}

/** Liga jetzt und vor 28 Tagen (Trend) */
export function useLeague(date: Date): { now: League | null; before: League | null; measuredVo2: number | null } {
  const { data } = useIntervals()
  const { data: prof } = useProfile()
  const manual = useSettings((s) => s.manual)
  const day = isoDay(date)
  return useMemo(() => {
    if (!data) return { now: null, before: null, measuredVo2: null }
    const sex = manual.sex ?? prof?.sex ?? 'M'
    const at = (d: string) => {
      const last = <K extends keyof WellnessDay>(k: K) => [...data.wellness].reverse().find((w) => w.date <= d && w[k] != null)?.[k] ?? null
      const weight = lastWeight(data.wellness, d) ?? prof?.weight ?? manual.weight ?? null
      const eftp = manual.ftp ?? (last('eftp') as number | null) ?? prof?.ftp ?? null
      const w = watchAt(data, d)
      return { wkg: eftp && weight ? eftp / weight : null, ctl: last('ctl') as number | null, vo2: manual.vo2maxLab ?? (w?.fresh ? w.value : null), sex, age: ageOn(d, manual.birthYear, prof) } as const
    }
    const now = at(day)
    const was = at(addDaysIso(day, -28))
    // nur vergleichen, was an beiden Tagen da ist: sonst sähe ein ausgelaufener Uhrwert wie ein Sprung aus
    const both = now.vo2 != null && was.vo2 != null
    return { now: league({ ...now, vo2: both ? now.vo2 : null }), before: league({ ...was, vo2: both ? was.vo2 : null }), measuredVo2: now.vo2 }
  }, [data, prof, manual, day])
}

export interface DomainStanding {
  d: Domain
  now: Standing | null
  week: Standing | null
  matches: Match[]
  points: number
  history: { date: string; score: number }[]
}

/** Ligen aller Bereiche: Stand heute, vor 7 Tagen, Wochenvergleich der letzten 10 Wochen */
const standingsCache = new WeakMap<object, Map<string, Record<Domain, DomainStanding>>>()

export function useStandings(date: Date): Record<Domain, DomainStanding> | null {
  const rowsAll = useDaily(date, 140)
  const ver = useCalib((s) => s.ver)
  const { data } = useIntervals()
  const { data: prof } = useProfile()
  const manual = useSettings((s) => s.manual)
  const day = isoDay(date)
  return useMemo(() => {
    if (!data || !rowsAll.length) return null
    const ck = `${day}|${ver}|${JSON.stringify(manual)}|${prof?.birthDate ?? prof?.birthYear}|${prof?.sex}|${prof?.weight}|${prof?.ftp}|${prof?.sports.find((s) => s.types.includes('Run'))?.lthr}`
    let byKey = standingsCache.get(data)
    if (!byKey) standingsCache.set(data, (byKey = new Map()))
    const hit = byKey.get(ck)
    if (hit) return hit
    const rows: LRow[] = rowsAll.map((r) => ({ date: r.date, hrv: r.hrv, rhr: r.rhr, sleepH: r.sleepH, recovery: r.recovery, load: r.load, ctl: r.ctl }))
    const age = ageOn(day, manual.birthYear, prof)
    const female = (manual.sex ?? prof?.sex) === 'F'
    const goal = manual.sleepGoalH ?? 8
    const runLthr = prof?.sports.find((s) => s.types.includes('Run'))?.lthr ?? null
    const lastW = <K extends keyof WellnessDay>(d: string, k: K) => {
      for (let i = data.wellness.length - 1; i >= 0; i--) {
        const w = data.wellness[i]
        if (w.date <= d && w[k] != null) return w[k]
      }
      return null
    }
    const base: Record<Exclude<Domain, 'fitness'>, (d: string) => Standing | null> = {
      sleep: (d) => standing(sleepParts(rows, d, goal), 'sleep'),
      recovery: (d) => standing(recoveryParts(rows, d, age), 'recovery'),
      training: (d) => standing(trainingParts(rows, data.activities, d), 'training'),
      run: (d) => standing(runParts(data.activities, d, runLthr), 'run'),
      ride: (d) => {
        const w = lastWeight(data.wellness, d) ?? prof?.weight ?? manual.weight ?? null
        return standing(rideParts(data.activities, d, manual.ftp ?? (lastW(d, 'eftp') as number | null) ?? prof?.ftp ?? null, w, lastW(d, 'ctl') as number | null, female), 'ride')
      },
    }
    const memo = new Map<string, Standing | null>()
    const get = (k: Exclude<Domain, 'fitness'>, d: string) => {
      const key = k + d
      if (!memo.has(key)) memo.set(key, base[k](d))
      return memo.get(key)!
    }
    const at: Record<Domain, (d: string) => Standing | null> = {
      sleep: (d) => get('sleep', d),
      recovery: (d) => get('recovery', d),
      training: (d) => get('training', d),
      run: (d) => get('run', d),
      ride: (d) => get('ride', d),
      fitness: (d) => standing(fitnessParts({ sleep: get('sleep', d), recovery: get('recovery', d), training: get('training', d), run: get('run', d), ride: get('ride', d) }), 'fitness'),
    }
    const out = {} as Record<Domain, DomainStanding>
    for (const d of Object.keys(at) as Domain[]) {
      const cache = new Map<string, number | null>()
      const sAt = (x: string) => {
        if (!cache.has(x)) cache.set(x, at[d](x)?.score ?? null)
        return cache.get(x)!
      }
      const m = matches(sAt, day, 10)
      out[d] = {
        d,
        now: at[d](day),
        week: at[d](addDaysIso(day, -7)),
        matches: m,
        points: pointsOf(m),
        history: Array.from({ length: 13 }, (_, i) => addDaysIso(day, -7 * (12 - i))).map((x) => ({ date: x, score: sAt(x) })).filter((x): x is { date: string; score: number } => x.score != null),
      }
    }
    byKey.set(ck, out)
    return out
  }, [data, rowsAll, prof, manual, day])
}
