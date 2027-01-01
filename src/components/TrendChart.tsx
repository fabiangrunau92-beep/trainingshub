import { useId, useMemo, useState } from 'react'
import { TIP } from './chartTip'
import { Area, CartesianGrid, ComposedChart, Line, ReferenceDot, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { LINE, colors } from '../theme/tokens'
import { useWide } from '../lib/useWide'
import { calmAxis } from '../utils/dayChart'

export interface TrendPoint {
  label: string
  /** ausgeschrieben für die Zeile über dem Diagramm */
  full?: string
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
export function prepSeries<T extends TrendPoint>(data: T[], bridge = MAX_BRIDGE): (T & { line: number | null })[] {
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
    if (j < out.length && a != null && b != null && j - i <= bridge) {
      for (let k = i; k < j; k++) out[k].line = a + ((b - a) * (k - i + 1)) / (j - i + 1)
    }
    i = j
  }
  return out
}

/** Linie mit optionalem Normalbereich (μ ± σ). Quermodus: Ø-Linie, 7-Tage-Schnitt, Hoch/Tief, feinere Achsen. Der angetippte Tag steht über dem Diagramm, damit nichts die Kurve verdeckt. */
export function TrendChart({ data, color, unit, span, top, height = 160, bridge, onPick }: { data: TrendPoint[]; color: string; unit: string; /** kleinste gezeigte Spanne */ span: number; /** höchster möglicher Wert */ top?: number; height?: number; /** längste überbrückte Lücke in Punkten, bei Wochenwerten 0 */ bridge?: number; onPick?: (i: number) => void }) {
  const wide = useWide()
  const id = useId()
  const [at, setAt] = useState<number | null>(null)
  const d = useMemo(() => {
    const src = prepSeries(data, bridge)
    const vals = src.map((x) => x.value).filter((v): v is number => v != null)
    if (!vals.length) return null
    const rows = src.map((x, i) => {
      const win = src.slice(Math.max(0, i - 6), i + 1).map((y) => y.value).filter((v): v is number => v != null)
      const o = !!x.old
      return { ...x, now: o ? null : x.value, was: o ? x.value : null, lineNow: o ? null : x.line, lineWas: o ? x.line : null, ma: win.length >= 3 ? win.reduce((a, b) => a + b, 0) / win.length : null }
    })
    const mean = vals.reduce((a, b) => a + b, 0) / vals.length
    const iMax = src.findIndex((x) => x.value === Math.max(...vals))
    const iMin = src.findIndex((x) => x.value === Math.min(...vals))
    const pos = (i: number) => (i < src.length * 0.15 ? ('right' as const) : i > src.length * 0.85 ? ('left' as const) : null)
    return { rows, axis: calmAxis([...vals, ...src.flatMap((x) => x.band ?? [])], span, top), mean, max: src[iMax], min: src[iMin], pMax: pos(iMax) ?? ('top' as const), pMin: pos(iMin) ?? ('bottom' as const), skip: data.length - src.length }
  }, [data, span, top, bridge])
  if (!d) return <p className="py-6 text-center text-sm text-label">Keine Werte im Zeitraum.</p>
  // ab gut einem Monat an Punkten würden sie zur Perlenkette
  const dots = d.rows.length <= 32
  const last = d.rows.findLastIndex((x) => x.value != null)
  const cur = d.rows[at ?? last] ?? d.rows[last]
  const follow = (e: { activeTooltipIndex?: number | string | null }) => setAt(e?.activeTooltipIndex == null ? null : Number(e.activeTooltipIndex))
  return (
    <div>
      <p className="mb-2 flex flex-wrap items-baseline gap-x-2 text-[12px] leading-snug text-label" aria-live="polite">
        <span>{cur.full ?? cur.label}</span>
        <span className="num text-[13px] font-semibold" style={{ color: cur.value == null || cur.old ? colors.label : color }}>{cur.value == null ? 'kein Wert' : `${r1(cur.value)} ${unit}`}</span>
        {cur.band && <span>Normal {Math.round(cur.band[0])}–{Math.round(cur.band[1])}</span>}
        {cur.old && <span>frühere Uhr</span>}
      </p>
    <div style={{ height: wide ? Math.round(height * 1.6) : height }} role="img" aria-label={`Verlauf in ${unit}`}>
      <ResponsiveContainer>
        <ComposedChart data={d.rows} onMouseMove={follow} onTouchStart={follow} onTouchMove={follow} onMouseLeave={() => setAt(null)} onClick={onPick ? (e: { activeTooltipIndex?: number | string | null }) => e?.activeTooltipIndex != null && onPick(Number(e.activeTooltipIndex) + d.skip) : undefined} margin={{ top: wide ? 18 : 8, right: wide ? 44 : 6, bottom: wide ? 8 : 0, left: wide ? -6 : -18 }}>
          <CartesianGrid stroke={colors.line} vertical={wide} strokeDasharray="2 4" />
          <defs>
            <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor={color} stopOpacity={0.28} />
              <stop offset="1" stopColor={color} stopOpacity={0} />
            </linearGradient>
          </defs>
          <XAxis dataKey="label" tick={{ fill: colors.label, fontSize: 11 }} tickLine={false} axisLine={false} height={20} interval="preserveStartEnd" minTickGap={wide ? 6 : 18} />
          <YAxis tick={{ fill: colors.label, fontSize: 11 }} tickLine={false} axisLine={false} domain={[d.axis.lo, d.axis.hi]} ticks={d.axis.ticks} interval={0} width={44} tickFormatter={(v: number) => r1(v)} />
          <Tooltip cursor={TIP.cursor} content={() => null} />
          <Area dataKey="band" stroke="none" fill={color} fillOpacity={0.12} connectNulls activeDot={false} isAnimationActive={false} />
          {wide && <ReferenceLine y={d.mean} stroke={colors.label} strokeDasharray="4 4" label={{ value: `Ø ${r1(d.mean)}`, position: 'right', fill: colors.label, fontSize: 11 }} />}
          {wide && <Line dataKey="ma" stroke={color} strokeOpacity={0.45} strokeWidth={2.4} dot={false} activeDot={false} connectNulls isAnimationActive={false} />}
          <Line type="linear" dataKey="lineWas" stroke={colors.label} strokeWidth={LINE} dot={false} activeDot={false} tooltipType="none" isAnimationActive={false} />
          <Line dataKey="was" stroke="none" dot={dots && { r: wide ? 2.1 : 1.7, fill: colors.label, stroke: colors.label }} activeDot={{ r: 3.5 }} isAnimationActive={false} />
          <Area type="linear" dataKey="lineNow" stroke="none" fill={`url(#${id})`} baseValue={d.axis.lo} tooltipType="none" activeDot={false} isAnimationActive={false} />
          <Line type="linear" dataKey="lineNow" stroke={color} strokeWidth={LINE} dot={false} activeDot={false} tooltipType="none" isAnimationActive={false} />
          <Line dataKey="now" stroke="none" dot={dots && { r: wide ? 2.1 : 1.7, fill: color, stroke: color }} activeDot={{ r: 3.5 }} isAnimationActive={false} />
          {wide && d.max.value != null && <ReferenceDot x={d.max.label} y={d.max.value} r={4} fill={color} stroke={colors.card} label={{ value: `Hoch ${r1(d.max.value)}`, position: d.pMax, fill: colors.text, fontSize: 11 }} />}
          {wide && d.min.value != null && d.min !== d.max && <ReferenceDot x={d.min.label} y={d.min.value} r={4} fill={color} stroke={colors.card} label={{ value: `Tief ${r1(d.min.value)}`, position: d.pMin, fill: colors.text, fontSize: 11 }} />}
        </ComposedChart>
      </ResponsiveContainer>
    </div>
    </div>
  )
}
