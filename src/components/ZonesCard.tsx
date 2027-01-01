import { useMemo, useState } from 'react'
import { isoDay } from '../api/intervals'
import { useIntervals, useSportZones } from '../api/queries'
import { hm } from '../lib/format'
import { useUi } from '../store/uiStore'
import { colors, fadeX } from '../theme/tokens'
import { addDaysIso, type Activity } from '../utils/biometricsEngine'
import { zonesTake } from '../utils/chartCoach'
import { distribution, NO_CARDIO, zonesOf } from '../utils/load'
import { Card } from './Card'
import { CoachTake } from './CoachTake'
import { useAdvise } from './extras/useAdvise'
import { Segmented } from './Segmented'
import { ZoneBars } from './ZoneBars'

type Src = 'all' | 'power' | 'hr'
const WALK = /^(Walk|Hike)$/i
const GET: Record<Src, (a: Activity) => number[] | null> = {
  all: zonesOf,
  power: (a) => (NO_CARDIO.test(a.type) ? null : a.powerZoneSecs),
  hr: (a) => (NO_CARDIO.test(a.type) ? null : a.hrZoneSecs),
}
const sum = (l: Activity[], get: (a: Activity) => number[] | null) =>
  Array.from(l.reduce<number[]>((z, a) => (get(a)?.forEach((s, i) => (z[i] = (z[i] ?? 0) + s)), z), []), (x) => x ?? 0)

/** Zeit in Zonen (kombiniert, Leistung, Puls) und Verteilung der Intensität, darunter die Einschätzung vom Coach */
export function ZonesCard() {
  const date = useUi((s) => s.date)
  const { data } = useIntervals()
  const advise = useAdvise(date)
  const [days, setDays] = useState(28)
  const [want, setSrc] = useState<Src>('all')
  const ride = useSportZones('Ride')
  const run = useSportZones('Run')
  // Pulszeiten mischen Sportarten: Namen nur, wenn Rad und Laufen dieselben haben
  const hrNames = ride?.hrZoneNames && ride.hrZoneNames.join() === run?.hrZoneNames?.join() ? ride.hrZoneNames : null
  const end = isoDay(date)
  const r = useMemo(() => {
    const win = (from: number, to: number) => (data?.activities ?? []).filter((a) => a.date > addDaysIso(end, -from) && a.date <= addDaysIso(end, -to))
    const now = win(days, 0)
    const sport = (l: Activity[]) => l.filter((a) => !WALK.test(a.type))
    const pow = now.filter((a) => GET.power(a)?.some((s) => s > 0))
    return {
      zones: { all: sum(now, GET.all), power: sum(now, GET.power), hr: sum(now, GET.hr) },
      // nur zeigen, wenn jede Einheit mit Watt den Wert mitbringt
      sweet: pow.length && pow.every((a) => a.sweetSec !== undefined) ? pow.reduce((s, a) => s + (a.sweetSec ?? 0), 0) : null,
      d: distribution(now),
      sport: distribution(sport(now)),
      prev: distribution(sport(win(days * 2, days))),
    }
  }, [data, end, days])
  const take = useMemo(() => zonesTake(r.d, r.sport, r.prev, days, advise), [r, days, advise])
  const any = (k: Src) => r.zones[k].some((s) => s > 0)
  const src = any(want) ? want : 'all'
  const srcs = ([['all', 'Alle'], ['power', 'Watt'], ['hr', 'Puls']] as const).filter(([k]) => any(k))
  const total = r.zones[src].reduce((a, b) => a + b, 0)
  const showSweet = src !== 'hr' && r.sweet != null && r.sweet > 0 && total > 0
  return (
    <Card
      to="zones"
      title="Zeit in Zonen"
      info={
        <>
          <p>„Alle“ nimmt für jede Einheit die Wattzonen, wenn ein Wattmesser dabei war, sonst die Pulszonen. So rechnet auch Intervals.icu. Kraft, Workout und Yoga zählen nicht mit.</p>
          <p>Bei 6 oder 7 Zonen sind Zone 1 und 2 locker, 3 und 4 mittel, der Rest hart. Bei 5 Zonen ist nur Zone 3 mittel, bei weniger nur Zone 1 locker und Zone 2 mittel. Der Sweet Spot überschneidet sich mit Zone 3 und 4 und zählt deshalb nicht zur Summe.</p>
          {r.d.pi != null && <p>Polarisations-Index nach Treff: {r.d.pi.toFixed(2).replace('.', ',')}, ab 2 gilt ein Training als polarisiert.</p>}
        </>
      }
    >
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <Segmented label="Zeitraum" value={days} onChange={setDays} options={[{ v: 28, t: '4 W' }, { v: 84, t: '12 W' }, { v: 365, t: '1 J' }]} />
        {srcs.length > 1 && <Segmented label="Grundlage" value={src} onChange={setSrc} options={srcs.map(([v, t]) => ({ v, t }))} />}
      </div>
      <ZoneBars secs={total ? r.zones[src] : null} names={src === 'power' ? ride?.powerZoneNames : src === 'hr' ? hrNames : null} />
      {showSweet && (
        <div className="mt-2 text-xs">
          <div className="mb-0.5 flex items-baseline justify-between gap-2">
            <span className="text-label">davon Sweet Spot</span>
            <span className="num shrink-0">{hm(r.sweet)} <span className="font-normal text-label">· {Math.round((r.sweet! / total) * 100)} %</span></span>
          </div>
          <span className="block h-2 overflow-hidden rounded-full bg-line">
            <span className="tone block h-full rounded-full" style={{ width: `${(r.sweet! / total) * 100}%`, background: fadeX(colors.recYellow) }} />
          </span>
        </div>
      )}
      {r.d.model !== 'zu wenig Daten' && (
        <div className="mt-4 border-t border-line pt-3">
          <p className="mb-2 flex flex-wrap items-baseline justify-between gap-x-2 text-[14px]">
            <span className="font-bold">Verteilung der Intensität</span>
            <span className="text-[13px] text-label">{r.d.model}</span>
          </p>
          <div className="flex h-3.5 gap-0.5 overflow-hidden rounded-full" aria-hidden>
            {([[r.d.low, colors.recGreen], [r.d.mid, colors.recYellow], [r.d.high, colors.recRed]] as const).map(([v, c]) => v >= 0.005 && <span key={c} className="tone h-full" style={{ width: `${v * 100}%`, background: c }} />)}
          </div>
          <p className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-[13px] text-label">
            {([['locker', r.d.low, colors.recGreen], ['mittel', r.d.mid, colors.recYellow], ['hart', r.d.high, colors.recRed]] as const).map(([t, v, c]) => (
              <span key={t} className="flex items-center gap-1.5 whitespace-nowrap">
                <span className="h-2 w-2 rounded-full" style={{ background: c }} aria-hidden />
                {t} <span className="num text-text">{Math.round(v * 100)} %</span>
              </span>
            ))}
          </p>
        </div>
      )}
      <CoachTake t={take} />
    </Card>
  )
}
