import { useEnergyDay, type EnergyDay } from '../lib/useEnergyDay'
import { useUi } from '../store/uiStore'
import { colors } from '../theme/tokens'
import { toClock } from '../utils/sleepPlan'
import { Card } from './Card'
import { ChartBox } from './ChartBox'

const at = (t: number) => toClock(((Math.round(t / 5) * 5) % 1440 + 1440) % 1440)
const Key = ({ c, dash, children }: { c: string; dash?: boolean; children: string }) => (
  <span className="flex items-center gap-1.5">
    <span className={dash ? 'h-0 w-5 border-t-2 border-dashed' : 'h-2.5 w-3.5 rounded-sm'} style={dash ? { borderColor: c } : { background: c }} aria-hidden />
    {children}
  </span>
)

function text(d: EnergyDay): string {
  const first = d.points[0]
  const last = d.points[d.points.length - 1]
  const out: string[] = []
  if (d.now != null && d.now < last.t - 30 && d.value === first.v) out.push(`Dein Tag beginnt mit ${first.v} %, bis zur Bettzeit um ${at(last.t)} Uhr sind es ohne weiteres Training noch etwa ${last.v} %.`)
  else if (d.now != null && d.now < last.t - 30) out.push(`Seit ${at(first.t)} Uhr ist der Akku von ${first.v} auf ${d.value} % gesunken, bis zur Bettzeit um ${at(last.t)} Uhr sind es ohne weiteres Training noch etwa ${last.v} %.`)
  else out.push(`Zwischen ${at(first.t)} und ${at(last.t)} Uhr ist der Akku von ${first.v} auf ${last.v} % gesunken.`)
  if (d.tired) {
    const past = d.now == null || d.now > d.tired[0]
    const span = d.tired[1] < last.t ? `zwischen etwa ${at(d.tired[0])} und ${at(d.tired[1])} Uhr` : `ab etwa ${at(d.tired[0])} Uhr`
    out.push(`Nach dem Schlafmodell ${past ? 'warst' : 'wirst'} du ${span} deutlich müde${past ? '' : ', plane dort eher Pausen als schwere Aufgaben'}.`)
  }
  return out.join(' ')
}

/** Kurve des Energie-Akkus über den Tag: Dienst, Einheiten und müde Stunden als Flächen, Zukunft gestrichelt */
export function EnergyCourse({ date }: { date: Date }) {
  const d = useEnergyDay(date)
  if (!d) return null
  const p = d.points
  const a = p[0].t
  const b = p[p.length - 1].t
  const x = (t: number) => ((t - a) / (b - a)) * 100
  const y = (v: number) => 100 - v
  const cut = d.now ?? b
  const path = (l: { t: number; v: number }[]) => l.map((q, i) => `${i ? 'L' : 'M'}${x(q.t)} ${y(q.v)}`).join('')
  const here = { t: Math.min(cut, b), v: d.value }
  const past = [...p.filter((q) => q.t < cut), here]
  const next = [here, ...p.filter((q) => q.t > cut)]
  const step = b - a > 20 * 60 ? 360 : 240
  const ticks: number[] = []
  for (let t = Math.ceil(a / step) * step; t <= b; t += step) ticks.push(t)
  return (
    <div data-energy>
      <div className="grid grid-cols-[1fr_1.75rem] gap-x-1.5">
        <ChartBox h={130} label={text(d)}>
          <div className="relative h-full">
            <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="absolute inset-0 h-full w-full overflow-visible" aria-hidden>
              {d.shift && <rect x={x(d.shift.from)} width={x(d.shift.to) - x(d.shift.from)} y={0} height={100} fill={colors.strain} opacity={0.16} />}
              {d.tired && <rect x={x(d.tired[0])} width={x(d.tired[1]) - x(d.tired[0])} y={94} height={6} fill={colors.sleep} />}
              {[0, 50, 100].map((v) => (
                <line key={v} x1={0} x2={100} y1={y(v)} y2={y(v)} stroke="var(--color-line)" strokeWidth={1} vectorEffect="non-scaling-stroke" />
              ))}
              {d.acts.map((q) => (
                <rect key={q.from} x={x(q.from)} width={Math.max(1, x(q.to) - x(q.from))} y={0} height={100} fill={colors.recYellow} opacity={0.3} />
              ))}
              <path d={path(past)} fill="none" stroke={colors.recGreen} strokeWidth={2.5} strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
              {next.length > 1 && <path d={path(next)} fill="none" stroke={colors.recGreen} strokeWidth={2} strokeDasharray="4 4" vectorEffect="non-scaling-stroke" />}
            </svg>
            <span className="absolute size-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full" style={{ left: `${x(here.t)}%`, top: `${y(here.v)}%`, background: colors.recGreen, boxShadow: '0 0 0 2px var(--color-card)' }} />
          </div>
        </ChartBox>
        <div className="relative">
          {[0, 50, 100].map((v) => (
            <span key={v} className="num absolute left-0 -translate-y-1/2 text-[12px] leading-none font-medium text-label" style={{ top: `${y(v)}%` }}>
              {v}
            </span>
          ))}
        </div>
        <div className="relative mt-2 h-4 text-[12px] leading-tight text-label">
          {ticks.map((t) => (
            <span key={t} className="num absolute -translate-x-1/2 whitespace-nowrap" style={{ left: `${Math.min(96, Math.max(4, x(t)))}%` }}>
              {(t / 60) % 24}
            </span>
          ))}
        </div>
        <span className="mt-2 text-[12px] leading-tight text-label">Uhr</span>
      </div>
      <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-[12px] text-label">
        {d.shift && <Key c={`color-mix(in srgb, ${colors.strain} 35%, transparent)`}>{d.shift.label}</Key>}
        {d.acts.length > 0 && <Key c={`color-mix(in srgb, ${colors.recYellow} 50%, transparent)`}>Training</Key>}
        {d.tired && <Key c={colors.sleep}>deutlich müde</Key>}
        {next.length > 1 && <Key c={colors.recGreen} dash>Aussicht</Key>}
      </div>
      <p className="mt-2 text-[13.5px] leading-snug">{text(d)}</p>
      <p className="mt-1 text-[12px] leading-snug text-label">Geschätzt aus Erholung, Training und wachen Stunden.{d.shift && ' Wie anstrengend der Dienst selbst ist, fließt nicht ein, weil dafür Messwerte fehlen.'}</p>
    </div>
  )
}

/** Karte für die Seite Erholung */
export function EnergyDayCard() {
  const date = useUi((s) => s.date)
  const d = useEnergyDay(date)
  if (!d) return null
  return (
    <Card title="Energie im Tagesverlauf">
      <EnergyCourse date={date} />
    </Card>
  )
}
