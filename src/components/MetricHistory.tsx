import { ChevronRight } from 'lucide-react'
import { useId, useMemo, useState } from 'react'
import type { DailyRow } from '../api/queries'
import { METRICS, type MetricDef, type MetricId } from '../lib/metricDefs'
import { useLastYearRows, yearBefore } from '../lib/useLastYear'
import { tick } from '../lib/haptics'
import { colors, recoveryColor } from '../theme/tokens'
import { toBuckets, unitFor, zeroTicks, type Unit } from '../utils/buckets'
import { dayTicks } from '../utils/dayChart'
import { nb } from '../utils/nb'
import { InfoButton, InfoPanel } from './Info'
import { Card } from './Card'
import { HistoryChart, prevTone, type Serie } from './HistoryChart'

/** Mengen stehen als Säulen auf der Null, Körperwerte als Linie in ihrem eigenen Bereich */
const BARS: MetricId[] = ['recovery', 'sleepH', 'sleepPct', 'sleepScore', 'strain', 'load', 'steps', 'floors']
/** Werte, die auch unter 0 liegen dürfen */
const SIGNED: MetricId[] = ['tsb', 'rampRate']
/** kleinste gezeigte Spanne, damit 1 Schlag nicht wie ein Sprung aussieht */
const SPAN: Partial<Record<MetricId, number>> = { hrv: 22, rhr: 12, avgSleepingHR: 12, weight: 4, ctl: 12, atl: 12, tsb: 16, eftp: 20, rampRate: 6, respiration: 4, spO2: 6, vo2max: 5, bodyFat: 4 }

export const isBar = (id: MetricId) => BARS.includes(id)

/** Achse, Farbe und Zahlenform eines Werts für HistoryChart */
export function serieOf(def: MetricDef, values: (number | null)[], kind: 'bar' | 'line' = isBar(def.id) ? 'bar' : 'line'): Serie {
  const v = values.filter((x): x is number => x != null)
  const max = Math.max(0, ...v)
  const base = { label: def.label, kind, values, color: def.color, fmt: def.fmt }
  if (def.id === 'recovery') return { ...base, colorOf: recoveryColor, ticks: [0, 33, 67, 100], lo: 0, hi: 100, axis: (t) => `${t} %` }
  if (def.id === 'sleepPct' || def.id === 'sleepScore') return { ...base, ticks: [0, 50, 100], lo: 0, hi: 100, axis: def.unit ? (t) => `${t} %` : undefined }
  if (kind === 'bar' && isBar(def.id)) {
    const ticks = zeroTicks(max, def.id === 'strain' ? 7 : def.id === 'sleepH' ? 4 : undefined)
    return { ...base, ticks, lo: 0, hi: ticks[ticks.length - 1], axis: (t) => (t >= 1000 ? t.toLocaleString('de-DE') : String(t).replace('.', ',')) }
  }
  const r = dayTicks(v.length ? v : [0], SPAN[def.id] ?? 4)
  const lo = SIGNED.includes(def.id) ? r.lo : Math.max(0, r.lo)
  return { ...base, lo, hi: r.hi, ticks: r.ticks.filter((t) => t >= lo), axis: (t) => t.toLocaleString('de-DE').replace('-', '−') }
}

const PER: Record<Unit, string> = { day: 'Tag', week: 'Woche', month: 'Monat', quarter: 'Quartal', year: 'Jahr' }

/** Verlauf eines Werts: kurze Zeiträume je Tag, lange je Woche, Monat, Quartal oder Jahr */
export function MetricHistory({ id, rows, range, older, band, onDay }: { id: MetricId; rows: DailyRow[]; range: number; older: (r: DailyRow) => boolean; band: [number, number] | null; onDay: (date: string) => (() => void) | null }) {
  const def = METRICS[id]
  const [pick, setPick] = useState<string | null>(null)
  const [why, setWhy] = useState(false)
  const whyId = useId()
  const unit = unitFor(range, rows.length)
  const list = useMemo(() => toBuckets(rows.map((r) => ({ date: r.date, v: def.get(r), old: older(r) })), unit, def.agg, range > 0), [rows, def, unit, range, older])
  const values = list.map((b) => b.v)
  const lastRows = useLastYearRows(range)
  const before = useMemo(() => (range > 0 ? yearBefore(def, lastRows, rows.at(-1)?.era, list, unit) : { v: null, other: false }), [def, lastRows, rows, list, unit, range])
  if (!values.some((v) => v != null)) return <Card><p className="text-sm text-label">In diesem Zeitraum gibt es keinen Wert.</p></Card>
  const at = list.findIndex((b) => b.from === pick)
  const sel = at >= 0 ? at : list.findLastIndex((b) => b.v != null)
  const b = list[sel]
  const prev = before.v
  // die Achse muss auch das Vorjahr fassen
  const s: Serie = { ...serieOf(def, prev ? [...values, ...prev] : values), values, prev }
  const both = prev ? values.flatMap((v, i) => (v != null && prev[i] != null ? [[v, prev[i]!]] : [])) : []
  const mean = (k: 0 | 1) => both.reduce((a, q) => a + q[k], 0) / (def.agg === 'sum' ? 1 : both.length)
  const u = def.unit ? ` ${def.unit}` : ''
  const open = unit === 'day' ? onDay(b.from) : null
  const what = unit === 'day' ? null : def.agg === 'sum' ? `Summe${b.open ? ' bisher' : ''}` : 'Schnitt je Tag'
  return (
    <Card>
      <div className="mb-3 flex min-h-12 items-start justify-between gap-3" aria-live="polite">
        <div className="min-w-0">
          <p className="text-[13px] leading-tight text-label">{b.full}</p>
          <p className="mt-0.5 flex flex-wrap items-baseline gap-x-1.5">
            <span className="num text-2xl leading-tight" style={{ color: b.v == null || b.old ? colors.label : s.colorOf ? s.colorOf(b.v) : def.color }}>{b.v == null ? 'kein Wert' : def.fmt(b.v)}</span>
            {b.v != null && def.unit && <span className="text-sm text-label">{def.unit}</span>}
            {b.v != null && what && <span className="text-[12px] text-label">{what}</span>}
          </p>
          {prev && <p className="mt-0.5 flex items-center gap-1.5 text-[12px] text-label"><span className="h-0.5 w-4" style={{ background: prevTone(s) }} aria-hidden />Vorjahr <span className="num">{prev[sel] == null ? 'kein Wert' : `${def.fmt(prev[sel]!)}${u}`}</span></p>}
        </div>
        {open && (
          <button type="button" onClick={() => (tick(), open())} className="flex min-h-11 shrink-0 items-center gap-0.5 rounded-lg border border-line pr-1.5 pl-3 text-[13px] font-semibold">
            Training <ChevronRight size={15} aria-hidden />
          </button>
        )}
      </div>
      <HistoryChart key={`${id}${range}`} slots={list} series={[s]} band={unit === 'day' && s.kind === 'line' ? band : null} sel={sel} onSel={(i) => setPick(list[i].from)} height={190} label={`${def.label} je ${PER[unit]}`} />
      {both.length > 1 && (
        <div className="mt-2 flex items-center gap-1 text-[13px] leading-snug">
          <p>{nb(`${def.agg === 'sum' ? 'Zusammen' : 'Im Schnitt'} ${def.fmt(mean(0))}${u}, im Vorjahr ${def.fmt(mean(1))}${u}.`)}</p>
          {before.other && <InfoButton of="Vorjahr" open={why} id={whyId} onClick={() => setWhy(!why)} className="-mr-3" />}
        </div>
      )}
      {before.other && why && both.length > 1 && <InfoPanel id={whyId} className="mt-2.5"><p>Im Vorjahr hat eine andere Uhr gemessen. Jede Uhr misst etwas anders, deshalb sagt der Verlauf mehr als der genaue Abstand.</p></InfoPanel>}
      <p className="mt-2 text-[12px] leading-snug text-label">
        {nb(unit === 'day' ? 'Tippe auf einen Tag, um ihn auszuwählen.' : `${isBar(id) ? 'Jede Säule' : 'Jede Zahl'} steht für ${unit === 'week' ? 'eine Woche' : unit === 'month' ? 'einen Monat' : unit === 'quarter' ? 'drei Monate' : 'ein Jahr'}, Antippen zeigt den Zeitraum.`)}
        {list.some((x) => x.old) && ' Grau: mit einer früheren Uhr gemessen. Jede Uhr misst etwas anders.'}
      </p>
    </Card>
  )
}

const WD = ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So']
const LONG = ['Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag', 'Sonntag']

/** Schnitt je Wochentag, der gewählte Tag hervorgehoben */
export function WeekdayCard({ id, weekday, sd, date }: { id: MetricId; weekday: (number | null)[]; sd: number; date: Date }) {
  const def = METRICS[id]
  const today = (date.getDay() + 6) % 7
  const [sel, setSel] = useState(today)
  const v = weekday.filter((x): x is number => x != null)
  if (v.length < 3) return null
  const spread = Math.max(...v) - Math.min(...v)
  const raw = serieOf(def, weekday)
  // liegen die Tage dicht beieinander, zeigt eine Stelle mehr den Unterschied
  const fine = id !== 'sleepH' && id !== 'steps' && spread < 5
  const s: Serie = { ...raw, color: def.color, colorOf: undefined, fmt: fine ? (x) => x.toFixed(1).replace('.', ',') : def.fmt }
  const hi = weekday.reduce<number>((a, x, i) => (x != null && (weekday[a] == null || x > weekday[a]!) ? i : a), 0)
  const lo = weekday.reduce<number>((a, x, i) => (x != null && (weekday[a] == null || x < weekday[a]!) ? i : a), 0)
  const f = (x: number) => `${s.fmt(x)}${def.unit ? ` ${def.unit}` : ''}`
  return (
    <Card title="Nach Wochentag">
      <HistoryChart slots={WD.map((a, i) => ({ a, b: '', full: LONG[i] }))} series={[s]} sel={sel} onSel={setSel} height={150} label={`${def.label} im Schnitt je Wochentag`} />
      <p className="mt-2 text-[13px] leading-snug text-label">{spread < sd * 0.25 ? 'Zwischen den Wochentagen gibt es kaum einen Unterschied.' : nb(`Am höchsten im Schnitt am ${LONG[hi]} mit ${f(weekday[hi]!)}, am niedrigsten am ${LONG[lo]} mit ${f(weekday[lo]!)}.`)}</p>
    </Card>
  )
}
