import { useState } from 'react'
import { useIntervals, useSportZones } from '../api/queries'
import { Segmented } from './Segmented'
import { de1, hm, typeDe } from '../lib/format'
import { useUi } from '../store/uiStore'
import { activityLoad, strainFromLoad } from '../utils/biometricsEngine'
import { colors } from '../theme/tokens'
import { ZoneBars } from './ZoneBars'
import { Sheet } from './Sheet'

const de2 = (v: number) => v.toFixed(2).replace('.', ',')
const pace = (mps: number) => {
  const sec = Math.round(1000 / mps)
  return `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`
}

export function WorkoutSheet() {
  const { workoutId, openWorkout } = useUi()
  const { data } = useIntervals()
  const a = data?.activities.find((x) => x.id === workoutId) ?? null
  const load = a ? activityLoad(a) : null
  const sz = useSportZones(a?.type)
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
        ['Start', a.start.slice(11, 16)],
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
          <p className="mb-3 text-sm text-label">{typeDe(a.type)} · {a.date.split('-').reverse().join('.')}</p>
          <dl className="mb-4 grid grid-cols-2 gap-3">
            {stats.map(([k, v]) => (
              <div key={k} className="rounded-xl border border-line p-3">
                <dt className="label">{k}</dt>
                <dd className="num mt-1 text-lg">{v}</dd>
              </div>
            ))}
          </dl>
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
              Die Pulsdaten wirken lückenhaft: Ø {Math.round(a.avgHr ?? 0)} bpm passt nicht zu Intensität {((a.intensity ?? 0) / 100).toFixed(2).replace('.', ',')}. Intervals.icu hat dieselben Werte; meist lag der Brustgurt nicht richtig an oder die Uhr hat optisch schlecht gemessen. Die Watt-Zonen sind hier aussagekräftiger.
            </p>
          )}
          <p className="mt-2 text-[11px] text-label">Zonen und Grenzen aus deinen Intervals.icu-Einstellungen{sz?.types.length ? ` (${sz.types.join(', ')})` : ''}.</p>
          {a.load == null && load != null && <p className="mt-2 text-[11px] text-label">Load aus HF-Zonen geschätzt (kein Intervals-Load).</p>}
        </>
      )}
    </Sheet>
  )
}
