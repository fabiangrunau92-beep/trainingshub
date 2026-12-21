/** Mini-Trendlinie, null-Werte werden übersprungen. Rand innen, damit der Endpunkt nie abgeschnitten wird. Optional Normalbereich als Band. */
export function Sparkline({ values, color, height = 28, band }: { values: (number | null)[]; color: string; height?: number; band?: [number, number] | null }) {
  const pts = values.map((v, i) => [i, v] as const).filter((p): p is readonly [number, number] => p[1] != null)
  if (pts.length < 2) return <div style={{ height }} />
  const w = 100
  const pad = 4
  const ys = pts.map((p) => p[1])
  const lo = Math.min(...ys, ...(band ? [band[0]] : []))
  const hi = Math.max(...ys, ...(band ? [band[1]] : []))
  const span = hi - lo || 1
  const x = (i: number) => pad + (i / Math.max(1, values.length - 1)) * (w - pad * 2)
  const y = (v: number) => height - pad - ((v - lo) / span) * (height - pad * 2)
  const d = pts.map(([i, v], k) => `${k ? 'L' : 'M'}${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(' ')
  const [li, lv] = pts[pts.length - 1]
  return (
    <div className="relative w-full" style={{ height }} aria-hidden>
      <svg viewBox={`0 0 ${w} ${height}`} preserveAspectRatio="none" className="absolute inset-0 h-full w-full">
        {band && <rect x={0} width={w} y={y(band[1])} height={Math.max(1, y(band[0]) - y(band[1]))} fill={color} opacity={0.12} />}
        <path d={d} fill="none" stroke={color} strokeWidth={1.6} vectorEffect="non-scaling-stroke" strokeLinejoin="round" strokeLinecap="round" />
      </svg>
      {/* Endpunkt als HTML-Punkt: bleibt rund trotz gestreckter Grafik */}
      <span className="absolute h-2 w-2 -translate-x-1/2 -translate-y-1/2 rounded-full" style={{ left: `${x(li)}%`, top: `${(y(lv) / height) * 100}%`, background: color, boxShadow: '0 0 0 2px var(--color-card)' }} />
    </div>
  )
}
