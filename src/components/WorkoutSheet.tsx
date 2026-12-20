import { useState } from 'react'
import { useIntervals, useSportZones } from '../api/queries'
import { Segmented } from './Segmented'
import { de1, hm, typeDe } from '../lib/format'
import { useUi } from '../store/uiStore'
import { activityLoad, strainFromLoad } from '../utils/biometricsEngine'
import { ZoneBars } from './ZoneBars'
import { Sheet } from './Sheet'

export function WorkoutSheet() {
  const { workoutId, openWorkout } = useUi()
  const { data } = useIntervals()
  const a = data?.activities.find((x) => x.id === workoutId) ?? null
  const load = a ? activityLoad(a) : null
  const sz = useSportZones(a?.type)
  const hasPower = !!a?.powerZoneSecs?.some((s) => s > 0)
  const [mode, setMode] = useState<'hr' | 'pw'>('hr')
  const showPw = hasPower && mode === 'pw'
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
          <p className="mt-2 text-[11px] text-label">Zonen und Grenzen aus deinen Intervals.icu-Einstellungen{sz?.types.length ? ` (${sz.types.join(', ')})` : ''}.</p>
          {a.load == null && load != null && <p className="mt-2 text-[11px] text-label">Load aus HF-Zonen geschätzt (kein Intervals-Load).</p>}
        </>
      )}
    </Sheet>
  )
}
