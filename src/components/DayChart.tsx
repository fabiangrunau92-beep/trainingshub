import { dayTicks, dayWindow, type DayPoint } from '../utils/dayChart'

const dm = (d: string) => `${+d.slice(8, 10)}.${+d.slice(5, 7)}.`

/**
 * Genaue Tageskurve: jeder Messtag ein Punkt an seiner echten Stelle, Achse mit Werten, Normalbereich als Fläche.
 * Fehlt ein Tag, reißt die Linie ab. Werte einer früheren Uhr sind grau.
 */
export function DayChart({ points, color, band, minSpan, height = 64 }: { points: DayPoint[]; color: string; band?: [number, number] | null; minSpan: number; height?: number }) {
  const p = dayWindow(points)
  if (p.filter((x) => x.v != null).length < 2) return null
  const { lo, hi, ticks } = dayTicks([...p.flatMap((x) => (x.v == null ? [] : [x.v])), ...(band ?? [])], minSpan)
  const x = (i: number) => 1.5 + (i / (p.length - 1)) * 97
  const y = (v: number) => (1 - (v - lo) / (hi - lo)) * 100
  const mid = Math.floor((p.length - 1) / 2)
  const many = p.length > 31
  const last = p.findLastIndex((q) => q.v != null)
  const lines = p.slice(1).flatMap((q, k) => {
    const o = p[k]
    return q.v != null && o.v != null && !!q.old === !!o.old ? [{ k, x1: x(k), y1: y(o.v), x2: x(k + 1), y2: y(q.v), old: q.old }] : []
  })
  return (
    <div className="grid w-full grid-cols-[1fr_1.75rem] gap-x-1.5" aria-hidden>
      <div className="relative" style={{ height }}>
        <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="absolute inset-0 h-full w-full overflow-visible">
          {band && <rect x={0} width={100} y={y(band[1])} height={y(band[0]) - y(band[1])} fill={color} opacity={0.13} />}
          {ticks.map((t) => (
            <line key={t} x1={0} x2={100} y1={y(t)} y2={y(t)} stroke="var(--color-line)" strokeWidth={1} vectorEffect="non-scaling-stroke" />
          ))}
          {lines.map((l) => (
            <line key={l.k} x1={l.x1} y1={l.y1} x2={l.x2} y2={l.y2} stroke={l.old ? 'var(--color-label)' : color} strokeWidth={1.5} strokeLinecap="round" vectorEffect="non-scaling-stroke" />
          ))}
        </svg>
        {p.map((q, i) =>
          q.v == null || (many && i !== last) ? null : (
            <span
              key={q.date}
              className="absolute -translate-x-1/2 -translate-y-1/2 rounded-full"
              style={{ left: `${x(i)}%`, top: `${y(q.v)}%`, width: i === last ? 8 : 4, height: i === last ? 8 : 4, background: q.old ? 'var(--color-label)' : color, boxShadow: i === last ? '0 0 0 2px var(--color-card)' : undefined }}
            />
          ),
        )}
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
