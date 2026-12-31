import { useId } from 'react'
import { areaUnder, curve } from '../utils/curve'

/** Mini-Trendlinie, null-Werte werden übersprungen. Rand innen, damit der Endpunkt nie abgeschnitten wird. Optional Normalbereich als Band. */
export function Sparkline({ values, color, height = 28, band }: { values: (number | null)[]; color: string; height?: number; band?: [number, number] | null }) {
  const id = useId()
  const pts = values.map((v, i) => [i, v] as const).filter((p): p is readonly [number, number] => p[1] != null)
  if (pts.length < 2) return <div style={{ height }} />
  const w = 100
  const pad = 5
  const ys = pts.map((p) => p[1])
  const lo = Math.min(...ys, ...(band ? [band[0]] : []))
  const hi = Math.max(...ys, ...(band ? [band[1]] : []))
  // keine Schwankung: Linie in die Mitte statt an den Rand, ohne Band
  const flat = hi - lo < 1e-9
  const x = (i: number) => pad + (i / Math.max(1, values.length - 1)) * (w - pad * 2)
  const y = (v: number) => (flat ? height / 2 : height - pad - ((v - lo) / (hi - lo)) * (height - pad * 2))
  const line = pts.map(([i, v]) => [x(i), y(v)] as const)
  const [lx, ly] = line[line.length - 1]
  return (
    <div className="relative w-full" style={{ height }} aria-hidden>
      <svg viewBox={`0 0 ${w} ${height}`} preserveAspectRatio="none" className="draw absolute inset-0 h-full w-full">
        <defs>
          <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor={color} stopOpacity={0.32} />
            <stop offset="1" stopColor={color} stopOpacity={0} />
          </linearGradient>
        </defs>
        {band && !flat && <rect x={0} width={w} y={y(band[1])} height={Math.max(1, y(band[0]) - y(band[1]))} fill={color} opacity={0.1} />}
        {!flat && <path d={areaUnder(line, height)} fill={`url(#${id})`} />}
        <path d={curve(line)} fill="none" stroke={color} strokeWidth={1.8} vectorEffect="non-scaling-stroke" strokeLinejoin="miter" strokeMiterlimit={6} strokeLinecap="round" />
      </svg>
      <EndDot x={lx} y={(ly / height) * 100} color={color} />
    </div>
  )
}

/** Letzter Wert als HTML-Punkt mit weichem Hof: bleibt rund trotz gestreckter Grafik (x und y in Prozent) */
export function EndDot({ x, y, color, size = 8 }: { x: number; y: number; color: string; size?: number }) {
  return <span className="tone absolute -translate-x-1/2 -translate-y-1/2 rounded-full" style={{ left: `${x}%`, top: `${y}%`, width: size, height: size, background: color, boxShadow: `0 0 0 2px var(--color-card), 0 0 0 5px color-mix(in srgb, ${color} 28%, transparent)` }} aria-hidden />
}
