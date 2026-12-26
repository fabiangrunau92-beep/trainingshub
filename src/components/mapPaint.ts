import { colors } from '../theme/tokens'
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
  laender: { n: string; tone: number; rank: number; x: number; y: number; rings: Shape[]; w: number }[]
  seen: Shape[]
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
      laender: (d.laender as [string, number, number, number, number, number[][]][]).map(([n, tone, rank, x, y, r]) => {
        const rings = r.map((l) => dec(l.slice(0, -1), l[l.length - 1] ? 1000 : 100))
        return { n, tone, rank, x: wx(x / 100), y: wy(y / 100), rings, w: Math.max(...rings.map((s) => s.b[2] - s.b[0])) }
      }),
      seen: d.seen.map((l) => dec(l, 100)),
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

/** höchstens so nah, dass rund 50 km und damit bekannte Städte im Bild sind; näher geht es von Hand */
export function fit(b: Box, w: number, h: number, pad = 20): View {
  const [x0, x1, y0, y1] = [wx(b.w), wx(b.e), wy(b.n), wy(b.s)]
  const k = Math.min((w - 2 * pad) / Math.max(x1 - x0, 1e-7), (h - 2 * pad) / Math.max(y1 - y0, 1e-7))
  return { x: (x0 + x1) / 2, y: (y0 + y1) / 2, k: Math.min(2.2e5, Math.max(K_MIN, k)) }
}

const mix = (a: string, pct: number, b: string) => `color-mix(in srgb, ${a} ${pct}%, ${b})`
/** Ländertöne ohne Blau und Lila, denn so sehen Meer und Strecken aus */
const LAND = [mix(colors.recYellow, 50, colors.danger), colors.recYellow, colors.recGreen, mix(colors.recGreen, 55, colors.recYellow), colors.recRed, mix(colors.recGreen, 60, colors.strain2), mix(colors.recYellow, 60, colors.recRed)]

/** Farben des gewählten Designs für die Zeichenfläche auflösen */
function readPalette(el: HTMLElement) {
  const probe = document.createElement('span')
  el.appendChild(probe)
  const get = (c: string) => {
    probe.style.color = c
    return getComputedStyle(probe).color
  }
  const out = {
    card: get(colors.card),
    label: get(mix(colors.text, 72, colors.card)),
    text: get(colors.text),
    sea: get(mix(colors.strain, 30, colors.card)),
    river: get(mix(colors.strain, 70, colors.card)),
    edge: get(mix(colors.text, 45, colors.card)),
    land: LAND.map((c) => get(mix(c, 48, colors.card))),
    ride: get(colors.strain),
    foot: get(colors.violet),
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
const AROUND: [number, number][] = [[0, 0], ...[20, 28].flatMap((r) => [270, 0, 180, 90, 315, 225, 45, 135].map((a): [number, number] => [r * Math.cos((a * Math.PI) / 180), r * Math.sin((a * Math.PI) / 180)]))]

/** zeichnet die Karte und nennt die sichtbaren Sehenswürdigkeiten */
export function paint(cv: HTMLCanvasElement, v: View, base: Base | null, lines: Drawn[], sel: string | null, marks: Mark[] = []): Spot[] {
  const spots: Spot[] = []
  const c = cv.getContext('2d')
  if (!c) return spots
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
    c.fillStyle = col.sea
    c.fillRect(0, 0, w, h)
    c.strokeStyle = col.edge
    c.lineWidth = v.k > 4500 ? 1.1 : 0.7
    for (const l of base.laender) {
      c.fillStyle = col.land[l.tone % col.land.length]
      c.beginPath()
      let any = false
      for (const s of l.rings) any = trace(c, s, v, w, h) || any
      if (!any) continue
      c.fill('evenodd')
      c.stroke()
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
    for (const [color, width] of [['#fff', 7.5], [hit.kind === 'ride' ? col.ride : col.foot, 4.2]] as [string, number][]) {
      c.strokeStyle = color
      c.lineWidth = width
      c.beginPath()
      for (const s of hit.shapes) trace(c, s, v, w, h)
      c.stroke()
    }
  }
  c.globalAlpha = 1
  c.textBaseline = 'middle'
  const used: Rect[] = []
  const onLine = covered(lines, v, w, h)
  const X = (x: number) => (x - v.x) * v.k + w / 2
  const Y = (y: number) => (y - v.y) * v.k + h / 2
  const free = (r: Rect) => r[0] >= 3 && r[2] <= w - 3 && r[1] >= 3 && r[3] <= h - 3 && !used.some((u) => r[0] < u[2] && r[2] > u[0] && r[1] < u[3] && r[3] > u[1])
  const write = (t: string, x: number, y: number, color: string) => {
    c.strokeStyle = col.card
    c.lineWidth = 3.5
    c.strokeText(t, x, y)
    c.fillStyle = color
    c.fillText(t, x, y)
  }
  const point = (x: number, y: number, r: number) => {
    c.fillStyle = col.text
    c.strokeStyle = col.card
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
  // 2. Ländernamen, nur wenn sie ins Land passen
  c.font = `700 11px ${col.font}`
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
  let left = marks.length ? 6 : 8
  c.font = `600 11px ${col.font}`
  for (const s of SIGHTS) {
    if (!left) break
    const [px, py] = [X(wx(s.lon)), Y(wy(s.lat))]
    if (px < 0 || px > w || py < 0 || py > h) continue
    const at = AROUND.map(([dx, dy]) => [px + dx, py + dy] as [number, number])
    const p = at.find(([x, y]) => {
      const r: Rect = [x - 13, y - 13, x + 13, y + 13]
      return free(r) && !onLine(r)
    })
    if (!p) continue
    const [x, y] = p
    left--
    used.push([x - 13, y - 13, x + 13, y + 13])
    spots.push({ x, y, sight: s })
    c.strokeStyle = col.sight
    c.lineWidth = 1.5
    // kurzer Zeiger, wenn das Symbol neben seinem Ort steht
    if ((x !== px || y !== py) && !onLine([px - 1, py - 1, px + 1, py + 1])) {
      c.beginPath()
      c.moveTo(x, y)
      c.lineTo(px, py)
      c.stroke()
    }
    c.fillStyle = col.card
    c.beginPath()
    c.arc(x, y, 11, 0, 7)
    c.fill()
    c.stroke()
    c.save()
    c.translate(x - 7.5, y - 7.5)
    c.scale(15 / 16, 15 / 16)
    c.fillStyle = col.sight
    c.fill(glyph(s.kind))
    c.restore()
  }
  return spots
}
