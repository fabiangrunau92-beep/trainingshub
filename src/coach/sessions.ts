/**
 * Konkrete Einheiten: Aufbau, Dauer und Bereiche. Puls, Watt und Tempo kommen nur aus deinen Einstellungen und Einheiten;
 * fehlt eine Grundlage, steht kein Wert da, sondern warum.
 * Aufbau nach üblichen Intervallformen (Faustregeln), Bereiche nach deinen Zonen in Intervals.
 */
import type { SportZones } from '../api/intervals'
import { addDaysIso, type Activity } from '../utils/biometricsEngine'
import { distribution } from '../utils/load'
import { SPORT_RE } from '../utils/sport'

export type PlanKind = 'rest' | 'easy' | 'endurance' | 'long' | 'tempo' | 'intervals' | 'strength'
export type PlanSport = 'run' | 'ride' | 'strength'
export const isHardKind = (k: PlanKind) => k === 'tempo' || k === 'intervals'

interface Block { n: number; on: number; off: number; zone: string; watt: string; name: string }
/** Formen je Sportart; die erste ist die Grundform, die anderen wechseln wochenweise ab */
const FORMS: Record<'run' | 'ride', Record<'tempo' | 'intervals', Block[]>> = {
  ride: {
    intervals: [{ n: 5, on: 4, off: 4, zone: 'Z5', watt: 'Z5', name: 'VO₂max-Intervalle' }, { n: 4, on: 5, off: 4, zone: 'Z5', watt: 'Z5', name: 'VO₂max-Intervalle' }, { n: 6, on: 3, off: 3, zone: 'Z5', watt: 'Z5', name: 'VO₂max-Intervalle' }],
    tempo: [{ n: 3, on: 10, off: 5, zone: 'Z3', watt: '88-94%', name: 'Sweet Spot' }, { n: 2, on: 15, off: 5, zone: 'Z3', watt: '88-94%', name: 'Sweet Spot' }, { n: 4, on: 8, off: 4, zone: 'Z3', watt: '88-94%', name: 'Sweet Spot' }],
  },
  run: {
    intervals: [{ n: 5, on: 3, off: 2, zone: 'Z5', watt: '', name: 'Intervalle' }, { n: 6, on: 2, off: 2, zone: 'Z5', watt: '', name: 'Intervalle' }, { n: 4, on: 4, off: 3, zone: 'Z5', watt: '', name: 'Intervalle' }],
    tempo: [{ n: 3, on: 8, off: 2, zone: 'Z3', watt: '', name: 'Tempodauerlauf' }, { n: 2, on: 12, off: 3, zone: 'Z3', watt: '', name: 'Tempodauerlauf' }, { n: 4, on: 6, off: 2, zone: 'Z3', watt: '', name: 'Tempodauerlauf' }],
  },
}
const WARM = 15
const COOL = { run: 5, ride: 10 }

export interface Workout {
  title: string
  intensity: string
  /** Intervals-Workout-Text */
  steps: string
  /** dasselbe zum Lesen */
  parts: string[]
  minutes: number
}

/** Kürzeste sinnvolle Dauer: Aufwärmen, drei Belastungen (zwei bei langen), Ausklang */
export function minFor(kind: PlanKind, sport: 'run' | 'ride', form = 0): number {
  if (kind !== 'tempo' && kind !== 'intervals') return 15
  const b = FORMS[sport][kind][form % FORMS[sport][kind].length]
  return WARM + Math.min(b.n, b.on >= 10 ? 2 : 3) * (b.on + b.off) + COOL[sport]
}

/** Einheit bauen; reicht die Zeit nicht für alle Belastungen, werden es weniger, nie kürzere. null = zu kurz für diese Art */
export function workout(kind: Exclude<PlanKind, 'rest' | 'strength'>, sport: 'run' | 'ride', minutes: number, form = 0): Workout | null {
  const hr = sport === 'run' ? ' HR' : ''
  if (kind === 'tempo' || kind === 'intervals') {
    const list = FORMS[sport][kind], b = list[form % list.length]
    if (minutes < minFor(kind, sport, form)) return null
    const n = Math.min(b.n, Math.floor((minutes - WARM - COOL[sport]) / (b.on + b.off)))
    const cool = Math.max(COOL[sport], minutes - WARM - n * (b.on + b.off))
    const aim = b.watt && sport === 'ride' ? b.watt : `${b.zone}${hr}`
    return {
      title: `${b.name} ${n} × ${b.on} min`,
      intensity: kind === 'intervals' ? (sport === 'ride' ? 'Zone 5' : 'Zone 4–5') : sport === 'ride' ? 'Zone 3–4' : 'Zone 3',
      steps: `- ${WARM}m Z2${hr}\n${n}x\n- ${b.on}m ${aim}\n- ${b.off}m Z1${hr}\n\n- ${cool}m Z2${hr}`,
      parts: [`${WARM} min locker ${sport === 'run' ? 'einlaufen' : 'einrollen'}`, `${n} × ${b.on} min ${kind === 'intervals' ? 'hart' : 'zügig'}, dazwischen je ${b.off} min ganz locker`, `${cool} min locker ausklingen lassen`],
      minutes: WARM + n * (b.on + b.off) + cool,
    }
  }
  const title = kind === 'easy' ? (sport === 'ride' ? 'Lockere Grundlage' : 'Lockerer Dauerlauf') : kind === 'long' ? (sport === 'ride' ? 'Lange Ausfahrt' : 'Langer Lauf') : sport === 'ride' ? 'Grundlagenfahrt' : 'Grundlagenlauf'
  return { title, intensity: kind === 'easy' ? 'Zone 1–2' : 'Zone 2', steps: `- ${minutes}m Z2${hr}`, parts: [`${minutes} min gleichmäßig, du kannst dabei in ganzen Sätzen reden`], minutes }
}

export interface Targets {
  hr: string | null
  watt: string | null
  pace: string | null
  /** warum ein Bereich fehlt oder worauf er beruht */
  notes: string[]
}
const paceOf = (v: number) => { const s = Math.round(1000 / v); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}` }

export interface TargetInput {
  acts: Activity[]
  day: string
  run: SportZones | null
  ride: SportZones | null
  /** aktuelle geschätzte Schwelle (auf die heutige Form gesetzt), sonst null */
  eftp: number | null
}

/** Bereiche für die Belastung der Einheit, nur aus vorhandenen Werten */
export function targets(kind: PlanKind, sport: PlanSport | null, i: TargetInput): Targets {
  const out: Targets = { hr: null, watt: null, pace: null, notes: [] }
  if (kind === 'rest' || kind === 'strength' || !sport || sport === 'strength') return out
  const own = i.acts.filter((a) => a.date <= i.day && a.date > addDaysIso(i.day, -90) && SPORT_RE[sport].test(a.type))
  const z = sport === 'run' ? i.run : i.ride
  const b = (z?.hrZones?.length ? z.hrZones : own.findLast((a) => a.hrZones?.length)?.hrZones) ?? null
  if (b && b.length >= 5) {
    const r = (lo: number, hi: number) => `${Math.round((b[lo - 2] ?? 0) + 1)} bis ${Math.round(b[hi - 1])} Schläge`
    out.hr = kind === 'easy' ? `bis ${Math.round(b[1])} Schläge` : kind === 'intervals' ? r(sport === 'run' ? 4 : 5, 5) : kind === 'tempo' ? r(3, sport === 'ride' ? 4 : 3) : r(2, 2)
    if (kind === 'intervals') out.notes.push('Der Puls braucht ein bis zwei Minuten, bis er oben ist. Beginne deshalb nach Gefühl und jage ihm nicht hinterher.')
  } else out.notes.push('Ein Pulsbereich fehlt, weil in Intervals keine Pulszonen für diese Sportart stehen.')
  if (sport === 'ride') {
    const ftp = i.eftp ?? i.ride?.ftp ?? null
    const meter = own.some((a) => a.powerZoneSecs?.some((s) => s > 0) || a.avgWatts)
    if (ftp && meter) {
      const [lo, hi] = kind === 'intervals' ? [1.06, 1.2] : kind === 'tempo' ? [0.88, 0.94] : kind === 'easy' ? [0.5, 0.7] : [0.56, 0.75]
      out.watt = `${Math.round(ftp * lo)} bis ${Math.round(ftp * hi)} W`
      out.notes.push(i.eftp ? `Die Watt beruhen auf deiner geschätzten Schwelle von ${Math.round(ftp)} W.` : `Die Watt beruhen auf der FTP von ${Math.round(ftp)} W aus deinen Einstellungen in Intervals.`)
    } else if (!ftp) out.notes.push('Watt nenne ich keine, weil eine Schwellenleistung fehlt.')
  } else if (kind === 'tempo' || kind === 'intervals') out.notes.push('Ein Tempo gebe ich nicht vor, richte dich nach Puls und Gefühl.')
  else {
    const easy = own.filter((a) => a.avgSpeed && !a.hrIssue && distribution([a]).low >= 0.7).map((a) => a.avgSpeed!).sort((x, y) => x - y)
    if (easy.length >= 3) out.pace = `etwa ${paceOf(easy[easy.length >> 1])} /km, so liefst du zuletzt locker`
  }
  return out
}
