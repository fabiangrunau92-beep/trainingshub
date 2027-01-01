import { create } from 'zustand'
import { persist } from 'zustand/middleware'

import { mergeHours, type HoursByDay } from '../utils/dayHours'
import { overlayPulse } from '../utils/pulseCode'
import type { DayRec } from '../lib/archive'
import type { HcDay } from '../native/health'

/** Daten aus Health Connect (nur lokal gespeichert) */
export interface SleepSession {
  date: string
  /** Minuten seit 0 Uhr */
  startMin: number
  endMin: number
  /** Dauer in Minuten (Hauptschlaf) */
  min: number
  /** weitere Schlafblöcke am selben Tag (Nickerchen, Tagschlaf) in Minuten */
  napMin?: number
  napCount?: number
  /** Uhrzeiten der weiteren Schlafblöcke [Beginn, Ende], Minuten seit 0 Uhr */
  naps?: [number, number][]
  /** Schlafphasen in Minuten, nur wenn die Uhr sie liefert */
  deep?: number
  rem?: number
  light?: number
  awake?: number
}

/**
 * Im schnellen Speicher (localStorage, rund 5 Millionen Zeichen für alles) liegen die letzten drei Jahre, damit sie beim Start
 * sofort da sind. Dauerhaft und vollständig liegt alles in lib/archive; Älteres kommt kurz nach dem Start dazu.
 */
const KEEP_DAYS = 1100
export const localFrom = () => new Date(Date.now() - KEEP_DAYS * 86400000).toISOString().slice(0, 10)

/**
 * Neue Werte in den Bestand einfügen, je Datum genau einer. `edge` = erster Tag des Abrufs, er ist angeschnitten:
 * Gibt es ihn schon, bleibt der alte Wert.
 */
export function mergeSleeps(old: SleepSession[], neu: SleepSession[], edge: string): SleepSession[] {
  const by = new Map(old.map((s) => [s.date, s]))
  for (const s of neu) if (s.date !== edge || !by.has(s.date)) by.set(s.date, s)
  return [...by.values()].sort((a, b) => a.date.localeCompare(b.date))
}
export function mergeDaily(old: Record<string, HcDay>, neu: Record<string, HcDay>, edge: string): Record<string, HcDay> {
  const out = { ...old }
  for (const [d, v] of Object.entries(neu)) out[d] = d === edge ? { ...v, ...old[d] } : { ...old[d], ...v }
  return Object.fromEntries(Object.entries(out).sort(([a], [b]) => a.localeCompare(b)))
}

export interface HealthHist {
  /** Freigaben beim Nachholen; kommen neue dazu, beginnt es von vorn */
  key: string
  /** ältester Wert je Typ (ms) */
  first: Record<string, number>
  /** nachgeholt bis zu diesem Tag zurück (YYYY-MM-DD) */
  to: string
  done: boolean
  /** Zugriff auf Werte vor der Freigabe: ja, nein oder auf diesem Gerät nicht möglich */
  access: 'ok' | 'denied' | 'none'
  error: string | null
}
const NO_HIST: HealthHist = { key: '', first: {}, to: '', done: false, access: 'none', error: null }

/** nur die letzten drei Jahre, für den schnellen Speicher */
export function slim<T extends Pick<HealthState, 'sleeps' | 'daily'>>(s: T): T {
  const from = localFrom()
  return (s.sleeps[0]?.date ?? from) < from || (Object.keys(s.daily)[0] ?? from) < from
    ? { ...s, sleeps: s.sleeps.filter((x) => x.date >= from), daily: Object.fromEntries(Object.entries(s.daily).filter(([d]) => d >= from)) }
    : s
}

interface HealthState {
  enabled: boolean
  setEnabled: (v: boolean) => void
  sleeps: SleepSession[]
  lastSleep: SleepSession | null
  setSleeps: (l: SleepSession[], edge: string) => void
  lastSync: number
  setSync: (t: number) => void
  /** Werte je Typ der letzten 7 Tage (-1 = keine Freigabe) */
  probe: Record<string, number>
  setProbe: (p: Record<string, number>) => void
  /** Tageswerte je Datum */
  daily: Record<string, HcDay>
  setDaily: (d: Record<string, HcDay>, edge: string) => void
  /** ältere Tage aus dem dauerhaften Speicher dazunehmen; vorhandene bleiben */
  addOld: (l: DayRec[]) => void
  /** Nachholen alter Werte aus Health Connect (native/healthHistory) */
  hist: HealthHist | null
  setHist: (p: Partial<HealthHist>) => void
  /** Stand der Tagesrechnung, mit der `daily` zuletzt neu gelesen wurde */
  dailyV: number
  /** Puls und Schritte je Stunde, letzte 60 Tage; ältere liegen in lib/archive */
  hours: HoursByDay
  /** Zeitpunkt des letzten Abrufs der Stundenwerte */
  hoursAt: number
  setHours: (h: HoursByDay, at: number) => void
  /** Fehler beim letzten Lesen des Pulses je Stunde */
  hrError: string | null
  /** dieses Handy sendet den Puls je Stunde an Intervals (native/pulseShare) */
  pulseOut: boolean
  setPulseOut: (v: boolean) => void
  /** Konto, zu dem pulseSent gehört (Kürzel, kein Schlüssel) */
  pulseFor: string
  /** je Tag, was Intervals nachweislich hat */
  pulseSent: Record<string, string>
  /** Zeitpunkt des letzten erfolgreichen Sendens */
  pulseAt: number
  pulseError: string | null
  setPulseSent: (sent: Record<string, string>, at: number, error: string | null, acct: string) => void
  /** Puls vom anderen Handy je Tag (aus Intervals) */
  pulseIn: Record<string, string>
  setPulseIn: (l: Record<string, string>) => void
  setHrError: (e: string | null) => void
}

export const useHealth = create<HealthState>()(
  persist(
    (set) => ({
      enabled: false,
      setEnabled: (enabled) => set({ enabled }),
      sleeps: [],
      lastSleep: null,
      setSleeps: (l, edge) =>
        set((s) => {
          const sleeps = mergeSleeps(s.sleeps, l, edge)
          return { sleeps, lastSleep: sleeps.at(-1) ?? null }
        }),
      lastSync: 0,
      setSync: (lastSync) => set({ lastSync }),
      probe: {},
      setProbe: (probe) => set({ probe }),
      daily: {},
      dailyV: 0,
      setDaily: (d, edge) => set((s) => ({ daily: mergeDaily(s.daily, d, edge) })),
      addOld: (l) =>
        set((s) => {
          const have = new Set(s.sleeps.map((x) => x.date))
          return {
            sleeps: [...l.flatMap((x) => (x.sleep && !have.has(x.d) ? [x.sleep] : [])), ...s.sleeps].sort((a, b) => a.date.localeCompare(b.date)),
            daily: mergeDaily(Object.fromEntries(l.flatMap((x) => (x.daily ? [[x.d, x.daily]] : []))), s.daily, ''),
          }
        }),
      hist: null,
      setHist: (p) => set((s) => ({ hist: { ...(s.hist ?? NO_HIST), ...p } })),
      hours: {},
      hoursAt: 0,
      setHours: (h, hoursAt) => set((s) => ({ hours: Object.fromEntries(Object.entries(overlayPulse(mergeHours(s.hours, h), s.pulseIn)).sort(([a], [b]) => a.localeCompare(b)).slice(-60)), hoursAt })),
      hrError: null,
      setHrError: (hrError) => set({ hrError }),
      pulseOut: false,
      setPulseOut: (pulseOut) => set({ pulseOut, pulseSent: {}, pulseError: null, ...(pulseOut ? { pulseIn: {} } : {}) }),
      pulseFor: '',
      pulseSent: {},
      pulseAt: 0,
      pulseError: null,
      setPulseSent: (pulseSent, pulseAt, pulseError, pulseFor) => set({ pulseSent, pulseAt, pulseError, pulseFor }),
      pulseIn: {},
      setPulseIn: (l) =>
        set((s) => {
          if (s.pulseOut || JSON.stringify(l) === JSON.stringify(s.pulseIn)) return s
          return { pulseIn: l, hours: Object.fromEntries(Object.entries(overlayPulse(s.hours, l)).sort(([a], [b]) => a.localeCompare(b)).slice(-60)) }
        }),
    }),
    {
      name: 'fh-health',
      version: 1,
      partialize: slim,
    },
  ),
)
