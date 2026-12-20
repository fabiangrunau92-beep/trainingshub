import { useShallow } from 'zustand/react/shallow'
import { useState } from 'react'
import { useIntervals, useSportZones } from '../api/queries'
import { Segmented } from './Segmented'
import { de1, hm, typeDe } from '../lib/format'
import { useUi } from '../store/uiStore'
import { activityLoad, strainFromLoad } from '../utils/biometricsEngine'
import { colors } from '../theme/tokens'
import { RouteMap } from './RouteMap'
import { ZoneBars } from './ZoneBars'
import { compareActivity } from '../utils/actCompare'
import { Sheet } from './Sheet'

const de2 = (v: number) => v.toFixed(2).replace('.', ',')
const pace = (mps: number) => {
  const sec = Math.round(1000 / mps)
  return `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`
}

export function WorkoutSheet() {
  const { workoutId, openWorkout } = useUi(useShallow((s) => ({ workoutId: s.workoutId, openWorkout: s.openWorkout })))
  const { data } = useIntervals()
  const a = data?.activities.find((x) => x.id === workoutId) ?? null
  const load = a ? activityLoad(a) : null
  const sz = useSportZones(a?.type)
  const cmp = a ? compareActivity(a, data?.activities ?? []) : null
  const hasPower = !!a?.powerZoneSecs?.some((s) => s > 0)
  const [pick, setMode] = useState<'hr' | 'pw' | null>(null)
  // mit Leistungsmesser standardmäßig Watt: Leistung ist bei Rad-Einheiten die verlässlichere Zonengrundlage
  const mode = pick ?? (hasPower ? 'pw' : 'hr')
  const showPw = hasPower && mode === 'pw'
  // Puls unplausibel niedrig für die Leistung (IF ≥ 0,65, Ø-Puls < 65 % LTHR): Messung vermutlich lückenhaft
  const lthr = sz?.lthr ?? null
  const hrSuspect = !!(a?.intensity && a.intensity >= 65 && a.avgHr && lthr && a.avgHr < 0.65 * lthr)
  const stats: [string, string][] = a
    ? [
        ['Strain', load != null ? de1(strainFromLoad(load)) : '–'],
        ['Dauer', `${hm(a.durationSec)} h`],
        ['Distanz', a.distanceM ? `${de1(a.distanceM / 1000)} km` : '–'],
        ['Load', load != null ? String(Math.round(load)) : '–'],
        ['Ø Puls', a.avgHr ? `${Math.round(a.avgHr)} bpm` : '–'],
        ['Max Puls', a.maxHr ? `${Math.round(a.maxHr)} bpm` : '–'],
        ['Kalorien', a.kcal ? `${Math.round(a.kcal)} kcal` : '–'],
        ['Fitnesspunkte', load != null ? `+${de1(load / 42)}` : '–'],
        ...(([
          a.avgSpeed ? (['Tempo', /Run|Walk|Hike/.test(a.type) ? `${pace(a.avgSpeed)} /km` : `${de1(a.avgSpeed * 3.6)} km/h`] as [string, string]) : null,
          a.elevationM ? (['Höhenmeter', `${Math.round(a.elevationM)} m`] as [string, string]) : null,
          a.avgWatts ? (['Ø Leistung', `${Math.round(a.avgWatts)} W`] as [string, string]) : null,
          a.np ? (['Normalized Power', `${Math.round(a.np)} W`] as [string, string]) : null,
          a.intensity ? (['Intensität (IF)', de2(a.intensity / 100)] as [string, string]) : null,
          a.ef ? (['Efficiency Factor', de2(a.ef)] as [string, string]) : null,
        ] as ([string, string] | null)[]).filter((x): x is [string, string] => x != null)),
      ]
    : []
  return (
    <Sheet open={!!a} onClose={() => openWorkout(null)} title={a ? a.name || typeDe(a.type) : ''}>
      {a && (
        <>
          <p className="mb-2 text-xs text-label">{typeDe(a.type)} · {a.date.split('-').reverse().join('.')} · {a.start.slice(11, 16)}</p>
          <RouteMap id={a.id} />
          <dl className="mb-4 grid grid-cols-3 gap-1.5">
            {stats.filter(([, v]) => v !== '–').map(([k, v]) => (
              <div key={k} className="rounded-lg border border-line px-2 py-1.5">
                <dt className="truncate text-[11px] text-label">{k}</dt>
                <dd className="num text-sm">{v}</dd>
              </div>
            ))}
          </dl>
          {cmp && cmp.items.length > 0 && (
            <div className="mb-4 rounded-lg border border-line p-3">
              <div className="mb-2 flex items-baseline justify-between">
                <h3 className="label">Vergleich</h3>
                <span className="text-[11px] text-label">mit Ø der letzten {cmp.n} {typeDe(a.type)}-Einheiten</span>
              </div>
              {cmp.headline && <p className="mb-2 text-[13px] font-semibold">{cmp.headline}</p>}
              <ul className="space-y-1.5">
                {cmp.items.map((i) => {
                  const c = i.good === true ? colors.recGreen : i.good === false ? colors.recRed : colors.strain
                  const w = Math.min(50, Math.abs(i.rel) * 100)
                  return (
                    <li key={i.k} className="grid grid-cols-[76px_1fr_52px] items-center gap-2 text-xs">
                      <span className="text-label">{i.label}</span>
                      <span className="relative h-1.5 rounded-sm bg-line">
                        <span className="absolute top-[-2px] left-1/2 h-[10px] w-px bg-label/70" />
                        <span className="absolute inset-y-0 rounded-sm" style={{ background: c, width: `${w}%`, left: i.rel >= 0 ? '50%' : `${50 - w}%` }} />
                      </span>
                      <span className="num text-right whitespace-nowrap" style={{ color: c }}>
                        {i.rel >= 0 ? '+' : '−'}
                        {Math.round(Math.abs(i.rel) * 100)} %
                      </span>
                    </li>
                  )
                })}
              </ul>
            </div>
          )}
          <div className="mb-2 flex items-center justify-between">
            <h3 className="label">{showPw ? 'Leistungszonen' : 'Herzfrequenz-Zonen'}</h3>
            {hasPower && <Segmented label="Zonenart" value={mode} onChange={setMode} options={[{ v: 'hr', t: 'Puls' }, { v: 'pw', t: 'Watt' }]} />}
          </div>
          {showPw ? (
            <ZoneBars secs={a.powerZoneSecs} bounds={a.powerZones ?? sz?.powerZones} names={sz?.powerZoneNames} unit="%" ftp={a.ftp ?? sz?.ftp} />
          ) : (
            <ZoneBars secs={a.hrZoneSecs} bounds={a.hrZones ?? sz?.hrZones} names={sz?.hrZoneNames} unit="bpm" />
          )}
          {hrSuspect && !showPw && (
            <p className="mt-2 text-xs" style={{ color: colors.recYellow }}>
              Pulsdaten lückenhaft – Watt-Zonen nutzen.
            </p>
          )}
          <p className="mt-2 text-[11px] text-label">Intervals</p>
        </>
      )}
    </Sheet>
  )
}
