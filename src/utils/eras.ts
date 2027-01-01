/**
 * Uhrenwechsel erkennen, ohne dass jemand etwas einträgt. Alle Werte bleiben sichtbar; Vergleiche sagen dazu,
 * wenn sie zwei Uhren mischen, denn jede Uhr misst HRV, Ruhepuls und Schlaf etwas anders.
 * Neue Messreihe, wenn
 * - mindestens 14 Tage kein Körperwert kam, oder
 * - sich an 3 Messtagen in Folge ändert, welche Werte die Quelle liefert (z. B. Schlafscore oder Bereitschaft), oder
 * - HRV und Ruhepuls auf einen Schlag springen und 10 Messtage dort bleiben
 */
import type { WellnessDay } from './biometricsEngine'

export const ERA_GAP_DAYS = 14
const ERA_RUN = 3

/** Werte, die von der Uhr abhängen (Last, Fitness, Gewicht nicht) */
export const DEVICE_KEYS = ['recovery', 'hrv', 'rhr', 'sleepH', 'sleepPct', 'sleepScore', 'avgSleepingHR', 'respiration', 'spO2', 'steps', 'vo2max']
export const isDevice = (id: string) => DEVICE_KEYS.includes(id)

const has = (v: number | null | undefined) => v != null && v > 0
const sig = (w: WellnessDay) => (has(w.readiness) ? 'r' : has(w.sleepScore) ? 's' : has(w.sleepSecs) ? 'n' : null)

/* Sprung: Abstand zum Median der 14 bis 28 Messtage davor in üblichen Schwankungen (MAD, Untergrenzen wie in der Erholung) */
const JUMP_BEFORE = 28
const JUMP_MIN = 14
/** ab so vielen Messtagen auf dem neuen Niveau gilt es als neue Uhr; ein Infekt ist meist kürzer */
const JUMP_DAYS = 10
/** ab so vielen ist die Erholung nur noch eingeschränkt sicher */
const SUSPECT_DAYS = 3
const FLOOR = { hrv: 0.05, rhr: 1.5 }
type Body = { d: string; hrv: number | null; rhr: number | null }
const bodyDays = (days: WellnessDay[]): Body[] =>
  days.flatMap((w) => {
    const h = has(w.hrv) ? w.hrv : w.hrvSDNN
    return has(h) || has(w.restingHR) ? [{ d: w.date, hrv: has(h) ? Math.log(h!) : null, rhr: has(w.restingHR) ? w.restingHR! : null }] : []
  })
const med = (v: number[]) => {
  const s = [...v].sort((a, b) => a - b)
  const m = s.length >> 1
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2
}

/** Abstand der Tage i … i+n−1 zu den Tagen davor; null = kein geschlossener Sprung */
function jump(b: Body[], i: number, n: number, k: 'hrv' | 'rhr', from: number): number | null {
  const now: number[] = []
  for (let j = i; j < i + n; j++) if (b[j][k] != null) now.push(b[j][k]!)
  if (now.length < n * 0.8 || b[i][k] == null) return null
  const old: number[] = []
  for (let j = Math.max(from, i - JUMP_BEFORE); j < i; j++) if (b[j][k] != null) old.push(b[j][k]!)
  if (old.length < JUMP_MIN) return null
  const m = med(old)
  const s = Math.max(FLOOR[k], 1.4826 * med(old.map((x) => Math.abs(x - m))))
  const sign = Math.sign(now[0] - m)
  // jeder Tag liegt klar auf derselben Seite, sonst ist es Streuung oder ein allmählicher Trend
  if (now.some((x) => (x - m) * sign < s)) return null
  // beide Hälften für sich: Ein Abwärtstrend mit drei schlechten Tagen am Ende ist kein neues Niveau
  const avg = (v: number[]) => v.reduce((x, y) => x + y, 0) / v.length
  const half = now.length >> 1
  return Math.min(Math.abs(avg(now.slice(0, half)) - m), Math.abs(avg(now.slice(half)) - m)) / s
}
/** springen beide Werte um 2,5 Schwankungen oder einer um 4? Stärke des Sprungs, sonst 0 */
const jumped = (b: Body[], i: number, n: number, from: number) => {
  const h = jump(b, i, n, 'hrv', from)
  const r = jump(b, i, n, 'rhr', from)
  return (h != null && r != null && h >= 2.5 && r >= 2.5) || Math.max(h ?? 0, r ?? 0) >= 4 ? (h ?? 0) + (r ?? 0) : 0
}

/** Liegen HRV oder Ruhepuls am Ende von `days` seit mindestens 3 Messtagen weit weg vom Niveau davor? */
export function suspectJump(days: WellnessDay[]): boolean {
  const b = bodyDays(days)
  for (let n = SUSPECT_DAYS; n < JUMP_DAYS; n++) if (b.length - n >= JUMP_MIN && jumped(b, b.length - n, n, 0)) return true
  return false
}

/** Beginn jeder Messreihe (älteste zuerst). days: aufsteigend nach Datum */
export function eraStarts(days: WellnessDay[]): string[] {
  const base = sourceStarts(days)
  const b = bodyDays(days)
  const out = new Set(base)
  // laufende Summen: Liegen die Schnitte davor und danach nah beisammen, lohnt die genaue Rechnung nicht (16 Jahre beim Start)
  const sums = (['hrv', 'rhr'] as const).map((k) => {
    const s = [0]
    const n = [0]
    b.forEach((x, i) => {
      s.push(s[i] + (x[k] ?? 0))
      n.push(n[i] + (x[k] == null ? 0 : 1))
    })
    return (x: number, y: number) => (s[y] - s[x]) / (n[y] - n[x] || 1)
  })
  const near = (i: number, f: number) => {
    const [h, r] = sums.map((m) => Math.abs(m(i, i + JUMP_DAYS) - m(Math.max(f, i - JUMP_BEFORE), i)))
    return !(h > FLOOR.hrv && r > FLOOR.rhr) && h < 3 * FLOOR.hrv && r < 3 * FLOOR.rhr
  }
  let from = 0
  let e = 0
  for (let i = 0; i < b.length; i++) {
    // Tage vor einer schon bekannten neuen Messreihe zählen nicht als „davor“
    while (e < base.length && base[e] <= b[i].d) {
      from = i
      e++
    }
    const last = b[i + JUMP_DAYS - 1]
    if (!last) break
    if (i - from < JUMP_MIN || (base[e] && last.d >= base[e]) || near(i, from)) continue
    let now = jumped(b, i, JUMP_DAYS, from)
    if (!now) continue
    // ein zufällig hoher Tag davor darf den Beginn nicht vorziehen: weiter, solange der Sprung klarer wird
    for (let k = 1; k <= 3 && b[i + JUMP_DAYS] && (!base[e] || b[i + JUMP_DAYS].d < base[e]); k++) {
      const next = jumped(b, i + 1, JUMP_DAYS, from)
      if (next < now * 1.03) break
      now = next
      i++
    }
    out.add(b[i].d)
    from = i
  }
  return [...out].sort()
}

/** Wechsel nach Lücken und gelieferten Werten */
function sourceStarts(days: WellnessDay[]): string[] {
  const m = days.flatMap((w) => { const s = sig(w); return s ? [{ d: w.date, s }] : [] })
  if (!m.length) return []
  const out = [m[0].d]
  let cur = m[0].s
  // HRV und Ruhepuls zählen mit: fehlt nur der Schlaf, war die Uhr trotzdem da
  const body = days.filter((w) => sig(w) || has(w.hrv) || has(w.restingHR)).map((w) => w.date)
  // ein gemeinsamer Lauf durch beide Listen: bei Historien über viele Jahre sonst sehr langsam
  let k = 1
  for (let i = 1; i < m.length; i++) {
    let gap = false
    for (; k < body.length && body[k] <= m[i].d; k++) if ((Date.parse(body[k]) - Date.parse(body[k - 1])) / 86400000 > ERA_GAP_DAYS && body[k - 1] >= m[i - 1].d) gap = true
    const next = m.slice(i, i + ERA_RUN)
    const swap = m[i].s !== cur && next.length === ERA_RUN && next.every((x) => x.s === m[i].s)
    if (!gap && !swap) continue
    cur = m[i].s
    out.push(m[i].d)
  }
  return out
}

/** Nummer der Messreihe an einem Tag */
export const eraOf = (starts: string[], date: string): number => starts.reduce((n, s, i) => (s <= date ? i : n), 0)

type Row = { era?: number }

/** Stammen die Werte aus mehr als einer Uhr? */
export function mixed<T extends Row>(rows: T[], get: (r: T) => number | null | undefined): boolean {
  return new Set(rows.filter((r) => get(r) != null).map((r) => r.era ?? 0)).size > 1
}

/**
 * Für Zusammenhänge: Werte früherer Uhren auf das Niveau der jetzigen schieben (Differenz der Mittelwerte).
 * So zählen auch alte Tage mit, ohne dass der Unterschied der Geräte wie ein Zusammenhang aussieht.
 * Messreihen mit weniger als 7 Werten fallen heraus. Nur zum Rechnen, nie zum Anzeigen einzelner Werte.
 */
export function alignEras<T extends Row>(rows: T[], keys: (keyof T)[]): T[] {
  if (new Set(rows.map((r) => r.era ?? 0)).size < 2) return rows
  const out = rows.map((r) => ({ ...r }))
  for (const k of keys) {
    const by = new Map<number, number[]>()
    for (const r of rows) if (typeof r[k] === 'number') by.set(r.era ?? 0, [...(by.get(r.era ?? 0) ?? []), r[k] as number])
    const m = new Map([...by].filter(([, l]) => l.length >= 7).map(([e, l]) => [e, l.reduce((a, b) => a + b, 0) / l.length]))
    // alles von einer Uhr: nichts zu vergleichen
    if (!m.size && by.size < 2) continue
    const ref = m.get(Math.max(...m.keys())) ?? 0
    for (const r of out) {
      if (typeof r[k] !== 'number') continue
      const q = m.get(r.era ?? 0)
      r[k] = (q == null ? null : (r[k] as number) - q + ref) as T[keyof T]
    }
  }
  return out
}
