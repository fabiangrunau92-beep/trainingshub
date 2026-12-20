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

/** Rekord-Kachel: Bezeichnung, großer Wert, Datum, optional Anteil „jetzt“ */
function Tile({ k, v, unit, date, sub, color, now }: { k: string; v: string; unit?: string; date?: string; sub?: string; color: string; now?: number | null }) {
  return (
    <li className="relative overflow-hidden rounded-md border border-line bg-bg/30 p-2.5">
      <span className="absolute inset-x-0 top-0 h-0.5" style={{ background: color }} />
      <p className="text-[11.5px] leading-tight text-label">{k}</p>
      <p className="num mt-0.5 text-xl leading-tight">
        {v}
        {unit && <span className="ml-1 text-xs text-label">{unit}</span>}
      </p>
      {sub && <p className="num text-[11px]" style={{ color }}>{sub}</p>}
      {now != null && (
        <div className="mt-1.5">
          <div className="h-1 rounded-sm bg-line">
            <div className="h-full rounded-sm" style={{ width: `${Math.min(100, now)}%`, background: color }} />
          </div>
          <p className="mt-0.5 text-[10.5px] text-label">jetzt {now} %</p>
        </div>
      )}
      {date && <p className="mt-1 text-[10.5px] text-label">{dmy(date)}</p>}
    </li>
  )
}

const Grid = ({ children }: { children: React.ReactNode }) => <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3">{children}</ul>

const split = (s: string): [string, string] => {
  const m = s.match(/^(.*?)\s([a-zA-Z/%]+)$/)
  return m ? [m[1], m[2]] : [s, '']
}

const RecList = ({ l, color }: { l: Rec[]; color: string }) => (
  <Grid>
    {l.map((r) => {
      const [v, u] = split(fmt(r.v, r.unit))
      return <Tile key={r.k} k={r.k} v={v} unit={u} date={r.date} color={color} />
    })}
  </Grid>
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
  const pNow = pow?.find((c) => /42/.test(c.id) || /42/.test(c.label)) ?? pow?.[0]
  const kg = data?.wellness.filter((w) => w.weight).at(-1)?.weight ?? null
  const rAll = allOf(pace)
  const runRows = RUN.map(([m, l]) => ({ l, b: runBest(rAll, m) })).filter((x) => x.b)
  const powRows = POW.map(([s, l]) => ({ l, b: powBest(pAll, s) })).filter((x) => x.b)
  const peak = rec.form.peak
  return (
    <div className="space-y-3">
      {peak && (
        <div className="relative overflow-hidden rounded-xl border p-4" style={{ borderColor: '#E3B05F66', background: 'radial-gradient(120% 90% at 90% 0%, #E3B05F33, transparent 60%), var(--color-card)' }}>
          <div className="flex items-center gap-3">
            <Trophy size={40} style={{ color: '#E3B05F' }} aria-hidden />
            <div className="flex-1">
              <p className="text-[11px] font-bold tracking-[0.2em]" style={{ color: '#E3B05F' }}>HÖCHSTE FITNESSFORM</p>
              <p className="num text-2xl">{peak.v.toFixed(1).replace('.', ',')} <span className="text-xs text-label">Punkte · {dmy(peak.date)}</span></p>
              {rec.form.now != null && (
                <>
                  <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-line">
                    <div className="h-full rounded-full" style={{ width: `${Math.min(100, (rec.form.now / peak.v) * 100)}%`, background: '#E3B05F' }} />
                  </div>
                  <p className="mt-0.5 text-xs text-label">Jetzt {Math.round((rec.form.now / peak.v) * 100)} % davon</p>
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
            <p className="text-[11px] text-label">{k}</p>
          </div>
        ))}
      </div>
      {rec.totals.since && <p className="-mt-1 text-center text-[11px] text-label">seit {dmy(rec.totals.since)} · Intervals</p>}
      {rec.all.length > 0 && (
        <Card title="Allzeit-Rekorde">
          <RecList l={rec.all} color="#E3B05F" />
        </Card>
      )}
      {powRows.length > 0 && (
        <Card title="Rad · Leistung" action={<Medal size={14} style={{ color: colors.strain }} aria-hidden />}>
          <Grid>
            {powRows.map(({ l, b }) => {
              const s = POW.find((x) => x[1] === l)![0]
              const cur = powBest(pNow, s)
              return <Tile key={l} k={l} v={`${Math.round(b!.w)}`} unit="W" sub={kg ? `${(b!.w / kg).toFixed(1).replace('.', ',')} W/kg` : undefined} now={cur && pNow !== pAll ? Math.round((cur.w / b!.w) * 100) : null} date={b!.act ? byId.get(b!.act) : undefined} color={colors.strain} />
            })}
          </Grid>
        </Card>
      )}
      {runRows.length > 0 && (
        <Card title="Lauf · Bestzeiten" action={<Medal size={14} style={{ color: colors.recGreen }} aria-hidden />}>
          <Grid>
            {runRows.map(({ l, b }) => {
              const m = RUN.find((x) => x[1] === l)![0]
              const sp = b!.t / (m / 1000)
              return <Tile key={l} k={l} v={clock(b!.t)} sub={`${Math.floor(sp / 60)}:${String(Math.round(sp % 60)).padStart(2, '0')} /km`} date={b!.act ? byId.get(b!.act) : undefined} color={colors.recGreen} />
            })}
          </Grid>
        </Card>
      )}
      {rec.ride.length > 0 && (
        <Card title="Rad · Rekorde" action={<Mountain size={14} className="text-label" aria-hidden />}>
          <RecList l={rec.ride} color={colors.strain} />
        </Card>
      )}
      {rec.run.length > 0 && (
        <Card title="Lauf · Rekorde">
          <RecList l={rec.run} color={colors.recGreen} />
        </Card>
      )}
      <VerseLine t="Lasset uns laufen durch Geduld in dem Kampf, der uns verordnet ist." r="Hebräer 12,1" />
    </div>
  )
}
