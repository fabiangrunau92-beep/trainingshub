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

export async function readDaily(days = 30): Promise<Record<string, HcDay>> {
  const { Health } = await import('@capgo/capacitor-health')
  const end = new Date()
  const start = new Date(end.getTime() - days * 86400000)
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
    try {
      const { samples } = await Health.queryAggregated({ dataType: t, startDate: start.toISOString(), endDate: end.toISOString(), bucket: 'day', aggregation: how })
      for (const s of samples) {
        const v = s.values?.[how] ?? s.value
        if (Number.isFinite(v) && v > 0) (out[dayOf(s.startDate)] ??= {})[key] = Math.round(v)
      }
    } catch {
      /* Typ nicht freigegeben */
    }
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

/** Puls und Schritte je Stunde, von Health Connect zusammengefasst; Beginn 0 Uhr vor `days` Tagen */
export async function readHours(days: number): Promise<HoursByDay> {
  const { Health } = await import('@capgo/capacitor-health')
  const end = new Date()
  const start = new Date(end.getFullYear(), end.getMonth(), end.getDate() - days)
  const out: HoursByDay = {}
  const get = async (t: 'heartRate' | 'steps', how: 'average' | 'sum', put: (d: HoursByDay[string], h: number, v: number) => void) => {
    try {
      const { samples } = await Health.queryAggregated({ dataType: t, startDate: start.toISOString(), endDate: end.toISOString(), bucket: 'hour', aggregation: how })
      for (const s of samples) {
        const v = s.values?.[how] ?? s.value
        if (Number.isFinite(v) && v >= 0) put((out[dayOf(s.startDate)] ??= emptyHours()), new Date(s.startDate).getHours(), Math.round(v))
      }
    } catch {
      /* Typ nicht freigegeben */
    }
  }
  await get('heartRate', 'average', (d, h, v) => v > 0 && (d.hr[h] = v))
  await get('steps', 'sum', (d, h, v) => (d.steps[h] = v))
  return out
}
