/** Alles zum Training einer Sportart: Summen gegen den Zeitraum davor, Verlauf, Einheiten */
import { useMemo, useState } from 'react'
import { isoDay } from '../api/intervals'
import { useIntervals } from '../api/queries'
import { go, type Goal } from '../lib/go'
import { hm, typeDe } from '../lib/format'
import { tick } from '../lib/haptics'
import { useUi } from '../store/uiStore'
import { colors } from '../theme/tokens'
import { toBuckets, unitFor, zeroTicks } from '../utils/buckets'
import { addDaysIso, activityLoad, type Activity } from '../utils/biometricsEngine'
import { SPORT_RE, type SportId } from '../utils/sport'
import { nb } from '../utils/nb'
import { Card } from './Card'
import { HistoryChart } from './HistoryChart'
import { Segmented } from './Segmented'
import { ChevronRight } from 'lucide-react'

const RANGES = [{ v: 7, t: '7 T' }, { v: 30, t: '30 T' }, { v: 90, t: '90 T' }, { v: 365, t: '1 J' }]
const int = (v: number) => Math.round(v).toLocaleString('de-DE')
const num = (v: number) => (v >= 100 ? int(v) : v.toFixed(1).replace('.', ','))
const dm = (d: string) => `${d.slice(8, 10)}.${d.slice(5, 7)}.`
const sum = (l: Activity[], f: (a: Activity) => number | null | undefined) => l.reduce((s, a) => s + (f(a) ?? 0), 0)
const PAGE = 10

export function TrainView({ sport }: { sport?: SportId }) {
  const end = isoDay(useUi((s) => s.date))
  const all = useIntervals().data?.activities
  const openWorkout = useUi((s) => s.openWorkout)
  const [len, setLen] = useState(30)
  const [show, setShow] = useState(PAGE)
  const [pick, setPick] = useState<string | null>(null)
  const r = useMemo(() => {
    const own = (all ?? []).filter((a) => a.date <= end && (!sport || SPORT_RE[sport].test(a.type)))
    const from = addDaysIso(end, -len)
    const now = own.filter((a) => a.date > from).sort((a, b) => b.start.localeCompare(a.start))
    const before = own.filter((a) => a.date > addDaysIso(from, -len) && a.date <= from)
    const secs = new Map<string, number>()
    for (const a of now) secs.set(a.date, (secs.get(a.date) ?? 0) + (a.durationSec ?? 0))
    const days = Array.from({ length: len }, (_, i) => addDaysIso(end, i - len + 1)).map((date) => ({ date, v: (secs.get(date) ?? 0) / 3600 }))
    return { now, before, slots: toBuckets(days, unitFor(len, len), 'sum', true) }
  }, [all, end, len, sport])
  const sums: [string, (l: Activity[]) => number, (v: number) => string, Goal?][] = [
    ['Einheiten', (l) => l.length, int],
    ['Zeit', (l) => sum(l, (a) => a.durationSec), (v) => `${hm(v)} h`],
    ['Strecke', (l) => sum(l, (a) => a.distanceM) / 1000, (v) => `${num(v)} km`],
    ['Höhenmeter', (l) => sum(l, (a) => a.elevationM), (v) => `${int(v)} m`],
    ['Trainingslast', (l) => sum(l, activityLoad), int, 'load'],
    ['Kalorien', (l) => sum(l, (a) => a.kcal), (v) => `${int(v)} kcal`, 'kcal'],
  ]
  const values = r.slots.map((b) => b.v)
  const ticks = zeroTicks(Math.max(0.5, ...values.map((v) => v ?? 0)))
  const at = r.slots.findIndex((b) => b.from === pick)
  const sel = at < 0 ? r.slots.length - 1 : at
  return (
    <div className="space-y-2.5">
      <div className="flex justify-center"><Segmented label="Zeitraum" value={len} onChange={(v) => (setLen(v), setShow(PAGE))} options={RANGES} /></div>
      <Card title={len === 365 ? 'Letzte 12 Monate' : `Letzte ${len} Tage`} info={<p>Prozent zeigen den Abstand zu den {len === 365 ? '12 Monaten' : `${len} Tagen`} davor.</p>}>
        <div className="grid grid-cols-3 gap-x-2 gap-y-2.5">
          {sums.flatMap(([k, f, show, to]) => {
            const [v, p] = [f(r.now), f(r.before)]
            if (!v && !p) return []
            const d = p > 0 ? Math.round((v / p - 1) * 100) : null
            return [
              <div key={k} {...(to ? go(to) : {})}>
                <p className="text-[12px] text-label">{k}</p>
                <p className="num text-[17px] leading-tight whitespace-nowrap">{nb(show(v))}</p>
                <p className="num text-[12px] text-label">{d == null ? '\u00a0' : `${d > 0 ? '▲ ' : d < 0 ? '▼ ' : ''}${Math.abs(d)} %`}</p>
              </div>,
            ]
          })}
        </div>
        {r.now.length === 0 && r.before.length === 0 && <p className="text-sm text-label">In diesem Zeitraum gibt es kein Training.</p>}
      </Card>
      {r.now.length > 0 && (
        <Card title="Trainingszeit in Stunden">
          <p className="mb-1 text-[13px]"><span className="text-label">{r.slots[sel].full}: </span><span className="num">{hm((values[sel] ?? 0) * 3600)} h</span></p>
          <HistoryChart label="Trainingszeit im Verlauf" slots={r.slots} sel={sel} onSel={(i) => setPick(r.slots[i].from)} height={150} series={[{ label: 'Stunden', kind: 'bar', values, color: colors.strain, fmt: (v) => (v ? v.toFixed(1).replace('.', ',') : ''), axis: (v) => String(v).replace('.', ','), ticks, lo: 0, hi: ticks[ticks.length - 1] }]} />
        </Card>
      )}
      {r.now.length > 0 && (
        <Card title="Einheiten">
          <ul className="-my-1 divide-y divide-line">
            {r.now.slice(0, show).map((a) => (
              <li key={a.id}>
                <button type="button" onClick={() => (tick(), openWorkout(a.id))} className="flex min-h-12 w-full items-center gap-2 py-2 text-left active:bg-line/40">
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-semibold">{a.name || typeDe(a.type)}</span>
                    <span className="block text-xs text-label">{dm(a.date)} · {nb(`${hm(a.durationSec)} h`)}{a.distanceM ? ` · ${nb(`${num(a.distanceM / 1000)} km`)}` : ''}{a.avgHr ? ` · ${nb(`${Math.round(a.avgHr)} bpm`)}` : ''}</span>
                  </span>
                  <ChevronRight size={16} className="shrink-0 text-label" aria-hidden />
                </button>
              </li>
            ))}
          </ul>
          {r.now.length > show && <button type="button" onClick={() => (tick(), setShow(show + 20))} className="mt-2 min-h-11 w-full rounded-md border border-line text-[13px] font-semibold active:bg-line">Mehr anzeigen ({r.now.length - show})</button>}
        </Card>
      )}
    </div>
  )
}
