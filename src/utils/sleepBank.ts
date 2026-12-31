/**
 * Schlafkonto (Schlafschuld wie bei WHOOP, eigene transparente Formel).
 * Bedarf je Nacht = 8 h + 0,05 h × Strain des Vortags (wie sleepNeed, ohne Schuld-Rückkopplung).
 * Saldo je Nacht = Schlaf − Bedarf; Überschuss zählt max. +1 h (Schlaf lässt sich kaum „vorsparen“,
 * Rupp 2009 zeigt nur begrenzten Puffer). Konto = einfache Summe der letzten 7 Nächte
 * (Van Dongen 2003: Defizite summieren sich über Tage). Bewusst ohne Gewichtung, damit der Wert
 * nachvollziehbar ist: genau die 7 Nächte, die die App darunter zeigt. Überall derselbe Wert.
 * Nächte ohne Messung zählen nicht (keine erfundenen Daten).
 */
import { addDaysIso, dayStrain, SLEEP_BASE_H, type Activity, type WellnessDay } from './biometricsEngine'

export const BANK_NIGHTS = 7
const MAX_SURPLUS_H = 1

export interface BankNight {
  date: string
  sleepH: number | null
  needH: number
  deltaH: number | null
}

export interface SleepBank {
  nights: BankNight[]
  /** Saldo der letzten 7 Nächte in h (negativ = Schuld) */
  balanceH: number
  /** ungewichtete Summe 7 Nächte */
  week: number
  measured: number
  /** Nächte zum Ausgleich bei +1 h je Nacht */
  payback: number
  level: 'gut' | 'leicht' | 'deutlich' | 'hoch'
  /** Zeitraum zum Anzeigen, z. B. „Mi 16.12. bis Di 22.12.“ */
  span: string
}

const WD = ['So', 'Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa']
const dm = (iso: string) => `${WD[new Date(iso + 'T12:00:00Z').getUTCDay()]} ${iso.slice(8, 10)}.${iso.slice(5, 7)}.`
export const spanLabel = (a: string, b: string) => `${dm(a)} bis ${dm(b)}`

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
    balanceH += x.deltaH
    if (n - 1 - idx < 7) week += x.deltaH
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
    span: spanLabel(nights[0].date, nights[nights.length - 1].date),
  }
}

export interface BankMonth {
  /** Summe aller gemessenen Nächte (h, negativ = Schuld), gleiche Regel wie das 7-Tage-Konto */
  sumH: number
  measured: number
  /** Nächte im Soll (höchstens 15 min unter dem Bedarf) */
  ok: number
  avgSleepH: number
  avgNeedH: number
  /** 7-Nächte-Konto an jedem Tag, nur mit mindestens 5 gemessenen Nächten */
  trend: { date: string; v: number | null }[]
  span: string
}

const MONTH_NIGHTS = 30
const TREND_MIN = 5

/** Schlafkonto über 30 Nächte. Nächte ohne Messung zählen nicht und werden nicht hochgerechnet. */
export function bankMonth(days: WellnessDay[], acts: Activity[], date: string, baseH = SLEEP_BASE_H): BankMonth | null {
  const all = sleepBank(days, acts, date, MONTH_NIGHTS + BANK_NIGHTS - 1, baseH).nights
  const cur = all.slice(-MONTH_NIGHTS)
  const got = cur.filter((n) => n.sleepH != null)
  if (!got.length) return null
  const avg = (f: (n: BankNight) => number) => got.reduce((s, n) => s + f(n), 0) / got.length
  const trend = cur.map((n, i) => {
    const w = all.slice(i, i + BANK_NIGHTS).filter((x) => x.deltaH != null)
    return { date: n.date, v: w.length >= TREND_MIN ? Math.round(w.reduce((s, x) => s + x.deltaH!, 0) * 10) / 10 : null }
  })
  return {
    sumH: Math.round(got.reduce((s, n) => s + n.deltaH!, 0) * 10) / 10,
    measured: got.length,
    ok: got.filter((n) => n.deltaH! >= -0.25).length,
    avgSleepH: avg((n) => n.sleepH!),
    avgNeedH: avg((n) => n.needH),
    trend,
    span: spanLabel(cur[0].date, date),
  }
}
