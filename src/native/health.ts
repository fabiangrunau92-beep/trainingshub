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
  await Health.requestAuthorization({ read: ['sleep', 'heartRate', 'restingHeartRate', 'heartRateVariability', 'steps', 'weight', 'respiratoryRate', 'oxygenSaturation', 'flightsClimbed', 'calories'], write: [] })
  return true
}

/** Schlafsitzungen der letzten 30 Tage → je Tag Hauptschlaf + Nickerchen (utils/sleep24) */
export async function readSleeps(days = 30): Promise<SleepSession[]> {
  const { Health } = await import('@capgo/capacitor-health')
  const end = new Date()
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
export type ProbeType = (typeof PROBE_TYPES)[number][0]

export async function probeHealth(days = 7): Promise<Partial<Record<ProbeType, number>>> {
  const { Health } = await import('@capgo/capacitor-health')
  const end = new Date()
  const start = new Date(end.getTime() - days * 86400000)
  const out: Partial<Record<ProbeType, number>> = {}
  for (const [t] of PROBE_TYPES) {
    if (t === 'stages') continue // steckt in den Schlafdaten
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

export async function readDaily(days = 30): Promise<Record<string, HcDay>> {
  const { Health } = await import('@capgo/capacitor-health')
  const end = new Date()
  const start = new Date(end.getFullYear(), end.getMonth(), end.getDate() - days)
  const out: Record<string, HcDay> = {}
  type Read = Exclude<ProbeType, 'stages'>
  const get = async (t: Read) => {
    const limit = t === 'flightsClimbed' ? 10000 : 2000
    const read = async (from: Date) => (await Health.readSamples({ dataType: t, startDate: from.toISOString(), endDate: end.toISOString(), limit, ascending: true })).samples
    try {
      const l = await read(start)
      if (l.length < limit) return l
      // Health Connect liest vom ältesten Tag an und hört an der Grenze auf: die neuesten Tage fehlen dann, also eigens holen
      const recent = await read(new Date(end.getFullYear(), end.getMonth(), end.getDate() - 4))
      return joinReads(l, recent)
    } catch {
      return []
    }
  }
  const acc = (t: Read, key: keyof HcDay, how: 'sum' | 'avg' | 'last' | 'min') => {
    return get(t).then((l) => {
      const by = new Map<string, typeof l>()
      for (const s of l) {
        const d = dayOf(t === 'oxygenSaturation' || t === 'respiratoryRate' || t === 'heartRateVariability' || t === 'restingHeartRate' ? s.endDate : s.startDate)
        by.set(d, [...(by.get(d) ?? []), s])
      }
      for (const [d, all] of by) {
        // schreiben mehrere Apps denselben Wert, zählt je Tag nur die mit den meisten Messungen
        const v = mainSource(all).map((s) => s.value)
        const r = how === 'sum' ? v.reduce((a, b) => a + b, 0) : how === 'avg' ? v.reduce((a, b) => a + b, 0) / v.length : how === 'min' ? Math.min(...v) : v.at(-1)!
        ;(out[d] ??= {})[key] = Math.round(r * 10) / 10
      }
    })
  }
  // Schritte und Puls: von Health Connect pro Tag zusammengefasst (Rohdaten wären zu groß → Absturz)
  const agg = async (t: 'steps' | 'heartRate' | 'calories', key: keyof HcDay, how: 'sum' | 'min') => {
    const by = new Map<string, number>()
    for (const [a, z] of daySpans(end, days)) {
      try {
        const { samples } = await Health.queryAggregated({ dataType: t, startDate: a.toISOString(), endDate: z.toISOString(), bucket: 'day', aggregation: how })
        for (const s of samples) {
          const v = s.values?.[how] ?? s.value
          if (!Number.isFinite(v) || v <= 0) continue
          // ein Tag mit 25 Stunden kommt in zwei Stücken
          const d = dayOf(s.startDate)
          const old = by.get(d)
          by.set(d, old == null ? v : how === 'sum' ? old + v : Math.min(old, v))
        }
      } catch {
        /* Typ nicht freigegeben oder Zeitraum nicht lesbar */
      }
    }
    for (const [d, v] of by) (out[d] ??= {})[key] = Math.round(v)
  }
  await agg('steps', 'steps', 'sum')
  await agg('heartRate', 'hrMin', 'min')
  await acc('flightsClimbed', 'floors', 'sum')
  await agg('calories', 'kcal', 'sum')
  await acc('restingHeartRate', 'rhr', 'avg')
  await acc('heartRateVariability', 'hrv', 'avg')
  await acc('oxygenSaturation', 'spo2', 'avg')
  await acc('respiratoryRate', 'resp', 'avg')
  await acc('weight', 'weight', 'last')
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
 */
export async function readHours(days: number): Promise<HoursRead> {
  const { Health } = await import('@capgo/capacitor-health')
  const end = new Date()
  const midnight = (back: number) => new Date(end.getFullYear(), end.getMonth(), end.getDate() - back)
  const out: HoursByDay = {}
  let hrError: string | null = null
  const put = (iso: string, f: (d: HoursByDay[string], h: number) => void) => f((out[dayOf(iso)] ??= emptyHours()), new Date(iso).getHours())
  const parts: [Date, Date][] = [[midnight(Math.min(1, days)), end]]
  for (let b = 1; b < days; b += 7) parts.push([midnight(Math.min(days, b + 7)), midnight(b)])
  for (const [a, z] of parts) {
    const span = { startDate: a.toISOString(), endDate: z.toISOString() }
    try {
      const { samples } = await Health.queryAggregated({ dataType: 'heartRate', ...span, bucket: 'hour', aggregation: 'average' })
      for (const s of samples) {
        const v = s.values?.average ?? s.value
        if (Number.isFinite(v) && v > 0) put(s.startDate, (d, h) => (d.hr[h] = Math.round(v)))
      }
    } catch (e) {
      hrError ??= why(e)
    }
    try {
      const { samples } = await Health.queryAggregated({ dataType: 'steps', ...span, bucket: 'hour', aggregation: 'sum' })
      for (const s of samples) {
        const v = s.values?.sum ?? s.value
        if (Number.isFinite(v) && v >= 0) put(s.startDate, (d, h) => (d.steps[h] = Math.round(v)))
      }
    } catch {
      /* Typ nicht freigegeben */
    }
    try {
      const { samples } = await Health.readSamples({ dataType: 'heartRateVariability', ...span, limit: 2000, ascending: true })
      for (const [k, v] of hourMeans(samples)) put(k, (d, h) => ((d.hrv ??= Array(24).fill(null))[h] = v))
    } catch {
      /* Typ nicht freigegeben */
    }
  }
  if (!Object.values(out).some((d) => d.hr.some((v) => v != null))) {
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
