/**
 * Seit deinem letzten Blick: vergleicht den Stand beim vorigen Öffnen mit jetzt.
 * Messwerte erscheinen nur, wenn sie neu sind oder sich um mehr als die eigene übliche Schwankung (1 Standardabweichung) bewegt haben.
 */
import { addDaysIso, type Activity, type DayMetrics } from './biometricsEngine'
import { localDay } from './shifts'

export interface Look {
  /** Zeitpunkt (ms) */
  t: number
  day: string
  hrv: number | null
  rhr: number | null
  sleep: number | null
  recovery: number | null
  /** Kennungen der Einheiten der letzten 14 Tage */
  ids: string[]
}
export type NewsKey = 'sleep' | 'hrv' | 'rhr' | 'recovery'
export interface News {
  acts: Activity[]
  /** `was` nur bei einem Vergleich; ohne = heute neu dazugekommen */
  values: { k: NewsKey; now: number; was: number | null }[]
}

/** so lange muss die App zu gewesen sein, damit ein neuer Blick beginnt */
export const LOOK_GAP_MS = 30 * 60000
const SPAN = 14

export function lookOf(day: string, m: DayMetrics | null, acts: Activity[], t: number): Look {
  const from = addDaysIso(day, -SPAN)
  return { t, day, hrv: m?.hrv ?? null, rhr: m?.restingHR ?? null, sleep: m?.sleepSecs ?? null, recovery: m?.recovery ?? null, ids: acts.filter((a) => a.date >= from && a.date <= day).map((a) => a.id) }
}

export function newsSince(base: Look, day: string, m: DayMetrics | null, acts: Activity[]): News {
  const from = [addDaysIso(base.day, -SPAN), addDaysIso(day, -SPAN)].sort()[1]
  const seen = new Set(base.ids)
  const fresh = acts.filter((a) => a.date >= from && a.date <= day && !seen.has(a.id)).sort((a, b) => b.start.localeCompare(a.start))
  const values: News['values'] = []
  const add = (k: NewsKey, now: number | null | undefined, was: number | null, sd: number | null | undefined) => {
    if (now == null) return
    // am selben Tag zählt nur, was vorher fehlte: nachträglich berichtigte Werte sind keine Entwicklung
    if (base.day === day) { if (was == null) values.push({ k, now, was: null }) }
    else if (was == null || sd == null) values.push({ k, now, was: null })
    else if (Math.abs(now - was) >= sd) values.push({ k, now, was })
  }
  // Schlaf und Erholung gehören zu einer Nacht: an einem neuen Tag sind sie neu, kein Vergleich
  add('sleep', m?.sleepSecs, base.sleep, null)
  add('recovery', m?.recovery, base.recovery, null)
  add('hrv', m?.hrv, base.hrv, m?.hrvBase?.sd)
  add('rhr', m?.restingHR, base.rhr, m?.rhrBase?.sd)
  return { acts: fresh, values }
}

const WD = ['Sonntag', 'Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag']
/** „heute, 8:05 Uhr“, „gestern, 19:12 Uhr“, „Montag, 19:12 Uhr“, „12.11.“ */
export function sinceText(t: number, today: string): string {
  const d = new Date(t), day = localDay(t)
  const clock = `${d.getHours()}:${String(d.getMinutes()).padStart(2, '0')} Uhr`
  if (day === today) return `heute, ${clock}`
  if (day === addDaysIso(today, -1)) return `gestern, ${clock}`
  if (day > addDaysIso(today, -7)) return `${WD[d.getDay()]}, ${clock}`
  return `${d.getDate()}.${d.getMonth() + 1}.`
}
