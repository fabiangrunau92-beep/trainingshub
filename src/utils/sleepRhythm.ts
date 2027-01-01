/**
 * Schlafrhythmus aus echten Uhrzeiten (Health Connect).
 *
 * Regelmäßigkeit = Sleep Regularity Index: Anteil der Minuten, in denen du 24 Stunden später im selben Zustand
 * bist (Schlaf oder wach), umgerechnet auf 100 = jeder Tag gleich, 0 = zufällig (Phillips 2017, Sci Rep 7:3216).
 * Nickerchen zählen mit. Mindestens 5 Tagespaare, wie bei Windred 2024 (UK Biobank, 60.977 Menschen, davon 7 %
 * im Schichtdienst: Median 81, unteres Fünftel unter 71,6).
 * Näherung: Wachphasen innerhalb der Nacht stecken nicht in den gespeicherten Zeiten und zählen als Schlaf.
 *
 * Schlafmitte je Dienstart: Abstand zwischen freien Tagen und Diensttagen = sozialer Jetlag (Wittmann 2006).
 */
import { addDaysIso } from './biometricsEngine'
import type { SleepSession } from '../store/healthStore'
import { KIND_LABEL, nightEndingOn, shiftOn, type Shift, type ShiftKind } from './shifts'

const DAY = 1440
/** Ein Schlaf-Tag läuft von 18 bis 18 Uhr und gehört zum Datum des Aufwachens (auch Tagschlaf nach Nachtdienst) */
export const DAY_START = 18 * 60
export const RHYTHM_DAYS = 28
export const MIN_PAIRS = 5
export const MIN_NIGHTS = 3
export const SRI_MEDIAN = 81
export const SRI_LOW = 71.6

/** Lage im Schlaf-Tag, 0 = 18 Uhr des Vortags */
export const posOf = (min: number) => (min - DAY_START + DAY) % DAY
export const lengthOf = (start: number, end: number) => (end - start + DAY) % DAY

/** alle Schlafblöcke eines Tages als [Beginn, Ende] im Schlaf-Tag */
export function blocksOf(s: SleepSession): [number, number][] {
  return ([[s.startMin, s.endMin], ...(s.naps ?? [])] as [number, number][]).map(([a, b]) => [posOf(a), Math.min(DAY, posOf(a) + lengthOf(a, b))])
}

function mask(s: SleepSession): Uint8Array {
  const m = new Uint8Array(DAY)
  for (const [a, b] of blocksOf(s)) m.fill(1, a, b)
  return m
}

const inWindow = (sleeps: SleepSession[], day: string) => sleeps.filter((s) => s.date <= day && s.date > addDaysIso(day, -RHYTHM_DAYS))

export interface Regularity {
  score: number
  /** verglichene Tagespaare */
  pairs: number
  tone: 'good' | 'ok' | 'warn'
}
/** null = weniger als 5 Paare aufeinanderfolgender Tage mit Uhrzeiten */
export function regularity(sleeps: SleepSession[], day: string): Regularity | null {
  const by = new Map(inWindow(sleeps, day).map((s) => [s.date, mask(s)]))
  let pairs = 0
  let same = 0
  for (const [d, a] of by) {
    const b = by.get(addDaysIso(d, 1))
    if (!b) continue
    pairs++
    for (let i = 0; i < DAY; i++) if (a[i] === b[i]) same++
  }
  if (pairs < MIN_PAIRS) return null
  const score = Math.round((200 * same) / (pairs * DAY) - 100)
  return { score, pairs, tone: score >= SRI_MEDIAN ? 'good' : score >= SRI_LOW ? 'ok' : 'warn' }
}

export type RhythmGroup = ShiftKind | 'nach' | 'frei'
export const RHYTHM_LABEL: Record<RhythmGroup, string> = { ...KIND_LABEL, nach: 'Nach Nachtdienst', frei: 'Freier Tag' }

/** Dienst am Tag des Aufwachens; null = Kalender kennt den Tag nicht */
export function groupOn(shifts: Shift[], day: string, to: string | null): RhythmGroup | null {
  if (nightEndingOn(shifts, day)) return 'nach'
  const s = shiftOn(shifts, day)
  if (s) return s.kind
  return shifts.length && day >= shifts[0].day && (!to || day <= to) ? 'frei' : null
}

export interface RhythmRow {
  group: RhythmGroup
  n: number
  /** Minuten seit 0 Uhr */
  bedMin: number
  wakeMin: number
  midMin: number
  sleepMin: number
}

const median = (v: number[]) => {
  const s = [...v].sort((a, b) => a - b)
  const m = s.length >> 1
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2
}
const clock = (pos: number) => ((Math.round(pos + DAY_START) % DAY) + DAY) % DAY

/** übliche Zeiten je Dienstart (Median), ab 3 Nächten */
export function rhythmRows(sleeps: SleepSession[], shifts: Shift[], day: string, to: string | null): RhythmRow[] {
  const by = new Map<RhythmGroup, SleepSession[]>()
  for (const s of inWindow(sleeps, day)) {
    const g = groupOn(shifts, s.date, to)
    if (g) by.set(g, [...(by.get(g) ?? []), s])
  }
  return (['frueh', 'tag', 'spaet', 'nacht', 'nach', 'frei'] as const).flatMap((group) => {
    const l = by.get(group) ?? []
    if (l.length < MIN_NIGHTS) return []
    // ganze Blöcke, auch über 18 Uhr hinaus, und um eine gemeinsame Mitte gelegt, damit 18 Uhr keine Grenze ist
    const raw = l.map((s): [number, number] => [posOf(s.startMin), posOf(s.startMin) + lengthOf(s.startMin, s.endMin)])
    const arc = (b: [number, number]) => ((b[0] + b[1]) * Math.PI) / DAY
    const ref = (Math.atan2(raw.reduce((s, b) => s + Math.sin(arc(b)), 0), raw.reduce((s, b) => s + Math.cos(arc(b)), 0)) * DAY) / (2 * Math.PI)
    const main = raw.map((b): [number, number] => { const k = Math.round(((b[0] + b[1]) / 2 - ref) / DAY) * DAY; return [b[0] - k, b[1] - k] })
    return [{ group, n: l.length, bedMin: clock(median(main.map((b) => b[0]))), wakeMin: clock(median(main.map((b) => b[1]))), midMin: clock(median(main.map((b) => (b[0] + b[1]) / 2))), sleepMin: Math.round(median(l.map((s) => s.min))) }]
  })
}

/** Verschiebung der Schlafmitte an freien Tagen gegenüber der frühesten Dienstart (min, positiv = später) */
export function freeShift(rows: RhythmRow[]): { min: number; group: RhythmGroup } | null {
  const free = rows.find((r) => r.group === 'frei')
  const duty = rows.filter((r) => r.group !== 'frei' && r.group !== 'nach').sort((a, b) => posOf(a.midMin) - posOf(b.midMin))[0]
  // kürzester Weg auf der Uhr, höchstens 12 Stunden
  const d = free && duty ? free.midMin - duty.midMin : 0
  return free && duty ? { min: ((d + DAY * 1.5) % DAY) - DAY / 2, group: duty.group } : null
}
