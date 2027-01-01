/**
 * Sperre gegen doppelte Werte. Alle Daten laufen vor jeder Anzeige und jeder Rechnung hier durch:
 * - Einheiten: gleiche Kennung, zeitgleiche Aufnahmen (mehrere Geräte) und um ganze Stunden verschobene Kopien zählen einmal
 * - Tageswerte: genau eine Zeile je Datum
 * - Fitness und Ermüdung: Intervals zählt doppelte Aufnahmen mit, ihr Anteil wird abgezogen
 */
import type { Activity, WellnessDay } from './biometricsEngine'

/** entfernte Doppelaufnahme; die Last wird gebraucht, um CTL/ATL zu bereinigen */
export interface Removed {
  id: string
  date: string
  type: string
  load: number
}

const DAY = 86400000
const at = (a: Activity) => Date.parse(a.start + 'Z')
const span = (a: Activity) => Math.max(a.durationSec ?? 0, a.elapsedSec ?? 0) * 1000

/** Fahrt, die ein Gerät als Spaziergang abgelegt hat */
const wrongType = (a: Activity) => /Walk|Hike/.test(a.type) && (a.distanceM ?? 0) / Math.max(1, a.durationSec ?? 0) > 3.3

/** Informationsgehalt einer Aufnahme (für die Wahl zwischen Doppelten) */
const richness = (a: Activity) =>
  (a.load ?? 0) + (a.hrZoneSecs?.length ? 50 : 0) + (a.powerZoneSecs?.length ? 50 : 0) + (a.source === 'GARMIN_CONNECT' ? 5 : 0) - (wrongType(a) ? 1000 : 0)

const near = (x: number | null | undefined, y: number | null | undefined, rel: number) => x != null && y != null && x > 0 && y > 0 && Math.abs(x - y) <= rel * Math.max(x, y)

const group = (a: Activity) => (/Ride$|^Cyclocross$/.test(a.type) ? 'ride' : /Run$|Walk|Hike/.test(a.type) ? 'foot' : a.type)

/** Sind zwei Aufnahmen dieselbe Einheit? */
export function sameSession(a: Activity, b: Activity): boolean {
  if (a.id === b.id) return true
  const a0 = at(a)
  const b0 = at(b)
  const la = span(a)
  const lb = span(b)
  // andere Sportart, die ganz in die Pause der längeren Aufnahme passt: eigene Einheit (z. B. Wanderung zwischen Hin- und Rückfahrt)
  const [long, short] = la >= lb ? [a, b] : [b, a]
  if (group(a) !== group(b) && !wrongType(short) && !wrongType(long) && (long.elapsedSec ?? 0) - (long.durationSec ?? 0) >= Math.max(short.durationSec ?? 0, short.elapsedSec ?? 0)) return false
  // zur selben Zeit: Überlappung von mehr als der Hälfte der kürzeren
  if (Math.min(a0 + la, b0 + lb) - Math.max(a0, b0) > 0.5 * Math.min(la, lb)) return true
  // falsche Zeitzone: andere Quelle, ganze Stunden versetzt, sonst in allen Werten gleich
  const h = Math.abs(a0 - b0) / 3600000
  return (
    (a.source ?? '') !== (b.source ?? '') &&
    h <= 14 &&
    Math.abs(h - Math.round(h)) <= 1 / 60 &&
    near(a.durationSec, b.durationSec, 0.01) &&
    near(a.distanceM, b.distanceM, 0.01) &&
    a.avgHr != null &&
    b.avgHr != null &&
    Math.abs(a.avgHr - b.avgHr) <= 1
  )
}

/**
 * Jede Einheit genau einmal: Die Aufnahme mit den meisten Daten gewinnt, jede weitere derselben Einheit fällt weg.
 * Danach gibt es kein Paar mehr, für das sameSession gilt. Einträge ohne Sportart oder Dauer fallen ebenfalls weg.
 */
export function uniqueActivities(list: Activity[]): { kept: Activity[]; removed: Removed[] } {
  const acts = list.filter((a) => a.type && (a.durationSec ?? 0) > 0).sort((x, y) => richness(y) - richness(x) || x.start.localeCompare(y.start) || x.id.localeCompare(y.id))
  const byDay = new Map<number, Activity[]>()
  const ids = new Set<string>()
  const kept: Activity[] = []
  const removed: Removed[] = []
  for (const a of acts) {
    if (ids.has(a.id)) continue
    ids.add(a.id)
    const d0 = Math.floor(at(a) / DAY)
    const d1 = Math.floor((at(a) + span(a)) / DAY)
    let dup = false
    for (let d = d0 - 1; d <= d1 + 1 && !dup; d++) dup = !!byDay.get(d)?.some((b) => sameSession(a, b))
    if (dup) {
      removed.push({ id: a.id, date: a.date, type: a.type, load: a.load ?? 0 })
      continue
    }
    kept.push(a)
    for (let d = d0; d <= d1; d++) byDay.set(d, [...(byDay.get(d) ?? []), a])
  }
  return { kept: kept.sort((x, y) => x.start.localeCompare(y.start) || x.id.localeCompare(y.id)), removed }
}

/** Beginn der Strava-Einträge, die Intervals ohne Inhalt liefert und für die es keine andere Aufnahme derselben Zeit gibt */
export function hiddenStrava(list: Activity[], kept: Activity[]): string[] {
  return list
    .filter((a) => a.source === 'STRAVA' && !a.type)
    .filter((a) => !kept.some((k) => k.date === a.date && at(a) >= at(k) - 10 * 60000 && at(a) < at(k) + span(k)))
    .map((a) => a.start)
}

/** Genau eine Zeile je Datum; bei mehreren gewinnt die spätere, Lücken füllt die frühere */
export function uniqueDays(list: WellnessDay[]): WellnessDay[] {
  const by = new Map<string, WellnessDay>()
  for (const w of list) {
    const old = by.get(w.date)
    by.set(w.date, old ? { ...old, ...(Object.fromEntries(Object.entries(w).filter(([, v]) => v != null)) as Partial<WellnessDay>) } : w)
  }
  return [...by.values()].sort((x, y) => x.date.localeCompare(y.date))
}

export const mergeRemoved = (...lists: (Removed[] | undefined)[]): Removed[] => [...new Map(lists.flatMap((l) => l ?? []).map((r) => [r.id, r])).values()]

const K_CTL = 1 - Math.exp(-1 / 42)
const K_ATL = 1 - Math.exp(-1 / 7)

/**
 * CTL/ATL ohne Doppelte. Beide sind exponentielle Mittel und damit linear: Mittel(alle) − Mittel(Doppelte) = Mittel(ohne Doppelte).
 * So bleibt die Rechnung von Intervals erhalten, nur der Anteil der Doppelten geht ab. „Workout“ zählt in Intervals nur für ATL.
 */
export function cleanFitness(days: WellnessDay[], removed: Removed[]): WellnessDay[] {
  const dup = removed.filter((r) => r.load > 0)
  if (!dup.length || !days.length) return days
  const c = new Map<string, number>()
  const a = new Map<string, number>()
  for (const r of dup) {
    a.set(r.date, (a.get(r.date) ?? 0) + r.load)
    if (r.type !== 'Workout') c.set(r.date, (c.get(r.date) ?? 0) + r.load)
  }
  const by = new Map(days.map((d) => [d.date, d]))
  const out = new Map<string, WellnessDay>()
  const end = Date.parse(days[days.length - 1].date)
  let dc = 0
  let da = 0
  const past: number[] = []
  for (let t = Date.parse(dup.reduce((m, r) => (r.date < m ? r.date : m), dup[0].date)); t <= end; t += DAY) {
    const d = new Date(t).toISOString().slice(0, 10)
    dc += ((c.get(d) ?? 0) - dc) * K_CTL
    da += ((a.get(d) ?? 0) - da) * K_ATL
    past.push(dc)
    const w = by.get(d)
    if (!w) continue
    out.set(d, {
      ...w,
      ctl: w.ctl == null ? w.ctl : Math.max(0, w.ctl - dc),
      atl: w.atl == null ? w.atl : Math.max(0, w.atl - da),
      rampRate: w.rampRate == null ? w.rampRate : w.rampRate - (dc - (past.at(-8) ?? 0)),
    })
  }
  return days.map((d) => out.get(d.date) ?? d)
}
