/**
 * Unplausible Gewichtssprünge ignorieren (Fabian 24.12.: ≈ 84 kg stimmt, einzelne 77,4-kg-Einträge in
 * Intervals – vermutlich aus einem verbundenen Profil – sind falsch).
 * Verglichen wird mit dem Median der bis zu 5 nächsten Werte davor und, getrennt, danach (höchstens 45 Tage
 * entfernt, je mind. 4 Werte, sonst beide Seiten zusammen). Der Wert zählt, wenn er zu einer Seite passt oder
 * dazwischen liegt. Erlaubt sind 3 % (Tagesschwankung durch Wasser und Essen etwa 1–2 %) plus 0,15 % je Tag
 * Abstand (rund 1 % je Woche, schnelle echte Abnahme), höchstens 6 %. Vier Messungen in Folge auf demselben
 * Niveau gelten immer als echt. Die Grenzen sind Faustregeln, keine Studienwerte.
 */
import type { WellnessDay } from './biometricsEngine'

const DAY = 86400000
const SPAN = 45
const BASE = 0.03
const PER_DAY = 0.0015
const MAX_DEV = 0.06
const NEAR = 5
const MIN = 4

interface Pt { i: number; t: number; v: number }

const median = (x: number[]) => {
  const s = [...x].sort((a, b) => a - b)
  const h = s.length >> 1
  return s.length % 2 ? s[h] : (s[h - 1] + s[h]) / 2
}

/** Erlaubter Bereich aus Vergleichswerten: Median ± Toleranz, die mit dem zeitlichen Abstand wächst. */
function band(p: Pt, near: Pt[]) {
  const m = median(near.map((q) => q.v))
  const tol = Math.min(MAX_DEV, BASE + PER_DAY * median(near.map((q) => Math.abs(q.t - p.t) / DAY)))
  return { lo: m * (1 - tol), hi: m * (1 + tol) }
}

/** Länge der ununterbrochenen Folge um k, deren Werte höchstens 3 % von diesem Wert abweichen. */
function runLength(pts: Pt[], k: number) {
  const same = (q?: Pt) => q != null && Math.abs(q.v / pts[k].v - 1) <= BASE
  let a = k
  let b = k
  while (same(pts[a - 1])) a--
  while (b - a + 1 < MIN && same(pts[b + 1])) b++
  return b - a + 1
}

export function cleanWeights(w: WellnessDay[]): WellnessDay[] {
  const pts: Pt[] = []
  w.forEach((d, i) => { if (typeof d.weight === 'number' && d.weight > 0) pts.push({ i, t: Date.parse(d.date + 'T12:00:00Z'), v: d.weight }) })
  if (pts.length < MIN + 1) return w
  pts.sort((a, b) => a.t - b.t)
  const bad = new Set<number>()
  pts.forEach((p, k) => {
    const close = (q: Pt) => Math.abs(q.t - p.t) <= SPAN * DAY
    const before = pts.slice(Math.max(0, k - NEAR), k).filter(close)
    const after = pts.slice(k + 1, k + 1 + NEAR).filter(close)
    let sides = [before, after].filter((s) => s.length >= MIN)
    if (!sides.length) sides = [[...before, ...after]].filter((s) => s.length >= MIN)
    if (!sides.length) return
    const bands = sides.map((s) => band(p, s))
    if (p.v >= Math.min(...bands.map((b) => b.lo)) && p.v <= Math.max(...bands.map((b) => b.hi))) return
    if (runLength(pts, k) < MIN) bad.add(p.i)
  })
  return bad.size ? w.map((d, i) => (bad.has(i) ? { ...d, weight: null } : d)) : w
}
