import { useMemo, useState } from 'react'
import { useIntervals, usePowerCurves } from '../api/queries'
import type { PowerCurve as Curve } from '../api/intervals'
import { useScrub } from '../lib/useScrub'
import { useWide } from '../lib/useWide'
import { useWidth } from '../lib/useWidth'
import { isTodaySelected, useUi } from '../store/uiStore'
import { colors } from '../theme/tokens'
import { fitLabels } from '../utils/buckets'
import { curveAt, durDe, powerTake } from '../utils/chartCoach'
import { curve } from '../utils/curve'
import { Card } from './Card'
import { CoachTake } from './CoachTake'
import { useAdvise } from './extras/useAdvise'
import { Grid, Tile } from './RecordTile'
import { Segmented } from './Segmented'

/** antippbare Dauern (s) */
const D = [1, 5, 10, 15, 30, 60, 120, 180, 300, 480, 600, 900, 1200, 1800, 2700, 3600, 5400, 7200, 10800, 14400, 18000]
const TICKS = [1, 5, 15, 60, 120, 300, 600, 1200, 3600, 7200, 18000]
const MAX = 18000
const BEST = [
  [5, '5 s'],
  [60, '1 min'],
  [300, '5 min'],
  [1200, '20 min'],
  [3600, '60 min'],
] as const
const dmy = (iso: string | undefined) => (iso ? `${iso.slice(8, 10)}.${iso.slice(5, 7)}.${iso.slice(2, 4)}` : '–')

interface Line {
  id: string
  name: string
  c: Curve
  color: string
  dash?: string
  w: number
}

const points = (c: Curve, kg: boolean, from: number) => c.secs.flatMap((s, i) => { const v = (kg ? c.wkg : c.watts)?.[i]; return s >= from && s <= MAX && v ? [[s, v] as const] : [] })
/** antippbare Dauern, zu denen es im Ausschnitt Werte gibt */
const durations = (lines: Line[], kg: boolean, from: number) => {
  const last = Math.max(from * 2, ...lines.flatMap((l) => points(l.c, kg, from).map((q) => q[0])))
  return { last, ds: D.filter((s) => s >= from && s <= last) }
}

function Chart({ lines, kg, from, sec, setSec, fmt }: { lines: Line[]; kg: boolean; from: number; sec: number; setSec: (s: number) => void; fmt: (v: number) => string }) {
  const big = useWide()
  const [ref, w] = useWidth<HTMLDivElement>()
  const H = big ? 300 : 210
  const L = 34
  const R = 8
  const rows = lines.map((l) => ({ l, p: points(l.c, kg, from) }))
  const all = rows.flatMap((r) => r.p)
  const { last, ds } = durations(lines, kg, from)
  // ganze Kurve ab 0; im Ausschnitt beginnt die Achse knapp unter dem kleinsten Wert, damit die Linien auseinanderliegen
  const vs = all.map((q) => q[1])
  const max = Math.max(kg ? 1 : 50, ...vs)
  const min = from > 1 ? Math.min(max / 2, ...vs) : 0
  const step = (kg ? [0.5, 1, 2, 5, 10] : [25, 50, 100, 250, 500, 1000]).find((k) => Math.ceil(max / k) - Math.floor(min / k) <= 6) ?? max
  const low = Math.floor(min / step) * step
  const top = Math.ceil(max / step) * step
  const ticks = Array.from({ length: Math.round((top - low) / step) + 1 }, (_, k) => low + k * step)
  const span = Math.log(last / from)
  const x = (s: number) => L + (Math.log(s / from) / span) * (w - L - R)
  const y = (v: number) => 6 + (1 - (v - low) / (top - low)) * (H - 6)
  const tx = TICKS.filter((s) => s >= from && s <= last)
  const tw = tx.map((s) => durDe(s).length * 6.8)
  const cx = tx.map((s, i) => Math.min(w - tw[i] / 2, Math.max(L, x(s))))
  const pref = [300, 1200, 60, 3600, 5, 120, 18000, 7200, 600, 15, 1]
  const show = fitLabels(cx, tw, pref.flatMap((s) => (tx.includes(s) ? [tx.indexOf(s)] : [])), 8)
  const cur = Math.max(0, ds.indexOf(sec))
  const near = (f: number) => {
    const px = f * w
    return ds.reduce((m, s, i) => (Math.abs(x(s) - px) < Math.abs(x(ds[m]) - px) ? i : m), 0)
  }
  const at = (l: Line) => curveAt(l.c, ds[cur], kg)
  const said = `${durDe(ds[cur])}: ${lines.map((l) => `${l.name} ${at(l) ? fmt(at(l)!.v) : 'kein Wert'}`).join(', ')}`
  const scrub = useScrub(ds.length, cur, (i) => setSec(ds[i]), near, said)
  return (
    <div ref={ref} {...scrub} aria-label="Leistungskurve: beste Leistung je Dauer" className="cursor-pointer touch-pan-y select-none">
      <svg viewBox={`0 0 ${w} ${H + 22}`} width="100%" className="draw num block" aria-hidden>
        {ticks.map((t) => (
          <g key={t}>
            <line x1={L} x2={w - R} y1={y(t)} y2={y(t)} stroke={colors.line} strokeDasharray={t > low ? '2 4' : undefined} />
            <text x={L - 6} y={y(t) + 4} textAnchor="end" fontSize={11} fill={colors.label}>{String(t).replace('.', ',')}</text>
          </g>
        ))}
        <line x1={x(ds[cur])} x2={x(ds[cur])} y1={4} y2={H} stroke={colors.text} strokeWidth={1} opacity={0.55} />
        {[...rows].reverse().map(({ l, p }) => (
          <path key={l.id} d={curve(p.map(([s, v]) => [x(s), y(v)]))} fill="none" stroke={l.color} strokeWidth={l.w} strokeDasharray={l.dash} strokeLinejoin="miter" strokeMiterlimit={6} />
        ))}
        {lines.map((l) => { const v = at(l)?.v; return v && <circle key={l.id} cx={x(ds[cur])} cy={y(v)} r={3.2} fill={l.color} stroke={colors.card} strokeWidth={1.5} /> })}
        {tx.map((s, i) => show.has(i) && <text key={s} x={cx[i]} y={H + 17} textAnchor="middle" fontSize={12} fill={colors.label}>{durDe(s)}</text>)}
      </svg>
    </div>
  )
}

/** Leistungskurve (Intervals): 42 Tage, diese und letzte Saison in Watt oder Watt pro kg, mit Einschätzung; dazu Bestwerte aller Zeit */
export function PowerCurveCard({ weight }: { weight: number | null }) {
  const date = useUi((s) => s.date)
  const { data: curves } = usePowerCurves()
  const { data } = useIntervals()
  const advise = useAdvise(date)
  const [unit, setUnit] = useState<'w' | 'kg'>('w')
  const [from, setFrom] = useState(1)
  const [want, setSec] = useState(300)
  const day = useMemo(() => new Map([...(data?.removed ?? []), ...(data?.activities ?? [])].map((a) => [a.id, a.date])), [data])
  const find = (id: string) => curves?.find((c) => c.id === id)
  const [c42, s0, s1] = [find('42d'), find('s0'), find('s1')]
  const all = find('all') ?? curves?.at(-1)
  const take = useMemo(() => powerTake(c42, s0, s1, advise, unit === 'kg'), [c42, s0, s1, advise, unit])
  if (!curves?.length) return null
  const line = (id: string, name: string, c: Curve | undefined, color: string, w: number, dash?: string): Line[] => (c?.secs.length ? [{ id, name, c, color, w, dash }] : [])
  const lines = [...line('42d', '42 Tage', c42, colors.strain, 1.6), ...line('s0', 'Diese Saison', s0, colors.violet, 1.2), ...line('s1', 'Letzte Saison', s1, colors.recYellow, 1.2, '5 3')]
  const hasKg = lines.length > 0 && lines.every((l) => l.c.wkg?.length)
  const kg = unit === 'kg' && hasKg
  // gibt es zur gewählten Dauer keine Werte, gilt für Kurve und Tabelle die nächstkürzere
  const { ds } = durations(lines, kg, from)
  const sec = ds.findLast((s) => s <= want) ?? ds[0]
  const fmt = (v: number) => (kg ? v.toFixed(2).replace('.', ',') : String(Math.round(v)))
  return (
    <>
      {lines.length > 0 && (
        <Card
          title="Leistungskurve"
          info={
            <>
              <p>Für jede Dauer steht hier deine beste Durchschnittsleistung aus dem Zeitraum. Watt pro kg rechnet Intervals.icu mit deinem Gewicht vom Tag der Fahrt.</p>
              <p>Die geschätzte Schwelle (eFTP) leitet Intervals.icu aus der stärksten einzelnen Belastung des Zeitraums ab. Ohne harte Fahrt fällt sie deshalb zu niedrig aus.</p>
              {lines.map((l) => l.c.from && l.c.to && <p key={l.id}>{l.name}: {dmy(l.c.from)} bis {dmy(l.c.to)}</p>)}
            </>
          }
        >
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <Segmented label="Ausschnitt" value={from} onChange={(v) => (setFrom(v), setSec(Math.max(v, want)))} options={[{ v: 1, t: 'Ganz' }, { v: 120, t: 'Ab 2 min' }]} />
            {hasKg && <Segmented label="Einheit" value={unit} onChange={setUnit} options={[{ v: 'w', t: 'Watt' }, { v: 'kg', t: 'W/kg' }]} />}
          </div>
          <Chart lines={lines} kg={kg} from={from} sec={sec} setSec={setSec} fmt={fmt} />
          <table className="mt-2 w-full text-[13px]" aria-live="polite">
            <thead>
              <tr className="text-[12px] text-label">
                <th className="py-1 text-left font-normal">Beste {durDe(sec)}</th>
                <th className="text-right font-normal">{kg ? 'W/kg' : 'Watt'}</th>
                <th className="text-right font-normal">am</th>
                <th className="text-right font-normal">eFTP</th>
              </tr>
            </thead>
            <tbody>
              {lines.map((l) => {
                const b = curveAt(l.c, sec, kg)
                return (
                  <tr key={l.id} className="border-t border-line/60">
                    <td className="py-1.5 whitespace-nowrap">
                      <span className="mr-1.5 inline-block h-2 w-2 rounded-full" style={{ background: l.color }} aria-hidden />
                      {l.name}
                    </td>
                    <td className="num text-right">{b ? fmt(b.v) : '–'}</td>
                    <td className="text-right text-label">{dmy(b?.act ? day.get(b.act) : undefined)}</td>
                    <td className="num text-right whitespace-nowrap">{l.c.ftp ? `${Math.round(l.c.ftp)} W` : '–'}</td>
                  </tr>
                )
              })}
            </tbody>
          </table>
          <CoachTake t={take} />
          {!isTodaySelected(date) && <p className="mt-2 text-[12px] text-label">Stand heute, nicht vom gewählten Tag.</p>}
        </Card>
      )}
      <Card title="Bestwerte" info={<p>Beste Leistung aller Zeit je Dauer aus Intervals.icu.{all?.cp != null ? ` Daraus geschätzt: Dauerleistung ${Math.round(all.cp)} W${all.wPrime != null ? ` und eine Reserve darüber von ${(all.wPrime / 1000).toFixed(1).replace('.', ',')} kJ` : ''}.` : ''}</p>}>
        <Grid>
          {BEST.map(([s, l]) => {
            const b = curveAt(all, s)
            const now = curveAt(c42, s)
            if (!b) return null
            return <Tile key={s} k={l} v={String(Math.round(b.v))} unit="W" sub={weight ? `${(b.v / weight).toFixed(1).replace('.', ',')} W/kg` : undefined} now={now ? Math.round((now.v / b.v) * 100) : null} date={b.act ? day.get(b.act) : undefined} color={colors.strain} />
          })}
        </Grid>
      </Card>
    </>
  )
}
