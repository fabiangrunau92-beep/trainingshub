import { useMemo } from 'react'
import { isoDay } from '../api/intervals'
import { useDaily, useIntervals } from '../api/queries'
import { useSettings } from '../store/settingsStore'
import { useUi } from '../store/uiStore'
import { colors } from '../theme/tokens'
import { monthRecovery, monthSleep, monthTraining, type Point } from '../utils/metricInsights'
import type { Tone } from '../utils/workoutInsights'

const TONE: Record<Tone, string> = { good: colors.recGreen, ok: colors.strain2, warn: colors.recYellow, info: colors.label }

/** Zahl und Einheit nicht am Zeilenende trennen */
const glue = (t: string) => t.replace(/(\d) (?=(%|W|ms|km|kg|kcal|bpm|h|\/km|°C|g|m)(?![\wäöü]))/g, '$1\u00a0')

/** Liste aus Name, Wert und Einordnung in ganzen Sätzen */
export function FindingList({ list }: { list: Point[] }) {
  return (
    <ul className="divide-y divide-line">
      {list.map((f) => (
        <li key={f.id} className="py-2.5 last:pb-0">
          <p className="flex flex-wrap items-baseline justify-between gap-x-3">
            <span className="flex items-baseline gap-1.5 text-[13.5px] font-semibold">
              <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: TONE[f.tone] }} aria-hidden />
              {f.title}
            </span>
            <span className="num ml-auto text-[13.5px]" style={{ color: f.tone === 'good' || f.tone === 'warn' ? TONE[f.tone] : undefined }}>{f.value}</span>
          </p>
          <p className="mt-0.5 text-[13px] leading-snug text-label">{glue(f.text)}</p>
        </li>
      ))}
    </ul>
  )
}

/** Auswertung der letzten vier Wochen für eine Seite */
export function MonthCard({ page }: { page: 'training' | 'sleep' | 'recovery' }) {
  const date = useUi((s) => s.date)
  const rows = useDaily(date, 90)
  const acts = useIntervals().data?.activities
  const goal = useSettings((s) => s.manual.sleepGoalH) ?? 8
  const list = useMemo(() => (page === 'training' ? monthTraining(rows, acts ?? [], isoDay(date)) : page === 'sleep' ? monthSleep(rows, goal) : monthRecovery(rows)), [page, rows, acts, date, goal])
  if (!list.length) return null
  return (
    <section className="card p-4">
      <h2 className="label">Auswertung der letzten 4 Wochen</h2>
      <FindingList list={list} />
    </section>
  )
}
