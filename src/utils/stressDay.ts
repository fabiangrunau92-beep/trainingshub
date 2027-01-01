/**
 * Stress je Stunde, selbst errechnet (Skala 0–3). Eigene Schätzung aus dem Puls, keine Messung der Uhr.
 *
 * Grundlage ist der Puls, der über dem liegt, was die Schritte erklären (utils/dayHours): 1 = genau wie bei dir üblich,
 * je übliche Streuung darüber oder darunter 1 Punkt. Misst die Uhr auch am Tag HRV, zählt sie zur Hälfte mit
 * (niedriger als üblich = mehr Anspannung). „Gestresst“ eingetippt: die Stunde zählt mindestens als hoch.
 * Trainingsstunden und die Stunde danach bleiben leer, dort sagt der Puls nichts über Stress.
 */
import type { HoursByDay, HrvModel } from './dayHours'
import type { EnergyHour } from './energyDay'

export interface StressHour {
  /** Beginn in Minuten seit 0 Uhr */
  t: number
  v: number | null
  hr: number | null
  expect: number | null
  stressed: boolean
}
export const HIGH = 2
export const MID = 1
const dayAfter = (d: string) => new Date(Date.parse(d + 'T12:00:00Z') + 864e5).toISOString().slice(0, 10)
const clamp = (v: number) => Math.min(3, Math.max(0, v))

export const stressLevel = (v: number) => (v >= HIGH ? 'hoch' : v >= MID ? 'mittel' : 'niedrig')

export function stressDay(l: EnergyHour[], hours: HoursByDay, day: string, hrv: HrvModel | null): StressHour[] {
  return l.map((x) => {
    const k = x.t / 60
    const h = hours[k < 24 ? day : dayAfter(day)]?.hrv?.[k % 24]
    let z = x.tension?.z ?? null
    if (z != null && hrv && h) z = (z + (hrv.mid - Math.log(h)) / hrv.sd) / 2
    let v = z == null ? null : clamp(1 + z)
    if (x.stressed) v = Math.max(v ?? 0, HIGH)
    return { t: x.t, v: v == null ? null : Math.round(v * 10) / 10, hr: x.tension ? Math.round(x.tension.hr) : null, expect: x.tension ? Math.round(x.tension.expect) : null, stressed: x.stressed }
  })
}

const clock = (t: number) => (t / 60) % 24
const spell = (n: number) => (n === 1 ? 'eine Stunde' : `${n} Stunden`)

/** höchstens drei Sätze: überwiegende Stufe, höchste Stunde mit Grund */
export function stressText(l: StressHour[]): string[] {
  const have = l.filter((x): x is StressHour & { v: number } => x.v != null)
  if (!have.length) return []
  const out: string[] = []
  const high = have.filter((x) => x.v >= HIGH).length
  const low = have.filter((x) => x.v < MID).length
  const mid = have.length - high - low
  const main = Math.max(high, mid, low)
  const name = main === low ? 'niedrig' : main === mid ? 'mittel' : 'hoch'
  if (have.length === 1) out.push(`In der bisher einzigen Stunde mit Wert war dein Stress ${name}.`)
  else out.push(`In ${main} von ${have.length} Stunden war dein Stress ${name}${high && name !== 'hoch' ? `, ${spell(high)} lang war er hoch` : ''}.`)
  const top = have.reduce((a, b) => (b.v > a.v ? b : a))
  if (top.v >= MID && have.length > 1) {
    const why = top.hr != null && top.expect != null && top.hr - top.expect >= 1 ? `, denn dein Puls lag mit ${top.hr} um ${top.hr - top.expect} ${top.hr - top.expect === 1 ? 'Schlag' : 'Schläge'} höher, als deine Schritte erklären` : top.stressed ? ', weil du „Gestresst“ eingetragen hast' : ''
    out.push(`Am höchsten war er von ${clock(top.t)} bis ${clock(top.t) + 1} Uhr${why}.`)
  }
  return out
}
