import { hm } from '../lib/format'

const ZC = ['#8E929B', '#00A3FF', '#16E066', '#F5A623', '#FF3B30']

/** HF-Zonen als Balken; Zonen über 5 werden zu Z5 addiert */
export function ZoneBars({ secs }: { secs: number[] | null }) {
  if (!secs?.some((s) => s > 0)) return <p className="text-sm text-label">Keine Zonendaten.</p>
  const z = [0, 0, 0, 0, 0]
  secs.forEach((s, i) => (z[Math.min(i, 4)] += s > 0 ? s : 0))
  const total = z.reduce((a, b) => a + b, 0)
  return (
    <ul className="space-y-1.5">
      {z.map((s, i) => (
        <li key={i} className="grid grid-cols-[2rem_1fr_3.5rem] items-center gap-2 text-xs">
          <span className="label">Z{i + 1}</span>
          <span className="h-3 overflow-hidden rounded-full bg-line">
            <span className="block h-full rounded-full" style={{ width: `${(s / total) * 100}%`, background: ZC[i] }} />
          </span>
          <span className="num text-right">{hm(s)}</span>
        </li>
      ))}
    </ul>
  )
}
