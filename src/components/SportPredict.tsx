import { useMemo } from 'react'
import { isoDay } from '../api/intervals'
import { addDaysIso } from '../utils/biometricsEngine'
import { useBody, useIntervals, useSportZones } from '../api/queries'
import { useSettings } from '../store/settingsStore'
import { useUi } from '../store/uiStore'
import { colors } from '../theme/tokens'
import { HARD_HR } from '../utils/criticalSpeed'
import { bestVdot } from '../utils/leagues'
import { clockS, paceS, rideTime, RIDES, RUNS, strideLength, tanda, timeForVdot } from '../utils/predict'
import { SPORT_RE } from '../utils/sport'
import { Card } from './Card'
import { Sparkline } from './Sparkline'

const f1 = (v: number) => v.toFixed(1).replace('.', ',')
const f2 = (v: number) => v.toFixed(2).replace('.', ',')
const dm = (iso: string) => `${iso.slice(8, 10)}.${iso.slice(5, 7)}.${iso.slice(2, 4)}`

/** VDOT, Umfang und Schrittdaten der letzten Läufe */
function useRuns() {
  const date = useUi((s) => s.date)
  const { data } = useIntervals()
  const lthr = useSportZones('Run')?.lthr ?? null
  const end = isoDay(date)
  return useMemo(() => {
    const acts = data?.activities ?? []
    const best = bestVdot(acts, end, lthr)
    const old = best ? null : bestVdot(acts, end, lthr, 730)
    const runs = acts.filter((a) => SPORT_RE.run.test(a.type) && a.date <= end)
    const w8 = runs.filter((a) => a.date > addDaysIso(end, -56))
    const km8 = w8.reduce((s, a) => s + (a.distanceM ?? 0), 0) / 1000 / 8
    const t8 = w8.reduce((s, a) => s + (a.durationSec ?? 0), 0)
    const pace8 = km8 > 0 ? t8 / (km8 * 8) : null
    const longest = runs.filter((a) => a.date > addDaysIso(end, -120)).reduce((m, a) => Math.max(m, (a.distanceM ?? 0) / 1000), 0)
    const strides = runs
      .filter((a) => a.cadence && a.avgSpeed && a.cadence > 50)
      .slice(-20)
      .map((a) => ({ date: a.date, ...strideLength(a.avgSpeed!, a.cadence!), pace: 1000 / a.avgSpeed! }))
    return { best, old, lthr, km8, pace8, longest, strides }
  }, [data, end, lthr])
}

/** Zielzeiten 5 km bis Marathon */
export function RunTimes() {
  const r = useRuns()
  if (!r.best) {
    if (!r.lthr || !r.longest) return null
    return (
      <Card to="pace" title="Zielzeiten" info={<p>Die App rechnet mit der Formel von Daniels und Gilbert. Sie gilt nur für Läufe, die du nahe am Limit gelaufen bist. Als hart zählt ein Lauf ab 3 km mit einem Durchschnittspuls ab {Math.ceil(HARD_HR * r.lthr)}, das sind 88 % deiner Pulsschwelle (eigene Faustregel).</p>}>
        <p className="text-[13px] leading-snug">
          In den letzten vier Monaten bist du nur locker gelaufen, daraus lässt sich keine Zielzeit ableiten.
          {r.old && ` Dein letzter Maßstab sind ${f1((r.old.act.distanceM ?? 0) / 1000)} km in ${clockS(r.old.act.durationSec ?? 0)} vom ${dm(r.old.act.date)}.`} Ein zügiger Lauf über 3 bis 5 km bringt die Zeiten zurück, sobald du wieder regelmäßig läufst.
        </p>
      </Card>
    )
  }
  // Tanda gilt für Marathonzeiten von 2:45 bis 3:36 h (n = 46); weit außerhalb nicht anzeigen
  const tandaRaw = r.km8 >= 30 && r.pace8 ? tanda(r.km8, r.pace8) : null
  const tandaM = tandaRaw != null && tandaRaw >= 9000 && tandaRaw <= 14400 ? tandaRaw : null
  return (
    <Card to="pace" title="Zielzeiten" info={<p>Die App nimmt deinen besten harten Lauf der letzten vier Monate (Durchschnittspuls ab 88 % deiner Schwelle) und rechnet mit der Formel von Daniels und Gilbert aus, welche Zeit derselben Leistung auf anderen Strecken entspricht.</p>}>
      <div className="mb-2 flex items-baseline justify-between">
        <p className="text-xs text-label">
          VDOT <span className="num text-lg text-text">{f1(r.best.v)}</span>
        </p>
        <p className="text-[12px] text-label">
          aus {f1((r.best.act.distanceM ?? 0) / 1000)} km in {clockS(r.best.act.durationSec ?? 0)} · {dm(r.best.act.date)}
        </p>
      </div>
      <div className="divide-y divide-line">
        {RUNS.map((x) => {
          const t = timeForVdot(r.best!.v, x.d)
          return (
            <div key={x.k} className="flex items-center py-1.5 text-sm">
              <span className="flex-1">{x.label}</span>
              <span className="num w-20 text-right">{clockS(t)}</span>
              <span className="num w-20 text-right text-xs text-label">{paceS(t / (x.d / 1000))} /km</span>
            </div>
          )
        })}
      </div>
      {tandaM && (
        <p className="mt-2 text-xs leading-snug text-label">
          Marathon nach Umfang (Tanda): <span className="num text-text">{clockS(tandaM)}</span> bei Ø {f1(r.km8)} km/Woche.
          {r.longest < 25 && ` Längster Lauf zuletzt ${f1(r.longest)} km – für den Marathon zählt vor allem der lange Lauf.`}
        </p>
      )}
    </Card>
  )
}

/** Schrittfrequenz, Schrittlänge und Tempo */
export function RunEconomy() {
  const r = useRuns()
  const last8 = r.strides.slice(-8)
  const avgSpm = last8.length ? last8.reduce((s, x) => s + x.spm, 0) / last8.length : null
  const avgM = last8.length ? last8.reduce((s, x) => s + x.m, 0) / last8.length : null
  if (avgSpm == null || avgM == null) return null
  return (
    <Card to="pace" title="Laufökonomie">
      <div className="grid grid-cols-3 gap-2 text-center">
        <div>
          <p className="num text-xl">{Math.round(avgSpm)}</p>
          <p className="text-[12px] text-label">Schritte/min</p>
        </div>
        <div>
          <p className="num text-xl">{f2(avgM)}</p>
          <p className="text-[12px] text-label">m Schrittlänge</p>
        </div>
        <div>
          <p className="num text-xl">{paceS(last8.reduce((s, x) => s + x.pace, 0) / last8.length)}</p>
          <p className="text-[12px] text-label">Ø Pace /km</p>
        </div>
      </div>
      <div className="mt-2">
        <Sparkline values={r.strides.map((x) => x.m)} color={colors.strain} height={32} />
        <p className="text-[12px] text-label">Schrittlänge der letzten {r.strides.length} Läufe</p>
      </div>
      <p className="mt-2 text-xs leading-snug text-label">
        {avgSpm < 160
          ? 'Kadenz eher niedrig. 5 % mehr Schritte pro Minute entlasten das Knie, 10 % auch die Hüfte (Heiderscheit 2011).'
          : avgSpm > 185
            ? 'Sehr hohe Kadenz. Bei schnellen Läufen ist das normal.'
            : 'Kadenz im üblichen Bereich (160–185). Tempo kommt vor allem über die Schrittlänge.'}
      </p>
    </Card>
  )
}

const PROFILE: Record<string, string> = {
  tt40: 'M2 18 H38',
  f100: 'M2 18 Q10 16 18 18 T38 17',
  h100: 'M2 18 L10 12 L16 15 L24 7 L30 12 L38 10',
  pass: 'M2 19 L38 4',
  l180: 'M2 18 L8 13 L13 16 L20 9 L26 14 L31 6 L38 12',
}

/** Radfahren: Fahrzeiten für typische Strecken aus eFTP und Gewicht – als Kacheln mit Profil */
export function RideAnalysis() {
  const date = useUi((s) => s.date)
  const b = useBody(date)
  const bike = useSettings((s) => s.manual.bikeKg) ?? 9
  const ftp = b?.eftp ?? null
  const kg = b?.weight ?? null
  if (!ftp || !kg) {
    return (
      <Card to="power" title="Fahrzeiten">
        <p className="text-xs text-label">Braucht eFTP (aus Intervals) und Körpergewicht.</p>
      </Card>
    )
  }
  const base = rideTime(100000, 1000, { ftp, riderKg: kg, bikeKg: bike })
  const lighter = rideTime(100000, 1000, { ftp, riderKg: kg - 1, bikeKg: bike })
  const stronger = rideTime(100000, 1000, { ftp: ftp + 10, riderKg: kg, bikeKg: bike })
  return (
    <Card to="power" title="Fahrzeiten" info={<p>Radgewicht {f1(bike)} kg (Einstellungen → Profil). Energiebilanz aus Roll-, Luftwiderstand und Höhe; Leistung je Dauer 0,95 − 0,13·ln(h) × eFTP; ohne Wind und Pausen. Die eFTP kommt von Intervals. Zeigen deine Fahrten der letzten 6 Wochen trotz harter Belastung mindestens 5 % weniger, gilt der beste Wert daraus.</p>}>
      <div className="mb-3 grid grid-cols-3 gap-2 text-center">
        {[
          ['eFTP', `${Math.round(ftp)}`, 'W'],
          ['Gewicht', f1(kg + bike), 'kg ges.'],
          ['W/kg', f2(ftp / kg), ''],
        ].map(([l, v, u]) => (
          <div key={l} className="rounded-md bg-line/50 py-1.5">
            <p className="text-[12px] text-label">{l}</p>
            <p className="num text-lg leading-tight">
              {v} <span className="text-[12px] text-label">{u}</span>
            </p>
          </div>
        ))}
      </div>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
        {RIDES.map((x) => {
          const r = rideTime(x.d, x.h, { ftp, riderKg: kg, bikeKg: bike, cda: 'cda' in x ? x.cda : undefined })
          const pct = Math.round((r.watts / ftp) * 100)
          return (
            <div key={x.k} className="rounded-md border border-line px-2.5 py-2">
              <div className="flex items-start justify-between gap-1">
                <span className="text-[12px] leading-tight font-medium">{x.label}</span>
                <svg viewBox="0 0 40 22" className="h-5 w-9 shrink-0" aria-hidden>
                  <path d={PROFILE[x.k]} fill="none" stroke={colors.strain} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              </div>
              <p className="num mt-0.5 text-xl leading-none">{clockS(r.sec)}</p>
              <p className="mt-0.5 text-[12px] text-label">
                <span className="num text-text">{f1(r.kmh)}</span> km/h · <span className="num text-text">{Math.round(r.watts)}</span> W
              </p>
              <div className="mt-1 flex items-center gap-2">
                <div className="h-1 min-w-0 flex-1 rounded-sm bg-line">
                  <div className="h-full rounded-sm" style={{ width: `${Math.min(100, pct)}%`, background: colors.strain }} />
                </div>
                <p className="shrink-0 text-[12px] leading-tight text-label">{pct} % eFTP</p>
              </div>
            </div>
          )
        })}
      </div>
      <div className="mt-3 rounded-md bg-line/40 p-2.5 text-[12.5px] leading-snug">
        <p className="label mb-1">Was bringt mehr? · 100 km mit 1.000 Hm</p>
        <p>
          −1 kg Körpergewicht: <b className="num">{Math.round(base.sec - lighter.sec)} s</b> schneller · +10 W FTP: <b className="num">{Math.round(base.sec - stronger.sec)} s</b> schneller
        </p>
      </div>
    </Card>
  )
}
