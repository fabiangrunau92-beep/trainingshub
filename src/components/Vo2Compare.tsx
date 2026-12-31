/** VO2max im Vergleich mit Ausdauersportlern und mit allen im gleichen Alter: beide Verteilungen, eigener Platz, Spanne */
import type { AthleteRank, PeerRank } from '../utils/vo2train'
import { colors } from '../theme/tokens'

const H = 92

export function Vo2Compare({ value, half, rank, all, sex }: { value: number; half: number | null; rank: AthleteRank | null; all: PeerRank | null; sex: 'M' | 'F' }) {
  const g = [rank && { m: rank.mean, sd: rank.sd }, all && { m: all.median, sd: all.sd }].filter((x) => x != null)
  const lo = Math.min(...g.map((x) => x.m - 2.4 * x.sd), value - (half ?? 0) - 2)
  const hi = Math.max(...g.map((x) => x.m + 2.4 * x.sd), value + (half ?? 0) + 2)
  const top = Math.max(...g.map((x) => 1 / x.sd))
  const x = (v: number) => ((v - lo) / (hi - lo)) * 100
  const y = (v: number, m: number, sd: number) => H - 6 - ((Math.exp(-0.5 * ((v - m) / sd) ** 2) / sd) / top) * (H - 18)
  const steps = Array.from({ length: 81 }, (_, i) => lo + ((hi - lo) * i) / 80)
  const curve = (m: number, sd: number) => steps.map((v, i) => `${i ? 'L' : 'M'}${x(v)},${y(v, m, sd)}`).join(' ')
  const ticks = [10, 20, 30, 40, 50, 60, 70, 80].filter((t) => x(t) > 3 && x(t) < 97)
  const sport = rank?.way === 'run' ? (sex === 'M' ? 'Läufer' : 'Läuferinnen') : sex === 'M' ? 'Radsportler' : 'Radsportlerinnen'
  const same = all && `${sex === 'M' ? 'Männer' : 'Frauen'} von ${all.from} bis ${all.from + 9}`
  const rows = [
    rank && { k: sport, v: rank.below, edge: false, c: <span className="h-0.5 w-4" style={{ background: colors.strain2 }} /> },
    all && { k: `Alle ${same}`, v: all.below, edge: all.below === 5 || all.below === 95, c: <span className="h-2.5 w-4 bg-label/40" /> },
  ].filter((r) => r != null)
  return (
    <section className="mb-4 rounded-lg border border-line p-3" data-vo2-compare>
      <h3 className="text-sm font-semibold">Wo du stehst</h3>
      <div className="relative mt-2" style={{ height: H }}>
        <svg viewBox={`0 0 100 ${H}`} preserveAspectRatio="none" className="absolute inset-0 h-full w-full" aria-hidden>
          {all && <path d={`${curve(all.median, all.sd)} L100,${H - 6} L0,${H - 6} Z`} fill="var(--color-label)" fillOpacity={0.35} />}
          {rank && <path d={curve(rank.mean, rank.sd)} fill="none" stroke={colors.strain2} strokeWidth={2} vectorEffect="non-scaling-stroke" />}
          {half != null && <rect x={x(value - half)} width={x(value + half) - x(value - half)} y={H - 5} height={5} fill="var(--color-text)" fillOpacity={0.55} />}
          <line x1={x(value)} x2={x(value)} y1={2} y2={H} stroke="var(--color-text)" strokeWidth={2} vectorEffect="non-scaling-stroke" />
        </svg>
      </div>
      <div className="relative mt-1 h-4 text-[12px] leading-tight text-label" aria-hidden>
        {ticks.map((t) => (
          <span key={t} className="num absolute -translate-x-1/2" style={{ left: `${x(t)}%` }}>{t}</span>
        ))}
      </div>
      <p className="mt-1 text-[12px] text-label">Senkrechte Linie: dein Wert{half != null && ', Balken darunter: wahrscheinliche Spanne'}</p>
      <dl className="mt-2 divide-y divide-line border-t border-line text-[13px]">
        {rows.map((r) => (
          <div key={r.k} className="flex items-center gap-2 py-2">
            {r.c}
            <dt className="min-w-0 flex-1">{r.k}</dt>
            <dd className="shrink-0 text-right">
              <span className="num">{r.edge ? (r.v === 5 ? 'höchstens 5' : 'mindestens 95') : r.v}</span> <span className="text-label">von 100 darunter</span>
            </dd>
          </div>
        ))}
      </dl>
    </section>
  )
}
