/**
 * Bestleistungen wie bei Strava, aus allen Einheiten in Intervals (gesamte Historie).
 * Nur gemessene Werte, keine Hochrechnung.
 */
import { addDaysIso, type Activity, type WellnessDay } from './biometricsEngine'
import { SPORT_RE } from './sport'

export interface Rec {
  k: string
  v: number
  unit: string
  date: string
  actId?: string
}

const maxBy = (l: Activity[], f: (a: Activity) => number | null | undefined, k: string, unit: string, scale = 1): Rec | null => {
  let best: Activity | null = null
  let bv = -Infinity
  for (const a of l) {
    const v = f(a)
    if (v != null && Number.isFinite(v) && v > bv) {
      bv = v
      best = a
    }
  }
  return best ? { k, v: bv * scale, unit, date: best.date, actId: best.id } : null
}

const monday = (iso: string) => addDaysIso(iso, -((new Date(iso + 'T12:00:00Z').getUTCDay() + 6) % 7))

export interface Records {
  form: { peak: Rec | null; now: number | null }
  ride: Rec[]
  run: Rec[]
  all: Rec[]
  totals: { n: number; h: number; km: number; since: string | null }
}

export function records(acts: Activity[], days: WellnessDay[]): Records {
  const ride = acts.filter((a) => SPORT_RE.ride.test(a.type))
  const run = acts.filter((a) => SPORT_RE.run.test(a.type))
  const ctlDays = days.filter((d) => d.ctl != null)
  const peakDay = ctlDays.reduce<WellnessDay | null>((m, d) => (!m || (d.ctl as number) > (m.ctl as number) ? d : m), null)
  const weekH = new Map<string, number>()
  for (const a of acts) weekH.set(monday(a.date), (weekH.get(monday(a.date)) ?? 0) + (a.durationSec ?? 0) / 3600)
  const topWeek = [...weekH.entries()].sort((x, y) => y[1] - x[1])[0]
  const r = (l: (Rec | null)[]) => l.filter((x): x is Rec => x != null)
  return {
    form: { peak: peakDay ? { k: 'Höchste Fitnessform', v: peakDay.ctl as number, unit: 'Punkte', date: peakDay.date } : null, now: ctlDays.at(-1)?.ctl ?? null },
    ride: r([
      maxBy(ride, (a) => a.distanceM, 'Längste Fahrt', 'km', 1 / 1000),
      maxBy(ride, (a) => a.durationSec, 'Längste Dauer', 'h', 1 / 3600),
      maxBy(ride, (a) => a.elevationM, 'Meiste Höhenmeter', 'm'),
      maxBy(ride, (a) => ((a.distanceM ?? 0) >= 20000 ? a.avgSpeed : null), 'Schnellster Schnitt (≥ 20 km)', 'km/h', 3.6),
      maxBy(ride, (a) => ((a.durationSec ?? 0) >= 3600 ? a.np : null), 'Höchste NP (≥ 1 h)', 'W'),
      maxBy(ride, (a) => a.load, 'Höchste Trainingslast', ''),
    ]),
    run: r([
      maxBy(run, (a) => a.distanceM, 'Längster Lauf', 'km', 1 / 1000),
      maxBy(run, (a) => a.durationSec, 'Längste Dauer', 'h', 1 / 3600),
      maxBy(run, (a) => a.elevationM, 'Meiste Höhenmeter', 'm'),
    ]),
    all: r([
      topWeek ? { k: 'Stärkste Woche', v: topWeek[1], unit: 'h', date: topWeek[0] } : null,
      maxBy(acts, (a) => a.kcal, 'Meiste Kalorien', 'kcal'),
      maxBy(acts, (a) => a.maxHr, 'Höchster Puls', 'bpm'),
    ]),
    totals: {
      n: acts.length,
      h: acts.reduce((s, a) => s + (a.durationSec ?? 0), 0) / 3600,
      km: acts.reduce((s, a) => s + (a.distanceM ?? 0), 0) / 1000,
      since: acts[0]?.date ?? null,
    },
  }
}

/** Zeit h:mm:ss / m:ss */
export const clock = (sec: number) => {
  sec = Math.round(sec)
  const h = Math.floor(sec / 3600)
  const m = Math.floor((sec % 3600) / 60)
  const s = sec % 60
  const ss = String(s).padStart(2, '0')
  return h ? `${h}:${String(m).padStart(2, '0')}:${ss}` : `${m}:${ss}`
}
