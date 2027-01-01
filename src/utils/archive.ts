/** Fundstück: ein zufälliger früherer Trainingstag. Nur eigene Daten, keine Auswahl nach Bedeutung. */
import { addDaysIso, type Activity, type WellnessDay } from './biometricsEngine'

export interface Find {
  day: string
  /** längste Einheit des Tages */
  act: Activity
  /** weitere Einheiten am selben Tag */
  more: number
  /** Platz nach Strecke unter allen Einheiten derselben Art, nur wenn unter den ersten zehn und ab 20 Einheiten */
  rank: { at: number; of: number } | null
  ctl: number | null
}
/** jünger ist kein Fund aus dem Archiv */
const MIN_AGE = 60

/** gleiche Zahl → gleicher Fund, damit die Karte beim Öffnen nicht springt (FNV-1a) */
function hash(s: string): number {
  let h = 2166136261
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619)
  h ^= h >>> 15
  return h >>> 0
}

export function findDay(acts: Activity[], wellness: WellnessDay[], today: string, step: number): Find | null {
  const limit = addDaysIso(today, -MIN_AGE)
  const days = [...new Set(acts.filter((a) => a.date <= limit).map((a) => a.date))].sort()
  if (!days.length) return null
  // Start zufällig je Tag, danach in Sprüngen durchs Archiv, ohne sofort denselben Tag zu wiederholen
  let jump = Math.max(1, Math.floor(days.length * 0.382))
  const gcd = (a: number, b: number): number => (b ? gcd(b, a % b) : a)
  while (gcd(jump, days.length) !== 1) jump++
  const day = days[(hash(today) + step * jump) % days.length]
  const on = acts.filter((a) => a.date === day)
  const act = on.reduce((m, a) => ((a.durationSec ?? 0) > (m.durationSec ?? 0) ? a : m))
  const same = act.distanceM ? acts.filter((a) => a.type === act.type && a.date <= today && (a.distanceM ?? 0) > 0) : []
  const at = same.filter((a) => a.distanceM! > act.distanceM!).length + 1
  return { day, act, more: on.length - 1, rank: same.length >= 20 && at <= 10 ? { at, of: same.length } : null, ctl: wellness.find((w) => w.date === day)?.ctl ?? null }
}

/** „vor 3 Jahren“, „vor 5 Monaten“ */
export function agoText(day: string, today: string): string {
  const m = (+today.slice(0, 4) - +day.slice(0, 4)) * 12 + (+today.slice(5, 7) - +day.slice(5, 7)) - (today.slice(8) < day.slice(8) ? 1 : 0)
  const y = Math.floor(m / 12)
  return y >= 1 ? `vor ${y} ${y === 1 ? 'Jahr' : 'Jahren'}` : `vor ${m} ${m === 1 ? 'Monat' : 'Monaten'}`
}
