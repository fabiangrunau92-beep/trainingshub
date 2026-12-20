/**
 * Schlafkonto (Schlafschuld wie bei WHOOP, eigene transparente Formel).
 * Bedarf je Nacht = 8 h + 0,05 h × Strain des Vortags (wie sleepNeed, ohne Schuld-Rückkopplung).
 * Saldo je Nacht = Schlaf − Bedarf; Überschuss zählt max. +1 h (Schlaf lässt sich kaum „vorsparen“,
 * Rupp 2009 zeigt nur begrenzten Puffer). Konto = Summe der letzten 14 Nächte, ältere Nächte
 * zählen weniger (Halbwertszeit 7 Tage), weil sich Schuld durch Erholungsschlaf abbaut
 * (Van Dongen 2003: kumulative Defizite über ~2 Wochen).
 * Nächte ohne Messung zählen nicht (keine erfundenen Daten).
 */
import { addDaysIso, dayStrain, SLEEP_BASE_H, type Activity, type WellnessDay } from './biometricsEngine'

export const BANK_NIGHTS = 14
const HALF_LIFE = 7
const MAX_SURPLUS_H = 1

export interface BankNight {
  date: string
  sleepH: number | null
  needH: number
  deltaH: number | null
}

export interface SleepBank {
  nights: BankNight[]
  /** gewichteter Saldo in h (negativ = Schuld) */
  balanceH: number
  /** ungewichtete Summe 7 Nächte */
  week: number
  measured: number
  /** Nächte zum Ausgleich bei +1 h je Nacht */
  payback: number
  level: 'gut' | 'leicht' | 'deutlich' | 'hoch'
}

/** baseH: Grundbedarf bzw. eigenes Schlafziel (Einstellungen) */
export function sleepBank(days: WellnessDay[], acts: Activity[], date: string, n = BANK_NIGHTS, baseH = SLEEP_BASE_H): SleepBank {
  const by = new Map(days.map((d) => [d.date, d]))
  const nights: BankNight[] = []
  for (let i = n - 1; i >= 0; i--) {
    const d = addDaysIso(date, -i)
    const w = by.get(d)
    const needH = baseH + 0.05 * Math.max(0, dayStrain(acts, addDaysIso(d, -1)))
    const sleepH = w?.sleepSecs != null && w.sleepSecs > 0 ? w.sleepSecs / 3600 : null
    const deltaH = sleepH != null ? Math.min(MAX_SURPLUS_H, sleepH - needH) : null
    nights.push({ date: d, sleepH, needH, deltaH })
  }
  let balanceH = 0
  let week = 0
  nights.forEach((x, idx) => {
    if (x.deltaH == null) return
    const age = n - 1 - idx
    balanceH += x.deltaH * Math.pow(0.5, age / HALF_LIFE)
    if (age < 7) week += x.deltaH
  })
  const debt = Math.max(0, -balanceH)
  const level = debt < 1 ? 'gut' : debt < 3 ? 'leicht' : debt < 6 ? 'deutlich' : 'hoch'
  return {
    nights,
    balanceH: Math.round(balanceH * 10) / 10,
    week: Math.round(week * 10) / 10,
    measured: nights.filter((x) => x.deltaH != null).length,
    payback: Math.ceil(debt / MAX_SURPLUS_H),
    level,
  }
}
