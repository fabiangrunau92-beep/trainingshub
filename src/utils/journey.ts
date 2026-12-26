/** Weg des Jahres: Kilometer mit dem Rad und zu Fuß als Reise vom Heimatort nach Osten */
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

/** Rhein, Main und Donau hinab, dann die Seidenstraße: am Anfang dicht, damit auch Schritte vorankommen */
export const ROUTE: Place[] = [
  pl('Köln', 50.94, 6.96), pl('Bonn', 50.73, 7.1), pl('Koblenz', 50.36, 7.59), pl('Mainz', 50.0, 8.27), pl('Frankfurt', 50.11, 8.68),
  pl('Aschaffenburg', 49.98, 9.15), pl('Würzburg', 49.79, 9.94), pl('Nürnberg', 49.45, 11.08), pl('Regensburg', 49.02, 12.1), pl('Passau', 48.57, 13.46),
  pl('Linz', 48.31, 14.29), pl('Wien', 48.21, 16.37), pl('Bratislava', 48.15, 17.11), pl('Budapest', 47.5, 19.04), pl('Szeged', 46.25, 20.15),
  pl('Belgrad', 44.79, 20.45), pl('Niš', 43.32, 21.9), pl('Sofia', 42.7, 23.32), pl('Plovdiv', 42.14, 24.75), pl('Edirne', 41.68, 26.56),
  pl('Istanbul', 41.01, 28.98), pl('Ankara', 39.93, 32.86), pl('Sivas', 39.75, 37.02), pl('Erzurum', 39.9, 41.27), pl('Tiflis', 41.72, 44.79),
  pl('Jerewan', 40.18, 44.51), pl('Täbris', 38.08, 46.29), pl('Teheran', 35.69, 51.39), pl('Maschhad', 36.3, 59.6), pl('Buchara', 39.77, 64.42),
  pl('Samarkand', 39.65, 66.96), pl('Taschkent', 41.3, 69.24), pl('Bischkek', 42.87, 74.59), pl('Almaty', 43.24, 76.89), pl('Ürümqi', 43.83, 87.62),
  pl('Dunhuang', 40.14, 94.66), pl('Lanzhou', 36.06, 103.83), pl('Xi’an', 34.34, 108.94), pl('Peking', 39.9, 116.4),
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
      if (a.type === 'VirtualRide') o.indoor += km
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
  const n = new Map<string, number>()
  let day = ''
  for (const a of [...acts].sort((x, y) => x.start.localeCompare(y.start))) {
    if (a.date === day) continue
    day = a.date
    const w = a.name.replace(/\(.*?\)/g, ' ').split(/\s+/).filter(Boolean)
    const hit = [3, 2, 1].map((k) => w.slice(0, k).join(' ')).find((x) => by.has(x))
    if (hit && !/^Virtual/.test(a.type)) n.set(hit, (n.get(hit) ?? 0) + 1)
  }
  const best = [...n].sort((a, b) => b[1] - a[1])[0]
  return best && best[1] >= 3 ? by.get(best[0])! : null
}
