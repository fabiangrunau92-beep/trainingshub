import { useEnergyDay, type EnergyDay } from '../lib/useEnergyDay'
import { useUi } from '../store/uiStore'
import { colors } from '../theme/tokens'
import { dataGap, energyText, hourLabel } from '../utils/energyText'
import { tick } from '../lib/haptics'
import { Card } from './Card'
import { ChartBox } from './ChartBox'

const Key = ({ c, dash, children }: { c: string; dash?: boolean; children: string }) => (
  <span className="flex items-center gap-1.5">
    <span className={dash ? 'h-0 w-5 border-t-2 border-dashed' : 'h-2.5 w-3.5 rounded-sm'} style={dash ? { borderColor: c } : { background: c }} aria-hidden />
    {children}
  </span>
)

/** Kurve des Energie-Akkus über den Tag: Dienst, Einheiten und müde Stunden als Flächen, Zukunft gestrichelt */
export function EnergyCourse({ date, full }: { date: Date; full?: boolean }) {
  const d = useEnergyDay(date)
  if (!d) return null
  const p = d.points
  const a = p[0].t
  const b = p[p.length - 1].t
  const x = (t: number) => ((t - a) / (b - a)) * 100
  // Achse an den Tag anpassen, damit eine anstrengende Stunde auch sichtbar ist (mindestens 40 Punkte)
  const vs = p.map((q) => q.v)
  let lo = Math.max(0, Math.floor((Math.min(...vs) - 3) / 10) * 10)
  let hi = Math.min(100, Math.ceil((Math.max(...vs) + 3) / 10) * 10)
  while (hi - lo < 40 || (hi - lo) % 20) {
    if (lo > 0) lo -= 10
    else hi += 10
  }
  const grid = [lo, (lo + hi) / 2, hi]
  const y = (v: number) => ((hi - v) / (hi - lo)) * 100
  const cut = d.now ?? b
  const txt = energyText(d)
  const gap = dataGap(d)
  const tense = d.hours.filter((q) => q.stressed || (q.tension?.z ?? 0) >= 1)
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
        <ChartBox h={130} label={txt.join(' ')}>
          <div className="relative h-full">
            <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="absolute inset-0 h-full w-full overflow-visible" aria-hidden>
              {d.shift && <rect x={x(d.shift.from)} width={x(d.shift.to) - x(d.shift.from)} y={0} height={100} fill={colors.strain} opacity={0.16} />}
              {tense.map((q) => (
                <rect key={q.t} x={x(Math.max(a, q.t))} width={x(Math.min(b, q.t + 60)) - x(Math.max(a, q.t))} y={0} height={100} fill={colors.recRed} opacity={0.22} />
              ))}
              {d.tired && <rect x={x(d.tired[0])} width={x(d.tired[1]) - x(d.tired[0])} y={94} height={6} fill={colors.sleep} />}
              {grid.map((v) => (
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
          {grid.map((v) => (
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
        {tense.length > 0 && <Key c={`color-mix(in srgb, ${colors.recRed} 45%, transparent)`}>Puls erhöht oder Stress</Key>}
        {d.tired && <Key c={colors.sleep}>deutlich müde</Key>}
        {next.length > 1 && <Key c={colors.recGreen} dash>Aussicht</Key>}
      </div>
      <p className="mt-2 text-[13.5px] leading-snug">{txt.join(' ')}</p>
      {full && <Costs d={d} a={a} b={b} />}
      {gap && <p className="mt-1.5 text-[12px] leading-snug text-label">{gap}</p>}
    </div>
  )
}

const pt = (v: number) => (Math.abs(v) < 0.5 ? '0' : `${v > 0 ? '+' : '−'}${Math.round(Math.abs(v))}`)

/** Tiefere Ebene: Schritte und Puls je Stunde und was wie viel gekostet hat */
function Costs({ d, a, b }: { d: EnergyDay; a: number; b: number }) {
  const max = Math.max(500, ...d.hours.map((h) => h.steps ?? 0))
  const w = 100 / ((b - a) / 60)
  const rows: [string, number][] = [
    ['Start am Morgen (Erholung)', d.parts.start],
    ['Training', d.parts.train],
    ['Schritte', d.parts.steps],
    ['Wache Stunden', d.parts.awake],
    ...(d.data.ready || d.parts.pulse ? [['Puls und Stress', d.parts.pulse] as [string, number]] : []),
    ...(d.parts.nap ? [['Nickerchen', d.parts.nap] as [string, number]] : []),
  ]
  const list = d.hours.filter((h) => h.tension || h.steps != null || h.stressed)
  return (
    <div className="mt-4 space-y-4">
      {d.data.steps && (
        <div>
          <h3 className="label mb-1.5">Schritte je Stunde</h3>
          <div className="relative mr-[2.125rem] h-10 border-b border-line" role="img" aria-label="Schritte je Stunde">
            {d.hours.map((h) => (
              <span key={h.t} className="absolute bottom-0 rounded-t-sm" style={{ left: `${Math.max(0, ((h.t - a) / 60) * w)}%`, width: `${w * 0.8}%`, height: `${((h.steps ?? 0) / max) * 100}%`, background: colors.strain }} />
            ))}
          </div>
        </div>
      )}
      <div>
        <h3 className="label mb-1.5">Was den Akku verändert hat</h3>
        <dl className="divide-y divide-line rounded-lg border border-line text-[13px]">
          {rows.map(([k, v], i) => (
            <div key={k} className="flex justify-between gap-3 px-3 py-2">
              <dt className="text-label">{k}</dt>
              <dd className="num whitespace-nowrap">{i ? pt(v) : Math.round(v)} %</dd>
            </div>
          ))}
        </dl>
      </div>
      {list.length > 0 && (
        <div>
          <h3 className="label mb-1.5">Stunde für Stunde</h3>
          <table className="w-full table-fixed text-[13px]">
            <thead>
              <tr className="text-left text-[12px] text-label">
                <th className="w-[24%] pb-1 font-normal">Uhr</th>
                <th className="pb-1 text-right font-normal">Schritte</th>
                <th className="pb-1 text-right font-normal">Puls</th>
                <th className="pb-1 text-right font-normal">üblich</th>
                <th className="pb-1 text-right font-normal">Akku</th>
              </tr>
            </thead>
            <tbody>
              {list.map((h) => (
                <tr key={h.t} className="border-t border-line">
                  <td className="num py-1.5 whitespace-nowrap text-label">{hourLabel(h.t)}</td>
                  <td className="num py-1.5 text-right">{h.steps ?? '–'}</td>
                  <td className="num py-1.5 text-right" style={(h.tension?.z ?? 0) >= 1 ? { color: colors.recRed } : undefined}>{h.tension ? Math.round(h.tension.hr) : '–'}</td>
                  <td className="num py-1.5 text-right text-label">{h.tension ? Math.round(h.tension.expect) : '–'}</td>
                  <td className="num py-1.5 text-right">{(h.cost >= 0.05 ? '−' : h.cost <= -0.05 ? '+' : '') + Math.abs(h.cost).toFixed(1).replace('.', ',')}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {d.data.ready && <p className="mt-2 text-[12px] leading-snug text-label">„Üblich“ ist der Puls, der bei dir sonst zu so vielen Schritten gehört, gelernt aus {d.data.learned} eigenen Stunden. In Stunden mit Training und direkt danach bleibt er leer.</p>}
        </div>
      )}
    </div>
  )
}

/** Karte für die Seite Erholung; Tippen öffnet die Einzelheiten */
export function EnergyDayCard() {
  const date = useUi((s) => s.date)
  const openInfo = useUi((s) => s.openInfo)
  const d = useEnergyDay(date)
  if (!d) return null
  return (
    <Card title="Energie im Tagesverlauf" onClick={() => (tick(), openInfo('energy'))}>
      <EnergyCourse date={date} />
    </Card>
  )
}
