/**
 * Auswertung der Aufzeichnung einer Einheit (Sekundenwerte aus Intervals).
 * Reine Funktionen: Puls-Aussetzer erkennen, Hälften vergleichen, Bestleistungen, Abschnitte, Kurven.
 * Kennzahlen, die Intervals selbst liefert (Last, NP, Entkopplung …), werden hier nicht nachgerechnet.
 */
import type { RawStreams } from '../api/intervals'

type Col = (number | null)[]

/** Aufzeichnung auf 1 Wert je Sekunde gebracht; Pausen > 10 s fallen weg, seltene Messpunkte in Bewegung nicht */
export interface Sec {
  /** Sekunden seit Start (mit Pausen) */
  t: number[]
  w: Col | null
  hr: Col | null
  cad: Col | null
  v: Col | null
  dist: Col | null
  alt: Col | null
}

export const MAX_GAP = 10
const mean = (l: Col): number | null => {
  let s = 0
  let k = 0
  for (const x of l) if (x != null) { s += x; k++ }
  return k ? s / k : null
}
const median = (l: number[]) => {
  const s = [...l].sort((a, b) => a - b)
  return s.length ? s[s.length >> 1] : 0
}

export function toSeconds(r: RawStreams): Sec {
  const time = r.time ?? []
  const has = (c?: Col) => !!c && c.some((x) => x != null && x !== 0)
  const src = { w: r.watts, hr: r.heartrate, cad: r.cadence, v: r.velocity_smooth, dist: r.distance, alt: r.altitude }
  const keys = (Object.keys(src) as (keyof typeof src)[]).filter((k) => has(src[k]))
  const out: Sec = { t: [], w: null, hr: null, cad: null, v: null, dist: null, alt: null }
  for (const k of keys) out[k] = []
  for (let i = 0; i < time.length; i++) {
    const a = time[i]
    if (a == null) continue
    const b = time[i + 1]
    const gap = b == null ? 1 : b - a
    // Pause: der Punkt selbst zählt, die Lücke nicht
    const way = (src.dist?.[i + 1] ?? NaN) - (src.dist?.[i] ?? NaN)
    // weitergefahren, nur selten gespeichert: keine Pause
    const moving = gap <= 60 && way / gap >= Math.max(1, 0.5 * (src.v?.[i] ?? 0))
    const reps = gap > MAX_GAP && !moving ? 1 : Math.max(0, Math.round(gap))
    for (let q = 0; q < reps; q++) {
      out.t.push(a + q)
      for (const k of keys) (out[k] as Col).push(k === 'dist' && way > 0 && reps > 1 ? src.dist![i]! + (way * q) / reps : (src[k]![i] ?? null))
    }
  }
  return out
}

/**
 * Puls-Aussetzer: 0 oder < 40, oder unter 65 % des üblichen Pulses dieser Einheit, obwohl gleichzeitig getreten bzw.
 * gelaufen wird. 15 s davor und danach zählen mit, weil der Wert dort schon abfällt bzw. erst zurückkommt.
 */
export function cleanHr(s: Sec): { hr: Col; badSec: number } | null {
  if (!s.hr) return null
  const ok = s.hr.filter((x): x is number => x != null && x >= 40)
  if (ok.length < 60) return null
  // oberes Drittel als Bezug: der Median selbst sinkt, wenn das Signal lange ausfällt
  const ref = [...ok].sort((a, b) => a - b)[Math.floor(ok.length * 0.66)]
  const medW = s.w ? median(s.w.filter((x): x is number => x != null && x > 0)) : 0
  const medV = s.v ? median(s.v.filter((x): x is number => x != null && x > 0.3)) : 0
  const active = (i: number) => (s.w ? (s.w[i] ?? 0) >= 0.6 * medW : s.v ? (s.v[i] ?? 0) >= 0.6 * medV : false)
  const bad = s.hr.map((x, i) => x == null || x < 40 || x > 230 || (x < 0.65 * ref && active(i)))
  // einzelne Sekunden sind kein Ausfall, erst ab 5 s am Stück
  const mark = new Array<boolean>(bad.length).fill(false)
  for (let i = 0; i < bad.length; ) {
    if (!bad[i]) { i++; continue }
    let j = i
    while (j < bad.length && bad[j]) j++
    if (j - i >= 5) for (let k = Math.max(0, i - 15); k < Math.min(bad.length, j + 15); k++) mark[k] = true
    i = j
  }
  // Anlauf am Anfang: niedriger Startpuls ist normal, solange er nicht null ist
  for (let i = 0; i < Math.min(180, mark.length); i++) if ((s.hr[i] ?? 0) >= 40) mark[i] = false
  let badSec = 0
  const hr = s.hr.map((x, i) => (mark[i] || x == null || x < 40 || x > 230 ? (badSec++, null) : x))
  return { hr, badSec }
}

/** beste Durchschnittsleistung über `len` Sekunden */
export function bestAvg(c: Col | null, len: number): { v: number; at: number } | null {
  if (!c || c.length < len) return null
  let sum = 0
  let best = -1
  let at = 0
  for (let i = 0; i < c.length; i++) {
    sum += c[i] ?? 0
    if (i >= len) sum -= c[i - len] ?? 0
    if (i >= len - 1 && sum / len > best) { best = sum / len; at = i - len + 1 }
  }
  return best > 0 ? { v: best, at } : null
}

/** mehr Meter schafft niemand in einer Sekunde */
const MAX_STEP = 35

/** schnellste Zeit über `m` Meter (Zwei-Zeiger auf der Distanz) */
export function bestTime(dist: Col | null, m: number): number | null {
  if (!dist) return null
  const d: number[] = []
  let last = 0
  for (const x of dist) d.push((last = Math.max(last, x ?? last)))
  if (!d.length || d.at(-1)! - d[0] < m) return null
  let best = Infinity
  let i = 0
  for (let j = 0; j < d.length; j++) {
    // Sprung in einer Sekunde = Strecke während einer Pause: nicht darüber hinweg messen
    if (j && d[j] - d[j - 1] > MAX_STEP) i = j
    while (i < j && d[j] - d[i + 1] >= m) i++
    if (d[j] - d[i] >= m) best = Math.min(best, j - i)
  }
  return Number.isFinite(best) ? best : null
}

export interface Part {
  label: string
  sec: number
  w: number | null
  hr: number | null
  cad: number | null
  v: number | null
  /** Höhengewinn in m */
  up: number | null
}

function part(s: Sec, hr: Col | null, a: number, b: number, label: string): Part {
  const cut = (c: Col | null) => (c ? mean(c.slice(a, b)) : null)
  const hs = hr ? hr.slice(a, b) : null
  const enough = hs && hs.filter((x) => x != null).length >= 0.7 * (b - a)
  const d0 = s.dist?.[a]
  const d1 = s.dist?.[b - 1]
  let up: number | null = null
  if (s.alt) {
    // Höhengewinn aus über 10 s gemittelten Werten, damit Messrauschen nicht zählt
    up = 0
    let prev: number | null = null
    for (let i = a; i < b; i += 10) {
      const h = mean(s.alt.slice(i, Math.min(b, i + 10)))
      if (h != null && prev != null && h > prev) up += h - prev
      if (h != null) prev = h
    }
  }
  return {
    label,
    sec: b - a,
    w: cut(s.w),
    hr: enough ? mean(hs) : null,
    cad: s.cad ? mean(s.cad.slice(a, b).map((x) => (x && x > 0 ? x : null))) : null,
    v: d0 != null && d1 != null && b - a > 1 && d1 > d0 ? (d1 - d0) / (b - a - 1) : cut(s.v),
    up,
  }
}

/** Kilometer-Abschnitte (bei langen Einheiten 5 km) */
export function kmParts(s: Sec, hr: Col | null): Part[] {
  if (!s.dist) return []
  const total = Math.max(0, ...[s.dist.at(-1) ?? 0])
  const step = total > 60000 ? 10000 : total > 15000 ? 5000 : 1000
  const out: Part[] = []
  let a = 0
  let next = (s.dist[0] ?? 0) + step
  let k = 1
  for (let i = 0; i < s.dist.length; i++) {
    const d = s.dist[i]
    if (d == null || d < next) continue
    out.push(part(s, hr, a, i + 1, step === 1000 ? `${k}` : `${((k - 1) * step) / 1000}–${(k * step) / 1000}`))
    a = i
    k++
    next += step
  }
  // Rest nur zeigen, wenn er nennenswert ist
  const rest = (s.dist.at(-1) ?? 0) - (next - step)
  if (out.length && rest >= step * 0.3) out.push(part(s, hr, a, s.dist.length, step === 1000 ? `${k}*` : `ab ${((k - 1) * step) / 1000}`))
  return out
}

export interface ChartRow {
  min: number
  w: number | null
  hr: number | null
  cad: number | null
  v: number | null
  alt: number | null
}

export interface StreamInfo {
  sec: number
  /** Sekunden ohne brauchbaren Puls (Aussetzer), null = kein Puls */
  hrBadSec: number | null
  /** Ø und Max nur aus brauchbaren Pulswerten */
  hrAvg: number | null
  hrMax: number | null
  /** Anteil der Zeit mit brauchbarem Puls */
  hrShare: number
  halves: [Part, Part] | null
  /** vier gleich lange Viertel (ab 15 min) */
  quarters: Part[] | null
  /** Sekunden je 10-W-Stufe (Index × 10 W), leer ohne Leistung */
  wBins: number[]
  /** eigene Entkopplung in % aus bereinigtem Puls (2. gegen 1. Hälfte, Anfang 5 min ausgelassen) */
  drift: number | null
  best: { sec: number; w: number }[]
  bestRun: { m: number; sec: number }[]
  parts: Part[]
  chart: ChartRow[]
  /** Sekunden mit niedriger Trittfrequenz (< 65) bei ordentlichem Druck (≥ 70 % der stärksten 20 min) */
  lowCadSec: number
  /** Schwankung der Leistung bzw. des Tempos in 30-s-Mitteln (Variationskoeffizient) */
  cv: number | null
}

/** Mittel über Fenster zum Ausdünnen (für Kurven) */
function thin(s: Sec, hr: Col | null, n = 160): ChartRow[] {
  const len = s.t.length
  const step = Math.max(1, Math.floor(len / n))
  const out: ChartRow[] = []
  const m = (c: Col | null, i: number) => (c ? mean(c.slice(i, i + step)) : null)
  for (let i = 0; i + step <= len; i += step) out.push({ min: s.t[i] / 60, w: m(s.w, i), hr: m(hr, i), cad: m(s.cad, i), v: m(s.v, i), alt: m(s.alt, i) })
  return out
}

export const BEST_SECS = [5, 60, 300, 1200] as const
export const BEST_M = [400, 1000, 5000, 10000] as const

export function analyseStreams(raw: RawStreams): StreamInfo | null {
  const s = toSeconds(raw)
  const len = s.t.length
  if (len < 120) return null
  const c = cleanHr(s)
  const hr = c?.hr ?? null
  const good = hr ? hr.filter((x) => x != null).length : 0
  // Hälften ohne die ersten 5 Minuten, damit das Warmwerden nicht als Drift zählt
  const from = len >= 1500 ? 300 : 0
  const mid = from + Math.floor((len - from) / 2)
  const halves: [Part, Part] | null = len >= 900 ? [part(s, hr, from, mid, '1. Hälfte'), part(s, hr, mid, len, '2. Hälfte')] : null
  let drift: number | null = null
  if (halves && halves[0].hr && halves[1].hr) {
    const out = (p: Part) => (s.w ? p.w : p.v)
    const a = out(halves[0])
    const b = out(halves[1])
    if (a && b) drift = (1 - b / halves[1].hr / (a / halves[0].hr)) * 100
  }
  const best = BEST_SECS.flatMap((x) => { const b = bestAvg(s.w, x); return b ? [{ sec: x, w: b.v }] : [] })
  const w20 = best.find((b) => b.sec === 1200)?.w ?? mean(s.w ?? [])
  let lowCadSec = 0
  if (s.cad && s.w && w20) for (let i = 0; i < len; i++) if ((s.cad[i] ?? 0) >= 35 && (s.cad[i] ?? 0) < 65 && (s.w[i] ?? 0) >= 0.7 * w20) lowCadSec++
  const wBins: number[] = []
  for (const w of s.w ?? []) if (w != null && w >= 0 && w < 2500) { const k = Math.floor(w / 10); while (wBins.length <= k) wBins.push(0); wBins[k]++ }
  const base = s.w ?? s.v
  const win: number[] = []
  if (base) for (let i = 0; i + 30 <= len; i += 30) { const x = mean(base.slice(i, i + 30)); if (x != null) win.push(x) }
  const wm = win.length ? win.reduce((a, b) => a + b, 0) / win.length : 0
  return {
    sec: len,
    hrBadSec: c ? c.badSec : null,
    hrAvg: hr && good ? mean(hr) : null,
    hrMax: hr && good ? hr.reduce<number>((m, x) => (x != null && x > m ? x : m), 0) : null,
    hrShare: good / len,
    halves,
    quarters: len >= 900 ? [0, 1, 2, 3].map((k) => part(s, hr, Math.floor((len * k) / 4), Math.floor((len * (k + 1)) / 4), `${k + 1}. Viertel`)) : null,
    wBins,
    drift,
    best,
    bestRun: BEST_M.flatMap((m) => { const t = bestTime(s.dist, m); return t ? [{ m, sec: t }] : [] }),
    parts: kmParts(s, hr),
    chart: thin(s, hr),
    lowCadSec,
    cv: win.length >= 10 && wm > 0 ? Math.sqrt(win.reduce((a, x) => a + (x - wm) ** 2, 0) / win.length) / wm : null,
  }
}

/** ab 60 s und 3 % Ausfall gilt der Puls einer Einheit als unzuverlässig */
export const hrFaulty = (badSec: number, sec: number) => badSec >= 60 && badSec / sec >= 0.03

/** Sekunden ohne brauchbaren Puls und Länge der Aufzeichnung; ganz ohne Puls zählt jede Sekunde */
export function hrGap(raw: RawStreams): [bad: number, sec: number] {
  const s = toSeconds(raw)
  return [cleanHr(s)?.badSec ?? s.t.length, s.t.length]
}

/**
 * Ø-Puls ohne einzelne Aussetzer mit der Leistung (wie Normalized Power) bzw. dem Tempo derselben Sekunden.
 * null = Puls unbrauchbar: Setzt der Sensor länger aus, ist auch dem Rest der Aufzeichnung nicht zu trauen.
 */
export function checkStream(raw: RawStreams, way: 'ride' | 'run'): { hr: number; x: number } | null {
  const s = toSeconds(raw)
  const c = cleanHr(s)
  const src = way === 'ride' ? s.w : s.v
  if (!c || !src || hrFaulty(c.badSec, s.t.length)) return null
  let hr = 0, sum = 0, k = 0, roll = 0, n = 0
  for (let i = 0; i < src.length; i++) {
    roll += (src[i] ?? 0) - (i >= 30 ? (src[i - 30] ?? 0) : 0)
    n += (src[i] != null ? 1 : 0) - (i >= 30 && src[i - 30] != null ? 1 : 0)
    // fehlende Watt sind nicht 0 Watt: nur Sekunden mit Puls und Leistung zählen
    if (c.hr[i] == null || src[i] == null) continue
    hr += c.hr[i]!
    sum += way === 'ride' ? (roll / n) ** 4 : (src[i] ?? 0)
    k++
  }
  return k ? { hr: hr / k, x: way === 'ride' ? (sum / k) ** 0.25 : sum / k } : null
}
