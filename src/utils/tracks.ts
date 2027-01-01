/** Strecken für die Landkarte: vereinfachen, entdeckte Felder zählen, Ausschnitt wählen */
import type { Activity } from './biometricsEngine'
import { distKm } from './journey'
import type { Removed } from './unique'

/** Linienstücke einer Einheit, je [lat, lon, lat, lon, …] in 1/100000 Grad; leer = ohne GPS */
export interface Track {
  id: string
  segs: Int32Array[]
}

const K = 1e5
/** ab diesem Sprung zwischen zwei Messungen (km) beginnt ein neues Linienstück: Pause oder Empfangslücke */
const GAP_KM = 0.5
/** erlaubte Abweichung der vereinfachten Linie, rund 12 m */
const TOL = 12 / 111320

/** Douglas-Peucker ohne Rekursion */
function simplify(p: [number, number][], tol: number): [number, number][] {
  if (p.length < 3) return p
  const kx = Math.cos((p[0][0] * Math.PI) / 180)
  const keep = new Uint8Array(p.length)
  keep[0] = keep[p.length - 1] = 1
  const st: [number, number][] = [[0, p.length - 1]]
  while (st.length) {
    const [a, b] = st.pop()!
    const dy = p[b][0] - p[a][0]
    const dx = (p[b][1] - p[a][1]) * kx
    const L = dx * dx + dy * dy
    let best = tol
    let bi = -1
    for (let i = a + 1; i < b; i++) {
      const y = p[i][0] - p[a][0]
      const x = (p[i][1] - p[a][1]) * kx
      const t = L ? Math.max(0, Math.min(1, (x * dx + y * dy) / L)) : 0
      const d = Math.hypot(x - t * dx, y - t * dy)
      if (d > best) {
        best = d
        bi = i
      }
    }
    if (bi > 0) {
      keep[bi] = 1
      st.push([a, bi], [bi, b])
    }
  }
  return p.filter((_, i) => keep[i])
}

export function toTrack(id: string, raw: [number, number][]): Track {
  const pts = raw.filter(([a, b]) => Math.abs(a) <= 90 && Math.abs(b) <= 180 && (Math.abs(a) > 0.01 || Math.abs(b) > 0.01))
  const segs: Int32Array[] = []
  let cur: [number, number][] = []
  const flush = () => {
    if (cur.length > 1) segs.push(Int32Array.from(simplify(cur, TOL).flatMap(([a, b]) => [Math.round(a * K), Math.round(b * K)])))
    cur = []
  }
  for (const p of pts) {
    const l = cur[cur.length - 1]
    if (l && distKm(l[0], l[1], p[0], p[1]) > GAP_KM) flush()
    cur.push(p)
  }
  flush()
  return { id, segs }
}

const FOOT = /^(Run|TrailRun|Walk|Hike)$/
const RIDE = /Ride$|^Cyclocross$/
export type Kind = 'ride' | 'foot'
/** Zwift-Strecken liegen in einer erfundenen Welt und gehören nicht auf die Karte */
export const kindOf = (type: string): Kind | null => (/^Virtual/.test(type) ? null : RIDE.test(type) ? 'ride' : FOOT.test(type) ? 'foot' : null)

/**
 * Welche Einheiten noch zu laden sind, neueste zuerst. Hat die gezählte Aufnahme kein GPS,
 * wird die doppelte Aufnahme eines anderen Geräts vom selben Tag versucht.
 */
export function missing(acts: Activity[], removed: Removed[], have: Record<string, Track>): string[] {
  const out = acts.filter((a) => kindOf(a.type) && (a.distanceM ?? 0) > 200 && !have[a.id]).map((a) => a.id)
  const blank = new Set(acts.filter((a) => kindOf(a.type) && have[a.id]?.segs.length === 0).map((a) => `${a.date} ${kindOf(a.type)}`))
  const twins = removed.filter((r) => !have[r.id] && blank.has(`${r.date} ${kindOf(r.type)}`)).map((r) => r.id)
  return [...out.reverse(), ...twins.reverse()]
}

export interface Line extends Track {
  date: string
  kind: Kind
  /** gezählte Einheit zum Öffnen, null bei der Ersatzaufnahme eines anderen Geräts */
  act: Activity | null
}

export function linesOf(acts: Activity[], removed: Removed[], have: Record<string, Track>): Line[] {
  const out: Line[] = []
  const add = (id: string, date: string, type: string, act: Activity | null) => {
    const kind = kindOf(type)
    const t = have[id]
    if (kind && t?.segs.length) out.push({ ...t, date, kind, act })
  }
  for (const a of acts) add(a.id, a.date, a.type, a)
  for (const r of removed) add(r.id, r.date, r.type, null)
  return out.sort((a, b) => a.date.localeCompare(b.date))
}

/** Feld von etwa 1 × 1 km (0,009° Breite, Länge je Breitengrad angepasst) */
function cell(lat: number, lon: number): string {
  const y = Math.floor(lat / 0.009)
  return `${y}:${Math.floor((lon * Math.cos((y * 0.009 * Math.PI) / 180)) / 0.009)}`
}

/** alle Felder, durch die eine Strecke führt */
export function cells(lines: Track[]): Set<string> {
  const out = new Set<string>()
  for (const l of lines)
    for (const s of l.segs)
      for (let i = 2; i < s.length; i += 2) {
        const [a0, b0, a1, b1] = [s[i - 2] / K, s[i - 1] / K, s[i] / K, s[i + 1] / K]
        const n = Math.max(1, Math.ceil(Math.max(Math.abs(a1 - a0), Math.abs(b1 - b0)) / 0.002))
        for (let k = 0; k <= n; k++) out.add(cell(a0 + ((a1 - a0) * k) / n, b0 + ((b1 - b0) * k) / n))
      }
  return out
}

export interface Box {
  s: number
  w: number
  n: number
  e: number
}
export function boxOf(l: Track): Box {
  const b = { s: 90, w: 180, n: -90, e: -180 }
  for (const s of l.segs)
    for (let i = 0; i < s.length; i += 2) {
      b.s = Math.min(b.s, s[i] / K)
      b.n = Math.max(b.n, s[i] / K)
      b.w = Math.min(b.w, s[i + 1] / K)
      b.e = Math.max(b.e, s[i + 1] / K)
    }
  return b
}
export const union = (list: Box[]): Box => list.reduce((a, b) => ({ s: Math.min(a.s, b.s), w: Math.min(a.w, b.w), n: Math.max(a.n, b.n), e: Math.max(a.e, b.e) }))

/** Ausschnitt um die Gegend mit den meisten Strecken: ohne weit entfernte Orte und ohne die längsten Touren */
export function homeBox(boxes: Box[]): Box | null {
  if (!boxes.length) return null
  const med = (v: number[]) => v.sort((a, b) => a - b)[v.length >> 1]
  const lat = med(boxes.map((b) => (b.s + b.n) / 2))
  const lon = med(boxes.map((b) => (b.w + b.e) / 2))
  const far = (b: Box) => Math.max(distKm(lat, lon, b.s, b.w), distKm(lat, lon, b.n, b.e))
  const near = [...boxes].sort((a, b) => far(a) - far(b))
  return union(near.slice(0, Math.max(1, Math.ceil(near.length * 0.8))))
}
