/**
 * Datenqualität eines Tages: Was ist von heute schon da, was fehlt, wie alt ist der letzte Abruf?
 * Regel: Fehlen die Werte von heute, gibt die App keine selbstbewusste Empfehlung, sondern nennt die fehlenden Werte.
 */
import type { Activity, WellnessDay } from './biometricsEngine'

export type Freshness = 'aktuell' | 'verspätet' | 'lückenhaft'
export interface DataStatus {
  day: string
  sleep: boolean
  hrv: boolean
  rhr: boolean
  /** fehlende Werte in Klartext */
  missing: string[]
  /** letzter Tag mit HRV (für „zuletzt am …“) */
  lastHrvDay: string | null
  /** Minuten seit dem letzten erfolgreichen Abruf */
  ageMin: number | null
  /** letzte Einheit mit Puls-Ausreißer (Brustgurt) */
  hrIssue: boolean
  state: Freshness
  /** Empfehlung heute ohne Morgenwerte? */
  provisional: boolean
}

const has = (v: unknown) => typeof v === 'number' && Number.isFinite(v) && v > 0

export function dataStatus(wellness: WellnessDay[], acts: Activity[], day: string, fetchedAt: number | null, now: number, isToday: boolean): DataStatus {
  const w = wellness.find((x) => x.date === day)
  const sleep = has(w?.sleepSecs)
  const hrv = has(w?.hrv) || has(w?.hrvSDNN)
  const rhr = has(w?.restingHR)
  const missing = [!sleep && 'Schlaf', !hrv && 'HRV', !rhr && 'Ruhepuls'].filter((x): x is string => !!x)
  let lastHrvDay: string | null = null
  for (const x of wellness) if ((has(x.hrv) || has(x.hrvSDNN)) && x.date <= day && (!lastHrvDay || x.date > lastHrvDay)) lastHrvDay = x.date
  const ageMin = fetchedAt ? Math.max(0, Math.round((now - fetchedAt) / 60000)) : null
  const hrIssue = acts.some((a) => a.date === day && !!a.hrIssue)
  // vergangene Tage: was fehlt, fehlt endgültig (lückenhaft); heute: Uhr hat evtl. noch nicht synchronisiert (verspätet)
  const state: Freshness = missing.length === 0 ? 'aktuell' : isToday ? 'verspätet' : 'lückenhaft'
  return { day, sleep, hrv, rhr, missing, lastHrvDay, ageMin, hrIssue, state, provisional: isToday && !hrv && !rhr }
}

export const listDe = (a: string[]) => (a.length <= 1 ? a.join('') : `${a.slice(0, -1).join(', ')} und ${a.at(-1)}`)
