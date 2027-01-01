/**
 * Bericht: die letzten 30 Tage gegen die 30 Tage davor. Jeder Wert hat denselben Aufbau (Metric), damit die Seite
 * alle gleich zeigen kann: Zahl, Veränderung, Tagesverlauf, Einzelheiten.
 * - Schritte und Kalorien: die letzten 30 abgeschlossenen Tage (heute zählt erst morgen), wie in der Kalorien-Statistik.
 * - Werte der Uhr werden nicht als besser oder schlechter gewertet, wenn dazwischen die Uhr gewechselt hat (utils/eras).
 * - Eine Veränderung gilt erst ab dem Doppelten ihres Standardfehlers und mindestens 6 Tagen je Zeitraum (metricInsights.clear).
 * - Fehlende Tage zählen nicht mit und werden nicht ergänzt.
 */
import type { DailyRow } from '../api/queries'
import { addDaysIso, type Activity } from './biometricsEngine'
import { mixed } from './eras'
import { clear } from './metricInsights'
import { SPORT_RE } from './sport'

export const REPORT_DAYS = 30
/** Tageszeilen, die der Bericht braucht: beide Zeiträume und der Tag davor (Fitness zu Beginn) */
export const REPORT_ROWS = 2 * REPORT_DAYS + 1
/** kürzere Aufnahmen sind meist Fehlstarts (wie in der Auswertung der letzten 4 Wochen) */
const MIN_SEC = 600
const MIN_DAYS = 6
const BEFORE = 'in den 30 Tagen davor'

/** Verbrauch eines Tages; Berechnung in utils/kcal */
export interface KcalPart {
  active: number | null
  passive: number | null
  total: number | null
}

export type MetricKey = 'train' | 'ctl' | 'steps' | 'kcal' | 'sleep' | 'hrv' | 'rhr' | 'weight'
/** better/worse = gewertet, changed = verändert ohne Wertung, same = kein klarer Unterschied, none = nicht vergleichbar */
export type Verdict = 'better' | 'worse' | 'changed' | 'same' | 'none'

export interface Point {
  date: string
  v: number | null
  /** kräftig gezeichneter Anteil (aktive Kalorien) */
  part?: number | null
}
export interface Metric {
  id: MetricKey
  title: string
  /** Bezug hinter dem Titel, z. B. „pro Tag“ */
  per?: string
  value: string
  unit: string
  /** Wert davor zum Anzeigen, null = keiner */
  before: string | null
  verdict: Verdict
  /** kurze Veränderung mit Pfeil, z. B. „▲ 24 %“ */
  chip: string
  /** ganzer Satz zur Veränderung */
  text: string
  points: Point[]
  chart: 'bars' | 'line'
  goal?: number
  /** Zahlen für den Balkenvergleich, nur wo ein Verhältnis Sinn ergibt */
  pair?: [now: number, before: number]
  /** Tageswerte der Uhr: letzte 7 Tage gegen die Tage davor im selben Zeitraum; Gewicht: gegen die 30 Tage davor */
  trend?: 'up' | 'down' | 'same'
  /** Training: Zahl der Einheiten und Sportart mit der meisten Zeit */
  count?: number
  main?: string
  facts: [string, string][]
  top?: Activity
}
export interface Report {
  from: string
  to: string
  metrics: Metric[]
}

const mean = (l: number[]) => l.reduce((a, b) => a + b, 0) / l.length
const nn = (l: (number | null | undefined)[]) => l.filter((x): x is number => x != null && Number.isFinite(x))
export const d0 = (v: number) => (Math.round(v) || 0).toLocaleString('de-DE')
export const d1 = (v: number) => (Math.round(v * 10) / 10).toLocaleString('de-DE', { minimumFractionDigits: 1, maximumFractionDigits: 1 })
export const hmH = (h: number) => { const m = Math.round(h * 60); return `${Math.floor(m / 60)}:${String(m % 60).padStart(2, '0')}` }
export const dm = (iso: string) => `${+iso.slice(8, 10)}.${+iso.slice(5, 7)}.`
export const fmtOf: Record<MetricKey, (v: number) => string> = { train: hmH, sleep: hmH, ctl: d0, steps: d0, kcal: d0, hrv: d0, rhr: d0, weight: d1 }
const arrow = (d: number) => (d > 0 ? '▲' : '▼')
const days = (n: number) => `${n} ${n === 1 ? 'Tag' : 'Tage'}`
const hours = (l: Activity[]) => l.reduce((s, a) => s + (a.durationSec ?? 0), 0) / 3600

const SPORTS: [string, RegExp][] = [['Radfahren', SPORT_RE.ride], ['Laufen', SPORT_RE.run], ['Kraft', SPORT_RE.strength], ['Gehen und Wandern', /Walk|Hike/i]]
const sportOf = (a: Activity) => SPORTS.find(([, re]) => re.test(a.type))?.[0] ?? 'Sonstiges'

type Judged = Pick<Metric, 'before' | 'verdict' | 'chip' | 'text'>

/** Vergleich zweier Tagesschnitte. delta: Veränderung als Text; better fehlt = ohne Wertung */
function judge(x: number[], y: number[], f: (v: number) => string, delta: (now: number, before: number) => string, swap: boolean, better?: 'up' | 'down'): Judged {
  if (x.length < MIN_DAYS || y.length < MIN_DAYS) {
    const few = x.length < MIN_DAYS
    const n = few ? x.length : y.length
    return { before: null, verdict: 'none', chip: '', text: `Noch kein Vergleich: ${n ? `erst ${days(n)}` : 'keine Werte'} ${few ? 'in diesen 30 Tagen' : BEFORE}.` }
  }
  const m = mean(x)
  const q = mean(y)
  const before = f(q)
  if (swap) return { before, verdict: 'none', chip: '', text: 'Dazwischen hat die Uhr gewechselt. Der Unterschied kann allein daran liegen.' }
  if (!clear(x, y) || f(m) === before) return { before, verdict: 'same', chip: 'gleich', text: 'Kein eindeutiger Unterschied. Die Abweichung liegt in der normalen Schwankung von Tag zu Tag.' }
  const up = m > q
  return { before, verdict: !better ? 'changed' : up === (better === 'up') ? 'better' : 'worse', chip: `${arrow(m - q)} ${delta(m, q)}`, text: `Deutlich ${up ? 'höher' : 'niedriger'} als ${BEFORE}.` }
}
const pct = (m: number, q: number) => `${d0((Math.abs(m - q) / q) * 100)} %`

/** rows: Tageszeilen, die beide Zeiträume abdecken; end: letzter Tag; today: der heutige Tag, leer beim Zurückblättern */
export function report(end: string, today: string, rows: DailyRow[], acts: Activity[], goalH: number, kcalOf: (date: string) => KcalPart | null = () => null): Report {
  const from = addDaysIso(end, 1 - REPORT_DAYS)
  const prevFrom = addDaysIso(from, -REPORT_DAYS)
  const back = end === today ? 1 : 0
  const within = (a: string, b: string, by = 0) => rows.filter((x) => x.date >= addDaysIso(a, -by) && x.date <= addDaysIso(b, -by))
  const cur = within(from, end)
  const prev = within(prevFrom, addDaysIso(from, -1))
  const curFull = within(from, end, back)
  const prevFull = within(prevFrom, addDaysIso(from, -1), back)
  const dates = Array.from({ length: REPORT_DAYS }, (_, i) => addDaysIso(from, i))
  const fullDates = dates.map((d) => addDaysIso(d, -back))
  const by = new Map(rows.map((x) => [x.date, x]))
  const metrics: Metric[] = []

  // Training
  const long = acts.filter((a) => (a.durationSec ?? 0) >= MIN_SEC)
  const ca = long.filter((a) => a.date >= from && a.date <= end)
  const pa = long.filter((a) => a.date >= prevFrom && a.date < from)
  if (ca.length || pa.length) {
    const h = hours(ca)
    const p = hours(pa)
    const d = p > 0 ? (h - p) / p : null
    const same = d != null && Math.abs(d) < 0.15
    const of = (name: string) => ca.filter((a) => sportOf(a) === name)
    const names = [...new Set(ca.map(sportOf))].sort((a, b) => hours(of(b)) - hours(of(a)))
    const active = new Set(ca.map((a) => a.date)).size
    metrics.push({
      id: 'train', title: 'Training', value: hmH(h), unit: 'h', before: hmH(p), verdict: same ? 'same' : h > p ? 'better' : 'changed',
      chip: d == null ? '' : same ? 'gleich' : d >= 1 ? `▲ ${d1(h / p)}-mal` : `${arrow(d)} ${pct(h, p)}`,
      text: d == null ? `Kein Training ${BEFORE}.` : same ? `Etwa so viel wie ${BEFORE}.` : h === 0 ? 'In den letzten 30 Tagen gab es kein Training.' : d >= 1 ? `${d1(h / p)}-mal so viel Training wie ${BEFORE}.` : `${pct(h, p)} ${d > 0 ? 'mehr' : 'weniger'} Training als ${BEFORE}.`,
      points: dates.map((date) => ({ date, v: hours(ca.filter((a) => a.date === date)) })), chart: 'bars', pair: [h, p], count: ca.length, main: names[0],
      facts: [
        ['Einheiten', ca.length ? `${ca.length} an ${active} ${active === 1 ? 'Tag' : 'Tagen'}` : '0'],
        ...names.map((n): [string, string] => { const km = of(n).reduce((s, a) => s + (a.distanceM ?? 0), 0) / 1000; return [n, `${hmH(hours(of(n)))} h${km >= 1 ? ` · ${d0(km)} km` : ''}`] }),
      ],
      top: [...ca].sort((a, b) => (b.load ?? 0) - (a.load ?? 0) || (b.durationSec ?? 0) - (a.durationSec ?? 0))[0],
    })
  }

  // Fitness: Stand am Ende gegen Stand vor 30 Tagen
  const c0 = by.get(addDaysIso(from, -1))?.ctl ?? null
  const c1 = cur.findLast((x) => x.ctl != null)?.ctl ?? null
  if (c1 != null) {
    const d = c0 == null ? null : c1 - c0
    const same = d != null && Math.abs(d) < 2
    const c = nn(cur.map((x) => x.ctl))
    metrics.push({
      id: 'ctl', title: 'Fitness', value: d0(c1), unit: 'Punkte', before: c0 == null ? null : d0(c0), verdict: d == null ? 'none' : same ? 'same' : d > 0 ? 'better' : 'worse',
      chip: d == null ? '' : same ? 'gleich' : `${arrow(d)} ${d0(Math.abs(d))}`,
      text: d == null ? 'Noch kein Vergleich: kein Wert von vor 30 Tagen.' : same ? 'Du hältst deinen Stand von vor 30 Tagen.' : d > 0 ? 'Höher als vor 30 Tagen, dein Training wirkt.' : 'Niedriger als vor 30 Tagen, du hast also weniger trainiert als gewohnt.',
      points: dates.map((date) => ({ date, v: by.get(date)?.ctl ?? null })), chart: 'line',
      facts: [['Höchster Stand', d0(Math.max(...c))], ['Niedrigster Stand', d0(Math.min(...c))]],
    })
  }

  /** Tageswerte der Uhr: Schnitt, bester und schlechtester Tag */
  const daily = (id: MetricKey, title: string, unit: string, k: 'steps' | 'sleepH' | 'hrv' | 'rhr', full: boolean, delta: (m: number, q: number) => string, better: 'up' | 'down', chart: Metric['chart'], hi: string, lo: string) => {
    const f = fmtOf[id]
    const l = (full ? curFull : cur).flatMap((x) => { const v = x[k]; return v != null && v > 0 ? [{ v, date: x.date }] : [] }).sort((a, b) => a.v - b.v)
    if (!l.length) return
    const old = full ? prevFull : prev
    const y = nn(old.map((x) => x[k])).filter((v) => v > 0)
    const j = judge(l.map((x) => x.v), y, f, delta, mixed([...old, ...(full ? curFull : cur)], (x) => x[k]), better)
    const u = unit && ` ${unit}`
    const week = addDaysIso(end, -7 - (full ? back : 0))
    const late = l.filter((x) => x.date > week).map((x) => x.v)
    const early = l.filter((x) => x.date <= week).map((x) => x.v)
    const known = late.length >= 5 && early.length >= 5 && !mixed(full ? curFull : cur, (x) => x[k])
    metrics.push({
      id, title, value: f(mean(l.map((x) => x.v))), unit, ...j, chart,
      trend: !known ? undefined : !clear(late, early, 5) ? 'same' : mean(late) > mean(early) ? 'up' : 'down',
      points: (full ? fullDates : dates).map((date) => ({ date, v: by.get(date)?.[k] || null })),
      pair: chart === 'bars' && j.before != null ? [mean(l.map((x) => x.v)), mean(y)] : undefined,
      ...(id === 'sleep' ? { goal: goalH, per: 'pro Nacht' } : id === 'steps' ? { per: 'pro Tag' } : {}),
      facts: [
        ...(id === 'sleep' ? [['Ziel erreicht', `${l.filter((x) => x.v >= goalH).length} von ${l.length} Nächten`] as [string, string]] : [['Gemessen', `an ${l.length} ${l.length === 1 ? 'Tag' : 'Tagen'}`] as [string, string]]),
        ...(l.length > 1 ? [[hi, `${f(l.at(-1)!.v)}${u} am ${dm(l.at(-1)!.date)}`], [lo, `${f(l[0].v)}${u} am ${dm(l[0].date)}`]] as [string, string][] : []),
      ],
    })
  }
  daily('steps', 'Schritte', '', 'steps', true, pct, 'up', 'bars', 'Meiste', 'Wenigste')

  // Kalorien
  const kc = curFull.map((x) => kcalOf(x.date))
  const total = nn(kc.map((x) => x?.total))
  if (total.length) {
    const y = nn(prevFull.map((x) => kcalOf(x.date)?.total))
    const j = judge(total, y, d0, pct, mixed([...prevFull, ...curFull], (x) => x.steps))
    const part = (k: 'active' | 'passive', t: string): [string, string][] => { const v = nn(kc.map((x) => x?.[k])); return v.length ? [[t, `${d0(mean(v))} kcal pro Tag`]] : [] }
    metrics.push({
      id: 'kcal', title: 'Kalorien', per: 'pro Tag', value: d0(mean(total)), unit: 'kcal', ...j, chart: 'bars', pair: j.before != null ? [mean(total), mean(y)] : undefined,
      points: fullDates.map((date) => { const x = kcalOf(date); return { date, v: x?.total ?? null, part: x?.active ?? null } }),
      facts: [...part('active', 'Aktiv'), ...part('passive', 'Passiv'), ['Berechnet', `an ${total.length} ${total.length === 1 ? 'Tag' : 'Tagen'}`]],
    })
  }

  daily('sleep', 'Schlaf', 'h', 'sleepH', false, (m, q) => `${d0(Math.abs(m - q) * 60)} min`, 'up', 'bars', 'Längste Nacht', 'Kürzeste Nacht')
  daily('hrv', 'HRV', 'ms', 'hrv', false, (m, q) => `${d0(Math.abs(m - q))} ms`, 'up', 'line', 'Höchster Wert', 'Niedrigster Wert')
  daily('rhr', 'Ruhepuls', 'bpm', 'rhr', false, (m, q) => `${d0(Math.abs(m - q))} bpm`, 'down', 'line', 'Höchster Wert', 'Niedrigster Wert')

  // Gewicht: wenige Messungen, deshalb ab 0,5 kg Unterschied der Mittelwerte und ohne Wertung
  const wx = nn(cur.map((x) => x.weight))
  const wy = nn(prev.map((x) => x.weight))
  if (wx.length) {
    const ok = wx.length >= 2 && wy.length >= 2
    const d = ok ? mean(wx) - mean(wy) : 0
    const same = Math.abs(d) < 0.5
    metrics.push({
      id: 'weight', title: 'Gewicht', value: d1(mean(wx)), unit: 'kg', before: ok ? d1(mean(wy)) : null, verdict: !ok ? 'none' : same ? 'same' : 'changed',
      chip: !ok ? '' : same ? 'gleich' : `${arrow(d)} ${d1(Math.abs(d))} kg`,
      text: !ok ? 'Noch kein Vergleich: zu wenige Messungen.' : same ? 'Im Schnitt stabil.' : `Im Schnitt ${d1(Math.abs(d))} kg ${d > 0 ? 'mehr' : 'weniger'} als ${BEFORE}.`,
      points: dates.map((date) => ({ date, v: by.get(date)?.weight ?? null })), chart: 'line',
      trend: ok && !same ? (d > 0 ? 'up' : 'down') : undefined,
      facts: [['Messungen', String(wx.length)], ...(wx.length > 1 ? [['Spanne', `${d1(Math.min(...wx))} bis ${d1(Math.max(...wx))} kg`] as [string, string]] : [])],
    })
  }

  return { from, to: end, metrics }
}
