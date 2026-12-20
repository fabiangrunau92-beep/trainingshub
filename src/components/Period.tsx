import { useState, type ReactNode } from 'react'
import { Bar, BarChart, Cell, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { useDaily, useIntervals } from '../api/queries'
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
      {def.unit && <span className="ml-1 text-[11px] text-label">{def.unit}</span>}
      <span className="block text-[11px]" style={{ color: good == null ? colors.label : good ? colors.recGreen : colors.recRed }}>
        {delta == null ? '–' : `${delta >= 0 ? '+' : '−'}${def.fmt(Math.abs(delta))} vs. vorher`}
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
        <span className="rounded-full border border-line px-2 py-0.5 text-[11px] text-label">{def.src}</span>
        <Segmented label="Zeitraum" value={range} onChange={setRange} options={[{ v: 30, t: '30 T' }, { v: 90, t: '90 T' }, { v: 365, t: '1 J' }, { v: -1, t: 'Alles' }]} />
      </div>
      <TrendChart data={rows.map((r) => ({ label: short(r.date), value: def.get(r) }))} color={def.color} unit={def.unit} height={150} />
      {a ? (
        <>
          <dl className="grid grid-cols-3 gap-2 text-center">
            {[
              ['Ø', f(a.mean)],
              ['Min', f(a.min)],
              ['Max', f(a.max)],
              ['Streuung', f(a.sd)],
              ['Trend/Woche', `${a.slopeWeek >= 0 ? '+' : '−'}${def.fmt(Math.abs(a.slopeWeek))}`],
              ['Tage', String(a.n)],
            ].map(([k, v]) => (
              <div key={k} className="rounded-xl border border-line px-1 py-2">
                <dt className="text-[10px] text-label">{k}</dt>
                <dd className="num text-sm">{v}</dd>
              </div>
            ))}
          </dl>
          <Card title="Nach Wochentag">
            <div className="h-24">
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
            </div>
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
