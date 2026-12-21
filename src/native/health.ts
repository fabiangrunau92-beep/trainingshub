/** Health Connect: Schlafzeiten (Bett/Aufstehen) lokal übernehmen – Intervals liefert keine Uhrzeiten */
import type { SleepSession } from '../store/healthStore'
import { isNative } from './native'

const minOf = (iso: string) => {
  const d = new Date(iso)
  return d.getHours() * 60 + d.getMinutes()
}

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
  await Health.requestAuthorization({ read: ['sleep', 'heartRate', 'restingHeartRate', 'heartRateVariability', 'steps', 'weight', 'respiratoryRate', 'oxygenSaturation'], write: [] })
  return true
}

/** Schlafsitzungen der letzten 30 Tage → je Morgen eine Sitzung (längste) */
export async function readSleeps(days = 30): Promise<SleepSession[]> {
  const { Health } = await import('@capgo/capacitor-health')
  const end = new Date()
  const start = new Date(end.getTime() - days * 86400000)
  const { samples } = await Health.readSamples({ dataType: 'sleep', startDate: start.toISOString(), endDate: end.toISOString(), limit: 500 })
  const byDay = new Map<string, SleepSession>()
  for (const s of samples) {
    if (s.sleepState === 'awake' || s.sleepState === 'inBed') continue
    const e = new Date(s.endDate)
    const date = `${e.getFullYear()}-${String(e.getMonth() + 1).padStart(2, '0')}-${String(e.getDate()).padStart(2, '0')}`
    const min = Math.round((e.getTime() - new Date(s.startDate).getTime()) / 60000)
    const cur = byDay.get(date)
    if (!cur) byDay.set(date, { date, startMin: minOf(s.startDate), endMin: minOf(s.endDate), min })
    else {
      // Segmente einer Nacht zusammenfassen
      byDay.set(date, { date, startMin: cur.min >= min ? cur.startMin : minOf(s.startDate), endMin: Math.max(cur.endMin, minOf(s.endDate)), min: cur.min + min })
    }
  }
  return [...byDay.values()].sort((a, b) => a.date.localeCompare(b.date))
}

/** Datencheck: wie viele Werte je Typ in den letzten 7 Tagen ankamen */
export const PROBE_TYPES = [
  ['sleep', 'Schlaf'],
  ['heartRate', 'Puls'],
  ['restingHeartRate', 'Ruhepuls'],
  ['heartRateVariability', 'HRV'],
  ['steps', 'Schritte'],
  ['weight', 'Gewicht'],
  ['respiratoryRate', 'Atemfrequenz'],
  ['oxygenSaturation', 'Sauerstoff'],
] as const
export type ProbeType = (typeof PROBE_TYPES)[number][0]

export async function probeHealth(days = 7): Promise<Partial<Record<ProbeType, number>>> {
  const { Health } = await import('@capgo/capacitor-health')
  const end = new Date()
  const start = new Date(end.getTime() - days * 86400000)
  const out: Partial<Record<ProbeType, number>> = {}
  for (const [t] of PROBE_TYPES) {
    try {
      // Puls kommt als Serien mit tausenden Einzelwerten → nur wenige Datensätze lesen (sonst Speicherüberlauf, App stürzt ab)
      const { samples } = await Health.readSamples({ dataType: t, startDate: start.toISOString(), endDate: end.toISOString(), limit: t === 'heartRate' ? 3 : 200 })
      out[t] = samples.length
    } catch {
      out[t] = -1
    }
  }
  return out
}

/** Tageswerte aus Health Connect (Uhr → Zepp → Health Connect) */
export interface HcDay {
  steps?: number
  rhr?: number
  hrv?: number
  spo2?: number
  resp?: number
  weight?: number
  hrMin?: number
}

const dayOf = (iso: string) => {
  const d = new Date(iso)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

export async function readDaily(days = 30): Promise<Record<string, HcDay>> {
  const { Health } = await import('@capgo/capacitor-health')
  const end = new Date()
  const start = new Date(end.getTime() - days * 86400000)
  const out: Record<string, HcDay> = {}
  const get = async (t: ProbeType) => {
    try {
      return (await Health.readSamples({ dataType: t, startDate: start.toISOString(), endDate: end.toISOString(), limit: 2000 })).samples
    } catch {
      return []
    }
  }
  const acc = (t: ProbeType, key: keyof HcDay, how: 'sum' | 'avg' | 'last' | 'min') => {
    return get(t).then((l) => {
      const by = new Map<string, number[]>()
      for (const s of l) {
        const d = dayOf(t === 'oxygenSaturation' || t === 'respiratoryRate' || t === 'heartRateVariability' || t === 'restingHeartRate' ? s.endDate : s.startDate)
        by.set(d, [...(by.get(d) ?? []), s.value])
      }
      for (const [d, v] of by) {
        const r = how === 'sum' ? v.reduce((a, b) => a + b, 0) : how === 'avg' ? v.reduce((a, b) => a + b, 0) / v.length : how === 'min' ? Math.min(...v) : v.at(-1)!
        ;(out[d] ??= {})[key] = Math.round(r * 10) / 10
      }
    })
  }
  // Schritte und Puls: von Health Connect pro Tag zusammengefasst (Rohdaten wären zu groß → Absturz)
  const agg = async (t: 'steps' | 'heartRate', key: keyof HcDay, how: 'sum' | 'min') => {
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
  await acc('restingHeartRate', 'rhr', 'avg')
  await acc('heartRateVariability', 'hrv', 'avg')
  await acc('oxygenSaturation', 'spo2', 'avg')
  await acc('respiratoryRate', 'resp', 'avg')
  await acc('weight', 'weight', 'last')
  return out
}
