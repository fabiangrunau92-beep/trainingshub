import { ChevronDown } from 'lucide-react'
import { useMemo, useState, type ReactNode } from 'react'
import { isoDay } from '../api/intervals'
import { useDaily, useIntervals } from '../api/queries'
import { useSettings } from '../store/settingsStore'
import { tick } from '../lib/haptics'
import { useUi } from '../store/uiStore'
import { alpha, colors, fadeX } from '../theme/tokens'
import { zeroTicks } from '../utils/buckets'
import { monthRecovery, monthSleep, monthTraining, type Point } from '../utils/metricInsights'
import { monthMore, type More } from '../utils/details'
import type { Tone } from '../utils/workoutInsights'
import { HistoryChart } from './HistoryChart'
import { Sparkline } from './Sparkline'

const TONE: Record<Tone, string> = { good: colors.recGreen, ok: colors.strain2, warn: colors.recYellow, info: colors.label }

/** Zahl und Einheit nicht am Zeilenende trennen */
const glue = (t: string) => t.replace(/(\d) (?=(%|W|ms|km|kg|kcal|bpm|h|\/km|°C|g|m)(?![\wäöü]))/g, '$1\u00a0')

/** Zahlen und Rechenweg hinter einer Aussage */
export function MoreView({ m }: { m: More }) {
  return (
    <div className="mt-2 space-y-2 rounded-lg bg-line/40 px-2.5 py-2.5 text-[13px] leading-snug">
      {!!m.rows?.length && <Rows rows={m.rows} />}
      {m.hist && (
        <div>
          <Sparkline values={m.hist} color={colors.strain} height={44} />
          <p className="mt-0.5 text-[12px] text-label">Von früher (links) bis jetzt (rechts)</p>
        </div>
      )}
      {m.note && <p className="text-[12.5px] text-label">{glue(m.note)}</p>}
    </div>
  )
}

const MON = ['Jan', 'Feb', 'Mär', 'Apr', 'Mai', 'Jun', 'Jul', 'Aug', 'Sep', 'Okt', 'Nov', 'Dez']
/** „7:45 h“, „1.234“, „12,3 km“ als Zahl; null, wenn die Zeile mehr als einen Wert enthält */
export function numOf(t: string): number | null {
  const m = /^(−|-)?(\d[\d.]*)(?:[:,](\d+))?(?:\s?[^\d·]*)?$/.exec(t.trim())
  if (!m) return null
  const v = Number(m[2].replace(/\./g, '')) + (m[3] ? (t.includes(':') ? Number(m[3]) / 60 : Number(`0.${m[3]}`)) : 0)
  return m[1] ? -v : v
}

/** Name und Wert je Zeile; Werte aufeinanderfolgender Tage werden zu kleinen Säulen */
export function Rows({ rows }: { rows: [string, string][] }) {
  const days = rows.filter(([k, v]) => /^\d\d\.\d\d\.$/.test(k) && numOf(v) != null)
  const chart = days.length >= 4 && days.every(([, v]) => numOf(v)! >= 0)
  const rest = chart ? rows.filter((r) => !days.includes(r)) : rows
  return (
    <div className="space-y-2">
      {chart && <DayColumns rows={days} />}
      {rest.length > 0 && (
        <dl className="space-y-1.5">
          {rest.map(([k, v]) => (
            <div key={k} className="flex flex-wrap items-baseline justify-between gap-x-3">
              <dt className="min-w-0 break-words text-label">{k}</dt>
              <dd className="num ml-auto text-right">{v}</dd>
            </div>
          ))}
        </dl>
      )}
    </div>
  )
}

function DayColumns({ rows }: { rows: [string, string][] }) {
  const v = rows.map(([, t]) => numOf(t)!)
  const unit = /[\d]\s?([^\d\s:.,]+.*)$/.exec(rows[0][1])?.[1]
  const show = new Map(rows.map(([, t], i) => [v[i], unit ? t.replace(unit, '').trim() : t]))
  const ticks = zeroTicks(Math.max(...v))
  return (
    <div>
      {unit && <p className="mb-1 text-[12px] text-label">Angaben in {unit === 'h' ? 'Stunden' : unit}</p>}
      <HistoryChart
        slots={rows.map(([k]) => ({ a: `${+k.slice(0, 2)}.`, b: MON[+k.slice(3, 5) - 1], full: k }))}
        series={[{ label: 'Wert', kind: 'bar', values: v, color: colors.strain, fmt: (x) => show.get(x) ?? String(x), axis: (x) => x.toLocaleString('de-DE'), ticks, lo: 0, hi: ticks[ticks.length - 1] }]}
        height={110}
        label={`Werte je Tag: ${rows.map(([k, t]) => `${k} ${t}`).join(', ')}`}
      />
    </div>
  )
}

/** Zeilen mit Balken: Länge = Anteil 0–1 */
export function BarRows({ rows }: { rows: { k: string; v: string; w: number; c?: string }[] }) {
  return (
    <ul className="space-y-2">
      {rows.map((r, i) => (
        <li key={i}>
          <p className="flex flex-wrap items-baseline justify-between gap-x-3">
            <span className="text-label">{r.k}</span>
            <span className="num ml-auto text-right">{glue(r.v)}</span>
          </p>
          <span className="mt-1 block h-1.5 overflow-hidden rounded-full bg-line" aria-hidden>
            <span className="tone block h-full rounded-full" style={{ width: `${Math.min(100, Math.max(3, r.w * 100))}%`, background: fadeX(r.c ?? colors.strain) }} />
          </span>
        </li>
      ))}
    </ul>
  )
}

/** Zugeklappter Abschnitt: Titel und Kernaussage bleiben sichtbar, Einzelheiten auf Tippen */
export function Fold({ id, title, text, children }: { id: string; title: string; text?: string; children: ReactNode }) {
  const [open, setOpen] = useState(false)
  return (
    <section className="panel">
      <button type="button" aria-expanded={open} data-value={id} onClick={() => (tick(), setOpen(!open))} className="flex min-h-12 w-full items-center gap-2 px-3 py-2.5 text-left active:bg-line/40">
        <span className="min-w-0 flex-1">
          <span className="block text-[13.5px] font-semibold">{title}</span>
          {text && <span className="mt-0.5 block text-[13px] leading-snug text-label">{glue(text)}</span>}
        </span>
        <ChevronDown size={16} className={`shrink-0 text-label ${open ? 'rotate-180' : ''}`} aria-hidden />
      </button>
      {open && <div className="px-3 pb-3 text-[13px] leading-snug">{children}</div>}
    </section>
  )
}

/** Liste aus Name, Wert und Einordnung in ganzen Sätzen; Antippen zeigt die Zahlen dahinter (immer nur eine offen) */
export function FindingList({ list }: { list: Point[] }) {
  const [open, setOpen] = useState<string | null>(null)
  return (
    <ul className="divide-y divide-line">
      {list.map((f) => {
        const on = open === f.id && !!f.more
        const body = (
          <>
            <span className="flex flex-wrap items-baseline justify-between gap-x-3">
              <span className="flex items-baseline gap-1.5 text-[13.5px] font-semibold">
                <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: TONE[f.tone], boxShadow: `0 0 0 3px ${alpha(TONE[f.tone], 18)}` }} aria-hidden />
                {f.title}
              </span>
              <span className="num ml-auto text-[13.5px]" style={{ color: f.tone === 'good' || f.tone === 'warn' ? TONE[f.tone] : undefined }}>{f.value}</span>
            </span>
            <span className="mt-0.5 flex items-end gap-2">
              <span className="min-w-0 flex-1 text-[13px] leading-snug text-label">{glue(f.text)}</span>
              {f.more && <ChevronDown size={15} className={`mb-0.5 shrink-0 text-label ${on ? 'rotate-180' : ''}`} aria-hidden />}
            </span>
          </>
        )
        return (
          <li key={f.id} className="py-2.5 last:pb-0">
            {f.more ? (
              <button type="button" aria-expanded={on} data-value={f.id} onClick={() => (tick(), setOpen(on ? null : f.id))} className="block w-full text-left active:opacity-80">{body}</button>
            ) : (
              <div>{body}</div>
            )}
            {on && <MoreView m={f.more!} />}
          </li>
        )
      })}
    </ul>
  )
}

/** Auswertung der letzten vier Wochen für eine Seite */
export function MonthCard({ page }: { page: 'training' | 'sleep' | 'recovery' }) {
  const date = useUi((s) => s.date)
  const rows = useDaily(date, 90)
  const acts = useIntervals().data?.activities
  const goal = useSettings((s) => s.manual.sleepGoalH) ?? 8
  const list = useMemo<Point[]>(() => (page === 'training' ? monthTraining(rows, acts ?? [], isoDay(date)) : page === 'sleep' ? monthSleep(rows, goal) : monthRecovery(rows)).map((p) => ({ ...p, more: monthMore(p, page, rows, acts ?? []) })), [page, rows, acts, date, goal])
  if (!list.length) return null
  return (
    <section className="card px-3.5 py-3">
      <h2 className="label">Auswertung der letzten 4 Wochen</h2>
      <FindingList list={list} />
    </section>
  )
}
