/**
 * In der App geübte Einheiten (Stabi, Becken und Fuß, geplante Kraft) als Einheiten für alle Werte.
 * - Kalorien = MET × kg × Stunden, mit Ruheanteil wie bei der Uhr: 2,8 für Übungen mit dem eigenen Gewicht (leicht, Code 02024),
 *   3,5 für Kraft mit 8 bis 15 Wiederholungen (Code 02054), Compendium of Physical Activities
 * - Trainingslast = 0,5 je Minute Kraft, dieselbe Annahme wie im Wochenplan; Stabi im Verhältnis der MET 0,4 (eigene Schätzung)
 * - Hat die Uhr zur selben Zeit etwas aufgezeichnet, zählt nur die Aufnahme der Uhr
 * Fitness und Ermüdung (CTL/ATL) rechnet Intervals und kennt diese Einheiten nicht; sie bleiben dort unverändert.
 */
import type { StabiDone } from '../store/stabiStore'
import type { Activity } from './biometricsEngine'
import { FOCUS } from './stabi'

/** eigene Art, damit Stabi nicht als Krafttraining zählt und keine geplante Einheit abhakt */
export const STABI = 'Stability'
const ID = 'fh-own-'
export const ownId = (start: string) => ID + start
export const isOwn = (a: { id: string }) => a.id.startsWith(ID)
/** kürzer ist ein Versehen und keine Einheit */
export const MIN_SEC = 120
const MET = { stabi: 2.8, power: 3.5 }
const LOAD = { stabi: 0.4, power: 0.5 }

export const ownKcal = (k: 'stabi' | 'power', kg: number, sec: number) => Math.round((MET[k] * kg * sec) / 3600)

export function ownActivity(d: StabiDone, kg: number | null): Activity | null {
  if (!d.start || !d.sec || d.sec < MIN_SEC) return null
  const k = d.focus === 'power' ? 'power' : 'stabi'
  return {
    id: ownId(d.start), date: d.date, start: d.start, type: k === 'power' ? 'WeightTraining' : STABI, source: 'FITNESS_HUB',
    name: d.name ?? (d.focus === 'power' ? 'Krafttraining' : d.focus === 'base' ? FOCUS.base.t : `Stabi ${FOCUS[d.focus].t}`),
    durationSec: d.sec, elapsedSec: Math.max(d.sec, d.span ?? 0), distanceM: null, load: Math.max(1, Math.round((d.sec / 60) * LOAD[k])), kcal: kg ? ownKcal(k, kg, d.sec) : null,
    hrZoneSecs: null, hrZones: null, powerZoneSecs: null, powerZones: null, ftp: null, avgHr: null, maxHr: null,
  }
}

const at = (a: Activity) => Date.parse(a.start + 'Z')
const end = (a: Activity) => at(a) + Math.max(a.durationSec ?? 0, a.elapsedSec ?? 0) * 1000

/** Einheiten aus Intervals plus die in der App geübten, nach Beginn sortiert */
export function withOwn(acts: Activity[], done: StabiDone[], kgAt: (day: string) => number | null): Activity[] {
  const own = done.flatMap((d) => ownActivity(d, kgAt(d.date)) ?? [])
  if (!own.length) return acts
  const from = own.reduce((m, a) => (a.date < m ? a.date : m), own[0].date)
  // eine Aufnahme kann am Vortag begonnen haben
  const near = acts.filter((a) => a.date >= from || end(a) >= Date.parse(from + 'T00:00:00Z'))
  const add = own.filter((o) => !near.some((a) => Math.min(end(a), end(o)) - Math.max(at(a), at(o)) > 0.5 * (end(o) - at(o))))
  return add.length ? [...acts, ...add].sort((x, y) => x.start.localeCompare(y.start) || x.id.localeCompare(y.id)) : acts
}
