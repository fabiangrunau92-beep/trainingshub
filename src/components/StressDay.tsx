import { useId } from 'react'
import { useEnergyDay } from '../lib/useEnergyDay'
import { useWide } from '../lib/useWide'
import { useWidth } from '../lib/useWidth'
import { useHealth } from '../store/healthStore'
import { useUi } from '../store/uiStore'
import { LINE, MITER, colors } from '../theme/tokens'
import { curve, type Pt } from '../utils/curve'
import { lastHour } from '../utils/dayHours'
import { nb } from '../utils/nb'
import { toClock } from '../utils/sleepPlan'
import { stressLevel, stressText } from '../utils/stressDay'
import { Card } from './Card'
import { Chip } from './Chip'

const TONE = { niedrig: colors.recGreen, mittel: colors.recYellow, hoch: colors.recRed } as const
const INFO = [
  'Von der App errechnet, keine Messung: Sie hat aus deinen eigenen Stunden gelernt, welcher Puls bei dir zu wie vielen Schritten gehört. 1 heißt genau wie üblich, jede übliche Schwankung darüber zählt einen Punkt mehr.',
  'Auch Kaffee, Essen, Wärme oder ein Infekt heben den Puls. Trainingsstunden und die Stunde danach bleiben deshalb leer. Tippst du beim Coach „Gestresst“ ein, zählt die Stunde mindestens als hoch.',
]

/** Stress über den Tag, Farbe nach Höhe, Dienst und Training als Flächen, jetzt gestrichelt */
export function StressDayCard() {
  const id = useId()
  const date = useUi((s) => s.date)
  const d = useEnergyDay(date)
  const [ref, w] = useWidth<HTMLDivElement>()
  const big = useWide()
  const last0 = lastHour(useHealth((s) => s.hours), 'hr')
  if (!d) return null
  const l = d.stress
  const have = l.filter((x) => x.v != null)
  const gap = !d.data.hr
    ? `Für diesen Tag ist auf diesem Handy noch kein Puls mit Uhrzeit angekommen${last0 ? `, der letzte war vom ${last0}` : ''}. Läuft Zepp auf einem anderen Handy, schalte dort in Fitness Hub unter Einstellungen, System „Puls an anderes Handy senden“ ein.`
    : !d.data.ready
      ? `Die App lernt noch, welcher Puls bei dir zu wie viel Bewegung gehört (${d.data.learned} von 60 Stunden).`
      : have.length
        ? null
        : 'Heute gibt es noch keine ruhige Stunde mit Puls.'.replace('Heute gibt', d.now == null ? 'An diesem Tag gibt' : 'Heute gibt')
  const info = <>{INFO.map((t) => <p key={t}>{t}</p>)}{d.data.hrv && <p>Deine Uhr misst auch am Tag HRV. Sie zählt zur Hälfte mit, denn bei Anspannung sinkt sie.</p>}</>
  if (!have.length) return <Card to="stress" title="Stress im Tagesverlauf" info={info}><p className="text-[13.5px] leading-snug text-label">{gap}</p></Card>

  const a = d.points[0].t
  const b = d.now ?? d.points[d.points.length - 1].t
  const acts = d.acts.filter((q) => q.from < b)
  const H = big ? 170 : 124
  const [L, R, T] = [24, 6, 8]
  const x = (t: number) => L + ((Math.min(b, Math.max(a, t)) - a) / Math.max(1, b - a)) * (w - L - R)
  const y = (v: number) => T + (1 - v / 3) * (H - T)
  const runs: Pt[][] = []
  l.forEach((q, i) => {
    if (q.v == null) return
    const p: Pt = [x(Math.min(b, q.t + 30)), y(q.v)]
    if (i && l[i - 1].v != null && l[i - 1].t === q.t - 60) runs[runs.length - 1].push(p)
    else runs.push([p])
  })
  const last = have[have.length - 1]
  /** Stunden, in denen du selbst Stress angegeben hast */
  const felt = l.filter((q) => q.stressed && q.v != null && q.t < b)
  const lv = stressLevel(last.v!)
  const span = b - a
  const step = span > 14 * 60 ? 240 : span > 6 * 60 ? 180 : 60
  const ticks: number[] = []
  for (let t = Math.ceil(a / step) * step; t <= b; t += step) if (x(t) > L + 8 && x(t) < w - (d.now != null ? 58 : 12)) ticks.push(t)
  return (
    <Card to="stress" title="Stress im Tagesverlauf" info={info} action={<span className="flex items-center gap-2"><Chip c={TONE[lv]}>{lv}</Chip><span className="num text-lg">{last.v!.toFixed(1).replace('.', ',')}</span></span>}>
      <div ref={ref} data-stress role="img" aria-label={stressText(l).join(' ')}>
        <svg viewBox={`0 0 ${w} ${H + 20}`} width="100%" className="num block overflow-visible" aria-hidden>
          <defs>
            <linearGradient id={id} gradientUnits="userSpaceOnUse" x1="0" x2="0" y1={y(3)} y2={y(0)}>
              <stop offset="0.2" stopColor={colors.recRed} />
              <stop offset="0.5" stopColor={colors.recYellow} />
              <stop offset="0.78" stopColor={colors.recGreen} />
            </linearGradient>
          </defs>
          {d.shift && x(d.shift.to) > x(d.shift.from) && <><rect x={x(d.shift.from)} width={x(d.shift.to) - x(d.shift.from)} y={T} height={H - T} fill={colors.strain} opacity={0.12} /><rect x={x(d.shift.from)} width={x(d.shift.to) - x(d.shift.from)} y={T - 1} height={2} fill={colors.strain} /></>}
          {acts.map((q) => <rect key={q.from} x={x(q.from)} width={Math.max(3, x(q.to) - x(q.from))} y={T} height={H - T} fill={colors.recYellow} opacity={0.22} />)}
          {felt.map((q) => <rect key={q.t} x={x(q.t)} width={x(Math.min(b, q.t + 60)) - x(q.t)} y={T} height={H - T} fill={colors.recRed} opacity={0.22} />)}
          {[0, 1, 2, 3].map((v) => (
            <g key={v}>
              <line x1={L} x2={w - R} y1={y(v)} y2={y(v)} stroke={colors.line} strokeDasharray={v ? '2 4' : undefined} />
              <text x={L - 8} y={y(v) + 4} textAnchor="end" fontSize={11} fill={colors.label}>{v}</text>
            </g>
          ))}
          {runs.map((r) => (
            <g key={r[0][0]}>
              {r.length > 1 && <path d={curve(r)} fill="none" stroke={`url(#${id})`} strokeWidth={LINE} strokeLinejoin="miter" strokeMiterlimit={MITER} />}
              {r.length === 1 && <rect x={r[0][0] - 4} y={r[0][1] - LINE / 2} width={8} height={LINE} fill={`url(#${id})`} />}
            </g>
          ))}
          {d.now != null && <line x1={x(b)} x2={x(b)} y1={T - 4} y2={H} stroke={colors.text} strokeWidth={1.25} strokeDasharray="3 3" />}
          {ticks.map((t) => <text key={t} x={x(t)} y={H + 16} textAnchor="middle" fontSize={12} fill={colors.label}>{(t / 60) % 24}</text>)}
          {d.now != null && <text x={w - 1} y={H + 16} textAnchor="end" fontSize={12} fontWeight={700} fill={colors.text}>{toClock(b)}</text>}
        </svg>
      </div>
      {(d.shift || acts.length > 0 || felt.length > 0) && (
        <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-[12px] text-label">
          {d.shift && <span className="flex items-center gap-1.5"><span className="h-2.5 w-3.5 rounded-sm" style={{ background: `color-mix(in srgb, ${colors.strain} 45%, transparent)` }} aria-hidden />{d.shift.label}</span>}
          {acts.length > 0 && <span className="flex items-center gap-1.5"><span className="h-2.5 w-3.5 rounded-sm" style={{ background: `color-mix(in srgb, ${colors.recYellow} 45%, transparent)` }} aria-hidden />Training</span>}
          {felt.length > 0 && <span className="flex items-center gap-1.5"><span className="h-2.5 w-3.5 rounded-sm" style={{ background: `color-mix(in srgb, ${colors.recRed} 45%, transparent)` }} aria-hidden />von dir angegeben</span>}
        </div>
      )}
      <p className="mt-2 text-[13.5px] leading-snug">{nb(stressText(l).join(' '))}</p>
    </Card>
  )
}
