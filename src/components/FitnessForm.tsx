import { useId, useMemo, useState } from 'react'
import { isoDay } from '../api/intervals'
import { useIntervals } from '../api/queries'
import { useScrub } from '../lib/useScrub'
import { useWide } from '../lib/useWide'
import { useWidth } from '../lib/useWidth'
import { tick } from '../lib/haptics'
import { isTodaySelected, useUi } from '../store/uiStore'
import { LINE_S, MITER, colors } from '../theme/tokens'
import { addDaysIso } from '../utils/biometricsEngine'
import { fitLabels, zeroTicks } from '../utils/buckets'
import { coast, fitnessTake, FORM_ZONES, formOf, formZone, type FitPoint, type FormZone } from '../utils/chartCoach'
import { areaUnder, curve, type Pt } from '../utils/curve'
import { NO_CARDIO } from '../utils/load'
import { whatIfBase } from '../utils/whatIf'
import { yearBack } from '../utils/lastYear'
import { Card } from './Card'
import { CoachTake } from './CoachTake'
import { useAdvise } from './extras/useAdvise'
import { Segmented } from './Segmented'

const AHEAD = 7
const ZONE: Record<FormZone, string> = { risk: colors.recRed, build: colors.recGreen, hold: colors.label, fresh: colors.strain, rest: colors.recYellow }
const MON = ['Jan', 'Feb', 'Mär', 'Apr', 'Mai', 'Jun', 'Jul', 'Aug', 'Sep', 'Okt', 'Nov', 'Dez']
const dm = (d: string) => `${+d.slice(8, 10)}.${+d.slice(5, 7)}.`
const full = (d: string) => `${+d.slice(8, 10)}. ${MON[+d.slice(5, 7) - 1]} ${d.slice(0, 4)}`
const n0 = (v: number | null | undefined) => (v == null ? '–' : String(Math.round(v)).replace('-', '−'))
const AX = 11
const GAP = 14

/** zusammenhängende Tage mit Wert; Vorausschau hängt am letzten Tag und wird gestrichelt */
function runs(p: FitPoint[], get: (x: FitPoint) => number | null, at: (i: number, v: number) => Pt) {
  const past: Pt[][] = []
  const next: Pt[] = []
  p.forEach((x, i) => {
    const v = get(x)
    if (v == null) return
    if (x.ahead) next.push(at(i, v))
    else {
      const before = i > 0 && get(p[i - 1]) != null
      if (before) past[past.length - 1].push(at(i, v))
      else past.push([at(i, v)])
      if (p[i + 1]?.ahead) next.push(at(i, v))
    }
  })
  return { past, next }
}

function Chart({ p, prev, cur, setCur }: { p: FitPoint[]; /** Fitness am selben Tag des Vorjahres */ prev: (number | null)[]; cur: number; setCur: (i: number) => void }) {
  const id = useId()
  const big = useWide()
  const [ref, w] = useWidth<HTMLDivElement>()
  const H1 = big ? 210 : 150
  const H2 = big ? 170 : 124
  const L = 30
  const R = 4
  const n = p.length
  const x = (i: number) => L + (i / Math.max(1, n - 1)) * (w - L - R)
  const forms = p.map(formOf)
  const known = forms.filter((v): v is number => v != null)
  const ticks = zeroTicks(Math.max(10, ...p.flatMap((q) => [q.ctl ?? 0, q.atl ?? 0]), ...prev.map((v) => v ?? 0)))
  const top = ticks[ticks.length - 1]
  const y1 = (v: number) => 6 + (1 - v / top) * (H1 - 6)
  const F0 = H1 + GAP
  const lo = Math.min(-16, ...known.map((v) => v - 4))
  const hi = Math.max(24, ...known.map((v) => v + 4))
  const y2 = (v: number) => F0 + (1 - (v - lo) / (hi - lo)) * H2
  const bottom = F0 + H2
  const was = runs(p.map((q, i) => ({ date: q.date, ctl: prev[i], atl: null })), (q) => q.ctl, (i, v) => [x(i), y1(v)]).past
  const ctl = runs(p, (q) => q.ctl, (i, v) => [x(i), y1(v)])
  const atl = runs(p, (q) => q.atl, (i, v) => [x(i), y1(v)])
  const form = runs(p, (q) => (q.ahead ? q.ctl! - q.atl! : formOf(q)), (i, v) => [x(i), y2(v)])
  const bands = FORM_ZONES.map((z) => ({ ...z, a: Math.max(lo, z.lo), b: Math.min(hi, z.hi) })).filter((z) => z.b > z.a)
  // Achse: bis 100 Tage einzelne Tage, darüber der Beginn jedes Monats
  const labels = p.flatMap((q, i) => (n <= 100 ? ((n - 1 - AHEAD - i) % 14 === 0 && !q.ahead ? [{ i, t: dm(q.date) }] : []) : q.date.endsWith('-01') ? [{ i, t: MON[+q.date.slice(5, 7) - 1] }] : []))
  const lw = labels.map((l) => l.t.length * 6.8)
  const lx = labels.map((l, k) => Math.min(w - R - lw[k] / 2, Math.max(L + lw[k] / 2, x(l.i))))
  const show = fitLabels(lx, lw, labels.map((_, k) => labels.length - 1 - k), 8)
  const c = p[cur]
  const said = `${full(c.date)}: Fitness ${n0(c.ctl)}, Ermüdung ${n0(c.atl)}, Form ${n0(forms[cur])}`
  const scrub = useScrub(n, cur, setCur, (f) => Math.round(((f * w - L) / Math.max(1, w - L - R)) * (n - 1)), said)
  const line = { fill: 'none', strokeLinejoin: 'miter' as const, strokeMiterlimit: MITER }
  return (
    <div ref={ref} {...scrub} aria-label="Verlauf von Fitness, Ermüdung und Form" className="cursor-pointer touch-pan-y select-none">
      <svg viewBox={`0 0 ${w} ${bottom + 18}`} width="100%" className="draw num block" aria-hidden>
        <defs>
          <linearGradient id={`${id}f`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor={colors.strain} stopOpacity={0.32} />
            <stop offset="1" stopColor={colors.strain} stopOpacity={0.02} />
          </linearGradient>
          {bands.map((z) => (
            <clipPath key={z.id} id={`${id}${z.id}`}>
              <rect x={L - 2} width={w - L + 2} y={y2(z.b)} height={y2(z.a) - y2(z.b)} />
            </clipPath>
          ))}
        </defs>
        {ticks.map((t) => (
          <g key={t}>
            <line x1={L} x2={w - R} y1={y1(t)} y2={y1(t)} stroke={colors.line} strokeDasharray={t ? '2 4' : undefined} />
            <text x={L - 6} y={y1(t) + 4} textAnchor="end" fontSize={AX} fill={colors.label}>{t}</text>
          </g>
        ))}
        {ctl.past.map((r) => <path key={r[0][0]} d={areaUnder(r, y1(0))} fill={`url(#${id}f)`} />)}
        {was.map((r) => <path key={r[0][0]} data-prev d={curve(r)} {...line} stroke={colors.strain} strokeWidth={LINE_S} opacity={0.55} />)}
        {atl.past.map((r) => <path key={r[0][0]} d={curve(r)} {...line} stroke={colors.violet} strokeWidth={1.2} />)}
        {ctl.past.map((r) => <path key={r[0][0]} d={curve(r)} {...line} stroke={colors.strain} strokeWidth={1.6} />)}
        <path d={curve(atl.next)} {...line} stroke={colors.violet} strokeWidth={1.2} strokeDasharray="3 3" />
        <path d={curve(ctl.next)} {...line} stroke={colors.strain} strokeWidth={1.6} strokeDasharray="3 3" />
        {bands.map((z) => (
          <g key={z.id}>
            <rect x={L} width={w - L - R} y={y2(z.b)} height={y2(z.a) - y2(z.b)} fill={ZONE[z.id]} opacity={0.15} />
            {z.a > lo && <text x={L - 6} y={y2(z.a) + 4} textAnchor="end" fontSize={AX} fill={colors.label}>{n0(z.a)}</text>}
            <g clipPath={`url(#${id}${z.id})`}>
              {form.past.map((r) => <path key={r[0][0]} d={curve(r)} {...line} stroke={ZONE[z.id]} strokeWidth={1.6} />)}
              <path d={curve(form.next)} {...line} stroke={ZONE[z.id]} strokeWidth={1.6} strokeDasharray="3 3" />
            </g>
          </g>
        ))}
        <line x1={x(cur)} x2={x(cur)} y1={4} y2={bottom} stroke={colors.text} strokeWidth={1} opacity={0.55} />
        {labels.map((l, k) => show.has(k) && <text key={l.i} x={lx[k]} y={bottom + 14} textAnchor="middle" fontSize={12} fill={colors.label}>{l.t}</text>)}
      </svg>
    </div>
  )
}

/** Fitness und Ermüdung über der Form mit ihren Bereichen, darunter die Einschätzung vom Coach */
export function FitnessFormCard() {
  const date = useUi((s) => s.date)
  const open = useUi((s) => s.openAnalysis)
  const { data } = useIntervals()
  const advise = useAdvise(date)
  const end = isoDay(date)
  const live = isTodaySelected(date)
  const [range, setRange] = useState(90)
  const [sel, setSel] = useState<string | null>(null)
  const { pts, take } = useMemo(() => {
    const by = new Map((data?.wellness ?? []).map((x) => [x.date, x]))
    const past: FitPoint[] = Array.from({ length: range }, (_, i) => {
      const d = addDaysIso(end, i - range + 1)
      return { date: d, ctl: by.get(d)?.ctl ?? null, atl: by.get(d)?.atl ?? null }
    })
    const first = past.findIndex((q) => q.ctl != null)
    const p = first > 0 ? past.slice(first) : past
    const acts = data?.activities ?? []
    const week = acts.filter((a) => a.date <= end && a.date > addDaysIso(end, -7) && !NO_CARDIO.test(a.type)).reduce((s, a) => s + (a.load ?? 0), 0)
    const base = whatIfBase(acts, data?.wellness ?? [], end)
    return { pts: first < 0 ? [] : live ? [...p, ...coast(p[p.length - 1], AHEAD, addDaysIso)] : p, take: fitnessTake(p, week, base?.perHour ?? null, advise) }
  }, [data, end, range, live, advise])
  if (pts.length < 14) return null
  const ctlBy = new Map((data?.wellness ?? []).map((x) => [x.date, x.ctl ?? null]))
  const prev = pts.map((q) => ctlBy.get(yearBack(q.date)) ?? null)
  const hasPrev = prev.some((v) => v != null && v > 0)
  const at = sel ? pts.findIndex((q) => q.date === sel) : -1
  const cur = at >= 0 ? at : pts.findLastIndex((q) => !q.ahead)
  const c = pts[cur]
  const f = formOf(c)
  const z = f == null ? null : formZone(f)
  const box = 'flex min-h-11 min-w-0 flex-col items-center justify-center rounded-md bg-line/40 px-1 active:bg-line'
  return (
    <Card
      title="Fitness, Ermüdung und Form"
      info={
        <>
          <p>Die Werte kommen aus Intervals.icu. Fitness ist der gewichtete Schnitt deiner Last über etwa 42 Tage, Ermüdung über etwa 7 Tage, Form ist der Unterschied.</p>
          <ul>
            {[...FORM_ZONES].reverse().map((q) => (
              <li key={q.id} className="flex items-center gap-2">
                <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: ZONE[q.id] }} aria-hidden />
                {q.name}: {q.hi === Infinity ? 'über 20' : q.lo === -Infinity ? 'unter −30' : `${n0(q.lo)} bis ${n0(q.hi)}`}
              </li>
            ))}
          </ul>
          <p>Die Grenzen der Bereiche sind eine Faustregel. Gestrichelt sind die nächsten sieben Tage, falls du gar nicht trainierst.</p>
        </>
      }
    >
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <span className="text-[13px] text-label" aria-live="polite">{full(c.date)}{c.ahead ? ' ohne Training' : ''}</span>
        <Segmented label="Zeitraum" value={range} onChange={(v) => (setRange(v), setSel(null))} options={[{ v: 42, t: '42 T' }, { v: 90, t: '3 M' }, { v: 180, t: '6 M' }, { v: 365, t: '1 J' }]} />
      </div>
      <div className="mb-2 grid grid-cols-3 gap-1.5">
        {([['ctl', 'Fitness', c.ctl, colors.strain], ['atl', 'Ermüdung', c.atl, colors.violet], ['tsb', 'Form', f, z ? ZONE[z.id] : colors.label]] as const).map(([k, t, v, col]) => (
          <button key={k} type="button" data-analysis={k} onClick={() => (tick(), open(k))} className={box}>
            <span className="num text-[16px] leading-tight" style={{ color: k === 'tsb' && z?.id === 'hold' ? undefined : col }}>{k === 'tsb' && v != null && v > 0 ? `+${v}` : n0(v)}</span>
            <span className="text-xs leading-tight text-label">{t}</span>
          </button>
        ))}
      </div>
      <Chart p={pts} prev={hasPrev ? prev : pts.map(() => null)} cur={cur} setCur={(i) => setSel(pts[i].date)} />
      <div className="mt-1 flex flex-wrap gap-x-4 gap-y-0.5">
      {hasPrev && (
        <p className="flex items-center gap-1.5 text-[13px] text-label">
          <span className="h-0.5 w-4" style={{ background: colors.strain, opacity: 0.55 }} aria-hidden />
          Fitness im Vorjahr: {n0(prev[cur])}
        </p>
      )}
      {z && (
        <p className="flex items-center gap-1.5 text-[13px] text-label">
          <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: ZONE[z.id] }} aria-hidden />
          Form im Bereich „{z.name}“
        </p>
      )}
      </div>
      <CoachTake t={take} />
    </Card>
  )
}
