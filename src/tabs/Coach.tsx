import { useState } from 'react'
import { CartesianGrid, ComposedChart, Bar, Line, ResponsiveContainer, Tooltip, XAxis, YAxis, Legend } from 'recharts'
import { useIntervals, useSeries } from '../api/queries'
import { Card } from '../components/Card'
import { Segmented } from '../components/Segmented'
import { Settings } from '../components/Settings'
import { useJournal } from '../store/journalStore'
import { useUi } from '../store/uiStore'
import { colors } from '../theme/tokens'
import { habitImpact, MIN_HABIT_N } from '../utils/trends'

const short = (iso: string) => `${iso.slice(8, 10)}.${iso.slice(5, 7)}.`
const tip = { contentStyle: { background: colors.card, border: `1px solid ${colors.line}`, borderRadius: 12, fontSize: 12 }, labelStyle: { color: colors.label } }
const axis = { tick: { fill: colors.label, fontSize: 10 }, tickLine: false, axisLine: false } as const

export function Coach() {
  const date = useUi((s) => s.date)
  const [range, setRange] = useState(30)
  const series = useSeries(date, range)
  const { data } = useIntervals()
  const entries = useJournal((s) => s.entries)
  const impact = habitImpact(useSeries(date, 90), entries)

  const sr = series.map((d) => ({ label: short(d.date), strain: d.strain, recovery: d.recovery }))
  const from = series[0]?.date ?? ''
  const fit = (data?.wellness ?? [])
    .filter((w) => w.date >= from && w.date <= (series.at(-1)?.date ?? ''))
    .map((w) => ({ label: short(w.date), ctl: w.ctl, atl: w.atl, tsb: w.ctl != null && w.atl != null ? Math.round((w.ctl - w.atl) * 10) / 10 : null }))
  const last = fit.at(-1)

  return (
    <div className="space-y-3">
      <div className="flex justify-end">
        <Segmented label="Zeitraum" value={range} onChange={setRange} options={[{ v: 7, t: '7 T' }, { v: 30, t: '30 T' }, { v: 90, t: '90 T' }]} />
      </div>

      <Card title="Belastung vs. Erholung">
        <div style={{ height: 190 }} role="img" aria-label="Strain als Balken, Erholung als Linie">
          <ResponsiveContainer>
            <ComposedChart data={sr} margin={{ top: 6, right: 0, bottom: 0, left: -24 }}>
              <CartesianGrid stroke={colors.line} vertical={false} />
              <XAxis dataKey="label" {...axis} interval="preserveStartEnd" minTickGap={18} />
              <YAxis yAxisId="s" {...axis} domain={[0, 21]} ticks={[0, 7, 14, 21]} />
              <YAxis yAxisId="r" orientation="right" {...axis} domain={[0, 100]} ticks={[0, 33, 67, 100]} width={30} />
              <Tooltip {...tip} />
              <Legend wrapperStyle={{ fontSize: 11, color: colors.label }} />
              <Bar yAxisId="s" dataKey="strain" name="Strain" fill={colors.strain} radius={[3, 3, 0, 0]} />
              <Line yAxisId="r" dataKey="recovery" name="Erholung %" stroke={colors.recGreen} strokeWidth={2} dot={false} connectNulls />
            </ComposedChart>
          </ResponsiveContainer>
        </div>
      </Card>

      <Card title="Fitness · Ermüdung · Form">
        {last && (
          <div className="mb-2 grid grid-cols-3 text-center">
            {[['CTL', last.ctl, colors.strain], ['ATL', last.atl, colors.recRed], ['TSB', last.tsb, colors.recYellow]].map(([k, v, c]) => (
              <p key={k as string}>
                <span className="label block">{k as string}</span>
                <span className="num text-xl" style={{ color: c as string }}>{v != null ? Math.round(v as number) : '–'}</span>
              </p>
            ))}
          </div>
        )}
        <div style={{ height: 170 }} role="img" aria-label="CTL, ATL und TSB aus Intervals.icu">
          <ResponsiveContainer>
            <ComposedChart data={fit} margin={{ top: 6, right: 6, bottom: 0, left: -24 }}>
              <CartesianGrid stroke={colors.line} vertical={false} />
              <XAxis dataKey="label" {...axis} interval="preserveStartEnd" minTickGap={18} />
              <YAxis {...axis} />
              <Tooltip {...tip} />
              <Line dataKey="ctl" name="CTL" stroke={colors.strain} strokeWidth={2} dot={false} connectNulls />
              <Line dataKey="atl" name="ATL" stroke={colors.recRed} strokeWidth={1.5} dot={false} connectNulls />
              <Bar dataKey="tsb" name="TSB" fill={colors.recYellow} fillOpacity={0.6} />
            </ComposedChart>
          </ResponsiveContainer>
        </div>
        <p className="mt-1 text-[11px] text-label">Werte direkt aus Intervals.icu. TSB = CTL − ATL.</p>
      </Card>

      <Card title="Journal-Analyse (90 T.)">
        <ul className="space-y-2 text-sm">
          {impact.map((h) => (
            <li key={h.key} className="flex items-center justify-between gap-2">
              <span>{h.label}</span>
              {h.delta == null ? (
                <span className="text-xs text-label">ab {MIN_HABIT_N}× mit und ohne ({h.withN}/{h.withoutN})</span>
              ) : (
                <span className="num" style={{ color: h.delta >= 0 ? colors.recGreen : colors.recRed }}>
                  {h.delta >= 0 ? '+' : '−'}{Math.abs(h.delta)} % Erholung
                </span>
              )}
            </li>
          ))}
        </ul>
        <p className="mt-2 text-[11px] text-label">Ø Erholung am Morgen danach, mit vs. ohne. Zusammenhang, keine Ursache.</p>
      </Card>

      <Settings />
    </div>
  )
}
