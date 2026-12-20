import { useMemo } from 'react'
import { Medal, Mountain, Trophy } from 'lucide-react'
import { useIntervals, usePaceCurves, usePowerCurves } from '../api/queries'
import type { PaceCurve, PowerCurve } from '../api/intervals'
import { Card } from '../components/Card'
import { VerseLine } from '../components/Faith'
import { colors } from '../theme/tokens'
import { clock, records, type Rec } from '../utils/records'

const dmy = (iso: string) => `${iso.slice(8, 10)}.${iso.slice(5, 7)}.${iso.slice(2, 4)}`
const fmt = (v: number, unit: string) => `${unit === 'km' || unit === 'h' || unit === 'km/h' ? v.toFixed(1).replace('.', ',') : Math.round(v).toLocaleString('de-DE')}${unit ? ' ' + unit : ''}`
const RUN = [
  [400, '400 m'],
  [1000, '1 km'],
  [1609.34, '1 Meile'],
  [5000, '5 km'],
  [10000, '10 km'],
  [21097.5, 'Halbmarathon'],
  [42195, 'Marathon'],
] as const
const POW = [
  [5, '5 s'],
  [60, '1 min'],
  [300, '5 min'],
  [1200, '20 min'],
  [3600, '60 min'],
] as const

const allOf = <T extends { id: string; label: string }>(l?: T[]) => l?.find((c) => c.id === 'all' || /all|gesamt/i.test(c.label)) ?? l?.at(-1)

function runBest(c: PaceCurve | undefined, m: number) {
  if (!c) return null
  const i = c.distance.findIndex((d) => Math.abs(d - m) / m < 0.01)
  return i >= 0 && c.secs[i] > 0 ? { t: c.secs[i], act: c.activityId[i] } : null
}
function powBest(c: PowerCurve | undefined, s: number) {
  if (!c) return null
  const i = c.secs.indexOf(s)
  return i >= 0 && c.watts[i] > 0 ? { w: c.watts[i], act: c.activityId[i] } : null
}

function Row({ k, v, date, top }: { k: string; v: string; date?: string; top?: boolean }) {
  return (
    <li className="grid grid-cols-[1fr_auto_4.2rem] items-baseline gap-2 text-sm">
      <span className="text-label">{k}</span>
      <span className="num" style={top ? { color: '#E3B05F' } : undefined}>{v}</span>
      <span className="text-right text-[10px] text-label">{date ? dmy(date) : ''}</span>
    </li>
  )
}

const RecList = ({ l }: { l: Rec[] }) => (
  <ul className="space-y-1.5">
    {l.map((r) => (
      <Row key={r.k} k={r.k} v={fmt(r.v, r.unit)} date={r.date} />
    ))}
  </ul>
)

/** Bestleistungen über die gesamte Historie (Intervals) */
export function Records() {
  const { data } = useIntervals()
  const { data: pow } = usePowerCurves()
  const { data: pace } = usePaceCurves()
  const rec = useMemo(() => (data ? records(data.activities, data.wellness) : null), [data])
  const byId = useMemo(() => new Map((data?.activities ?? []).map((a) => [a.id, a.date])), [data])
  if (!rec) return null
  const pAll = allOf(pow)
  const rAll = allOf(pace)
  const runRows = RUN.map(([m, l]) => ({ l, b: runBest(rAll, m) })).filter((x) => x.b)
  const powRows = POW.map(([s, l]) => ({ l, b: powBest(pAll, s) })).filter((x) => x.b)
  const peak = rec.form.peak
  return (
    <div className="space-y-3">
      {peak && (
        <div className="relative overflow-hidden rounded-2xl border p-4" style={{ borderColor: '#E3B05F66', background: 'radial-gradient(120% 90% at 90% 0%, #E3B05F33, transparent 60%), var(--color-card)' }}>
          <div className="flex items-center gap-3">
            <Trophy size={40} style={{ color: '#E3B05F' }} aria-hidden />
            <div className="flex-1">
              <p className="text-[10px] font-bold tracking-[0.2em]" style={{ color: '#E3B05F' }}>HÖCHSTE FITNESSFORM</p>
              <p className="num text-2xl">{peak.v.toFixed(1).replace('.', ',')} <span className="text-xs text-label">Punkte · {dmy(peak.date)}</span></p>
              {rec.form.now != null && (
                <>
                  <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-line">
                    <div className="h-full rounded-full" style={{ width: `${Math.min(100, (rec.form.now / peak.v) * 100)}%`, background: '#E3B05F' }} />
                  </div>
                  <p className="mt-0.5 text-[11px] text-label">Jetzt {Math.round((rec.form.now / peak.v) * 100)} % davon</p>
                </>
              )}
            </div>
          </div>
        </div>
      )}
      <div className="grid grid-cols-3 gap-2 text-center">
        {[
          ['Einheiten', rec.totals.n.toLocaleString('de-DE')],
          ['Stunden', Math.round(rec.totals.h).toLocaleString('de-DE')],
          ['Kilometer', Math.round(rec.totals.km).toLocaleString('de-DE')],
        ].map(([k, v]) => (
          <div key={k} className="rounded-xl border border-line p-2">
            <p className="num text-lg">{v}</p>
            <p className="text-[10px] text-label">{k}</p>
          </div>
        ))}
      </div>
      {rec.totals.since && <p className="-mt-1 text-center text-[10px] text-label">seit {dmy(rec.totals.since)} · Intervals</p>}
      {powRows.length > 0 && (
        <Card title="Rad · Leistung" action={<Medal size={14} style={{ color: colors.strain }} aria-hidden />}>
          <ul className="space-y-1.5">
            {powRows.map(({ l, b }) => (
              <Row key={l} k={l} v={`${Math.round(b!.w)} W`} date={b!.act ? byId.get(b!.act) : undefined} />
            ))}
          </ul>
        </Card>
      )}
      {runRows.length > 0 && (
        <Card title="Lauf · Bestzeiten" action={<Medal size={14} style={{ color: colors.recGreen }} aria-hidden />}>
          <ul className="space-y-1.5">
            {runRows.map(({ l, b }) => (
              <Row key={l} k={l} v={clock(b!.t)} date={b!.act ? byId.get(b!.act) : undefined} />
            ))}
          </ul>
        </Card>
      )}
      {rec.ride.length > 0 && (
        <Card title="Rad · Rekorde" action={<Mountain size={14} className="text-label" aria-hidden />}>
          <RecList l={rec.ride} />
        </Card>
      )}
      {rec.run.length > 0 && (
        <Card title="Lauf · Rekorde">
          <RecList l={rec.run} />
        </Card>
      )}
      <VerseLine t="Lasset uns laufen durch Geduld in dem Kampf, der uns verordnet ist." r="Hebräer 12,1" />
      {rec.all.length > 0 && (
        <Card title="Allgemein">
          <RecList l={rec.all} />
        </Card>
      )}
    </div>
  )
}
