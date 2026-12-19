import { Area, CartesianGrid, ComposedChart, Line, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { colors } from '../theme/tokens'

export interface TrendPoint {
  label: string
  value: number | null
  band?: [number, number] | null
}

/** Linie mit optionalem Normalbereich (μ ± σ) */
export function TrendChart({ data, color, unit, height = 160 }: { data: TrendPoint[]; color: string; unit: string; height?: number }) {
  const has = data.some((d) => d.value != null)
  if (!has) return <p className="py-6 text-center text-sm text-label">Keine Werte im Zeitraum.</p>
  return (
    <div style={{ height }} role="img" aria-label={`Verlauf in ${unit}`}>
      <ResponsiveContainer>
        <ComposedChart data={data} margin={{ top: 6, right: 6, bottom: 0, left: -18 }}>
          <CartesianGrid stroke={colors.line} vertical={false} />
          <XAxis dataKey="label" tick={{ fill: colors.label, fontSize: 10 }} tickLine={false} axisLine={false} interval="preserveStartEnd" minTickGap={18} />
          <YAxis tick={{ fill: colors.label, fontSize: 10 }} tickLine={false} axisLine={false} domain={['auto', 'auto']} width={44} />
          <Tooltip
            contentStyle={{ background: colors.card, border: `1px solid ${colors.line}`, borderRadius: 12, fontSize: 12 }}
            labelStyle={{ color: colors.label }}
            formatter={(v, n) => (n === 'band' && Array.isArray(v) ? [`${Math.round(Number(v[0]))}–${Math.round(Number(v[1]))} ${unit}`, 'Normal'] : [`${Math.round(Number(v) * 10) / 10} ${unit}`, 'Wert'])}
          />
          <Area dataKey="band" stroke="none" fill={color} fillOpacity={0.12} connectNulls isAnimationActive={false} />
          <Line dataKey="value" stroke={color} strokeWidth={2} dot={{ r: 2, fill: color }} connectNulls />
        </ComposedChart>
      </ResponsiveContainer>
    </div>
  )
}
