import { useMemo } from 'react'
import { TIP } from './chartTip'
import { Area, CartesianGrid, ComposedChart, Line, ReferenceDot, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { colors } from '../theme/tokens'
import { useWide } from '../lib/useWide'

export interface TrendPoint {
  label: string
  value: number | null
  band?: [number, number] | null
}

const r1 = (v: number) => String(Math.round(v * 10) / 10).replace('.', ',')

/** Linie mit optionalem Normalbereich (μ ± σ). Quermodus: Ø-Linie, 7-Tage-Schnitt, Hoch/Tief, feinere Achsen. */
export function TrendChart({ data, color, unit, height = 160, onPick }: { data: TrendPoint[]; color: string; unit: string; height?: number; onPick?: (i: number) => void }) {
  const wide = useWide()
  const d = useMemo(() => {
    const vals = data.map((x) => x.value).filter((v): v is number => v != null)
    if (!vals.length) return null
    const rows = data.map((x, i) => {
      const win = data.slice(Math.max(0, i - 6), i + 1).map((y) => y.value).filter((v): v is number => v != null)
      return { ...x, ma: win.length >= 3 ? win.reduce((a, b) => a + b, 0) / win.length : null }
    })
    const mean = vals.reduce((a, b) => a + b, 0) / vals.length
    const iMax = data.findIndex((x) => x.value === Math.max(...vals))
    const iMin = data.findIndex((x) => x.value === Math.min(...vals))
    const pos = (i: number) => (i < data.length * 0.15 ? ('right' as const) : i > data.length * 0.85 ? ('left' as const) : null)
    return { rows, mean, max: data[iMax], min: data[iMin], pMax: pos(iMax) ?? ('top' as const), pMin: pos(iMin) ?? ('bottom' as const) }
  }, [data])
  if (!d) return <p className="py-6 text-center text-sm text-label">Keine Werte im Zeitraum.</p>
  const fs = wide ? 11 : 10
  return (
    <div style={{ height: wide ? Math.round(height * 1.6) : height }} role="img" aria-label={`Verlauf in ${unit}`}>
      <ResponsiveContainer>
        <ComposedChart data={d.rows} onClick={onPick ? (e: { activeTooltipIndex?: number | string | null }) => e?.activeTooltipIndex != null && onPick(Number(e.activeTooltipIndex)) : undefined} margin={{ top: wide ? 18 : 6, right: wide ? 44 : 6, bottom: wide ? 8 : 0, left: wide ? -6 : -18 }}>
          <CartesianGrid stroke={colors.line} vertical={wide} strokeDasharray={wide ? '2 4' : undefined} />
          <XAxis dataKey="label" tick={{ fill: colors.label, fontSize: fs }} tickLine={false} axisLine={false} interval="preserveStartEnd" minTickGap={wide ? 6 : 18} />
          <YAxis tick={{ fill: colors.label, fontSize: fs }} tickLine={false} axisLine={false} domain={['auto', 'auto']} width={44} tickCount={wide ? 8 : 5} tickFormatter={(v: number) => r1(v)} />
          <Tooltip
            {...TIP}
            formatter={(v, n) =>
              n === 'band' && Array.isArray(v) ? [`${Math.round(Number(v[0]))}–${Math.round(Number(v[1]))} ${unit}`, 'Normal'] : [`${r1(Number(v))} ${unit}`, n === 'ma' ? '7-Tage-Schnitt' : 'Wert']
            }
          />
          <Area dataKey="band" stroke="none" fill={color} fillOpacity={0.12} connectNulls isAnimationActive={false} />
          {wide && <ReferenceLine y={d.mean} stroke={colors.label} strokeDasharray="4 4" label={{ value: `Ø ${r1(d.mean)}`, position: 'right', fill: colors.label, fontSize: 11 }} />}
          {wide && <Line dataKey="ma" stroke={color} strokeOpacity={0.45} strokeWidth={3} dot={false} connectNulls isAnimationActive={false} />}
          <Line dataKey="value" stroke={color} strokeWidth={2} dot={{ r: wide ? 2.5 : 2, fill: color }} connectNulls />
          {wide && d.max.value != null && <ReferenceDot x={d.max.label} y={d.max.value} r={4} fill={color} stroke="#fff" label={{ value: `Hoch ${r1(d.max.value)}`, position: d.pMax, fill: colors.text, fontSize: 11 }} />}
          {wide && d.min.value != null && d.min !== d.max && <ReferenceDot x={d.min.label} y={d.min.value} r={4} fill={color} stroke="#fff" label={{ value: `Tief ${r1(d.min.value)}`, position: d.pMin, fill: colors.text, fontSize: 11 }} />}
        </ComposedChart>
      </ResponsiveContainer>
    </div>
  )
}
