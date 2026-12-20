import { ChartBox } from './ChartBox'
import { useMemo, useState, type ReactNode } from 'react'
import { Bar, BarChart, Cell, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { useDaily, useIntervals, type DailyRow } from '../api/queries'
import { drivers, percentileOfLast, periodCompare } from '../utils/drivers'
import { analyse, METRICS, periodStat, type MetricId } from '../lib/metricDefs'
import { useUi, type Period } from '../store/uiStore'
import { colors } from '../theme/tokens'
import { Card } from './Card'
import { BAR_TIP } from './chartTip'
import { Segmented } from './Segmented'
import { Sheet } from './Sheet'
import { TrendChart } from './TrendChart'

const LEN: Record<Exclude<Period, 'day'>, number> = { week: 7, month: 30 }
const short = (iso: string) => `${iso.slice(8, 10)}.${iso.slice(5, 7)}.`
const WD = ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So']

/** Umschalter Tag / Woche / Monat (gilt für alle Reiter) */
export function PeriodSwitch() {
  const period = useUi((s) => s.period)
  const setPeriod = useUi((s) => s.setPeriod)
  return (
    <div className="flex justify-center">
      <Segmented label="Zeitraum" value={period} onChange={setPeriod} options={[{ v: 'day', t: 'Tag' }, { v: 'week', t: 'Woche' }, { v: 'month', t: 'Monat' }]} />
    </div>
  )
}

/** Mini-Säulen ohne Achsen */
function Bars({ values, color, rel }: { values: (number | null)[]; color: string; rel: boolean }) {
  const nums = values.filter((v): v is number => v != null)
  const lo = rel && nums.length ? Math.min(...nums) * 0.85 : 0
  const max = Math.max(1e-9, ...nums.map((v) => Math.abs(v - lo)))
  return (
    <div className="mt-2 flex h-7 items-end gap-[2px]" aria-hidden>
      {values.map((v, i) => (
        <div key={i} className="flex-1 rounded-sm" style={{ height: `${v == null ? 6 : Math.max(8, (Math.abs(v - lo) / max) * 100)}%`, background: v == null ? colors.line : color, opacity: v == null ? 1 : 0.85 }} />
      ))}
    </div>
  )
}

/** Kachel einer Metrik für Woche/Monat mit Vergleich zur Vorperiode */
function StatTile({ id, len }: { id: MetricId; len: number }) {
  const date = useUi((s) => s.date)
  const open = useUi((s) => s.openAnalysis)
  const rows = useDaily(date, len * 2)
  const def = METRICS[id]
  const st = periodStat(def, rows, len)
  const delta = st.value != null && st.prev != null ? st.value - st.prev : null
  const good = delta == null || def.better == null || Math.abs(delta) < 1e-9 ? null : (delta > 0) === (def.better === 'up')
  return (
    <button type="button" onClick={() => open(id)} className="card p-3 text-left active:scale-[0.98] transition-transform">
      <span className="label block truncate">{def.label}{def.agg === 'sum' ? ' Σ' : ' Ø'}</span>
      <span className="num text-xl">{st.value != null ? def.fmt(st.value) : '–'}</span>
      {def.unit && <span className="ml-1 text-xs text-label">{def.unit}</span>}
      <span className="block text-xs" style={{ color: good == null ? colors.label : good ? colors.recGreen : colors.recRed }}>
        {delta == null ? '–' : `${delta >= 0 ? '+' : '−'}${def.fmt(Math.abs(delta))} gegenüber vorher`}
      </span>
      <Bars values={rows.slice(-len).map(def.get)} color={def.color} rel={def.agg === 'avg' && def.id !== 'strain'} />
    </button>
  )
}

/** Tag → Kinder; Woche/Monat → Kacheln der Metriken */
export function PeriodView({ metrics, day, extra }: { metrics: MetricId[]; day: ReactNode; extra?: (len: number) => ReactNode }) {
  const period = useUi((s) => s.period)
  return (
    <div className="space-y-3">
      <PeriodSwitch />
      {period === 'day' ? (
        day
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3">
            {metrics.map((id) => (
              <StatTile key={id} id={id} len={LEN[period]} />
            ))}
          </div>
          {extra?.(LEN[period])}
        </>
      )}
    </div>
  )
}

/** Tiefenanalyse einer Metrik */
export function AnalysisSheet() {
  const id = useUi((s) => s.analysis)
  const open = useUi((s) => s.openAnalysis)
  return (
    <Sheet open={!!id} onClose={() => open(null)} title={id ? METRICS[id].label : ''}>
      {id && <AnalysisBody id={id} />}
    </Sheet>
  )
}

const PINK = '#E86FA8'

/** Min–Max-Spanne mit Ø und letztem Wert, dazu Streuung, Trend, Anzahl */
function RangeBar({ a, f, color }: { a: NonNullable<ReturnType<typeof analyse>>; f: (v: number) => string; color: string }) {
  const span = a.max - a.min || 1
  const pos = (v: number) => `${((v - a.min) / span) * 100}%`
  return (
    <Card>
      <div className="flex items-baseline justify-between">
        <span className="label">Spanne</span>
        <span className="num text-sm">Ø {f(a.mean)}</span>
      </div>
      <div className="relative mt-3 mb-1 h-2 rounded bg-line">
        <div className="absolute inset-y-0 rounded" style={{ left: pos(Math.max(a.min, a.mean - a.sd)), right: `calc(100% - ${pos(Math.min(a.max, a.mean + a.sd))})`, background: color, opacity: 0.45 }} />
        <div className="absolute -top-1 h-4 w-0.5 bg-text" style={{ left: pos(a.mean) }} />
      </div>
      <div className="flex justify-between text-[11px] text-label">
        <span className="num">{f(a.min)}</span>
        <span>Normalbereich ± 1 SD</span>
        <span className="num">{f(a.max)}</span>
      </div>
      <div className="mt-2 grid grid-cols-3 gap-2 border-t border-line pt-2 text-center">
        <div>
          <p className="num text-sm">±{f(a.sd)}</p>
          <p className="text-[11px] text-label">Streuung</p>
        </div>
        <div>
          <p className="num text-sm">
            {a.slopeWeek >= 0 ? '+' : '−'}
            {f(Math.abs(a.slopeWeek))}
          </p>
          <p className="text-[11px] text-label">Trend / Woche</p>
        </div>
        <div>
          <p className="num text-sm">{a.n}</p>
          <p className="text-[11px] text-label">Tage mit Wert</p>
        </div>
      </div>
    </Card>
  )
}

/** Zeiträume gegeneinander + Lage des letzten Werts */
function Compare({ id, rows }: { id: MetricId; rows: DailyRow[] }) {
  const def = METRICS[id]
  const items = [
    { t: '7 Tage im Vergleich zur Woche davor', len: 7 },
    { t: '30 Tage im Vergleich zum Monat davor', len: 30 },
    { t: '90 Tage im Vergleich zu davor', len: 90 },
  ].filter((x) => rows.length >= x.len * 2)
  const pct = percentileOfLast(rows, def.get)
  const res = items.map((x) => ({ ...x, ...periodCompare(rows, def.get, x.len) })).filter((x) => x.now != null && x.prev != null)
  if (!res.length && pct == null) return null
  const good = (d: number) => (def.better === 'down' ? d < 0 : d > 0)
  return (
    <Card title="Vergleich">
      <ul className="space-y-2">
        {res.map((x) => {
          const d = x.now! - x.prev!
          const rel = x.prev ? d / Math.abs(x.prev) : 0
          const c = Math.abs(rel) < 0.01 ? colors.label : good(d) ? colors.recGreen : PINK
          return (
            <li key={x.t} className="grid grid-cols-[1fr_auto_56px] items-center gap-2 text-xs">
              <span className="text-label">{x.t}</span>
              <span className="num whitespace-nowrap">
                {def.fmt(x.prev!)} → {def.fmt(x.now!)}
              </span>
              <span className="num rounded px-1.5 py-0.5 text-center text-xs whitespace-nowrap" style={{ background: c + '22', color: c }}>
                {d >= 0 ? '+' : '−'}
                {Math.abs(rel * 100).toFixed(0)} %
              </span>
            </li>
          )
        })}
      </ul>
      {pct != null && (
        <div className="mt-3 border-t border-line pt-2">
          <div className="flex justify-between text-xs">
            <span className="text-label">Letzter Wert im Zeitraum</span>
            <span className="num">{def.better === 'down' ? 100 - pct : pct}. Perzentil</span>
          </div>
          <div className="relative mt-1.5 h-1.5 rounded bg-gradient-to-r from-[#E86FA8] via-[#E3B05F] to-[#4CC38A]">
            <div className="absolute -top-1 h-3.5 w-1 rounded bg-text" style={{ left: `calc(${def.better === 'down' ? 100 - pct : pct}% - 2px)` }} />
          </div>
        </div>
      )}
    </Card>
  )
}

const SKIP: Partial<Record<MetricId, string[]>> = { load: ['load', 'load2', 'tsb'], strain: ['load', 'load2', 'tsb'], ctl: ['load', 'load2', 'tsb'], tsb: ['tsb', 'load', 'load2'], sleepH: ['sleep'], steps: ['steps'] }

/** Einflussfaktoren: wie stark hängt die Metrik an Training, Schlaf, Form, Schritten */
function Drivers({ id, rows }: { id: MetricId; rows: DailyRow[] }) {
  const def = METRICS[id]
  const list = useMemo(() => drivers(rows, def.get, SKIP[id]), [rows, def, id])
  const shown = list.filter((d) => Math.abs(d.r) >= 0.1).slice(0, 4)
  if (!shown.length) return null
  const max = Math.max(...shown.map((d) => Math.abs(d.diff)), 1e-9)
  const good = (d: number) => (def.better === 'down' ? d < 0 : d > 0)
  return (
    <Card title={`Was beeinflusst ${def.label}?`}>
      <ul className="space-y-2.5">
        {shown.map((d) => {
          const c = good(d.diff) ? colors.recGreen : PINK
          const w = (Math.abs(d.diff) / max) * 50
          return (
            <li key={d.key}>
              <div className="flex justify-between text-xs">
                <span>{d.label}</span>
                <span className="num whitespace-nowrap" style={{ color: c }}>
                  {d.diff >= 0 ? '+' : '−'}
                  {def.fmt(Math.abs(d.diff))}
                  {def.unit ? ` ${def.unit}` : ''}
                </span>
              </div>
              <div className="relative mt-1 h-1.5 rounded bg-line">
                <div className="absolute top-0 left-1/2 h-full w-px bg-label/60" />
                <div className="absolute inset-y-0 rounded" style={{ background: c, width: `${w}%`, left: d.diff >= 0 ? '50%' : `${50 - w}%` }} />
              </div>
              <p className="mt-0.5 text-[11px] text-label">
                {d.hiLabel} gegenüber ruhigen Tagen · Zusammenhang {Math.abs(d.r) >= 0.5 ? 'stark' : Math.abs(d.r) >= 0.3 ? 'mittel' : 'schwach'} (r = {d.r.toFixed(2).replace('.', ',')}, n = {d.n})
              </p>
            </li>
          )
        })}
      </ul>
      <p className="mt-2 text-[11px] text-label">Oberes gegen unteres Drittel · Zusammenhang, keine Ursache</p>
    </Card>
  )
}

function AnalysisBody({ id }: { id: MetricId }) {
  const date = useUi((s) => s.date)
  const [range, setRange] = useState(90)
  const { data } = useIntervals()
  const first = data?.wellness[0]?.date
  const allDays = first ? Math.max(30, Math.ceil((date.getTime() - Date.parse(first)) / 86400000) + 1) : 365
  const rows = useDaily(date, range < 0 ? allDays : range)
  const def = METRICS[id]
  const a = analyse(def, rows)
  const f = (v: number) => `${def.fmt(v)}${def.unit ? ' ' + def.unit : ''}`
  const wd = a?.weekday.map((v, i) => ({ d: WD[i], v })) ?? []
  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <span className="rounded border border-line px-2 py-0.5 text-xs text-label">{def.src}</span>
        <Segmented label="Zeitraum" value={range} onChange={setRange} options={[{ v: 30, t: '30 T' }, { v: 90, t: '90 T' }, { v: 365, t: '1 J' }, { v: -1, t: 'Alles' }]} />
      </div>
      <TrendChart data={rows.map((r) => ({ label: short(r.date), value: def.get(r) }))} color={def.color} unit={def.unit} height={150} />
      {a ? (
        <>
          <RangeBar a={a} f={f} color={def.color} />
          <Compare id={id} rows={rows} />
          <Drivers id={id} rows={rows} />
          <Card title="Nach Wochentag">
            <ChartBox h={96} label="Nach Wochentag">
              <ResponsiveContainer>
                <BarChart data={wd} margin={{ top: 4, right: 0, bottom: 0, left: -28 }}>
                  <XAxis dataKey="d" tick={{ fill: colors.label, fontSize: 10 }} tickLine={false} axisLine={false} />
                  <YAxis tick={{ fill: colors.label, fontSize: 9 }} tickLine={false} axisLine={false} domain={['auto', 'auto']} />
                  <Tooltip {...BAR_TIP} formatter={(v) => [f(Number(v)), 'Ø']} />
                  <Bar dataKey="v" radius={[3, 3, 0, 0]}>
                    {wd.map((x) => (
                      <Cell key={x.d} fill={def.color} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </ChartBox>
          </Card>
          {a.best && a.worst && (
            <p className="text-xs text-label">
              Bester Tag {short(a.best.date)} ({f(a.best.v)}) · schwächster {short(a.worst.date)} ({f(a.worst.v)})
            </p>
          )}
        </>
      ) : (
        <p className="text-sm text-label">Zu wenig Werte.</p>
      )}
    </div>
  )
}
