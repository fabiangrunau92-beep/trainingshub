import { ChartBox } from './ChartBox'
import { useMemo } from 'react'
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { useIntervals, usePowerCurves } from '../api/queries'
import type { PowerCurve as Curve } from '../api/intervals'
import { colors } from '../theme/tokens'
import { Card } from './Card'
import { TIP } from './chartTip'

/** Stützstellen der Kurve (s) */
const D = [1, 5, 10, 15, 30, 60, 120, 180, 300, 480, 600, 1200, 1800, 2700, 3600, 5400, 7200]
const BEST = [
  [5, '5 s'],
  [60, '1 min'],
  [300, '5 min'],
  [1200, '20 min'],
  [3600, '60 min'],
] as const
const dur = (s: number) => (s < 60 ? `${s}s` : s < 3600 ? `${Math.round(s / 60)}m` : `${s / 3600}h`)

/** Wert einer Kurve bei genau `sec` (oder nächstkleinerer Stützstelle) */
function at(c: Curve | undefined, sec: number): { w: number; act: string | null } | null {
  if (!c) return null
  let idx = -1
  for (let i = 0; i < c.secs.length; i++) if (c.secs[i] <= sec) idx = i
  if (idx < 0 || c.secs[idx] < sec * 0.9 || !c.watts[idx]) return null
  return { w: c.watts[idx], act: c.activityId[idx] ?? null }
}

/** Leistungskurve (Intervals): letzte 42 Tage, 1 Jahr, gesamt + Bestwerte mit Datum + CP/W' */
export function PowerCurveCard({ weight }: { weight: number | null }) {
  const { data: curves } = usePowerCurves()
  const { data } = useIntervals()
  const byId = useMemo(() => new Map((data?.activities ?? []).map((a) => [a.id, a])), [data])
  if (!curves?.length) return null
  const find = (id: string) => curves.find((c) => c.id === id || c.label?.toLowerCase().includes(id))
  const c42 = find('42d')
  const c1y = find('1y')
  const call = find('all') ?? curves.at(-1)
  const rows = D.map((sec) => ({ sec, d42: at(c42, sec)?.w ?? null, y: at(c1y, sec)?.w ?? null, all: at(call, sec)?.w ?? null })).filter((r) => r.all ?? r.y ?? r.d42)
  const model = call?.cp != null ? call : c1y
  return (
    <>
      <Card title="Leistungskurve">
        <ChartBox h={176} label="Leistungskurve: beste Leistung je Dauer">
          <ResponsiveContainer>
            <LineChart data={rows} margin={{ top: 4, right: 6, bottom: 0, left: -22 }}>
              <CartesianGrid stroke={colors.line} vertical={false} />
              <XAxis dataKey="sec" type="number" scale="log" domain={['dataMin', 'dataMax']} ticks={[5, 60, 300, 1200, 3600]} tickFormatter={dur} tick={{ fill: colors.label, fontSize: 9 }} tickLine={false} axisLine={false} allowDataOverflow />
              <YAxis tick={{ fill: colors.label, fontSize: 9 }} tickLine={false} axisLine={false} />
              <Tooltip {...TIP} labelFormatter={(v) => dur(Number(v))} formatter={(v, k) => [`${v} W`, k === 'd42' ? '42 Tage' : k === 'y' ? '1 Jahr' : 'Gesamt']} />
              <Line dataKey="all" stroke={colors.label} strokeWidth={1.5} dot={false} connectNulls />
              <Line dataKey="y" stroke={colors.strain2} strokeWidth={1.5} dot={false} connectNulls />
              <Line dataKey="d42" stroke={colors.strain} strokeWidth={2.5} dot={false} connectNulls />
            </LineChart>
          </ResponsiveContainer>
        </ChartBox>
        <p className="mt-1 flex gap-3 text-[11px] text-label">
          <span style={{ color: colors.strain }}>━ 42 Tage</span>
          <span style={{ color: colors.strain2 }}>━ 1 Jahr</span>
          <span>━ Gesamt</span>
          {model?.cp != null && (
            <span className="ml-auto">
              CP {Math.round(model.cp)} W{model.wPrime != null ? ` · W′ ${(model.wPrime / 1000).toFixed(1).replace('.', ',')} kJ` : ''}
            </span>
          )}
        </p>
      </Card>
      <Card title="Bestwerte">
        <ul className="space-y-1.5 text-sm">
          {BEST.map(([sec, l]) => {
            const b = at(call, sec)
            const now = at(c42, sec)
            const a = b?.act ? byId.get(b.act) : undefined
            return (
              <li key={sec} className="grid grid-cols-[3.2rem_1fr_auto] items-baseline gap-2">
                <span className="text-label">{l}</span>
                <span className="num">
                  {b ? `${Math.round(b.w)} W` : '–'}
                  {b && weight ? <span className="ml-1 text-[11px] text-label">{(b.w / weight).toFixed(1).replace('.', ',')} W/kg</span> : null}
                </span>
                <span className="text-right text-[11px] text-label">
                  {a ? `${a.date.slice(8, 10)}.${a.date.slice(5, 7)}.${a.date.slice(2, 4)}` : ''}
                  {b && now ? ` · jetzt ${Math.round((now.w / b.w) * 100)} %` : ''}
                </span>
              </li>
            )
          })}
        </ul>
        <p className="mt-2 text-[11px] text-label">Intervals</p>
      </Card>
    </>
  )
}
