import { colors } from '../theme/tokens'
import type { Place } from '../utils/journey'
import { boxOf, type Box, type Line } from '../utils/tracks'

/* Weltkoordinaten: Mercator, ganze Welt = 1 */
export const wx = (lon: number) => lon / 360 + 0.5
export const wy = (lat: number) => 0.5 - Math.log(Math.tan(Math.PI / 4 + (lat * Math.PI) / 360)) / (2 * Math.PI)

export interface View {
  x: number
  y: number
  /** Bildpunkte je Weltbreite */
  k: number
}
export const K_MIN = 1500
export const K_MAX = 3e7

type Pts = Float64Array
/** Linie in Weltkoordinaten mit Rahmen [x0, y0, x1, y1] */
interface Shape {
  p: Pts
  b: [number, number, number, number]
}
function toShape(p: Pts): Shape {
  const b: Shape['b'] = [1, 1, 0, 0]
  for (let i = 0; i < p.length; i += 2) {
    b[0] = Math.min(b[0], p[i])
    b[1] = Math.min(b[1], p[i + 1])
    b[2] = Math.max(b[2], p[i])
    b[3] = Math.max(b[3], p[i + 1])
  }
  return { p, b }
}

export interface Base {
  land: Shape[]
  grenzen: Shape[]
  fluesse: Shape[]
  orte: { n: string; x: number; y: number }[]
  /** dieselben Orte mit Breite und Länge */
  places: Place[]
}
let baseMemo: Promise<Base> | null = null
/** Kartengrundlage liegt in der App (scripts/karten.py), kein Kartendienst */
export const loadBase = () =>
  (baseMemo ??= import('../lib/geo/karte.json').then(({ default: d }) => {
    const dec = (l: number[], k: number) => {
      const o = new Float64Array(l.length)
      let [a, b] = [0, 0]
      for (let i = 0; i < l.length; i += 2) {
        o[i] = wx((a += l[i]) / k)
        o[i + 1] = wy((b += l[i + 1]) / k)
      }
      return toShape(o)
    }
    return {
      land: d.land.map((l) => dec(l, 100)),
      grenzen: d.grenzen.map((l) => dec(l, 1000)),
      fluesse: d.fluesse.map((l) => dec(l, 1000)),
      orte: (d.orte as [string, number, number, number][]).map(([n, x, y]) => ({ n, x: wx(x / 1000), y: wy(y / 1000) })),
      places: (d.orte as [string, number, number, number][]).map(([n, x, y]) => ({ n, lat: y / 1000, lon: x / 1000 })),
    }
  }))

export type Drawn = Line & { shapes: Shape[]; box: Box }
const drawMemo = new WeakMap<Int32Array[], { shapes: Shape[]; box: Box }>()
export function drawn(l: Line): Drawn {
  let m = drawMemo.get(l.segs)
  if (!m) {
    m = {
      box: boxOf(l),
      shapes: l.segs.map((s) => {
        const o = new Float64Array(s.length)
        for (let i = 0; i < s.length; i += 2) {
          o[i] = wx(s[i + 1] / 1e5)
          o[i + 1] = wy(s[i] / 1e5)
        }
        return toShape(o)
      }),
    }
    drawMemo.set(l.segs, m)
  }
  return { ...l, ...m }
}

export function fit(b: Box, w: number, h: number, pad = 20): View {
  const [x0, x1, y0, y1] = [wx(b.w), wx(b.e), wy(b.n), wy(b.s)]
  const k = Math.min((w - 2 * pad) / Math.max(x1 - x0, 1e-7), (h - 2 * pad) / Math.max(y1 - y0, 1e-7))
  return { x: (x0 + x1) / 2, y: (y0 + y1) / 2, k: Math.min(2e6, Math.max(K_MIN, k)) }
}

/** Farben der Designs für die Zeichenfläche auflösen */
function palette(el: HTMLElement) {
  const probe = document.createElement('span')
  el.appendChild(probe)
  const get = (c: string) => {
    probe.style.color = c
    return getComputedStyle(probe).color
  }
  const out = { card: get(colors.card), line: get(colors.line), label: get(colors.label), text: get(colors.text), water: get(colors.sleep), ride: get(colors.strain), foot: get(colors.violet), font: getComputedStyle(el).fontFamily }
  probe.remove()
  return out
}

function trace(c: CanvasRenderingContext2D, s: Shape, v: View, w: number, h: number): boolean {
  const X = (x: number) => (x - v.x) * v.k + w / 2
  const Y = (y: number) => (y - v.y) * v.k + h / 2
  if (X(s.b[2]) < 0 || X(s.b[0]) > w || Y(s.b[3]) < 0 || Y(s.b[1]) > h) return false
  let [lx, ly] = [X(s.p[0]), Y(s.p[1])]
  c.moveTo(lx, ly)
  for (let i = 2; i < s.p.length; i += 2) {
    const x = X(s.p[i])
    const y = Y(s.p[i + 1])
    // Punkte dichter als ein halber Bildpunkt sieht man nicht
    if (i < s.p.length - 2 && Math.abs(x - lx) + Math.abs(y - ly) < 0.7) continue
    c.lineTo(x, y)
    lx = x
    ly = y
  }
  return true
}

/** Ort mit Namen, der immer zu sehen ist */
export interface Mark {
  n: string
  lat: number
  lon: number
  /** eigener Standort: großer Punkt */
  here?: boolean
}

export function paint(cv: HTMLCanvasElement, v: View, base: Base | null, lines: Drawn[], sel: string | null, marks: Mark[] = []) {
  const c = cv.getContext('2d')
  if (!c) return
  const dpr = Math.min(2, window.devicePixelRatio || 1)
  const [w, h] = [cv.clientWidth, cv.clientHeight]
  if (cv.width !== Math.round(w * dpr) || cv.height !== Math.round(h * dpr)) {
    cv.width = Math.round(w * dpr)
    cv.height = Math.round(h * dpr)
  }
  const col = palette(cv.parentElement as HTMLElement)
  c.setTransform(dpr, 0, 0, dpr, 0, 0)
  c.globalAlpha = 1
  c.fillStyle = col.card
  c.fillRect(0, 0, w, h)
  c.lineJoin = c.lineCap = 'round'
  if (base) {
    c.globalAlpha = 0.16
    c.fillStyle = col.water
    c.fillRect(0, 0, w, h)
    c.globalAlpha = 1
    c.fillStyle = col.card
    c.beginPath()
    for (const s of base.land) trace(c, s, v, w, h)
    c.fill('evenodd')
    // Flüsse und Grenzen gibt es nur für Mitteleuropa: in der Weitansicht weglassen
    const near = v.k > 4500
    c.globalAlpha = near ? 0.45 : 0
    c.strokeStyle = col.water
    c.lineWidth = v.k > 2e5 ? 3 : 1.2
    c.beginPath()
    for (const s of base.fluesse) trace(c, s, v, w, h)
    c.stroke()
    c.strokeStyle = col.label
    c.lineWidth = 0.8
    c.beginPath()
    for (const s of base.grenzen) trace(c, s, v, w, h)
    c.stroke()
  }
  // jede Strecke halb durchsichtig: oft gefahrene Wege werden kräftiger
  c.lineWidth = v.k > 4e5 ? 2.6 : 1.8
  for (const l of lines) {
    c.globalAlpha = sel ? 0.2 : 0.42
    c.strokeStyle = l.kind === 'ride' ? col.ride : col.foot
    c.beginPath()
    for (const s of l.shapes) trace(c, s, v, w, h)
    c.stroke()
  }
  const hit = sel ? lines.find((l) => l.id === sel) : null
  if (hit) {
    c.globalAlpha = 1
    for (const [color, width] of [[col.card, 7], [hit.kind === 'ride' ? col.ride : col.foot, 3.4]] as [string, number][]) {
      c.strokeStyle = color
      c.lineWidth = width
      c.beginPath()
      for (const s of hit.shapes) trace(c, s, v, w, h)
      c.stroke()
    }
  }
  if (base || marks.length) {
    c.globalAlpha = 1
    c.font = `600 12px ${col.font}`
    c.textBaseline = 'middle'
    const used: [number, number, number, number][] = []
    /** eigener Standort als großer Punkt */
    const dot = (x: number, y: number) => {
      c.globalAlpha = 0.3
      c.fillStyle = lines[0]?.kind === 'foot' ? col.foot : col.ride
      c.beginPath()
      c.arc(x, y, 10, 0, 7)
      c.fill()
      c.globalAlpha = 1
      c.beginPath()
      c.arc(x, y, 5.5, 0, 7)
      c.fill()
      c.strokeStyle = col.text
      c.lineWidth = 2
      c.stroke()
      used.push([x - 9, y - 9, x + 9, y + 9])
    }
    const list = [...marks.map((m) => ({ n: m.n, x: wx(m.lon), y: wy(m.lat), must: true, here: !!m.here })), ...(base?.orte ?? [])]
    for (const o of list) {
      if (used.length >= (marks.length ? marks.length + 5 : 14)) break
      const must = 'must' in o
      const here = 'here' in o && o.here
      const x = (o.x - v.x) * v.k + w / 2
      const y = (o.y - v.y) * v.k + h / 2
      if (x < 6 || x > w - 6 || y < 12 || y > h - 12) continue
      const tw = c.measureText(o.n).width
      if (here) dot(x, y)
      // rechts vom Punkt, sonst links; Stationen weichen auch nach oben und unten aus
      const gap = must ? 9 : 7
      const spots: [number, number][] = [[x + gap, y], [x - gap - tw, y], ...(must ? ([[x - tw / 2, y - 18], [x - tw / 2, y + 18], [x + 12, y - 14], [x - 12 - tw, y + 14]] as [number, number][]) : [])]
      const m = must ? 1 : 10
      const box = ([tx, ty]: [number, number]): [number, number, number, number] => [tx - m, ty - (must ? 8 : 14), tx + tw + m, ty + (must ? 8 : 14)]
      const spot = here
        ? undefined
        : (must ? spots : spots.slice(x + 7 + tw > w - 4 ? 1 : 0, x + 7 + tw > w - 4 ? 2 : 1)).find((q) => {
            const r = box(q)
            return q[0] >= 4 && q[0] + tw <= w - 4 && r[1] > 0 && r[3] < h && !used.some((u) => r[0] < u[2] && r[2] > u[0] && r[1] < u[3] && r[3] > u[1])
          })
      if (!spot) continue
      const [tx, ty] = spot
      const r = box(spot)
      used.push(r)
      c.fillStyle = must ? col.text : col.label
      c.beginPath()
      c.arc(x, y, must ? 3 : 2, 0, 7)
      c.fill()
      c.strokeStyle = col.card
      c.lineWidth = 3.5
      c.strokeText(o.n, tx, ty)
      c.fillText(o.n, tx, ty)
    }
  }
}
