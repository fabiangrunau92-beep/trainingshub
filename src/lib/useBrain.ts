import { useMemo } from 'react'
import { useDaily, useIntervals, type DailyRow } from '../api/queries'
import type { IntervalsData } from '../api/intervals'
import { useCalib } from '../store/calibStore'
import { useFeelLog } from '../store/feelStore'
import { useHealth } from '../store/healthStore'
import { useJournal } from '../store/journalStore'
import { useShifts } from '../store/shiftStore'
import { isTodaySelected, useUi } from '../store/uiStore'
import { addDaysIso } from '../utils/biometricsEngine'
import { expected, forecast, links, type Link, type Target } from '../utils/brain'
import { FEEL_V } from '../utils/feelModel'
import { localDay } from '../utils/shifts'
import { tenseShare } from '../utils/dayHours'
import { busySpans, hrModelFor } from './energyInput'
import { useHour, useToday } from './clock'

/** Auf der Startseite und beim Antippen dieselben Tage, damit überall dieselbe Zahl steht */
const DAYS = 240

interface Outlook { next: ReturnType<typeof forecast>; now: ReturnType<typeof expected> }
const NONE: Outlook = { next: null, now: null }
/** je Datenstand und Tag einmal gerechnet */
const memo = new WeakMap<IntervalsData, Map<string, Outlook>>()

/** Erwartete Erholung für den gewählten Tag und, nur für heute, für morgen früh */
export function useOutlook(on = true): Outlook {
  const date = useUi((s) => s.date)
  useToday()
  const { data } = useIntervals()
  const ver = useCalib((s) => s.ver)
  const today = isTodaySelected(date)
  const rows = useDaily(date, on ? DAYS : 1)
  return useMemo(() => {
    if (!on || !data || !rows.length) return NONE
    const key = `${rows[rows.length - 1].date}|${today}|${ver}`
    let m = memo.get(data)
    if (!m) memo.set(data, (m = new Map()))
    let o = m.get(key)
    if (!o) m.set(key, (o = { next: today ? forecast(rows) : null, now: expected(rows) }))
    return o
  }, [rows, today, on, data, ver])
}

/** Ab 20 Uhr ist der Tag gelaufen: Dann gehören Ratschläge zum Training auf morgen */
export function useLate(): boolean {
  const today = isTodaySelected(useUi((s) => s.date))
  return useHour() >= 20 && today
}

/** Geprüfte Zusammenhänge aus einem Jahr, alle Quellen */
export function useLinks(rows: DailyRow[], targets?: Target[]): Link[] {
  const { data } = useIntervals()
  const shifts = useShifts((s) => s.shifts)
  const from = useShifts((s) => s.from)
  const to = useShifts((s) => s.to)
  const sleeps = useHealth((s) => s.sleeps)
  const hours = useHealth((s) => s.hours)
  const day = localDay(useToday().getTime())
  const log = useFeelLog((s) => s.log)
  const journal = useJournal((s) => s.entries)
  const all = useMemo(() => {
    if (!data || rows.length < 40) return []
    const taps = new Map<string, { v: number[]; s: number; n: number }>()
    for (const t of log) {
      const d = localDay(t.t)
      const x = taps.get(d) ?? { v: [], s: 0, n: 0 }
      const v = FEEL_V[t.k]
      if (v != null) x.v.push(v)
      x.s += +(t.k === 'stressed')
      x.n++
      taps.set(d, x)
    }
    const feel = new Map<string, number>()
    const stress = new Map<string, number>()
    for (const [d, e] of Object.entries(journal)) {
      if (e.feeling != null) feel.set(d, e.feeling)
      // die Frage am Morgen gilt dem Vortag
      if (e.stress != null) stress.set(addDaysIso(d, -1), (e.stress - 1) / 4)
    }
    for (const [d, x] of taps) {
      if (x.v.length) feel.set(d, x.v.reduce((a, b) => a + b, 0) / x.v.length)
      if (!stress.has(d)) stress.set(d, x.s / x.n)
    }
    const tension = new Map<string, number>()
    const { model } = hrModelFor(day, hours, data.activities, sleeps)
    if (model) {
      const by = new Map(sleeps.map((s) => [s.date, s]))
      for (const [d, h] of Object.entries(hours)) {
        const v = tenseShare(model, h, by.get(d)?.endMin ?? 7 * 60, busySpans(d, data.activities, by))
        if (v != null) tension.set(d, v)
      }
    }
    return links({ rows, acts: data.activities, shifts, covered: (d) => !!from && !!to && d >= from && d <= to, sleeps, feel, stress, tension })
  }, [data, rows, shifts, from, to, sleeps, log, journal, hours, day])
  return useMemo(() => (targets ? all.filter((l) => targets.includes(l.target)) : all), [all, targets])
}
