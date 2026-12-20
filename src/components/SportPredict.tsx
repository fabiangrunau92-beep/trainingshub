import { useMemo, useState } from 'react'
import { isoDay } from '../api/intervals'
import { addDaysIso } from '../utils/biometricsEngine'
import { useBody, useIntervals } from '../api/queries'
import { useUi } from '../store/uiStore'
import { colors } from '../theme/tokens'
import { bestVdot } from '../utils/leagues'
import { clockS, paceS, rideTime, RIDES, RUNS, strideLength, tanda, timeForVdot } from '../utils/predict'
import { SPORT_RE } from '../utils/sport'
import { Card } from './Card'
import { Sparkline } from './Sparkline'

const f1 = (v: number) => v.toFixed(1).replace('.', ',')
const f2 = (v: number) => v.toFixed(2).replace('.', ',')
const dm = (iso: string) => `${iso.slice(8, 10)}.${iso.slice(5, 7)}.${iso.slice(2, 4)}`

/** Laufen: VDOT, Zielzeiten 5 km – Marathon, Schrittlänge & Kadenz */
export function RunAnalysis() {
  const date = useUi((s) => s.date)
  const { data } = useIntervals()
  const end = isoDay(date)
  const r = useMemo(() => {
    const acts = data?.activities ?? []
    const best = bestVdot(acts, end)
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
    return { best, km8, pace8, longest, strides }
  }, [data, end])

  if (!r.best && !r.strides.length) return null
  const last8 = r.strides.slice(-8)
  const avgSpm = last8.length ? last8.reduce((s, x) => s + x.spm, 0) / last8.length : null
  const avgM = last8.length ? last8.reduce((s, x) => s + x.m, 0) / last8.length : null
  const tandaM = r.km8 >= 10 && r.pace8 ? tanda(r.km8, r.pace8) : null

  return (
    <>
      {r.best && (
        <Card title="Zielzeiten">
          <div className="mb-2 flex items-baseline justify-between">
            <p className="text-xs text-label">
              VDOT <span className="num text-lg text-text">{f1(r.best.v)}</span>
            </p>
            <p className="text-[10px] text-label">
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
            <p className="mt-2 text-[11px] leading-snug text-label">
              Marathon nach Umfang (Tanda): <span className="num text-text">{clockS(tandaM)}</span> bei Ø {f1(r.km8)} km/Woche.
              {r.longest < 25 && ` Längster Lauf zuletzt ${f1(r.longest)} km – für den Marathon zählt vor allem der lange Lauf.`}
            </p>
          )}
          <p className="mt-1 text-[10px] text-label">Daniels/Gilbert-Äquivalenz · Quelle: Intervals</p>
        </Card>
      )}
      {avgSpm != null && avgM != null && (
        <Card title="Laufökonomie">
          <div className="grid grid-cols-3 gap-2 text-center">
            <div>
              <p className="num text-xl">{Math.round(avgSpm)}</p>
              <p className="text-[10px] text-label">Schritte/min</p>
            </div>
            <div>
              <p className="num text-xl">{f2(avgM)}</p>
              <p className="text-[10px] text-label">m Schrittlänge</p>
            </div>
            <div>
              <p className="num text-xl">{paceS(last8.reduce((s, x) => s + x.pace, 0) / last8.length)}</p>
              <p className="text-[10px] text-label">Ø Pace /km</p>
            </div>
          </div>
          <div className="mt-2">
            <Sparkline values={r.strides.map((x) => x.m)} color={colors.strain} height={32} />
            <p className="text-[10px] text-label">Schrittlänge der letzten {r.strides.length} Läufe</p>
          </div>
          <p className="mt-2 text-[11px] leading-snug text-label">
            {avgSpm < 160
              ? 'Kadenz eher niedrig. +5 % Schrittfrequenz senkt die Stoßbelastung an Knie und Hüfte (Heiderscheit 2011).'
              : avgSpm > 185
                ? 'Sehr hohe Kadenz – effizient, solange der Schritt nicht verkürzt wirkt.'
                : 'Kadenz im üblichen Bereich (160–185). Tempo kommt vor allem über die Schrittlänge.'}
          </p>
        </Card>
      )}
    </>
  )
}

/** Radfahren: Fahrzeiten für typische Strecken aus eFTP und Gewicht */
export function RideAnalysis() {
  const date = useUi((s) => s.date)
  const b = useBody(date)
  const [bike, setBike] = useState(9)
  const ftp = b?.eftp ?? null
  const kg = b?.weight ?? null
  if (!ftp || !kg) {
    return (
      <Card title="Fahrzeiten">
        <p className="text-xs text-label">Braucht eFTP (aus Intervals) und Körpergewicht.</p>
      </Card>
    )
  }
  return (
    <Card title="Fahrzeiten">
      <p className="mb-2 text-[11px] text-label">
        <span className="num text-text">{ftp} W</span> eFTP · <span className="num text-text">{f1(kg)} kg</span> ·{' '}
        <span className="num text-text">{f2(ftp / kg)} W/kg</span>
      </p>
      <div className="divide-y divide-line">
        {RIDES.map((x) => {
          const r = rideTime(x.d, x.h, { ftp, riderKg: kg, bikeKg: bike, cda: 'cda' in x ? x.cda : undefined })
          return (
            <div key={x.k} className="flex items-center py-1.5 text-sm">
              <span className="min-w-0 flex-1 truncate">{x.label}</span>
              <span className="num w-[72px] text-right">{clockS(r.sec)}</span>
              <span className="num w-16 text-right text-xs text-label">{f1(r.kmh)} km/h</span>
              <span className="num w-12 text-right text-xs text-label">{Math.round(r.watts)} W</span>
            </div>
          )
        })}
      </div>
      <label className="mt-2 flex items-center gap-2 text-[11px] text-label">
        Rad
        <input type="range" min={6} max={14} step={0.5} value={bike} onChange={(e) => setBike(Number(e.target.value))} className="flex-1 accent-current" aria-label="Radgewicht" />
        <span className="num w-10 text-right text-text">{f1(bike)} kg</span>
      </label>
      <p className="mt-1 text-[10px] leading-snug text-label">Energiebilanz (Roll-, Luftwiderstand, Höhe), Leistung je Dauer 0,95 − 0,13·ln(h) × eFTP, ohne Wind und Pausen.</p>
    </Card>
  )
}
