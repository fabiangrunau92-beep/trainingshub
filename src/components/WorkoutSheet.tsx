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
import { workoutStory } from '../utils/workoutStory'
import { LumoFace } from './lumo/LumoFace'
import { Sheet } from './Sheet'
import { ShareButton } from './extras/ShareStudio'
import { heatPenaltyPct, heatHrBpm, carbsPerHour } from '../utils/science'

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
  const story = a ? workoutStory(a, data?.activities ?? []) : null
  const hasPower = !!a?.powerZoneSecs?.some((s) => s > 0)
  const [pick, setMode] = useState<'hr' | 'pw' | null>(null)
  // mit Leistungsmesser standardmäßig Watt: Leistung ist bei Rad-Einheiten die verlässlichere Zonengrundlage
  const mode = pick ?? (hasPower ? 'pw' : 'hr')
  const showPw = hasPower && mode === 'pw'
  // Puls unplausibel niedrig für die Leistung (IF ≥ 0,65, Ø-Puls < 65 % LTHR): Messung vermutlich lückenhaft
  const lthr = sz?.lthr ?? null
  const hrSuspect = !!a?.hrIssue || !!(a?.intensity && a.intensity >= 65 && a.avgHr && lthr && a.avgHr < 0.65 * lthr)
  const raw = a?.hrRaw
  const stats: [string, string][] = a
    ? [
        ['Last dieser Einheit', load != null ? de1(strainFromLoad(load)) : '–'],
        ['Dauer', `${hm(a.durationSec)} h`],
        ['Distanz', a.distanceM ? `${de1(a.distanceM / 1000)} km` : '–'],
        ['Trainingslast', load != null ? String(Math.round(load)) : '–'],
        ['Ø Puls', a.avgHr ? `${Math.round(a.avgHr)} bpm` : raw?.avgHr ? `${Math.round(raw.avgHr)} bpm ⚠` : '–'],
        ['Max Puls', a.maxHr ? `${Math.round(a.maxHr)} bpm` : raw?.maxHr ? `${Math.round(raw.maxHr)} bpm ⚠` : '–'],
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
          <div className="mb-2 flex items-center justify-between gap-2">
            <p className="text-xs text-label">{typeDe(a.type)} · {a.date.split('-').reverse().join('.')} · {a.start.slice(11, 16)}</p>
            <ShareButton
              make={() => {
                const run = /Run|Walk|Hike/.test(a.type)
                const ride = /Ride/.test(a.type)
                return {
                  kicker: `${typeDe(a.type)} · ${a.date.split('-').reverse().join('.')}`,
                  big: a.distanceM ? de1(a.distanceM / 1000) : hm(a.durationSec),
                  unit: a.distanceM ? 'km' : 'h',
                  title: a.name || typeDe(a.type),
                  stats: stats.filter(([k, v]) => v !== '–' && ['Dauer', 'Tempo', 'Ø Puls', 'Höhenmeter', 'Ø Leistung', 'Kalorien'].includes(k)),
                  color: run ? colors.recGreen : ride ? colors.strain : '#E3B05F',
                  outfit: ride ? 'helmet' : run ? 'headband' : 'cap',
                  extra: 'sunglasses',
                  seed: a.id,
                }
              }}
            />
          </div>
          {a.avgTemp != null && /Run/.test(a.type) && heatPenaltyPct(a.avgTemp) >= 1 && a.avgSpeed ? (
            <p className="mb-2 rounded-md border border-line px-2.5 py-1.5 text-[12.5px] leading-snug">
              {Math.round(a.avgTemp)} °C: Hitze kostet ≈ {de1(heatPenaltyPct(a.avgTemp))} % Tempo{heatHrBpm(a.avgTemp) > 0 ? ` und ≈ ${heatHrBpm(a.avgTemp)} Pulsschläge` : ''}. Bei 12 °C wärst du ≈ <b>{pace(a.avgSpeed * (1 + heatPenaltyPct(a.avgTemp) / 100))} /km</b> gelaufen.
            </p>
          ) : null}
          {(a.durationSec ?? 0) >= 5400 && (
            <p className="mb-2 text-[12px] text-label">Verpflegung für diese Dauer: {carbsPerHour((a.durationSec ?? 0) / 60).g.join('–')} g Kohlenhydrate pro Stunde ({carbsPerHour((a.durationSec ?? 0) / 60).note}).</p>
          )}
          {story && (
            <div className="mb-3 rounded-lg border border-line p-3" style={{ borderLeft: `3px solid ${story.tone === 'good' ? colors.recGreen : story.tone === 'warn' ? colors.recYellow : colors.strain2}` }}>
              <div className="flex items-start gap-2.5">
                <div className="shrink-0">
                  <LumoFace size={40} mood={story.tone === 'good' ? 'cheer' : story.tone === 'warn' ? 'think' : 'happy'} lively={false} />
                </div>
                <div className="min-w-0">
                  <p className="label">Trainerschaf</p>
                  <p className="mt-0.5 text-[14px] leading-snug font-semibold">{story.title}</p>
                </div>
              </div>
              <div className="mt-2 space-y-1.5 text-[13px] leading-snug text-label">
                {story.lines.map((l) => (
                  <p key={l}>{l}</p>
                ))}
              </div>
            </div>
          )}
          <RouteMap id={a.id} />
          <dl className="mb-4 grid grid-cols-3 gap-1.5">
            {stats.filter(([, v]) => v !== '–').map(([k, v]) => (
              <div key={k} className="rounded-lg border border-line px-2 py-1.5">
                <dt className="text-[11px] leading-tight break-words hyphens-auto text-label">{k}</dt>
                <dd className="num text-sm">{v}</dd>
              </div>
            ))}
          </dl>
          {cmp && cmp.items.length > 0 && (
            <div className="mb-4 rounded-lg border border-line p-3">
              <div className="mb-2 flex flex-wrap items-baseline justify-between gap-x-2">
                <h3 className="label">Vergleich</h3>
                <span className="text-right text-[11px] text-label">
                  {cmp.by === 'route' ? `mit ${cmp.n} Einheiten auf gleicher Strecke` : cmp.by === 'shape' ? `mit ${cmp.n} ähnlichen Einheiten (Dauer und Intensität)` : `mit Schnitt der letzten ${cmp.n} Einheiten`}
                </span>
              </div>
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
              {cmp.headline && <p className="mt-2 text-xs font-semibold">{cmp.headline}</p>}
              {cmp.by !== 'recent' && cmp.similar.length > 0 && (
                <ul className="mt-2 space-y-1 border-t border-line pt-2">
                  {cmp.similar.map((x) => (
                    <li key={x.id}>
                      <button type="button" className="flex w-full items-baseline justify-between gap-2 text-left text-xs" onClick={() => openWorkout(x.id)}>
                        <span className="shrink-0 text-label">{x.date.slice(8, 10)}.{x.date.slice(5, 7)}.{x.date.slice(2, 4)}</span>
                        <span className="num truncate text-right">
                          {hm(x.durationSec)} h{x.avgWatts ? ` · ${Math.round(x.avgWatts)} W` : x.avgSpeed ? ` · ${/Run|Walk|Hike/.test(x.type) ? `${pace(x.avgSpeed)} /km` : `${de1(x.avgSpeed * 3.6)} km/h`}` : ''}
                          {x.avgHr ? ` · ${Math.round(x.avgHr)} bpm` : ''}
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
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
          {a.hrIssue ? (
            <p className="mt-2 text-xs" style={{ color: colors.recYellow }}>
              ⚠ Pulssignal vermutlich abgebrochen. {a.hrIssue}. Pulswerte dieser Einheit zählen nicht in Trends und Analysen, Watt und Load schon.
            </p>
          ) : (
            hrSuspect &&
            !showPw && (
              <p className="mt-2 text-xs" style={{ color: colors.recYellow }}>
                Pulsdaten lückenhaft, Watt-Zonen nutzen.
              </p>
            )
          )}
          <p className="mt-2 text-[11px] text-label">Intervals</p>
        </>
      )}
    </Sheet>
  )
}
