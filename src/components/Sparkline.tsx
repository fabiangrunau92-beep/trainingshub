/** Mini-Trendlinie, null-Werte werden übersprungen */
export function Sparkline({ values, color, height = 28 }: { values: (number | null)[]; color: string; height?: number }) {
  const pts = values.map((v, i) => [i, v] as const).filter((p): p is readonly [number, number] => p[1] != null)
  if (pts.length < 2) return <div style={{ height }} />
  const w = 100
  const ys = pts.map((p) => p[1])
  const lo = Math.min(...ys)
  const hi = Math.max(...ys)
  const span = hi - lo || 1
  const x = (i: number) => (i / (values.length - 1)) * w
  const y = (v: number) => height - 3 - ((v - lo) / span) * (height - 6)
  const d = pts.map(([i, v], k) => `${k ? 'L' : 'M'}${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(' ')
  const [li, lv] = pts[pts.length - 1]
  return (
    <svg viewBox={`0 0 ${w} ${height}`} preserveAspectRatio="none" className="w-full" style={{ height }} aria-hidden>
      <path d={d} fill="none" stroke={color} strokeWidth={1.6} vectorEffect="non-scaling-stroke" strokeLinejoin="round" />
      <circle cx={x(li)} cy={y(lv)} r={2.2} fill={color} />
    </svg>
  )
}
