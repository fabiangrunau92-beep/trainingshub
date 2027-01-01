/** Weg des Jahres: Kilometer mit dem Rad und zu Fuß als Reise vom Heimatort nach Südosten */
import { STRIDE_WALK_M, type Activity, type WellnessDay } from './biometricsEngine'

const R = 6371
const rad = (d: number) => (d * Math.PI) / 180
export function distKm(aLat: number, aLon: number, bLat: number, bLon: number): number {
  const h = Math.sin(rad(bLat - aLat) / 2) ** 2 + Math.cos(rad(aLat)) * Math.cos(rad(bLat)) * Math.sin(rad(bLon - aLon) / 2) ** 2
  return 2 * R * Math.asin(Math.sqrt(h))
}

export interface Place {
  n: string
  lat: number
  lon: number
}
const pl = (n: string, lat: number, lon: number): Place => ({ n, lat, lon })

/** Von Köln nach Kapstadt, nur über Orte, die jeder kennt; am Anfang dicht, damit auch Schritte vorankommen */
export const ROUTE: Place[] = [
  pl('Köln', 50.94, 6.96), pl('Bonn', 50.73, 7.1), pl('Koblenz', 50.36, 7.59), pl('Mainz', 50.0, 8.27), pl('Frankfurt', 50.11, 8.68),
  pl('Würzburg', 49.79, 9.94), pl('Nürnberg', 49.45, 11.08), pl('München', 48.14, 11.58), pl('Salzburg', 47.8, 13.04), pl('Wien', 48.21, 16.37),
  pl('Budapest', 47.5, 19.04), pl('Belgrad', 44.79, 20.45), pl('Sofia', 42.7, 23.32), pl('Istanbul', 41.01, 28.98), pl('Ankara', 39.93, 32.86),
  pl('Aleppo', 36.2, 37.16), pl('Damaskus', 33.51, 36.29), pl('Jerusalem', 31.78, 35.22), pl('Kairo', 30.04, 31.24), pl('Luxor', 25.69, 32.64),
  pl('Assuan', 24.09, 32.9), pl('Khartum', 15.5, 32.56), pl('Addis Abeba', 9.03, 38.74), pl('Nairobi', -1.29, 36.82), pl('Daressalam', -6.79, 39.21),
  pl('Lusaka', -15.39, 28.32), pl('Harare', -17.83, 31.05), pl('Johannesburg', -26.2, 28.05), pl('Kapstadt', -33.92, 18.42),
]
/** Straßen sind länger als die Luftlinie: üblicher Umwegfaktor */
const DETOUR = 1.2

export interface Stop extends Place {
  km: number
}

/** Stationen mit Kilometern ab dem Heimatort; Orte direkt vor der Haustür fallen weg */
export function stopsFrom(home: Place): Stop[] {
  const out: Stop[] = [{ ...home, km: 0 }]
  for (const p of ROUTE) {
    const l = out[out.length - 1]
    const d = distKm(l.lat, l.lon, p.lat, p.lon) * DETOUR
    if (d < 5) continue
    out.push({ ...p, km: l.km + d })
  }
  return out
}

export interface Leg {
  km: number
  last: Stop
  next: Stop | null
  here: { lat: number; lon: number }
  /** zurückgelegter Weg [lat, lon] */
  done: [number, number][]
}

export function legOf(stops: Stop[], km: number): Leg {
  const i = stops.findIndex((s) => s.km > km)
  const next = i < 0 ? null : stops[i]
  const last = i < 0 ? stops[stops.length - 1] : stops[i - 1]
  const f = next ? (km - last.km) / (next.km - last.km) : 0
  const here = next ? { lat: last.lat + (next.lat - last.lat) * f, lon: last.lon + (next.lon - last.lon) * f } : { lat: last.lat, lon: last.lon }
  return { km, last, next, here, done: [...stops.filter((s) => s.km <= km).map((s) => [s.lat, s.lon] as [number, number]), [here.lat, here.lon]] }
}

/** runder Weg durch alle Punkte (Catmull-Rom) statt harter Knicke */
export function smooth(pts: [number, number][], n = 14): [number, number][] {
  const out: [number, number][] = []
  for (let i = 0; i + 1 < pts.length; i++) {
    const [a, b, c, d] = [pts[i - 1] ?? pts[i], pts[i], pts[i + 1], pts[i + 2] ?? pts[i + 1]]
    for (let j = 0; j < n; j++) {
      const t = j / n
      const at = (k: 0 | 1) => {
        const [m0, m1] = [(c[k] - a[k]) * 0.45, (d[k] - b[k]) * 0.45]
        return (2 * t ** 3 - 3 * t ** 2 + 1) * b[k] + (t ** 3 - 2 * t ** 2 + t) * m0 + (3 * t ** 2 - 2 * t ** 3) * c[k] + (t ** 3 - t ** 2) * m1
      }
      out.push([at(0), at(1)])
    }
  }
  return [...out, pts[pts.length - 1]]
}

export interface YearKm {
  ride: number
  /** Fahrzeit in Sekunden (ohne Pausen) */
  rideSec: number
  run: number
  runSec: number
  /** davon auf der Rolle */
  indoor: number
  foot: number
  steps: number
  /** erster Tag im Jahr mit Schrittwert, null = keiner */
  stepsFrom: string | null
  /** Kilometer aus aufgezeichneten Läufen und Spaziergängen an Tagen ohne Schrittwert */
  walked: number
}

/** Kilometer vom 1. Januar bis zum Tag `end`; Schritte aus Intervals, sonst aus Health Connect */
export function yearKm(data: { activities: Activity[]; wellness: WellnessDay[] }, hc: Record<string, { steps?: number }>, end: string): YearKm {
  const from = `${end.slice(0, 4)}-01-01`
  const inYear = (d: string) => d >= from && d <= end
  const steps = new Map<string, number>()
  for (const [d, v] of Object.entries(hc)) if (inYear(d) && v.steps) steps.set(d, v.steps)
  for (const w of data.wellness) if (inYear(w.date) && w.steps) steps.set(w.date, w.steps)
  const o: YearKm = { ride: 0, rideSec: 0, run: 0, runSec: 0, indoor: 0, foot: 0, steps: 0, stepsFrom: [...steps.keys()].sort()[0] ?? null, walked: 0 }
  for (const a of data.activities) {
    if (!inYear(a.date)) continue
    const km = Math.max(0, a.distanceM ?? 0) / 1000
    const sec = a.durationSec ?? 0
    if (/Ride$/.test(a.type)) {
      o.ride += km
      o.rideSec += sec
      if (a.indoor || a.type === 'VirtualRide') o.indoor += km
      continue
    }
    if (/Run$/.test(a.type)) {
      o.run += km
      o.runSec += sec
    }
    if (/(Run|Walk|Hike)$/.test(a.type) && !steps.has(a.date)) o.walked += km
  }
  for (const v of steps.values()) o.steps += v
  o.foot = (o.steps * STRIDE_WALK_M) / 1000 + o.walked
  return o
}

/** Kalenderjahre mit Einheiten zu Rad oder Fuß, ältestes zuerst; das Jahr von `end` ist immer dabei */
export function yearsOf(acts: Activity[], end: string): string[] {
  const y = new Set(acts.filter((a) => a.date <= end && /(Ride|Run|Walk|Hike)$/.test(a.type)).map((a) => a.date.slice(0, 4)))
  return [...y.add(end.slice(0, 4))].sort()
}

/**
 * Heimatort aus den Namen, die Garmin vergibt („Ort Radfahren“): der häufigste Ort,
 * an dem die erste Einheit eines Tages beginnt. So steht kein Wohnort im Code.
 */
export function homePlace(acts: Activity[], places: Place[]): Place | null {
  const by = new Map([...places].reverse().map((p) => [p.n, p])) // bei gleichem Namen gewinnt der größere Ort (Liste nach Einwohnern)
  const longest = Math.max(1, ...places.map((p) => p.n.split(' ').length))
  const n = new Map<string, number>()
  let day = ''
  for (const a of [...acts].sort((x, y) => x.start.localeCompare(y.start))) {
    if (a.date === day) continue
    day = a.date
    const w = a.name.replace(/\(.*?\)/g, ' ').split(/\s+/).filter(Boolean)
    const hit = Array.from({ length: Math.min(longest, w.length) }, (_, k, l = Math.min(longest, w.length)) => l - k).map((k) => w.slice(0, k).join(' ')).find((x) => by.has(x))
    if (hit && !/^Virtual/.test(a.type)) n.set(hit, (n.get(hit) ?? 0) + 1)
  }
  const best = [...n].sort((a, b) => b[1] - a[1])[0]
  return best && best[1] >= 3 ? by.get(best[0])! : null
}
