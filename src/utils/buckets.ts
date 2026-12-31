/** Tage zu Wochen, Monaten, Quartalen oder Jahren zusammenfassen, damit ein langer Verlauf lesbar bleibt (components/HistoryChart) */
export type Unit = 'day' | 'week' | 'month' | 'quarter' | 'year'
export interface DayValue {
  date: string
  v: number | null
  /** Wert einer früheren Uhr */
  old?: boolean
}
export interface Bucket {
  /** erster und letzter Tag, soweit er im Zeitraum liegt */
  from: string
  to: string
  v: number | null
  /** Tage mit Wert */
  n: number
  old: boolean
  /** Zeitraum läuft noch */
  open: boolean
  /** zwei Zeilen unter der Achse */
  a: string
  b: string
  /** ausgeschrieben */
  full: string
}

const WD = ['So', 'Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa']
const DAYS = ['Sonntag', 'Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag']
const MON = ['Jan', 'Feb', 'Mär', 'Apr', 'Mai', 'Jun', 'Jul', 'Aug', 'Sep', 'Okt', 'Nov', 'Dez']
const MONTHS = ['Januar', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember']
const utc = (iso: string) => new Date(iso + 'T12:00:00Z')
const shift = (iso: string, n: number) => new Date(utc(iso).getTime() + n * 864e5).toISOString().slice(0, 10)
const dm = (iso: string) => `${+iso.slice(8)}.${+iso.slice(5, 7)}.`

/** Einheit zum gewählten Zeitraum (7, 30, 90, 365 Tage oder -1 = alles) */
export function unitFor(range: number, days: number): Unit {
  const n = range < 0 ? days : range
  return n <= 45 ? 'day' : n <= 120 ? 'week' : n <= 430 ? 'month' : n <= 1500 ? 'quarter' : 'year'
}

export function startOf(iso: string, unit: Unit): string {
  if (unit === 'day') return iso
  if (unit === 'week') return shift(iso, -((utc(iso).getUTCDay() + 6) % 7))
  if (unit === 'month') return iso.slice(0, 8) + '01'
  if (unit === 'quarter') return `${iso.slice(0, 5)}${String(Math.floor((+iso.slice(5, 7) - 1) / 3) * 3 + 1).padStart(2, '0')}-01`
  return iso.slice(0, 5) + '01-01'
}

function endOf(start: string, unit: Unit): string {
  if (unit === 'day') return start
  if (unit === 'week') return shift(start, 6)
  const m = unit === 'month' ? 1 : unit === 'quarter' ? 3 : 12
  return new Date(Date.UTC(+start.slice(0, 4), +start.slice(5, 7) - 1 + m, 0, 12)).toISOString().slice(0, 10)
}

function names(start: string, end: string, unit: Unit): Pick<Bucket, 'a' | 'b' | 'full'> {
  const [y, m, d] = [start.slice(0, 4), +start.slice(5, 7) - 1, +start.slice(8)]
  if (unit === 'day') return { a: WD[utc(start).getUTCDay()], b: String(d), full: `${DAYS[utc(start).getUTCDay()]}, ${d}. ${MONTHS[m]} ${y}` }
  if (unit === 'week') return { a: `${d}.`, b: MON[m], full: `Woche vom ${dm(start)} bis ${dm(end)}${end.slice(0, 4)}` }
  if (unit === 'month') return { a: MON[m], b: y, full: `${MONTHS[m]} ${y}` }
  if (unit === 'quarter') return { a: MON[m], b: y, full: `${MONTHS[m]} bis ${MONTHS[m + 2]} ${y}` }
  return { a: y, b: '', full: y }
}

/**
 * `days` lückenlos und aufsteigend. Mittel über die Tage mit Wert oder Summe.
 * Mischt ein Zeitraum zwei Uhren, zählt nur die neuere. Ist der erste Zeitraum nur angeschnitten (`cut`), fällt er weg.
 */
export function toBuckets(days: DayValue[], unit: Unit, agg: 'avg' | 'sum', cut = false): Bucket[] {
  const out: Bucket[] = []
  let i = 0
  while (i < days.length) {
    const start = startOf(days[i].date, unit)
    const end = endOf(start, unit)
    let j = i
    while (j < days.length && days[j].date <= end) j++
    const part = days.slice(i, j)
    const all = part.filter((x): x is DayValue & { v: number } => x.v != null && Number.isFinite(x.v))
    const fresh = all.filter((x) => !x.old)
    const use = fresh.length ? fresh : all
    const sum = use.reduce((s, x) => s + x.v, 0)
    const last = part[part.length - 1].date
    if (!(cut && !out.length && i === 0 && days[0].date > start && j < days.length))
      out.push({ from: part[0].date, to: last, v: use.length ? (agg === 'sum' ? sum : sum / use.length) : null, n: use.length, old: !fresh.length && all.length > 0, open: unit !== 'day' && last < end, ...names(start, end, unit) })
    i = j
  }
  // leere Zeiträume vor dem ersten Wert zeigen nichts
  const first = out.findIndex((b) => b.v != null)
  return unit === 'day' || first <= 0 ? out : out.slice(first)
}

/** 2–4 runde Achsenwerte von 0 bis mindestens `max` */
export function zeroTicks(max: number, base?: number): number[] {
  const need = max > 0 ? max : 1
  let step = base ?? 0
  if (!step) {
    const p = 10 ** Math.floor(Math.log10(need / 3))
    step = [1, 2, 2.5, 5, 10].map((k) => k * p).find((s) => need / s <= 3)!
  }
  const n = Math.max(1, Math.ceil(need / step - 1e-9))
  return Array.from({ length: n + 1 }, (_, k) => +(k * step).toFixed(6))
}

/** welche Beschriftungen nebeneinander passen: wichtige zuerst (`order`), jede nur mit Abstand zu den schon gesetzten */
export function fitLabels(x: number[], width: number[], order: number[], gap = 3): Set<number> {
  const on = new Set<number>()
  for (const i of order) if (!on.has(i) && width[i] > 0 && [...on].every((k) => Math.abs(x[i] - x[k]) >= (width[i] + width[k]) / 2 + gap)) on.add(i)
  return on
}
