/**
 * Puls und Schritte je Stunde (Health Connect) und die Frage, ob der Puls höher war, als die Bewegung erklärt.
 *
 * Rechenweg wie in der Stressforschung: Aus den eigenen Tagen wird gelernt, welcher Puls zu wie viel Bewegung gehört.
 * Was darüber liegt, ist „Puls ohne Bewegung“ (van de Ven 2025, Psychophysiology 62:e14721; dort mit Beschleunigung je 30 s,
 * hier gröber mit Schritten je Stunde). Er steigt bei Anspannung, aber auch durch Kaffee, Essen, Wärme oder Krankheit.
 * Stress selbst gibt die Uhr nicht weiter (Health Connect kennt dafür keinen Wert).
 */
import type { Activity } from './biometricsEngine'

export interface DayHours {
  /** Ø-Puls je Stunde 0–23, null = nicht gemessen */
  hr: (number | null)[]
  /** Schritte je Stunde; null = kein Wert */
  steps: (number | null)[]
  /** Ø-HRV je Stunde, falls die Uhr sie auch tagsüber misst */
  hrv?: (number | null)[]
}
export type HoursByDay = Record<string, DayHours>

export const emptyHours = (): DayHours => ({ hr: Array(24).fill(null), steps: Array(24).fill(null) })

/** Neuer Abruf über dem alten: Fehlt ein Wert diesmal (z. B. Lesefehler), bleibt der alte stehen */
export function mergeHours(old: HoursByDay, neu: HoursByDay): HoursByDay {
  const out = { ...old }
  for (const [d, n] of Object.entries(neu)) {
    const o = out[d]
    const join = (a?: (number | null)[], b?: (number | null)[]) => (a && b ? a.map((v, i) => v ?? b[i] ?? null) : (a ?? b))
    const hrv = join(n.hrv, o?.hrv)
    out[d] = o ? { hr: join(n.hr, o.hr)!, steps: join(n.steps, o.steps)!, ...(hrv ? { hrv } : {}) } : n
  }
  return out
}

/** Minuten [Beginn, Ende] seit 0 Uhr */
export type Span = [number, number]
export const overlap = (a: Span, b: Span) => Math.max(0, Math.min(a[1], b[1]) - Math.max(a[0], b[0]))

export const actSpan = (a: Activity): Span => {
  const s = Number(a.start.slice(11, 13)) * 60 + Number(a.start.slice(14, 16))
  return [s, s + Math.max(a.elapsedSec ?? 0, a.durationSec ?? 0) / 60]
}

export interface HrModel {
  /** Gewichte: fester Teil, Schritte (in 1.000), Schritte der Stunde davor, Tageszeit */
  w: number[]
  /** übliche Streuung in Schlägen */
  sd: number
  n: number
}
/** so viele ruhige und bewegte Stunden braucht es, bis die App den Puls einordnet */
export const MIN_HOURS = 60

const row = (d: DayHours, h: number) => [1, (d.steps[h] ?? 0) / 1000, (h ? (d.steps[h - 1] ?? 0) : 0) / 1000, Math.cos((2 * Math.PI * (h + 0.5 - 16)) / 24)]
const dot = (a: number[], b: number[]) => a.reduce((s, x, i) => s + x * b[i], 0)

/** lineare Gleichung lösen (Gauß mit Zeilentausch) */
export function solveLinear(A: number[][], y: number[]): number[] | null {
  const n = y.length
  const m = A.map((r, i) => [...r, y[i]])
  for (let c = 0; c < n; c++) {
    let p = c
    for (let r = c + 1; r < n; r++) if (Math.abs(m[r][c]) > Math.abs(m[p][c])) p = r
    if (Math.abs(m[p][c]) < 1e-9) return null
    ;[m[c], m[p]] = [m[p], m[c]]
    for (let r = 0; r < n; r++) {
      if (r === c) continue
      const f = m[r][c] / m[c][c]
      for (let k = c; k <= n; k++) m[r][k] -= f * m[c][k]
    }
  }
  return m.map((r, i) => r[n] / r[i])
}

const median = (l: number[]) => {
  const s = [...l].sort((a, b) => a - b)
  return s.length % 2 ? s[s.length >> 1] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2
}

/** Stunde zählt nur wach und ohne Einheit (auch nicht direkt danach, der Puls sinkt erst wieder) */
export function quietHour(h: number, wake: number, busy: Span[]): boolean {
  const s: Span = [h * 60, h * 60 + 60]
  return s[0] >= wake && !busy.some((b) => overlap(s, [b[0], b[1] + 60]) > 0)
}

/** eigener Zusammenhang von Schritten und Puls aus allen Tagen außer `except` */
export function fitHr(hours: HoursByDay, wakeOf: (day: string) => number, busyOf: (day: string) => Span[], except?: string): { model: HrModel | null; n: number } {
  let rows: { x: number[]; y: number }[] = []
  for (const [day, d] of Object.entries(hours)) {
    if (day === except) continue
    const wake = wakeOf(day)
    const busy = busyOf(day)
    for (let h = 0; h < 24; h++) if (d.hr[h] != null && d.steps.some((x) => x != null) && quietHour(h, wake, busy)) rows.push({ x: row(d, h), y: d.hr[h]! })
  }
  const n = rows.length
  if (n < MIN_HOURS) return { model: null, n }
  let w: number[] | null = null
  let sd = 0
  // zweiter Durchgang ohne Ausreißer: Stressstunden sollen nicht als normal gelten
  for (let k = 0; k < 2; k++) {
    const A = [0, 1, 2, 3].map((i) => [0, 1, 2, 3].map((j) => rows.reduce((s, r) => s + r.x[i] * r.x[j], 0) + (i === j && i ? 2 : 0)))
    w = solveLinear(A, [0, 1, 2, 3].map((i) => rows.reduce((s, r) => s + r.x[i] * r.y, 0)))
    if (!w) return { model: null, n }
    const res = rows.map((r) => r.y - dot(w!, r.x))
    if (k === 0) {
      const mid = median(res)
      sd = Math.max(3, 1.4826 * median(res.map((x) => Math.abs(x - mid))))
      rows = rows.filter((_, i) => Math.abs(res[i] - mid) <= 2.5 * sd)
    }
  }
  return { model: { w: w!, sd, n }, n }
}

export interface Tension {
  hr: number
  /** Puls, der zu den Schritten passt */
  expect: number
  /** Abstand in üblichen Streuungen */
  z: number
}

export function tensionAt(m: HrModel, d: DayHours, h: number): Tension | null {
  const hr = d.hr[h]
  if (hr == null) return null
  const expect = dot(m.w, row(d, h))
  return { hr, expect, z: (hr - expect) / m.sd }
}

/** übliche Schritte je Stunde, ab 5 Tagen mit Werten */
export function usualSteps(hours: HoursByDay, except: string): number[] | null {
  const l = Object.entries(hours).filter(([d, x]) => d < except && x.steps.some((s) => s != null)).slice(-28)
  if (l.length < 5) return null
  return Array.from({ length: 24 }, (_, h) => l.reduce((s, [, x]) => s + (x.steps[h] ?? 0), 0) / l.length)
}

/** Anteil der ruhigen Stunden eines Tages, in denen der Puls mindestens eine Streuung über dem erwarteten lag; ab 6 Stunden */
export function tenseShare(m: HrModel, d: DayHours, wake: number, busy: Span[]): number | null {
  const z = d.hr.flatMap((_, h) => { const t = quietHour(h, wake, busy) ? tensionAt(m, d, h) : null; return t ? [t.z] : [] })
  return z.length >= 6 ? z.filter((x) => x >= 1).length / z.length : null
}

export interface HrvModel {
  /** übliche HRV am Tag (Median des Logarithmus) und ihre Streuung */
  mid: number
  sd: number
  n: number
}
/** eigene HRV in wachen, ruhigen Stunden; null, solange die Uhr am Tag kaum HRV misst */
export function fitHrv(hours: HoursByDay, wakeOf: (day: string) => number, busyOf: (day: string) => Span[], except?: string): HrvModel | null {
  const l: number[] = []
  for (const [day, d] of Object.entries(hours)) {
    if (day === except || !d.hrv) continue
    const wake = wakeOf(day)
    const busy = busyOf(day)
    d.hrv.forEach((v, h) => v && quietHour(h, wake, busy) && l.push(Math.log(v)))
  }
  if (l.length < MIN_HOURS) return null
  const mid = median(l)
  return { mid, sd: Math.max(0.08, 1.4826 * median(l.map((x) => Math.abs(x - mid)))), n: l.length }
}

/** Beginn der letzten Stunde mit Wert, z. B. „30.12., 14 Uhr“; null = nie */
export function lastHour(hours: HoursByDay, k: 'hr' | 'steps' | 'hrv'): string | null {
  for (const d of Object.keys(hours).sort().reverse()) {
    const h = hours[d][k]?.findLastIndex((v) => (k === 'steps' ? !!v : v != null)) ?? -1
    if (h >= 0) return `${d.slice(8)}.${d.slice(5, 7)}., ${h} Uhr`
  }
  return null
}
