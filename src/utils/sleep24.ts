/**
 * Schlaf in 24 Stunden (Schichtdienst): Health-Connect-Abschnitte zu Schlafblöcken zusammenfassen
 * (Lücke ≤ 60 min = derselbe Block). Je Tag (Ende des Blocks) zählt der längste Block als Hauptschlaf,
 * alle anderen ab 15 min als Nickerchen bzw. Tagschlaf. Nur gemessene Zeiten, nichts geschätzt.
 */
import type { SleepSession } from '../store/healthStore'

export interface Seg {
  start: number // ms
  end: number // ms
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
  const blocks: { start: number; end: number; min: number }[] = []
  for (const x of s) {
    const cur = blocks.at(-1)
    const min = (x.end - x.start) / 60000
    if (cur && x.start - cur.end <= MERGE_GAP_MS) {
      cur.end = Math.max(cur.end, x.end)
      cur.min += min
    } else blocks.push({ start: x.start, end: x.end, min })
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
    })
  }
  return out.sort((a, b) => a.date.localeCompare(b.date))
}
