/**
 * Schlaf in 24 Stunden (Schichtdienst): Health-Connect-Abschnitte zu Schlafblöcken zusammenfassen
 * (Lücke ≤ 60 min = derselbe Block). Je Tag (Ende des Blocks) zählt der längste Block als Hauptschlaf,
 * alle anderen ab 15 min als Nickerchen bzw. Tagschlaf. Nur gemessene Zeiten, nichts geschätzt.
 */
import type { SleepSession } from '../store/healthStore'

export interface Seg {
  start: number // ms
  end: number // ms
  /** App, die den Schlaf geschrieben hat */
  src?: string
  stages?: { stage: string; min: number }[]
}

/** Schreiben mehrere Apps dieselbe Nacht, zählt nur eine: die mit den meisten Nächten, bei Gleichstand die mit Phasen */
export function oneSource(segs: Seg[]): Seg[] {
  // Nächte zählen, nicht Abschnitte: eine Nacht in drei Teilen ist trotzdem eine Nacht
  const nights = new Map<string, Set<string>>()
  for (const s of segs) nights.set(s.src ?? '', (nights.get(s.src ?? '') ?? new Set()).add(dayOf(s.end)))
  const rank = new Map([...nights].map(([k, n]) => [k, n.size + (segs.some((s) => (s.src ?? '') === k && s.stages?.length) ? 0.5 : 0)]))
  if (rank.size < 2) return segs
  const order = [...rank].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).map(([k]) => k)
  const out: Seg[] = []
  for (const k of order) {
    const prev = [...out]
    for (const s of segs) if ((s.src ?? '') === k && !prev.some((p) => p.start < s.end && s.start < p.end)) out.push(s)
  }
  return out
}

const STAGES = ['deep', 'rem', 'light', 'awake'] as const
type Stages = Partial<Record<(typeof STAGES)[number], number>>
const stagesOf = (x: Seg): Stages => {
  const o: Stages = {}
  for (const p of x.stages ?? []) for (const k of STAGES) if (p.stage === k) o[k] = (o[k] ?? 0) + p.min
  return o
}

const MERGE_GAP_MS = 60 * 60000
const MIN_NAP_MIN = 15

const dayOf = (t: number) => {
  const e = new Date(t)
  return `${e.getFullYear()}-${String(e.getMonth() + 1).padStart(2, '0')}-${String(e.getDate()).padStart(2, '0')}`
}
const minOf = (t: number) => {
  const d = new Date(t)
  return d.getHours() * 60 + d.getMinutes()
}

export function groupSleeps(segs: Seg[]): SleepSession[] {
  const s = segs.filter((x) => x.end > x.start).sort((a, b) => a.start - b.start)
  const blocks: { start: number; end: number; min: number; st: Stages }[] = []
  for (const x of s) {
    const cur = blocks.at(-1)
    const st = stagesOf(x)
    const awake = st.awake ?? 0
    if (cur && x.start - cur.end <= MERGE_GAP_MS) {
      // Überlappung nur einmal zählen (dieselbe Nacht aus zwei Apps, z. B. Zepp und Garmin)
      const fresh = Math.max(0, x.end - Math.max(x.start, cur.end))
      // Wachzeit anteilig für den neuen Teil, ihre genaue Lage ist nicht gespeichert
      cur.min += fresh / 60000 - (awake * fresh) / (x.end - x.start)
      if (x.start >= cur.end) for (const k of STAGES) if (st[k] != null) cur.st[k] = (cur.st[k] ?? 0) + st[k]!
      cur.end = Math.max(cur.end, x.end)
    } else blocks.push({ start: x.start, end: x.end, min: (x.end - x.start) / 60000 - awake, st })
  }
  const byDay = new Map<string, typeof blocks>()
  for (const b of blocks) {
    const d = dayOf(b.end)
    byDay.set(d, [...(byDay.get(d) ?? []), b])
  }
  const out: SleepSession[] = []
  for (const [date, l] of byDay) {
    const main = l.reduce((a, b) => (b.min > a.min ? b : a))
    const naps = l.filter((b) => b !== main && b.min >= MIN_NAP_MIN)
    out.push({
      date,
      startMin: minOf(main.start),
      endMin: minOf(main.end),
      min: Math.round(main.min),
      napMin: Math.round(naps.reduce((a, b) => a + b.min, 0)),
      napCount: naps.length,
      naps: naps.map((b): [number, number] => [minOf(b.start), minOf(b.end)]),
      ...Object.fromEntries(STAGES.flatMap((k) => (main.st[k] != null ? [[k, Math.round(main.st[k]!)]] : []))),
    })
  }
  return out.sort((a, b) => a.date.localeCompare(b.date))
}
