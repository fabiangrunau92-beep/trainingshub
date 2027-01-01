import { useId } from 'react'
import { areaUnder, curve } from '../utils/curve'
import { EndDot } from './Sparkline'
import { dayTicks, dayWindow, type DayPoint } from '../utils/dayChart'

const dm = (d: string) => `${+d.slice(8, 10)}.${+d.slice(5, 7)}.`

/**
 * Genaue Tageskurve: jeder Messtag ein Punkt an seiner echten Stelle, Achse mit Werten, Normalbereich als Fläche.
 * Fehlt ein Tag, reißt die Linie ab. Werte einer früheren Uhr sind grau, Tage außerhalb des Normalbereichs größer.
 */
export function DayChart({ points, color, band, minSpan, height = 64 }: { points: DayPoint[]; color: string; band?: [number, number] | null; minSpan: number; height?: number }) {
  const id = useId()
  const p = dayWindow(points)
  if (p.filter((x) => x.v != null).length < 2) return null
  const { lo, hi, ticks } = dayTicks([...p.flatMap((x) => (x.v == null ? [] : [x.v])), ...(band ?? [])], minSpan)
  const x = (i: number) => 1.5 + (i / (p.length - 1)) * 97
  const y = (v: number) => (1 - (v - lo) / (hi - lo)) * 100
  const mid = Math.floor((p.length - 1) / 2)
  const many = p.length > 31
  const last = p.findLastIndex((q) => q.v != null)
  // zusammenhängende Messtage derselben Uhr bilden je ein Stück
  const runs: { old: boolean; pts: [number, number][] }[] = []
  p.forEach((q, i) => {
    if (q.v == null) return
    const o = i ? p[i - 1] : null
    if (o?.v != null && !!o.old === !!q.old) runs[runs.length - 1].pts.push([x(i), y(q.v)])
    else runs.push({ old: !!q.old, pts: [[x(i), y(q.v)]] })
  })
  // ein einzelner Messtag hat keine Linie, sein Punkt muss immer zu sehen sein
  const alone = new Set(runs.flatMap((r) => (r.pts.length === 1 ? [r.pts[0][0]] : [])))
  const out = (v: number) => !!band && (v < band[0] || v > band[1])
  return (
    <div className="grid w-full grid-cols-[1fr_1.75rem] gap-x-1.5" aria-hidden>
      <div className="relative" style={{ height }}>
        <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="draw absolute inset-0 h-full w-full overflow-visible">
          <defs>
            <linearGradient id={id} x1="0" y1="0" x2="0" y2="100" gradientUnits="userSpaceOnUse">
              <stop offset="0" stopColor={color} stopOpacity={0.26} />
              <stop offset="1" stopColor={color} stopOpacity={0} />
            </linearGradient>
          </defs>
          {band && <rect x={0} width={100} y={y(band[1])} height={y(band[0]) - y(band[1])} fill={color} opacity={0.12} />}
          {ticks.map((t) => (
            <line key={t} x1={0} x2={100} y1={y(t)} y2={y(t)} stroke="var(--color-line)" strokeWidth={1} strokeDasharray="2 4" vectorEffect="non-scaling-stroke" />
          ))}
          {runs.map((r) => r.pts.length > 1 && (
            <g key={r.pts[0][0]}>
              {!r.old && <path d={areaUnder(r.pts, 100)} fill={`url(#${id})`} />}
              <path d={curve(r.pts)} fill="none" stroke={r.old ? 'var(--color-label)' : color} strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="miter" strokeMiterlimit={6} vectorEffect="non-scaling-stroke" />
            </g>
          ))}
        </svg>
        {p.map((q, i) =>
          q.v == null || i === last || (many && !alone.has(x(i))) ? null : (
            <span
              key={q.date}
              className="tone absolute -translate-x-1/2 -translate-y-1/2 rounded-full"
              style={{ left: `${x(i)}%`, top: `${y(q.v)}%`, width: out(q.v) ? 5 : 3.5, height: out(q.v) ? 5 : 3.5, background: q.old ? 'var(--color-label)' : color, boxShadow: out(q.v) ? '0 0 0 1.5px var(--color-card)' : undefined }}
            />
          ),
        )}
        {last >= 0 && <EndDot x={x(last)} y={y(p[last].v!)} color={p[last].old ? 'var(--color-label)' : color} />}
      </div>
      <div className="relative" style={{ height }}>
        {ticks.map((t) => (
          <span key={t} className="num absolute left-0 -translate-y-1/2 text-[12px] leading-none font-medium text-label" style={{ top: `${y(t)}%` }}>
            {t}
          </span>
        ))}
      </div>
      <div className="relative mt-1 h-4 text-[12px] leading-tight text-label">
        <span className="absolute left-0">{dm(p[0].date)}</span>
        <span className="absolute -translate-x-1/2" style={{ left: `${x(mid)}%` }}>
          {dm(p[mid].date)}
        </span>
        <span className="absolute right-0">{dm(p[p.length - 1].date)}</span>
      </div>
    </div>
  )
}
