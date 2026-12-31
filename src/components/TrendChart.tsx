import { useId, useMemo } from 'react'
import { TIP } from './chartTip'
import { Area, CartesianGrid, ComposedChart, Line, ReferenceDot, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { LINE, colors } from '../theme/tokens'
import { useWide } from '../lib/useWide'

export interface TrendPoint {
  label: string
  value: number | null
  band?: [number, number] | null
  /** mit einer früheren Uhr gemessen: grau */
  old?: boolean
}

const r1 = (v: number) => String(Math.round(v * 10) / 10).replace('.', ',')

/** längste Lücke (Tage ohne Wert), die die Linie noch überbrückt; längere bleiben offen */
export const MAX_BRIDGE = 3

/**
 * Zeitraum dort beginnen, wo Werte liegen (führende Tage ohne Wert weg), und kurze Lücken
 * für die Linie überbrücken. Lange Lücken werden nicht verbunden: dort gibt es keine Messung.
 */
export function prepSeries<T extends TrendPoint>(data: T[]): (T & { line: number | null })[] {
  const first = data.findIndex((x) => x.value != null)
  if (first < 0) return []
  const d = data.slice(first)
  const out = d.map((x) => ({ ...x, line: x.value }))
  let i = 0
  while (i < out.length) {
    if (out[i].value != null) {
      i++
      continue
    }
    let j = i
    while (j < out.length && out[j].value == null) j++
    const a = out[i - 1]?.value
    const b = out[j]?.value
    if (j < out.length && a != null && b != null && j - i <= MAX_BRIDGE) {
      for (let k = i; k < j; k++) out[k].line = a + ((b - a) * (k - i + 1)) / (j - i + 1)
    }
    i = j
  }
  return out
}

/** Linie mit optionalem Normalbereich (μ ± σ). Quermodus: Ø-Linie, 7-Tage-Schnitt, Hoch/Tief, feinere Achsen. */
export function TrendChart({ data, color, unit, height = 160, onPick }: { data: TrendPoint[]; color: string; unit: string; height?: number; onPick?: (i: number) => void }) {
  const wide = useWide()
  const id = useId()
  const d = useMemo(() => {
    const src = prepSeries(data)
    const vals = src.map((x) => x.value).filter((v): v is number => v != null)
    if (!vals.length) return null
    const rows = src.map((x, i) => {
      const win = data.slice(Math.max(0, i - 6), i + 1).map((y) => y.value).filter((v): v is number => v != null)
      const o = !!x.old
      return { ...x, now: o ? null : x.value, was: o ? x.value : null, lineNow: o ? null : x.line, lineWas: o ? x.line : null, ma: win.length >= 3 ? win.reduce((a, b) => a + b, 0) / win.length : null }
    })
    const mean = vals.reduce((a, b) => a + b, 0) / vals.length
    const iMax = src.findIndex((x) => x.value === Math.max(...vals))
    const iMin = src.findIndex((x) => x.value === Math.min(...vals))
    const pos = (i: number) => (i < src.length * 0.15 ? ('right' as const) : i > src.length * 0.85 ? ('left' as const) : null)
    return { rows, mean, max: src[iMax], min: src[iMin], pMax: pos(iMax) ?? ('top' as const), pMin: pos(iMin) ?? ('bottom' as const), skip: data.length - src.length }
  }, [data])
  if (!d) return <p className="py-6 text-center text-sm text-label">Keine Werte im Zeitraum.</p>
  const fs = wide ? 11 : 10
  return (
    <div style={{ height: wide ? Math.round(height * 1.6) : height }} role="img" aria-label={`Verlauf in ${unit}`}>
      <ResponsiveContainer>
        <ComposedChart data={d.rows} onClick={onPick ? (e: { activeTooltipIndex?: number | string | null }) => e?.activeTooltipIndex != null && onPick(Number(e.activeTooltipIndex) + d.skip) : undefined} margin={{ top: wide ? 18 : 6, right: wide ? 44 : 6, bottom: wide ? 8 : 0, left: wide ? -6 : -18 }}>
          <CartesianGrid stroke={colors.line} vertical={wide} strokeDasharray="2 4" />
          <defs>
            <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor={color} stopOpacity={0.28} />
              <stop offset="1" stopColor={color} stopOpacity={0} />
            </linearGradient>
          </defs>
          <XAxis dataKey="label" tick={{ fill: colors.label, fontSize: fs }} tickLine={false} axisLine={false} interval="preserveStartEnd" minTickGap={wide ? 6 : 18} />
          <YAxis tick={{ fill: colors.label, fontSize: fs }} tickLine={false} axisLine={false} domain={['auto', 'auto']} width={44} tickCount={wide ? 8 : 5} tickFormatter={(v: number) => r1(v)} />
          <Tooltip
            {...TIP}
            formatter={(v, n) =>
              v == null ? ['kein Wert', 'Messung'] : n === 'band' && Array.isArray(v) ? [`${Math.round(Number(v[0]))}–${Math.round(Number(v[1]))} ${unit}`, 'Normal'] : [`${r1(Number(v))} ${unit}`, n === 'ma' ? '7-Tage-Schnitt' : n === 'was' ? 'Wert, frühere Uhr' : 'Wert']
            }
          />
          <Area dataKey="band" stroke="none" fill={color} fillOpacity={0.12} connectNulls isAnimationActive={false} />
          {wide && <ReferenceLine y={d.mean} stroke={colors.label} strokeDasharray="4 4" label={{ value: `Ø ${r1(d.mean)}`, position: 'right', fill: colors.label, fontSize: 11 }} />}
          {wide && <Line dataKey="ma" stroke={color} strokeOpacity={0.45} strokeWidth={2.4} dot={false} connectNulls isAnimationActive={false} />}
          <Line type="linear" dataKey="lineWas" stroke={colors.label} strokeWidth={LINE} dot={false} tooltipType="none" isAnimationActive={false} />
          <Line dataKey="was" stroke="none" dot={{ r: wide ? 2.1 : 1.7, fill: colors.label, stroke: colors.label }} activeDot={{ r: 3.5 }} isAnimationActive={false} />
          <Area type="linear" dataKey="lineNow" stroke="none" fill={`url(#${id})`} baseValue="dataMin" tooltipType="none" activeDot={false} isAnimationActive={false} />
          <Line type="linear" dataKey="lineNow" stroke={color} strokeWidth={LINE} dot={false} tooltipType="none" isAnimationActive={false} />
          <Line dataKey="now" stroke="none" dot={{ r: wide ? 2.1 : 1.7, fill: color, stroke: color }} activeDot={{ r: 3.5 }} isAnimationActive={false} />
          {wide && d.max.value != null && <ReferenceDot x={d.max.label} y={d.max.value} r={4} fill={color} stroke={colors.card} label={{ value: `Hoch ${r1(d.max.value)}`, position: d.pMax, fill: colors.text, fontSize: 11 }} />}
          {wide && d.min.value != null && d.min !== d.max && <ReferenceDot x={d.min.label} y={d.min.value} r={4} fill={color} stroke={colors.card} label={{ value: `Tief ${r1(d.min.value)}`, position: d.pMin, fill: colors.text, fontSize: 11 }} />}
        </ComposedChart>
      </ResponsiveContainer>
    </div>
  )
}
