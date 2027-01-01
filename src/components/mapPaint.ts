import { alpha, colors } from '../theme/tokens'
import { SIGHTS, type Sight, type SightKind } from '../lib/geo/sights'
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
  laender: { id: number; n: string; rank: number; x: number; y: number; rings: Shape[]; w: number }[]
  seen: Shape[]
  /** Grenzen und Namen der Bundesländer */
  linien: Shape[]
  regionen: { n: string; x: number; y: number }[]
  fluesse: Shape[]
  /** pop in Tausend; known = allgemein bekannt, steht auch in der Weitansicht */
  orte: { n: string; x: number; y: number; pop: number; known: boolean }[]
  /** dieselben Orte mit Breite und Länge */
  places: Place[]
}
type Ort = [string, number, number, number, number]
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
      laender: (d.laender as [string, number, number, number, number, number[][]][]).map(([n, , rank, x, y, r], id) => {
        const rings = r.map((l) => dec(l.slice(0, -1), l[l.length - 1] ? 1000 : 100))
        return { id, n, rank, x: wx(x / 100), y: wy(y / 100), rings, w: Math.max(...rings.map((s) => s.b[2] - s.b[0])) }
      }),
      seen: d.seen.map((l) => dec(l, 100)),
      linien: d.linien.map((l) => dec(l, 1000)),
      regionen: (d.regionen as [string, number, number][]).map(([n, x, y]) => ({ n, x: wx(x / 1000), y: wy(y / 1000) })),
      fluesse: d.fluesse.map((l) => dec(l, 1000)),
      orte: (d.orte as Ort[]).map(([n, x, y, pop, known]) => ({ n, x: wx(x / 1000), y: wy(y / 1000), pop, known: !!known })),
      places: (d.orte as Ort[]).map(([n, x, y]) => ({ n, lat: y / 1000, lon: x / 1000 })),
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

/** Fingerpunkt in den Maßen der Karte: Bei größerer Schrift ist die ganze App vergrößert, das Rechteck also breiter als clientWidth */
export function localPoint(el: HTMLElement, e: { clientX: number; clientY: number }): [number, number] {
  const r = el.getBoundingClientRect()
  const s = el.clientWidth ? r.width / el.clientWidth : 1
  return [(e.clientX - r.left) / s, (e.clientY - r.top) / s]
}

/** höchstens so nah, dass rund 50 km und damit bekannte Städte im Bild sind; näher geht es von Hand */
export function fit(b: Box, w: number, h: number, pad = 20): View {
  const [x0, x1, y0, y1] = [wx(b.w), wx(b.e), wy(b.n), wy(b.s)]
  const k = Math.min((w - 2 * pad) / Math.max(x1 - x0, 1e-7), (h - 2 * pad) / Math.max(y1 - y0, 1e-7))
  return { x: (x0 + x1) / 2, y: (y0 + y1) / 2, k: Math.min(2.2e5, k) }
}

const mix = (a: string, pct: number, b: string) => `color-mix(in srgb, ${a} ${pct}%, ${b})`
/** Farben des gewählten Designs für die Zeichenfläche auflösen */
function readPalette(el: HTMLElement) {
  const probe = document.createElement('span')
  el.appendChild(probe)
  const get = (c: string) => {
    probe.style.color = c
    return getComputedStyle(probe).color
  }
  const light = getComputedStyle(el).getPropertyValue('--scheme').trim() === 'light'
  // Länder auf dem Weg: Verlauf von Blau über Türkis zu Gold, der Rest bleibt ruhig
  const lit = (pct: number) => [colors.strain, colors.strain2, colors.recYellow].map((c) => get(mix(c, pct, colors.card)))
  const out = {
    light,
    card: get(colors.card),
    label: get(mix(colors.text, 82, colors.card)),
    text: get(colors.text),
    halo: light ? get(colors.card) : get(mix('black', 55, colors.bg)),
    sea: get(light ? mix(colors.strain, 20, colors.card) : mix(colors.strain, 7, colors.bg)),
    land: get(light ? mix(colors.indigo, 13, colors.card) : mix(colors.indigo, 26, colors.card)),
    coast: get(alpha(colors.strain, light ? 45 : 40)),
    river: get(mix(colors.strain, light ? 60 : 75, light ? colors.card : colors.text)),
    edge: get(light ? mix(colors.text, 28, colors.card) : mix(colors.indigo, 45, colors.card)),
    lit: lit(light ? 48 : 66),
    // nah heran füllt ein Land das ganze Bild: dann gedämpft
    litNear: lit(light ? 24 : 34),
    litEdge: get(alpha(light ? colors.card : colors.text, light ? 90 : 45)),
    ride: get(colors.strain),
    foot: get(colors.violet),
    way: { ride: light ? get(colors.strain) : '#fff', foot: light ? get(colors.violet) : get(mix(colors.violet, 60, 'white')) },
    sight: get(colors.recYellow),
    font: getComputedStyle(el).fontFamily,
  }
  probe.remove()
  return out
}
const palettes = new WeakMap<HTMLElement, { key: string; p: ReturnType<typeof readPalette> }>()
function palette(el: HTMLElement) {
  const d = document.documentElement.dataset
  const key = `${d.theme}|${d.font}`
  let m = palettes.get(el)
  if (m?.key !== key) palettes.set(el, (m = { key, p: readPalette(el) }))
  return m.p
}

/** Symbole im Feld 16 × 16 */
const GLYPH: Record<SightKind, string> = {
  church: 'M3 14V8l2-5 2 5v1h2V8l2-5 2 5v6h-4v-2a1 1 0 0 0-2 0v2z',
  tower: 'M7.4 1h1.2l.6 5 2.8 8H9.6L8 10.5 6.4 14H4l2.8-8z',
  castle: 'M2 14V4h2v2h1V4h2v3h2V4h2v2h1V4h2v10H9.5v-3a1.5 1.5 0 0 0-3 0v3z',
  dome: 'M7.5 1h1v2.1A5 5 0 0 1 13 8v6H3V8a5 5 0 0 1 4.5-4.9z',
  temple: 'M8 2l6 3.5V7H2V5.5zM3 8h2v4H3zM7 8h2v4H7zM11 8h2v4h-2zM2 12.5h12V14H2z',
  pyramid: 'M6 4l5.5 10H.8zM11.4 7.5L15.2 14h-2.6L10 9.5z',
  mountain: 'M6.2 3l3 5 1.5-2.2L15.2 14H.8z',
  gate: 'M2 3h12v3h-1v8h-2V7.5H9V14H7V7.5H5V14H3V6H2z',
  falls: 'M2 3h12v2H2zM3 6h2v6H3zM7 6h2v8H7zM11 6h2v6h-2z',
  bridge: 'M1 9h14v2h-2v3h-2v-3H5v3H3v-3H1zM4 9a4 4 0 0 1 8 0z',
}
const glyphs = new Map<SightKind, Path2D>()
const glyph = (k: SightKind) => glyphs.get(k) ?? glyphs.set(k, new Path2D(GLYPH[k])).get(k)!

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

type Rect = [number, number, number, number]
/** gezeichnete Sehenswürdigkeit mit ihrer Stelle auf der Zeichenfläche */
export interface Spot {
  x: number
  y: number
  sight: Sight
}
export const spotAt = (spots: Spot[], x: number, y: number) =>
  spots.filter((s) => Math.hypot(s.x - x, s.y - y) < 20).sort((a, b) => Math.hypot(a.x - x, a.y - y) - Math.hypot(b.x - x, b.y - y))[0]?.sight ?? null

/** Raster der Felder (6 × 6 Punkte), durch die eine Strecke läuft */
const G = 6
function covered(lines: Drawn[], v: View, w: number, h: number) {
  const cols = Math.ceil(w / G) + 1
  const seen = new Uint8Array(cols * (Math.ceil(h / G) + 1))
  for (const l of lines)
    for (const s of l.shapes) {
      const X = (x: number) => (x - v.x) * v.k + w / 2
      const Y = (y: number) => (y - v.y) * v.k + h / 2
      if (X(s.b[2]) < 0 || X(s.b[0]) > w || Y(s.b[3]) < 0 || Y(s.b[1]) > h) continue
      let [ax, ay] = [X(s.p[0]), Y(s.p[1])]
      for (let i = 2; i < s.p.length; i += 2) {
        const [bx, by] = [X(s.p[i]), Y(s.p[i + 1])]
        const d = Math.hypot(bx - ax, by - ay)
        if (d < G / 2 && i < s.p.length - 2) continue
        // lange Stücke außerhalb nicht Punkt für Punkt ablaufen
        const n = Math.min(4000, Math.ceil(d / (G / 2)))
        if (Math.max(ax, bx) >= 0 && Math.min(ax, bx) <= w && Math.max(ay, by) >= 0 && Math.min(ay, by) <= h)
          for (let j = 0; j <= n; j++) {
            const [x, y] = [ax + ((bx - ax) * j) / (n || 1), ay + ((by - ay) * j) / (n || 1)]
            if (x >= 0 && x < w && y >= 0 && y < h) seen[Math.floor(y / G) * cols + Math.floor(x / G)] = 1
          }
        ax = bx
        ay = by
      }
    }
  return (r: Rect) => {
    for (let y = Math.max(0, Math.floor(r[1] / G)); y <= Math.floor(Math.min(h - 1, r[3]) / G); y++)
      for (let x = Math.max(0, Math.floor(r[0] / G)); x <= Math.floor(Math.min(w - 1, r[2]) / G); x++) if (seen[y * cols + x]) return true
    return false
  }
}

/** Ausweichstellen der Symbole: erst am Ort selbst, dann im Kreis darum */
const AROUND: [number, number][] = [[0, 0], ...[15, 22].flatMap((r) => [270, 0, 180, 90, 315, 225, 45, 135].map((a): [number, number] => [r * Math.cos((a * Math.PI) / 180), r * Math.sin((a * Math.PI) / 180)]))]

/** fertiges Bild mit Rand ringsum: beim Schieben und Zoomen wird nur dieses bewegt, sonst ruckelt es */
export interface Snap {
  cv: HTMLCanvasElement
  v: View
  w: number
  h: number
}
const RIM = 0.35
export function snapshot(el: HTMLCanvasElement, v: View, base: Base | null, lines: Drawn[], sel: string | null): Snap {
  const cv = document.createElement('canvas')
  const [w, h] = [Math.round(el.clientWidth * (1 + 2 * RIM)), Math.round(el.clientHeight * (1 + 2 * RIM))]
  paint(cv, v, base, lines, sel, [], [], { w, h, host: el.parentElement as HTMLElement })
  return { cv, v, w, h }
}
/** Bild an die neue Ansicht rücken; false, wenn es den Ausschnitt nicht mehr füllt */
export function glide(el: HTMLCanvasElement, s: Snap, v: View): boolean {
  const c = el.getContext('2d')
  const [w, h] = [el.clientWidth, el.clientHeight]
  const f = v.k / s.v.k
  const x = (s.v.x - v.x) * v.k + w / 2 - (s.w * f) / 2
  const y = (s.v.y - v.y) * v.k + h / 2 - (s.h * f) / 2
  if (!c || f > 3 || x > 0 || y > 0 || x + s.w * f < w || y + s.h * f < h) return false
  const dpr = el.width / w
  c.setTransform(dpr, 0, 0, dpr, 0, 0)
  c.globalAlpha = 1
  c.drawImage(s.cv, x, y, s.w * f, s.h * f)
  return true
}

/** Länder, durch die eine Strecke führt (kurze Ecken unter etwa 20 km zählen nicht) */
const crossMemo = new WeakMap<Shape[], number[]>()
function crossed(l: Drawn, base: Base): number[] {
  let m = crossMemo.get(l.shapes)
  if (m) return m
  const pts: [number, number][] = []
  const step = 10 / 25000
  for (const s of l.shapes) {
    let rest = 0
    for (let i = 0; i + 3 < s.p.length; i += 2) {
      const [ax, ay, bx, by] = [s.p[i], s.p[i + 1], s.p[i + 2], s.p[i + 3]]
      const d = Math.hypot(bx - ax, by - ay)
      for (; rest <= d && d; rest += step) pts.push([ax + ((bx - ax) * rest) / d, ay + ((by - ay) * rest) / d])
      rest -= d
    }
  }
  const need = Math.min(2, pts.length)
  m = base.laender
    .filter((c) => {
      let n = 0
      for (const [x, y] of pts) {
        let inside = false
        for (const { p, b } of c.rings) {
          if (x < b[0] || x > b[2] || y < b[1] || y > b[3]) continue
          for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) if (p[i + 1] > y !== p[j + 1] > y && x < ((p[j] - p[i]) * (y - p[i + 1])) / (p[j + 1] - p[i + 1]) + p[i]) inside = !inside
        }
        if (inside && ++n >= need) return true
      }
      return false
    })
    .map((c) => c.id)
  crossMemo.set(l.shapes, m)
  return m
}

/** zeichnet die Karte und nennt die sichtbaren Sehenswürdigkeiten */
export function paint(cv: HTMLCanvasElement, v: View, base: Base | null, lines: Drawn[], sel: string | null, marks: Mark[] = [], via: Mark[] = [], size?: { w: number; h: number; host: HTMLElement }): Spot[] {
  const spots: Spot[] = []
  const c = cv.getContext('2d')
  if (!c) return spots
  const dpr = Math.min(2, window.devicePixelRatio || 1)
  const [w, h] = size ? [size.w, size.h] : [cv.clientWidth, cv.clientHeight]
  if (cv.width !== Math.round(w * dpr) || cv.height !== Math.round(h * dpr)) {
    cv.width = Math.round(w * dpr)
    cv.height = Math.round(h * dpr)
  }
  const col = palette(size?.host ?? (cv.parentElement as HTMLElement))
  c.setTransform(dpr, 0, 0, dpr, 0, 0)
  c.globalAlpha = 1
  c.fillStyle = col.card
  c.fillRect(0, 0, w, h)
  c.lineJoin = c.lineCap = 'round'
  if (base) {
    c.fillStyle = col.sea
    c.fillRect(0, 0, w, h)
    const far = v.k <= 20000
    const on = new Set(lines.flatMap((l) => crossed(l, base)))
    // Küstenschein nur im stehenden Bild, beim Schieben kostet er zu viel Zeit
    const glow = (color: string, blur: number, fn: () => void) => {
      c.save()
      if (marks.length) {
        c.shadowColor = color
        c.shadowBlur = blur * dpr
      }
      fn()
      c.restore()
    }
    const shape = (test: (id: number) => boolean) => {
      c.beginPath()
      for (const l of base.laender) if (test(l.id)) for (const s of l.rings) trace(c, s, v, w, h)
    }
    shape((id) => !on.has(id))
    c.fillStyle = col.land
    glow(col.coast, 8, () => c.fill())
    c.strokeStyle = col.edge
    c.lineWidth = 0.8
    c.stroke()
    if (on.size) {
      const tones = far && marks.length ? col.lit : col.litNear
      const ends = marks.filter((m) => m.lat || m.lon)
      const [a, b] = [ends[1] ?? ends[0], ends[0]]
      let fill: string | CanvasGradient = tones[1]
      if (far && a && b) {
        fill = c.createLinearGradient((wx(a.lon) - v.x) * v.k + w / 2, (wy(a.lat) - v.y) * v.k + h / 2, (wx(b.lon) - v.x) * v.k + w / 2, (wy(b.lat) - v.y) * v.k + h / 2)
        tones.forEach((t, i) => (fill as CanvasGradient).addColorStop(i / 2, t))
      }
      shape((id) => on.has(id))
      c.fillStyle = fill
      glow(tones[1], 10, () => c.fill())
      c.strokeStyle = col.litEdge
      c.lineWidth = 1
      c.stroke()
    }
    if (v.k > 9000) {
      c.beginPath()
      for (const s of base.linien) trace(c, s, v, w, h)
      c.globalAlpha = 0.45
      c.strokeStyle = col.litEdge
      c.lineWidth = 0.8
      c.stroke()
      c.globalAlpha = 1
    }
    c.fillStyle = col.sea
    c.beginPath()
    for (const s of base.seen) trace(c, s, v, w, h)
    c.fill('evenodd')
    // Flüsse gibt es nur für Mitteleuropa: in der Weitansicht weglassen
    if (v.k > 4500) {
      c.strokeStyle = col.river
      c.lineWidth = v.k > 2e5 ? 3 : 1.3
      c.beginPath()
      for (const s of base.fluesse) trace(c, s, v, w, h)
      c.stroke()
    }
  }
  // jede Strecke halb durchsichtig: oft gefahrene Wege werden kräftiger
  c.lineWidth = v.k > 4e5 ? 3 : 2.2
  for (const l of lines) {
    c.globalAlpha = sel ? 0.25 : 0.6
    c.strokeStyle = l.kind === 'ride' ? col.ride : col.foot
    c.beginPath()
    for (const s of l.shapes) trace(c, s, v, w, h)
    c.stroke()
  }
  const hit = sel ? lines.find((l) => l.id === sel) : null
  if (hit) {
    c.globalAlpha = 1
    c.save()
    if (marks.length) {
      c.shadowColor = hit.kind === 'ride' ? col.ride : col.foot
      c.shadowBlur = 12 * dpr
    }
    for (const [color, width] of [[col.light ? '#fff' : col.halo, 6.5], [col.way[hit.kind], 3.6]] as [string, number][]) {
      c.strokeStyle = color
      c.lineWidth = width
      c.beginPath()
      for (const s of hit.shapes) trace(c, s, v, w, h)
      c.stroke()
    }
    c.restore()
  }
  c.globalAlpha = 1
  c.textBaseline = 'middle'
  const used: Rect[] = []
  const onLine = covered(lines, v, w, h)
  const X = (x: number) => (x - v.x) * v.k + w / 2
  const Y = (y: number) => (y - v.y) * v.k + h / 2
  const free = (r: Rect) => r[0] >= 3 && r[2] <= w - 3 && r[1] >= 3 && r[3] <= h - 3 && !used.some((u) => r[0] < u[2] && r[2] > u[0] && r[1] < u[3] && r[3] > u[1])
  const write = (t: string, x: number, y: number, color: string) => {
    // weicher Schein statt harter Kontur
    c.save()
    c.shadowColor = col.halo
    c.shadowBlur = 4 * dpr
    c.fillStyle = color
    for (let i = 0; i < 3; i++) c.fillText(t, x, y)
    c.restore()
  }
  const point = (x: number, y: number, r: number) => {
    c.fillStyle = col.light ? col.text : '#fff'
    c.strokeStyle = col.halo
    c.lineWidth = 1.5
    c.beginPath()
    c.arc(x, y, r, 0, 7)
    c.fill()
    c.stroke()
  }
  // 1. Stationen: immer zu sehen, der Name weicht aus und liegt möglichst neben der Strecke
  for (const m of marks) if (m.here) {
    const [x, y] = [X(wx(m.lon)), Y(wy(m.lat))]
    c.fillStyle = lines[0]?.kind === 'foot' ? col.foot : col.ride
    c.globalAlpha = 0.35
    c.beginPath()
    c.arc(x, y, 11, 0, 7)
    c.fill()
    c.globalAlpha = 1
    c.beginPath()
    c.arc(x, y, 6, 0, 7)
    c.fill()
    c.strokeStyle = '#fff'
    c.lineWidth = 2.5
    c.stroke()
    used.push([x - 9, y - 9, x + 9, y + 9])
  }
  c.font = `700 13px ${col.font}`
  for (const m of marks) if (!m.here) {
    const [x, y] = [X(wx(m.lon)), Y(wy(m.lat))]
    const tw = c.measureText(m.n).width
    const at = ([[x + 9, y], [x - 9 - tw, y], [x - tw / 2, y - 18], [x - tw / 2, y + 18], [x + 12, y - 14], [x - 12 - tw, y + 14], [x + 12, y + 14], [x - 12 - tw, y - 14]] as [number, number][]).map(([tx, ty]) => ({ tx, ty, r: [tx - 2, ty - 8, tx + tw + 2, ty + 8] as Rect }))
    const ok = at.filter((q) => free(q.r))
    const q = ok.find((o) => !onLine(o.r)) ?? ok[0]
    point(x, y, 3.5)
    used.push([x - 5, y - 5, x + 5, y + 5])
    if (!q) continue
    used.push(q.r)
    write(m.n, q.tx, q.ty, col.text)
  }
  if (!base) return spots
  const named = new Set(marks.map((m) => m.n))
  // durchfahrene Stationen: Punkt auf dem Weg, Name nur bei freiem Platz neben der Strecke
  c.font = `600 12px ${col.font}`
  const pop = new Map(base.orte.map((o) => [o.n, o.pop]))
  // große Städte zuerst, mit Abstand zur nächsten beschrifteten Station
  const shown = marks.map((m) => [X(wx(m.lon)), Y(wy(m.lat))])
  for (const m of [...via].sort((a, b) => (pop.get(b.n) ?? 0) - (pop.get(a.n) ?? 0))) {
    const [x, y] = [X(wx(m.lon)), Y(wy(m.lat))]
    if (shown.some(([a, b]) => Math.hypot(a - x, b - y) < 42)) continue
    if (used.some((u) => x > u[0] - 4 && x < u[2] + 4 && y > u[1] - 4 && y < u[3] + 4)) continue
    const tw = c.measureText(m.n).width
    const q = ([[x + 9, y], [x - 9 - tw, y], [x - tw / 2, y - 15], [x - tw / 2, y + 15], [x + 9, y - 12], [x - 9 - tw, y + 12], [x + 9, y + 12], [x - 9 - tw, y - 12]] as [number, number][])
      .map(([tx, ty]) => ({ tx, ty, r: [tx - 3, ty - 8, tx + tw + 3, ty + 8] as Rect }))
      .find((o) => free(o.r) && !onLine(o.r))
    if (!q) continue
    point(x, y, 2.6)
    named.add(m.n)
    shown.push([x, y])
    used.push([x - 4, y - 4, x + 4, y + 4], q.r)
    write(m.n, q.tx, q.ty, col.text)
  }
  // 2. Ländernamen, nur wenn sie ins Land passen
  c.font = `600 10.5px ${col.font}`
  const spaced = c as CanvasRenderingContext2D & { letterSpacing?: string }
  spaced.letterSpacing = '1.5px'
  if (v.k > 14000)
    for (const l of base.regionen) {
      const tw = c.measureText(l.n).width
      const [x, y] = [X(l.x) - tw / 2, Y(l.y)]
      const r: Rect = [x - 4, y - 8, x + tw + 4, y + 8]
      if (!free(r) || onLine(r)) continue
      used.push(r)
      c.globalAlpha = 0.7
      write(l.n, x, y, col.label)
      c.globalAlpha = 1
    }
  for (const l of [...base.laender].sort((a, b) => a.rank - b.rank)) {
    const t = l.n.toUpperCase()
    const tw = c.measureText(t).width
    if (!t || l.w * v.k < tw * 0.95) continue
    const [x, y] = [X(l.x) - tw / 2, Y(l.y)]
    const r: Rect = [x - 4, y - 8, x + tw + 4, y + 8]
    if (!free(r) || onLine(r)) continue
    used.push(r)
    c.globalAlpha = 0.8
    write(t, x, y, col.label)
    c.globalAlpha = 1
  }
  spaced.letterSpacing = '0px'
  // 3. bekannte Städte; kleinere Orte erst, wenn man nah heranholt
  c.font = `600 12px ${col.font}`
  let towns = marks.length ? 6 : 14
  for (const o of base.orte) {
    if (!towns) break
    if (named.has(o.n) || (!o.known && (marks.length || v.k < 6e4 || o.pop < (v.k < 3e5 ? 100 : 15)))) continue
    const [x, y] = [X(o.x), Y(o.y)]
    if (x < 6 || x > w - 6 || y < 12 || y > h - 12) continue
    const tw = c.measureText(o.n).width
    const at = ([[x + 7, y], [x - 7 - tw, y]] as [number, number][]).map(([tx, ty]) => ({ tx, r: [Math.min(tx, x) - 5, ty - 12, Math.max(tx + tw, x) + 5, ty + 12] as Rect }))
    const q = at.find((o) => free(o.r) && (!marks.length || !onLine(o.r)))
    if (!q) continue
    used.push(q.r)
    towns--
    point(x, y, 2.5)
    write(o.n, q.tx, y, col.label)
  }
  // 4. Sehenswürdigkeiten zuletzt: nur wo weder Strecke noch Name liegt
  let left = marks.length ? 5 : 8
  c.font = `600 11px ${col.font}`
  for (const s of SIGHTS) {
    if (!left) break
    const [px, py] = [X(wx(s.lon)), Y(wy(s.lat))]
    if (px < 0 || px > w || py < 0 || py > h) continue
    const at = AROUND.map(([dx, dy]) => [px + dx, py + dy] as [number, number])
    const p = at.find(([x, y]) => {
      const r: Rect = [x - 12, y - 12, x + 12, y + 12]
      return free(r) && !onLine(r)
    })
    if (!p) continue
    const [x, y] = p
    left--
    used.push([x - 12, y - 12, x + 12, y + 12])
    spots.push({ x, y, sight: s })
    c.strokeStyle = col.sight
    c.lineWidth = 1.5
    c.globalAlpha = 0.88
    c.fillStyle = col.card
    c.beginPath()
    c.arc(x, y, 10, 0, 7)
    c.fill()
    c.globalAlpha = 0.6
    c.lineWidth = 1
    c.stroke()
    c.globalAlpha = 1
    c.save()
    c.translate(x - 6.5, y - 6.5)
    c.scale(13 / 16, 13 / 16)
    c.fillStyle = col.sight
    c.fill(glyph(s.kind))
    c.restore()
  }
  return spots
}
