/** Health Connect: Schlafzeiten (Bett/Aufstehen) lokal übernehmen – Intervals liefert keine Uhrzeiten */
import type { SleepSession } from '../store/healthStore'
import { isNative } from './native'
import { emptyHours, type HoursByDay } from '../utils/dayHours'
import { groupSleeps, oneSource } from '../utils/sleep24'


export async function healthAvailable(): Promise<boolean> {
  if (!isNative()) return false
  try {
    const { Health } = await import('@capgo/capacitor-health')
    return (await Health.isAvailable()).available
  } catch {
    return false
  }
}

export async function connectHealth(): Promise<boolean> {
  const { Health } = await import('@capgo/capacitor-health')
  // samt Werten aus der Zeit vor der Freigabe, sonst gibt Health Connect nur die letzten 30 Tage her
  await Health.requestAuthorization({ read: [...ALL_TYPES], write: [], requestHistoryAccess: true })
  return true
}

/** Schlafsitzungen der letzten 30 Tage → je Tag Hauptschlaf + Nickerchen (utils/sleep24) */
export async function readSleeps(days = 30, end = new Date()): Promise<SleepSession[]> {
  const { Health } = await import('@capgo/capacitor-health')
  const start = new Date(end.getTime() - days * 86400000)
  const { samples } = await Health.readSamples({ dataType: 'sleep', startDate: start.toISOString(), endDate: end.toISOString(), limit: 3000 })
  const segs = samples
    .filter((s) => s.sleepState !== 'awake' && s.sleepState !== 'inBed')
    .map((s) => ({ start: new Date(s.startDate).getTime(), end: new Date(s.endDate).getTime(), src: s.sourceId ?? s.sourceName, stages: s.stages?.map((x) => ({ stage: x.stage, min: x.durationMinutes })) }))
  return groupSleeps(oneSource(segs))
}

/** Datencheck: wie viele Werte je Typ in den letzten 7 Tagen ankamen */
export const PROBE_TYPES = [
  ['sleep', 'Schlaf'],
  ['stages', 'Schlafphasen'],
  ['heartRate', 'Puls'],
  ['restingHeartRate', 'Ruhepuls'],
  ['heartRateVariability', 'HRV'],
  ['steps', 'Schritte'],
  ['flightsClimbed', 'Etagen'],
  ['weight', 'Gewicht'],
  ['respiratoryRate', 'Atemfrequenz'],
  ['oxygenSaturation', 'Sauerstoff'],
  ['calories', 'Aktive Kalorien'],
] as const
/** werden mitgelesen und gespeichert, sobald eine App sie schreibt; im Datencheck nur sichtbar, wenn etwas ankommt */
export const MORE_TYPES = [
  ['distance', 'Strecke'],
  ['totalCalories', 'Kalorien gesamt'],
  ['basalCalories', 'Grundumsatz'],
  ['vo2Max', 'VO2max'],
  ['bodyFat', 'Körperfett'],
  ['bloodPressure', 'Blutdruck'],
  ['bloodGlucose', 'Blutzucker'],
  ['bodyTemperature', 'Körpertemperatur'],
  ['basalBodyTemperature', 'Basaltemperatur'],
  ['height', 'Größe'],
  ['dietaryWater', 'Getrunken'],
  ['dietaryEnergyConsumed', 'Gegessen'],
  ['dietaryProtein', 'Eiweiß'],
  ['mindfulness', 'Achtsamkeit'],
] as const
export const ALL_TYPES = [...PROBE_TYPES, ...MORE_TYPES].flatMap(([t]) => (t === 'stages' ? [] : [t]))
export type ProbeType = (typeof PROBE_TYPES)[number][0] | (typeof MORE_TYPES)[number][0]
type Read = Exclude<ProbeType, 'stages'>

export async function probeHealth(days = 7): Promise<Partial<Record<ProbeType, number>>> {
  const { Health } = await import('@capgo/capacitor-health')
  const end = new Date()
  const start = new Date(end.getTime() - days * 86400000)
  const out: Partial<Record<ProbeType, number>> = {}
  for (const t of ALL_TYPES) {
    try {
      // Puls kommt als Serien mit tausenden Einzelwerten → nur wenige Datensätze lesen (sonst Speicherüberlauf, App stürzt ab)
      const { samples } = await Health.readSamples({ dataType: t, startDate: start.toISOString(), endDate: end.toISOString(), limit: t === 'heartRate' ? 3 : 200 })
      out[t] = samples.length
      if (t === 'sleep') out.stages = samples.filter((s) => s.hasStageData || s.stages?.length).length
    } catch {
      out[t] = -1
      if (t === 'sleep') out.stages = -1
    }
  }
  return out
}

/** Tageswerte aus Health Connect (Uhr → Zepp → Health Connect) */
export interface HcDay {
  steps?: number
  /** Etagen (Höhenmesser der Uhr) */
  floors?: number
  rhr?: number
  hrv?: number
  spo2?: number
  resp?: number
  weight?: number
  hrMin?: number
  /** aktive Kalorien */
  kcal?: number
  hrMax?: number
  hrAvg?: number
  /** Strecke (m) */
  dist?: number
  kcalAll?: number
  /** Grundumsatz (kcal/Tag) */
  bmr?: number
  vo2?: number
  /** Körperfett (%) */
  fat?: number
  sys?: number
  dia?: number
  /** Blutzucker (mg/dL) */
  glucose?: number
  temp?: number
  tempBasal?: number
  /** Größe (cm) */
  height?: number
  /** Getrunken (Liter) */
  water?: number
  /** Gegessen (kcal) und Eiweiß (g) */
  eaten?: number
  protein?: number
  /** Achtsamkeit (min) */
  calm?: number
}

const dayOf = (iso: string) => {
  const d = new Date(iso)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

/** Zwei Abrufe verbinden; der letzte Tag des ersten ist an der Grenze angeschnitten und fällt weg */
export function joinReads<T extends { startDate: string }>(old: T[], recent: T[]): T[] {
  const cut = old.length ? dayOf(old.at(-1)!.startDate) : ''
  const from = recent.length ? dayOf(recent[0].startDate) : '9999'
  return [...old.filter((s) => dayOf(s.startDate) < cut && dayOf(s.startDate) < from), ...recent]
}

/** Messungen der Quelle mit den meisten Einträgen, gleiche Zeitpunkte nur einmal */
export function mainSource<T extends { startDate: string; sourceId?: string; sourceName?: string }>(l: T[]): T[] {
  const by = new Map<string, Map<string, T>>()
  for (const s of l) {
    const k = s.sourceId ?? s.sourceName ?? ''
    if (!by.has(k)) by.set(k, new Map())
    by.get(k)!.set(s.startDate, s)
  }
  return [...([...by.values()].sort((a, b) => b.size - a.size)[0]?.values() ?? [])]
}

/**
 * Abschnitte für die Tagessummen, neueste zuerst: Health Connect teilt ab dem Beginn in Stücke von genau 24 Stunden.
 * Jeder Abschnitt beginnt deshalb um Mitternacht und endet spätestens nach einem Tag mit Zeitumstellung (23 oder 25 Stunden).
 */
export function daySpans(end: Date, days: number): [Date, Date][] {
  const midnight = (back: number) => new Date(end.getFullYear(), end.getMonth(), end.getDate() - back)
  const out: [Date, Date][] = []
  let from = midnight(days)
  for (let b = days; b >= 0; b--) {
    const next = b ? midnight(b - 1) : end
    const odd = b > 0 && next.getTime() - midnight(b).getTime() !== 86400000
    // höchstens 30 Tage am Stück: ältere Tage sind ohne eigene Freigabe nicht lesbar und dürfen die neuen nicht mitreißen
    if (!b || odd || (days - b + 1) % 30 === 0) {
      if (next > from) out.push([from, next])
      from = next
    }
  }
  return out.reverse()
}

export interface DailyOpts {
  /** Ende des Zeitraums (Mitternacht), sonst jetzt */
  end?: Date
  /** nur diese Typen */
  only?: ReadonlySet<string>
  /** Lesefehler weitergeben, damit beim Nachholen keine Lücke als „keine Werte“ durchgeht */
  strict?: boolean
}

export async function readDaily(days = 30, o: DailyOpts = {}): Promise<Record<string, HcDay>> {
  const { Health } = await import('@capgo/capacitor-health')
  const end = o.end ?? new Date()
  const start = new Date(end.getFullYear(), end.getMonth(), end.getDate() - days)
  const out: Record<string, HcDay> = {}
  const on = (t: Read) => !o.only || o.only.has(t)
  const get = async (t: Read) => {
    if (!on(t)) return []
    // beim Nachholen alles (0 = ohne Grenze), die Zeiträume sind dort kurz
    const limit = o.strict ? 0 : t === 'flightsClimbed' ? 10000 : 2000
    const read = async (from: Date) => (await Health.readSamples({ dataType: t, startDate: from.toISOString(), endDate: end.toISOString(), limit, ascending: true })).samples
    try {
      const l = await read(start)
      if (!limit || l.length < limit) return l
      // Health Connect liest vom ältesten Tag an und hört an der Grenze auf: die neuesten Tage fehlen dann, also eigens holen
      const recent = await read(new Date(end.getFullYear(), end.getMonth(), end.getDate() - 4))
      return joinReads(l, recent)
    } catch (e) {
      if (o.strict) throw e
      return []
    }
  }
  const AT_END = new Set<Read>(['oxygenSaturation', 'respiratoryRate', 'heartRateVariability', 'restingHeartRate'])
  const put = (l: Awaited<ReturnType<typeof get>>, t: Read, key: keyof HcDay, how: 'sum' | 'avg' | 'last', of: (s: (typeof l)[number]) => number | undefined = (s) => s.value) => {
    const by = new Map<string, typeof l>()
    for (const s of l) {
      const d = dayOf(AT_END.has(t) ? s.endDate : s.startDate)
      const day = by.get(d)
      if (day) day.push(s)
      else by.set(d, [s])
    }
    for (const [d, all] of by) {
      // schreiben mehrere Apps denselben Wert, zählt je Tag nur die mit den meisten Messungen
      const v = mainSource(all).map(of).filter((x): x is number => x != null)
      if (!v.length) continue
      const r = how === 'last' ? v.at(-1)! : v.reduce((a, b) => a + b, 0) / (how === 'avg' ? v.length : 1)
      ;(out[d] ??= {})[key] = Math.round(r * 10) / 10
    }
  }
  const acc = async (t: Read, key: keyof HcDay, how: 'sum' | 'avg' | 'last') => put(await get(t), t, key, how)
  // Schritte und Puls: von Health Connect pro Tag zusammengefasst (Rohdaten wären zu groß → Absturz)
  const agg = async (t: Read, want: [key: keyof HcDay, how: 'sum' | 'min' | 'max' | 'average'][], digits = 0) => {
    if (!on(t)) return
    const by = new Map<string, number[]>()
    for (const [a, z] of daySpans(end, days)) {
      try {
        const { samples } = await Health.queryAggregated({ dataType: t, startDate: a.toISOString(), endDate: z.toISOString(), bucket: 'day', aggregation: want.length > 1 ? want.map(([, how]) => how) : want[0][1] })
        for (const s of samples) {
          // ein Tag mit 25 Stunden kommt in zwei Stücken
          const d = dayOf(s.startDate)
          const old = by.get(d)
          by.set(d, want.map(([, how], i) => {
            const v = s.values?.[how] ?? (i ? NaN : s.value)
            if (!Number.isFinite(v) || v <= 0) return old?.[i] ?? NaN
            const was = old?.[i]
            if (was == null || Number.isNaN(was)) return v
            return how === 'sum' ? was + v : how === 'min' ? Math.min(was, v) : how === 'max' ? Math.max(was, v) : was
          }))
        }
      } catch (e) {
        if (o.strict) throw e
        /* Typ nicht freigegeben oder Zeitraum nicht lesbar */
      }
    }
    const f = 10 ** digits
    for (const [d, l] of by) want.forEach(([key], i) => { if (!Number.isNaN(l[i])) (out[d] ??= {})[key] = Math.round(l[i] * f) / f })
  }
  await agg('steps', [['steps', 'sum']])
  await agg('heartRate', [['hrMin', 'min'], ['hrMax', 'max'], ['hrAvg', 'average']])
  await acc('flightsClimbed', 'floors', 'sum')
  await agg('calories', [['kcal', 'sum']])
  await acc('restingHeartRate', 'rhr', 'avg')
  await acc('heartRateVariability', 'hrv', 'avg')
  await acc('oxygenSaturation', 'spo2', 'avg')
  await acc('respiratoryRate', 'resp', 'avg')
  await acc('weight', 'weight', 'last')
  await agg('distance', [['dist', 'sum']])
  await acc('totalCalories', 'kcalAll', 'sum')
  await acc('basalCalories', 'bmr', 'last')
  await acc('vo2Max', 'vo2', 'last')
  await acc('bodyFat', 'fat', 'last')
  const bp = await get('bloodPressure')
  put(bp, 'bloodPressure', 'sys', 'avg', (s) => s.systolic)
  put(bp, 'bloodPressure', 'dia', 'avg', (s) => s.diastolic)
  await acc('bloodGlucose', 'glucose', 'avg')
  await acc('bodyTemperature', 'temp', 'avg')
  await acc('basalBodyTemperature', 'tempBasal', 'avg')
  await acc('height', 'height', 'last')
  await agg('dietaryWater', [['water', 'sum']], 2)
  await agg('dietaryEnergyConsumed', [['eaten', 'sum']])
  await agg('dietaryProtein', [['protein', 'sum']])
  await acc('mindfulness', 'calm', 'sum')
  return out
}

/** Zeitpunkt des ältesten lesbaren Werts je Typ (ms) */
export async function firstSamples(types: readonly string[]): Promise<Record<string, number>> {
  const { Health } = await import('@capgo/capacitor-health')
  const out: Record<string, number> = {}
  for (const t of ALL_TYPES) {
    if (!types.includes(t)) continue
    const { samples } = await Health.readSamples({ dataType: t, startDate: '2000-01-01T00:00:00.000Z', endDate: new Date().toISOString(), limit: 1, ascending: true })
    if (samples[0]) out[t] = Date.parse(samples[0].startDate)
  }
  return out
}

/** Was beim letzten Abruf der Stundenwerte schiefging (für den Datencheck) */
export interface HoursRead {
  hours: HoursByDay
  /** Meldung, falls der Puls nicht gelesen werden konnte */
  hrError: string | null
}
const why = (e: unknown) => String((e as Error)?.message ?? e).slice(0, 120)

/**
 * Puls, Schritte und HRV je Stunde ab 0 Uhr vor `days` Tagen. In Stücken von höchstens 7 Tagen, die neuesten zuerst:
 * Scheitert ein großes Stück, sind heute und gestern trotzdem da. Liefert Health Connect keinen zusammengefassten Puls,
 * werden heute und gestern aus den Einzelwerten gelesen (in 3-Stunden-Stücken, sonst reicht der Speicher nicht).
 * `past`: früherer Zeitraum bis zu dieser Mitternacht, nur diese Typen; Lesefehler brechen dann ab.
 */
export async function readHours(days: number, past?: { end: Date; only: ReadonlySet<string> }): Promise<HoursRead> {
  const { Health } = await import('@capgo/capacitor-health')
  const end = past?.end ?? new Date()
  const on = (t: Read) => !past || past.only.has(t)
  const midnight = (back: number) => new Date(end.getFullYear(), end.getMonth(), end.getDate() - back)
  const out: HoursByDay = {}
  let hrError: string | null = null
  const put = (iso: string, f: (d: HoursByDay[string], h: number) => void) => f((out[dayOf(iso)] ??= emptyHours()), new Date(iso).getHours())
  const parts: [Date, Date][] = [[midnight(Math.min(1, days)), end]]
  for (let b = 1; b < days; b += 7) parts.push([midnight(Math.min(days, b + 7)), midnight(b)])
  for (const [a, z] of parts) {
    const span = { startDate: a.toISOString(), endDate: z.toISOString() }
    if (on('heartRate')) try {
      const { samples } = await Health.queryAggregated({ dataType: 'heartRate', ...span, bucket: 'hour', aggregation: 'average' })
      for (const s of samples) {
        const v = s.values?.average ?? s.value
        if (Number.isFinite(v) && v > 0) put(s.startDate, (d, h) => (d.hr[h] = Math.round(v)))
      }
    } catch (e) {
      if (past) throw e
      hrError ??= why(e)
    }
    if (on('steps')) try {
      const { samples } = await Health.queryAggregated({ dataType: 'steps', ...span, bucket: 'hour', aggregation: 'sum' })
      for (const s of samples) {
        const v = s.values?.sum ?? s.value
        if (Number.isFinite(v) && v >= 0) put(s.startDate, (d, h) => (d.steps[h] = Math.round(v)))
      }
    } catch (e) {
      if (past) throw e
      /* Typ nicht freigegeben */
    }
    if (on('heartRateVariability')) try {
      const { samples } = await Health.readSamples({ dataType: 'heartRateVariability', ...span, limit: past ? 0 : 2000, ascending: true })
      for (const [k, v] of hourMeans(samples)) put(k, (d, h) => ((d.hrv ??= Array(24).fill(null))[h] = v))
    } catch (e) {
      if (past) throw e
      /* Typ nicht freigegeben */
    }
  }
  if (!past && !Object.values(out).some((d) => d.hr.some((v) => v != null))) {
    try {
      for (let t = midnight(1).getTime(); t < end.getTime(); t += 3 * 3600000) {
        const { samples } = await Health.readSamples({ dataType: 'heartRate', startDate: new Date(t).toISOString(), endDate: new Date(Math.min(end.getTime(), t + 3 * 3600000)).toISOString(), limit: 400, ascending: true })
        for (const [k, v] of hourMeans(samples)) put(k, (d, h) => (d.hr[h] = v))
      }
      hrError = null
    } catch (e) {
      hrError ??= why(e)
    }
  }
  return { hours: out, hrError }
}

/** Mittel je Stunde aus Einzelwerten; Schlüssel = ein Zeitpunkt in dieser Stunde */
export function hourMeans(l: { startDate: string; value: number }[]): [string, number][] {
  const by = new Map<string, { at: string; s: number; n: number }>()
  for (const x of l) {
    if (!(x.value > 0)) continue
    const k = `${dayOf(x.startDate)} ${new Date(x.startDate).getHours()}`
    const o = by.get(k) ?? { at: x.startDate, s: 0, n: 0 }
    o.s += x.value
    o.n++
    by.set(k, o)
  }
  return [...by.values()].map((o) => [o.at, Math.round(o.s / o.n)])
}
