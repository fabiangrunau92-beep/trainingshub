import { useMemo, useState } from 'react'
import { Area, ComposedChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { useWide } from '../lib/useWide'
import { MITER, colors } from '../theme/tokens'
import type { ChartRow, StreamInfo } from '../utils/streamAnalysis'
import { paceOf } from '../utils/workoutInsights'
import { TIP } from './chartTip'

type K = 'w' | 'v' | 'hr' | 'cad' | 'alt'
const clock = (min: number) => (min >= 60 ? `${Math.floor(min / 60)}:${String(Math.floor(min % 60)).padStart(2, '0')} h` : `${Math.floor(min)} min`)

/** Kurven einer Einheit untereinander mit gemeinsamer Zeitachse; Antippen zeigt in allen Kurven denselben Moment */
export function WorkoutCurves({ s, foot, noHr }: { s: StreamInfo; foot: boolean; noHr: boolean }) {
  const wide = useWide()
  const [id] = useState(() => `wk${Math.random().toString(36).slice(2)}`)
  const rows = useMemo(() => s.chart.map((r) => ({ ...r, cad: foot && r.cad != null && r.cad < 120 ? r.cad * 2 : r.cad, v: r.v != null && r.v > (foot ? 0.5 : 0) ? r.v : null })), [s, foot])
  const defs: { k: K; t: string; c: string; f: (v: number) => string }[] = [
    { k: 'w', t: 'Leistung', c: colors.strain, f: (v) => `${Math.round(v)} W` },
    { k: 'v', t: foot ? 'Tempo' : 'Geschwindigkeit', c: colors.strain2, f: (v) => (foot ? `${paceOf(v)} /km` : `${(v * 3.6).toFixed(1).replace('.', ',')} km/h`) },
    { k: 'hr', t: 'Puls', c: colors.recRed, f: (v) => `${Math.round(v)} bpm` },
    { k: 'cad', t: foot ? 'Schrittfrequenz' : 'Trittfrequenz', c: colors.recYellow, f: (v) => `${Math.round(v)} /min` },
    { k: 'alt', t: 'Höhe', c: colors.sleep, f: (v) => `${Math.round(v)} m` },
  ]
  const show = defs.filter((d) => !(d.k === 'hr' && noHr) && rows.filter((r) => r[d.k] != null).length > 10)
  if (!show.length) return null
  const last = show.at(-1)!.k
  return (
    <div className="space-y-2">
      {show.map((d) => {
        const v = rows.map((r) => r[d.k]).filter((x): x is number => x != null)
        const m = v.reduce((a, b) => a + b, 0) / v.length
        // Tempo- und Pulsspitzen durch Messfehler sollen die Skala nicht bestimmen
        const q = [...v].sort((a, b) => a - b)
        const lo = q[Math.floor(q.length * 0.02)]
        const hi = q[Math.min(q.length - 1, Math.ceil(q.length * 0.995))]
        const pad = Math.max((hi - lo) * 0.12, d.k === 'alt' ? 5 : d.k === 'v' ? 0.1 : 3)
        return (
          <figure key={d.k}>
            <figcaption className="flex items-baseline justify-between text-xs">
              <span className="flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-full" style={{ background: d.c }} aria-hidden />
                {d.t}
              </span>
              <span className="text-label">{d.k === 'alt' ? <span className="num text-text">{d.f(Math.min(...v))} bis {d.f(Math.max(...v))}</span> : <>Schnitt <span className="num text-text">{d.f(m)}</span></>}</span>
            </figcaption>
            <div style={{ height: (wide ? 110 : 72) + (d.k === last ? 18 : 0) }} role="img" aria-label={`${d.t} über die Zeit, Schnitt ${d.f(m)}`}>
              <ResponsiveContainer>
                <ComposedChart data={rows as ChartRow[]} syncId={id} margin={{ top: 4, right: 2, bottom: 0, left: 2 }}>
                  <defs>
                    <linearGradient id={`${id}${d.k}`} x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0" stopColor={d.c} stopOpacity={0.34} />
                      <stop offset="1" stopColor={d.c} stopOpacity={0.02} />
                    </linearGradient>
                  </defs>
                  <XAxis dataKey="min" type="number" domain={['dataMin', 'dataMax']} hide={d.k !== last} height={18} tickCount={5} tickFormatter={(x: number) => `${Math.round(x)} min`} tick={{ fill: colors.label, fontSize: 11 }} tickLine={false} axisLine={false} />
                  <YAxis hide domain={[lo - pad, hi + pad]} allowDataOverflow />
                  <Tooltip {...TIP} labelFormatter={(x) => clock(Number(x))} formatter={(x) => [d.f(Number(x)), '']} separator="" />
                  <ReferenceLine y={m} stroke={colors.label} strokeDasharray="3 4" strokeOpacity={0.5} />
                  <Area dataKey={d.k} stroke={d.c} strokeWidth={1.4} strokeLinejoin="miter" strokeMiterlimit={MITER} fill={`url(#${id}${d.k})`} isAnimationActive={false} connectNulls={false} baseValue={lo - pad} activeDot={false} />
                </ComposedChart>
              </ResponsiveContainer>
            </div>
          </figure>
        )
      })}
      <p className="text-xs text-label">Kurve antippen zeigt alle Werte zum selben Zeitpunkt.{!noHr && s.hrBadSec != null && s.hrBadSec >= 60 ? ' Lücken im Puls sind Aussetzer des Signals.' : ''}</p>
    </div>
  )
}
