/**
 * Dienste im Vergleich: Schlaf, HRV, Ruhepuls und Erholung am Morgen NACH jeder Dienstart, gemessen an freien Tagen.
 * Nur eigene Nächte. Freie Tage zählen erst ab dem ersten bekannten Dienst, weil davor nicht klar ist, ob der
 * Kalender leer oder der Tag frei war. Werte früherer Uhren werden vorher angeglichen (utils/eras).
 *
 * Klarer Unterschied: Differenz der Mittelwerte > 2,6 Standardfehler. Strenger als die üblichen 2, weil je Dienst
 * mehrere Werte verglichen werden und die Gruppen klein sind; sonst wäre ein Zufallstreffer zu wahrscheinlich.
 */
import { addDaysIso } from './biometricsEngine'
import { alignEras } from './eras'
import { KIND_LABEL, shiftOn, type Shift, type ShiftKind } from './shifts'

/** so viele Nächte je Gruppe braucht ein Vergleich mindestens */
export const MIN_NIGHTS = 5
const CLEAR = 2.6

export type DutyGroup = ShiftKind | 'frei'
export type DutyKey = 'recovery' | 'sleepH' | 'hrv' | 'rhr'
const KEYS: DutyKey[] = ['recovery', 'sleepH', 'hrv', 'rhr']

export interface DutyRow {
  date: string
  era?: number
  recovery: number | null
  sleepH: number | null
  hrv: number | null
  rhr: number | null
  load: number
}
export interface Stat {
  n: number
  mean: number
  se: number
  min: number
  max: number
}
/** Abstand zum Schnitt nach freien Tagen; clear = größer als der Zufall */
export interface Diff {
  d: number
  clear: boolean
}
export interface DutyStat {
  group: DutyGroup
  /** gemessene Nächte danach (der am häufigsten vorhandene Wert) */
  nights: number
  /** Morgen, an dem laut Dienstplan genug Nächte da sind; null = schon genug oder nicht absehbar */
  readyOn: string | null
  after: Record<DutyKey, Stat | null>
  diff: Record<DutyKey, Diff | null>
  /** Schlaf in der Nacht VOR einem solchen Tag */
  sleepBefore: Stat | null
  /** Trainingslast am selben Tag */
  load: Stat | null
}

const stat = (v: number[]): Stat | null => {
  if (v.length < MIN_NIGHTS) return null
  const mean = v.reduce((a, b) => a + b, 0) / v.length
  const sd = Math.sqrt(v.reduce((s, x) => s + (x - mean) ** 2, 0) / (v.length - 1))
  return { n: v.length, mean, se: sd / Math.sqrt(v.length), min: Math.min(...v), max: Math.max(...v) }
}
const diffTo = (a: Stat | null, free: Stat | null): Diff | null => {
  if (!a || !free) return null
  const d = a.mean - free.mean
  return { d, clear: Math.abs(d) > CLEAR * Math.hypot(a.se, free.se) }
}

/** Je vorkommender Dienstart eine Zeile, freie Tage zuletzt. `rows` aufsteigend nach Datum, bis zum gewählten Tag; known = der Kalender kennt den Tag, sonst zählt er nicht als frei */
export function dutyCompare(shifts: Shift[], rows: DutyRow[], known: (day: string) => boolean = () => true): DutyStat[] {
  const first = shifts[0]?.day
  const last = rows.at(-1)?.date
  if (!first || !last) return []
  const list = alignEras(rows, KEYS)
  const byDate = new Map(list.map((r) => [r.date, r]))
  const kind = (day: string): DutyGroup | null => shiftOn(shifts, day)?.kind ?? (known(day) ? 'frei' : null)
  const out: DutyStat[] = []
  for (const group of ['frueh', 'spaet', 'tag', 'nacht', 'frei'] as const) {
    if (group !== 'frei' && !shifts.some((s) => s.kind === group)) continue
    const after = list.filter((r) => addDaysIso(r.date, -1) >= first && kind(addDaysIso(r.date, -1)) === group)
    const vals = (k: DutyKey) => after.map((r) => r[k]).filter((x): x is number => x != null)
    const nights = Math.max(...KEYS.map((k) => vals(k).length))
    const before = list.filter((r) => r.date >= first && kind(r.date) === group).map((r) => r.sleepH).filter((x): x is number => x != null)
    // Last nur an Tagen, deren Nacht auch gemessen wurde
    const load = after.filter((r) => KEYS.some((k) => r[k] != null)).flatMap((r) => byDate.get(addDaysIso(r.date, -1))?.load ?? [])
    const next = group === 'frei' || nights >= MIN_NIGHTS ? undefined : shifts.filter((s) => s.kind === group && s.day >= last)[MIN_NIGHTS - nights - 1]
    out.push({
      group,
      nights,
      readyOn: next ? addDaysIso(next.day, 1) : null,
      after: { recovery: stat(vals('recovery')), sleepH: stat(vals('sleepH')), hrv: stat(vals('hrv')), rhr: stat(vals('rhr')) },
      diff: { recovery: null, sleepH: null, hrv: null, rhr: null },
      sleepBefore: stat(before),
      load: stat(load),
    })
  }
  const free = out.at(-1)!
  for (const x of out) if (x !== free) for (const k of KEYS) x.diff[k] = diffTo(x.after[k], free.after[k])
  return out
}

/** Name der Dienstart; ein „Z Dienst“ im Kalender heißt auch hier so (Bindestrich ohne Umbruch) */
export function groupName(g: DutyGroup, shifts: Shift[]): string {
  if (g === 'frei') return 'Freier Tag'
  if (g === 'tag' && shifts.some((s) => s.kind === 'tag' && /^z[\s-]*dienst/i.test(s.title))) return 'Z\u2011Dienst'
  return KIND_LABEL[g]
}

const SIZE: Record<DutyKey, (d: number) => string> = {
  recovery: (d) => `die Erholung im Schnitt ${Math.round(Math.abs(d))} Punkte ${d < 0 ? 'niedriger' : 'höher'}`,
  sleepH: (d) => `der Schlaf im Schnitt ${Math.round(Math.abs(d) * 60)} Minuten ${d < 0 ? 'kürzer' : 'länger'}`,
  hrv: (d) => `die HRV im Schnitt ${Math.round(Math.abs(d))} ms ${d < 0 ? 'niedriger' : 'höher'}`,
  rhr: (d) => `der Ruhepuls im Schnitt ${Math.round(Math.abs(d))} Schläge ${d < 0 ? 'niedriger' : 'höher'}`,
}

/** Antwort in einem Satz; null = noch zu wenig Nächte für irgendeinen Vergleich */
export function dutyVerdict(list: DutyStat[], shifts: Shift[]): string | null {
  const duties = list.filter((x) => x.group !== 'frei' && KEYS.some((k) => x.diff[k]))
  if (!duties.length) return null
  const than = 'als nach freien Tagen'
  // zuerst die Erholung: sie fasst HRV, Ruhepuls und Schlaf zusammen
  const low = duties.filter((x) => x.diff.recovery?.clear && x.diff.recovery.d < 0).sort((a, b) => a.after.recovery!.mean - b.after.recovery!.mean)[0]
  if (low) {
    const rated = duties.filter((x) => x.diff.recovery).length
    return `${rated > 1 ? 'Am meisten kostet dich der ' : 'Klarer Unterschied beim '}${groupName(low.group, shifts)}: Am Morgen danach ist ${SIZE.recovery(low.diff.recovery!.d)} ${than}.`
  }
  for (const k of ['sleepH', 'hrv', 'rhr', 'recovery'] as const) {
    const hit = duties.filter((x) => x.diff[k]?.clear).sort((a, b) => Math.abs(b.diff[k]!.d) - Math.abs(a.diff[k]!.d))[0]
    if (hit) return `Nach einem ${groupName(hit.group, shifts)} ist ${SIZE[k](hit.diff[k]!.d)} ${than}.`
  }
  const names = duties.map((x) => groupName(x.group, shifts))
  return `Bisher macht es für deine Werte keinen klaren Unterschied, ob du ${names.join(', ')} oder frei hast.`
}
