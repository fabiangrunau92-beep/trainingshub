import { go } from '../lib/go'
import { Grid, Tile } from '../components/RecordTile'
import { useUi } from '../store/uiStore'
import { useMemo } from 'react'
import { Medal, Mountain, Trophy } from 'lucide-react'
import { useIntervals, usePaceCurves, usePowerCurves } from '../api/queries'
import type { PaceCurve, PowerCurve } from '../api/intervals'
import { InfoLine } from '../components/Info'
import { Card } from '../components/Card'
import { Sections } from '../components/Sections'
import { ProfileCard } from '../components/ProfileCard'
import { VerseLine } from '../components/Faith'
import { alpha, colors } from '../theme/tokens'
import { lastWeight } from '../utils/fitness'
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

const split = (s: string): [string, string] => {
  const m = s.match(/^(.*?)\s([a-zA-Z/%]+)$/)
  return m ? [m[1], m[2]] : [s, '']
}

const RecList = ({ l, color }: { l: Rec[]; color: string }) => (
  <Grid>
    {l.map((r) => {
      const [v, u] = split(fmt(r.v, r.unit))
      return <Tile key={r.k} to={r.actId ? () => useUi.getState().openWorkout(r.actId!) : 'train'} k={r.k} v={v} unit={u} date={r.date} color={color} />
    })}
  </Grid>
)

const CHAPTERS = [
  { id: 'all', title: 'Wie nah bist du an deiner Bestform?' },
  { id: 'ride', title: 'Was war auf dem Rad drin?' },
  { id: 'run', title: 'Was war beim Laufen drin?' },
]

/** Bestleistungen über die gesamte Historie (Intervals) */
export function Records() {
  const { data } = useIntervals()
  const hidden = data?.hidden?.length ?? 0
  const { data: pow } = usePowerCurves()
  const { data: pace } = usePaceCurves()
  const rec = useMemo(() => (data ? records(data.activities, data.wellness) : null), [data])
  const byId = useMemo(() => new Map((data?.activities ?? []).map((a) => [a.id, a.date])), [data])
  if (!rec) return null
  const pAll = allOf(pow)
  const pNow = pow?.find((c) => /42/.test(c.id) || /42/.test(c.label)) ?? pow?.[0]
  // W/kg immer mit dem Gewicht von damals
  const kgAt = (d: string | undefined) => (d && data ? lastWeight(data.wellness, d) : null)
  const rAll = allOf(pace)
  const runRows = RUN.map(([m, l]) => ({ l, b: runBest(rAll, m) })).filter((x) => x.b)
  const powRows = POW.map(([s, l]) => ({ l, b: powBest(pAll, s) })).filter((x) => x.b)
  const peak = rec.form.peak
  return (
    <Sections
      page="records"
      title="Rekorde"
      chapters={CHAPTERS}
      items={[
        !!peak && { id: 'peak', ch: 'all', title: 'Höchste Fitness', node: (
        <div {...go('ctl')} className="card relative cursor-pointer overflow-hidden px-3.5 py-3" style={{ borderColor: alpha(colors.recYellow, 40), background: `radial-gradient(120% 90% at 90% 0%, ${alpha(colors.recYellow, 20)}, transparent 60%), var(--color-card)` }}>
          <div className="flex items-center gap-3">
            <Trophy size={40} style={{ color: colors.recYellow }} aria-hidden />
            <div className="flex-1">
              <p className="text-[13px] font-semibold" style={{ color: colors.recYellow }}>Höchste Fitness</p>
              <p className="num text-2xl">{peak.v.toFixed(1).replace('.', ',')} <span className="text-xs text-label">Punkte · {dmy(peak.date)}</span></p>
              {rec.form.now != null && peak.v > 0 && (
                <>
                  <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-line">
                    <div className="h-full rounded-full" style={{ width: `${Math.min(100, (rec.form.now / peak.v) * 100)}%`, background: colors.recYellow }} />
                  </div>
                  <p className="mt-0.5 text-xs text-label">Jetzt {Math.round((rec.form.now / peak.v) * 100)} % davon</p>
                </>
              )}
            </div>
          </div>
        </div>
        ) },
        rec.all.length > 0 && { id: 'all', ch: 'all', title: 'Allzeit-Rekorde', node: <Card title="Über alle Sportarten"><RecList l={rec.all} color={colors.recYellow} /></Card> },
        { id: 'totals', ch: 'all', title: 'Insgesamt', node: (
        <div className="space-y-2.5">
      <div className="grid grid-cols-3 gap-2 text-center">
        {[
          ['Einheiten', rec.totals.n.toLocaleString('de-DE')],
          ['Stunden', Math.round(rec.totals.h).toLocaleString('de-DE')],
          ['Kilometer', Math.round(rec.totals.km).toLocaleString('de-DE')],
        ].map(([k, v]) => (
          <div key={k} {...go('train')} className="cursor-pointer rounded-xl border border-line p-2 active:bg-line/50">
            <p className="num text-lg">{v}</p>
            <p className="text-[12px] text-label">{k}</p>
          </div>
        ))}
      </div>
      {rec.totals.since && <p className="paper -mt-1 mx-auto text-center text-[12px] text-label">seit {dmy(rec.totals.since)} · Intervals</p>}
      {!!hidden && (
        <InfoLine of="Fehlende Einheiten aus Strava" line={hidden === 1 ? '1 Einheit aus Strava fehlt hier' : `${hidden} Einheiten aus Strava fehlen hier`}>
          <p>Intervals darf Daten, die von Strava kommen, nicht an andere Apps weitergeben. Strecke, Dauer und Rekorde dieser Einheiten fehlen deshalb, in deinen Fitnesspunkten sind sie enthalten.</p>
          <p>Zurück kommen sie, wenn du die Originaldateien aus deinem Strava-Export bei Intervals hochlädst.</p>
        </InfoLine>
      )}
        </div>
        ) },
        powRows.length > 0 && { id: 'power', ch: 'ride', title: 'Rad: beste Leistung', node: (
        <Card title="Beste Leistung" action={<Medal size={14} style={{ color: colors.strain }} aria-hidden />}>
          <Grid>
            {powRows.map(({ l, b }) => {
              const s = POW.find((x) => x[1] === l)![0]
              const cur = powBest(pNow, s)
              const kg = kgAt(b!.act ? byId.get(b!.act) : undefined)
              return <Tile key={l} to={b!.act && byId.has(b!.act) ? () => useUi.getState().openWorkout(b!.act!) : 'power'} k={l} v={`${Math.round(b!.w)}`} unit="W" sub={kg ? `${(b!.w / kg).toFixed(1).replace('.', ',')} W/kg` : undefined} now={cur && pNow !== pAll ? Math.round((cur.w / b!.w) * 100) : null} date={b!.act ? byId.get(b!.act) : undefined} color={colors.strain} />
            })}
          </Grid>
        </Card>
        ) },
        { id: 'power-now', ch: 'ride', title: 'Rad: Watt je Dauer', node: <ProfileCard sport="ride" /> },
        rec.ride.length > 0 && { id: 'ride', ch: 'ride', title: 'Rad: Rekorde', node: <Card title="Strecke, Dauer und Tempo" action={<Mountain size={14} className="text-label" aria-hidden />}><RecList l={rec.ride} color={colors.strain} /></Card> },
        runRows.length > 0 && { id: 'pace', ch: 'run', title: 'Laufen: Bestzeiten', node: (
        <Card title="Bestzeiten" action={<Medal size={14} style={{ color: colors.recGreen }} aria-hidden />}>
          <Grid>
            {runRows.map(({ l, b }) => {
              const m = RUN.find((x) => x[1] === l)![0]
              const sp = b!.t / (m / 1000)
              return <Tile key={l} to={b!.act && byId.has(b!.act) ? () => useUi.getState().openWorkout(b!.act!) : 'pace'} k={l} v={clock(b!.t)} sub={`${clock(sp)} /km`} date={b!.act ? byId.get(b!.act) : undefined} color={colors.recGreen} />
            })}
          </Grid>
        </Card>
        ) },
        { id: 'pace-now', ch: 'run', title: 'Laufen: Zeit je Strecke', node: <ProfileCard sport="run" /> },
        rec.run.length > 0 && { id: 'run', ch: 'run', title: 'Laufen: Rekorde', node: <Card title="Strecke und Dauer"><RecList l={rec.run} color={colors.recGreen} /></Card> },
        { id: 'verse', title: 'Vers', last: true, node: <VerseLine th={['patience', 'effort']} /> },
      ]}
    />
  )
}
