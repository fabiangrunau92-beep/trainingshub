/**
 * Bericht: die letzten 30 Tage mit Training, Schlaf, Schritten und Kalorien, verglichen mit den 30 Tagen davor.
 * - Schritte und Kalorien: die letzten 30 abgeschlossenen Tage (heute zählt erst morgen), wie in der Kalorien-Statistik.
 * - Werte der Uhr werden nicht als besser oder schlechter gewertet, wenn dazwischen die Uhr gewechselt hat (utils/eras).
 * - Eine Veränderung gilt erst ab dem Doppelten ihres Standardfehlers und mindestens 6 Tagen je Zeitraum (metricInsights.clear).
 * - Fehlende Tage zählen nicht mit und werden nicht ergänzt.
 */
import type { DailyRow } from '../api/queries'
import { addDaysIso, type Activity } from './biometricsEngine'
import { mixed } from './eras'
import { clear, type Point } from './metricInsights'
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

const mean = (l: number[]) => (l.length ? l.reduce((a, b) => a + b, 0) / l.length : null)
const nn = (l: (number | null | undefined)[]) => l.filter((x): x is number => x != null && Number.isFinite(x))
export const d0 = (v: number) => (Math.round(v) || 0).toLocaleString('de-DE')
export const d1 = (v: number) => (Math.round(v * 10) / 10).toLocaleString('de-DE', { minimumFractionDigits: 1, maximumFractionDigits: 1 })
export const hmH = (h: number) => { const m = Math.round(h * 60); return `${Math.floor(m / 60)}:${String(m % 60).padStart(2, '0')}` }
const sum = (l: Activity[], f: (a: Activity) => number | null) => l.reduce((s, a) => s + (f(a) ?? 0), 0)
const hours = (l: Activity[]) => sum(l, (a) => a.durationSec) / 3600

export interface Avg {
  avg: number
  n: number
  /** Schnitt der 30 Tage davor, null = zu wenige Werte */
  prev: number | null
  max: { v: number; date: string }
  min: { v: number; date: string }
}
export interface SportRow {
  name: string
  n: number
  h: number
  km: number
}
export interface ReportDay {
  date: string
  h: number
  sleepH: number | null
  steps: number | null
  kcal: KcalPart | null
}
export interface Report {
  from: string
  to: string
  train: { n: number; days: number; h: number; km: number; prevH: number; sports: SportRow[]; top: Activity | null } | null
  sleep: (Avg & { reached: number }) | null
  steps: Avg | null
  kcal: { days: number; active: number | null; passive: number | null; total: number | null; prevActive: number | null; prevPassive: number | null; prevTotal: number | null } | null
  daily: ReportDay[]
  changes: Point[]
  /** Werte, die sich noch nicht vergleichen lassen, mit Grund */
  open: string[]
  text: string
}

const SPORTS: [string, RegExp][] = [['Radfahren', SPORT_RE.ride], ['Laufen', SPORT_RE.run], ['Kraft', SPORT_RE.strength], ['Gehen und Wandern', /Walk|Hike/i]]
const sportOf = (a: Activity) => SPORTS.find(([, re]) => re.test(a.type))?.[0] ?? 'Sonstiges'

/** rows: Tageszeilen, die beide Zeiträume abdecken; end: letzter Tag des Berichts; today: der heutige Tag, leer beim Zurückblättern */
export function report(end: string, today: string, rows: DailyRow[], acts: Activity[], goalH: number, kcalOf: (date: string) => KcalPart | null = () => null): Report {
  const from = addDaysIso(end, 1 - REPORT_DAYS)
  const prevFrom = addDaysIso(from, -REPORT_DAYS)
  const cur = rows.filter((x) => x.date >= from && x.date <= end)
  const prev = rows.filter((x) => x.date >= prevFrom && x.date < from)
  const back = end === today ? 1 : 0
  const within = (a: string, b: string) => rows.filter((x) => x.date >= addDaysIso(a, -back) && x.date <= addDaysIso(b, -back))
  const curFull = within(from, end)
  const prevFull = within(prevFrom, addDaysIso(from, -1))
  const long = acts.filter((a) => (a.durationSec ?? 0) >= MIN_SEC)
  const ca = long.filter((a) => a.date >= from && a.date <= end)
  const pa = long.filter((a) => a.date >= prevFrom && a.date < from)
  const changes: (Point & { w: number })[] = []
  const open: string[] = []

  // Training
  const names = [...new Set([...ca, ...pa].map(sportOf))]
  const of = (l: Activity[], name: string) => l.filter((a) => sportOf(a) === name)
  const train = ca.length || pa.length
    ? {
        n: ca.length,
        days: new Set(ca.map((a) => a.date)).size,
        h: hours(ca),
        km: sum(ca, (a) => a.distanceM) / 1000,
        prevH: hours(pa),
        sports: names.map((name) => ({ name, n: of(ca, name).length, h: hours(of(ca, name)), km: sum(of(ca, name), (a) => a.distanceM) / 1000 })).filter((s) => s.n > 0).sort((a, b) => b.h - a.h),
        top: [...ca].sort((a, b) => (b.load ?? 0) - (a.load ?? 0) || (b.durationSec ?? 0) - (a.durationSec ?? 0))[0] ?? null,
      }
    : null
  if (train) {
    const { h, prevH } = train
    const d = prevH > 0 ? (h - prevH) / prevH : null
    const same = d != null && Math.abs(d) < 0.15
    changes.push({
      id: 'r-train', title: 'Trainingszeit', value: `${hmH(prevH)} → ${hmH(h)} h`, tone: same ? 'ok' : h > prevH ? 'good' : 'info', w: same ? 0 : 3,
      text: d == null ? `Kein Training ${BEFORE}.` : same ? `Etwa so viel wie ${BEFORE}.` : h === 0 ? 'In den letzten 30 Tagen gab es kein Training.' : d >= 1 ? `Das ist ${d1(h / prevH)}-mal so viel wie ${BEFORE}.` : `Das sind ${d0(Math.abs(d) * 100)} % ${d > 0 ? 'mehr' : 'weniger'} als ${BEFORE}.`,
      more: { rows: [['Einheiten', `${pa.length} → ${ca.length}`], ...names.map((n): [string, string] => [n, `${hmH(hours(of(pa, n)))} → ${hmH(hours(of(ca, n)))} h`])], note: 'Einheiten ab 10 Minuten.' },
    })
  }
  const c0 = rows.find((x) => x.date === addDaysIso(from, -1))?.ctl
  const c1 = cur.findLast((x) => x.ctl != null)?.ctl
  if (c0 != null && c1 != null) {
    const d = c1 - c0
    const same = Math.abs(d) < 2
    changes.push({ id: 'r-ctl', title: 'Fitness', value: `${d0(c0)} → ${d0(c1)}`, tone: same ? 'ok' : d > 0 ? 'good' : 'warn', w: same ? 0 : 2, text: same ? 'Du hältst deinen Stand von vor 30 Tagen.' : d > 0 ? 'Höher als vor 30 Tagen, dein Training wirkt.' : 'Niedriger als vor 30 Tagen, weil du weniger trainiert hast als gewohnt.', more: { hist: nn(cur.map((x) => x.ctl)), note: 'Fitnesspunkte (CTL): durchschnittliche Last der letzten sechs Wochen.' } })
  }

  /** Vergleich zweier Tagesschnitte; ohne better keine Wertung */
  const compare = (id: string, title: string, x: number[], y: number[], f: (v: number) => string, unit: string, swap: boolean, better?: 'up' | 'down') => {
    if (!x.length) return
    if (x.length < MIN_DAYS || y.length < MIN_DAYS) {
      const few = x.length < MIN_DAYS ? x.length : y.length
      return void open.push(`${title}: ${few ? `erst ${few} ${few === 1 ? 'Tag' : 'Tage'}` : 'keine Werte'} ${x.length < MIN_DAYS ? 'in diesen 30 Tagen' : BEFORE}`)
    }
    const m = mean(x)!
    const q = mean(y)!
    const u = unit && ` ${unit}`
    const value = `${f(q)} → ${f(m)}${u}`
    const nums: [string, string][] = [['Letzte 30 Tage', `${f(m)}${u} an ${x.length} Tagen`], ['30 Tage davor', `${f(q)}${u} an ${y.length} Tagen`]]
    if (swap) return void changes.push({ id, title, value, tone: 'info', w: 1, text: 'Dazwischen hat die Uhr gewechselt. Der Unterschied kann allein daran liegen.', more: { rows: nums } })
    const sure = clear(x, y) && f(m) !== f(q)
    const up = m > q
    changes.push({ id, title, value, tone: !sure ? 'ok' : !better ? 'info' : up === (better === 'up') ? 'good' : 'warn', w: sure ? 2 : 0, text: sure ? `Deutlich ${up ? 'höher' : 'niedriger'} als ${BEFORE}.` : 'Kein eindeutiger Unterschied.', more: { rows: nums, note: 'Deutlich heißt: Der Unterschied ist größer als die normale Schwankung von Tag zu Tag.' } })
  }
  const pos = (l: DailyRow[], k: 'sleepH' | 'hrv' | 'rhr' | 'steps') => nn(l.map((x) => x[k])).filter((v) => v > 0)
  const swap = (k: 'sleepH' | 'hrv' | 'rhr' | 'steps') => mixed([...prev, ...cur], (x) => x[k])
  compare('r-sleep', 'Schlaf pro Nacht', pos(cur, 'sleepH'), pos(prev, 'sleepH'), hmH, 'h', swap('sleepH'), 'up')
  compare('r-hrv', 'HRV', pos(cur, 'hrv'), pos(prev, 'hrv'), d0, 'ms', swap('hrv'), 'up')
  compare('r-rhr', 'Ruhepuls', pos(cur, 'rhr'), pos(prev, 'rhr'), d0, 'bpm', swap('rhr'), 'down')
  compare('r-steps', 'Schritte pro Tag', pos(curFull, 'steps'), pos(prevFull, 'steps'), d0, '', swap('steps'), 'up')

  // Kalorien
  const kc = curFull.map((x) => kcalOf(x.date))
  const kp = prevFull.map((x) => kcalOf(x.date))
  const vals = (l: (KcalPart | null)[], k: keyof KcalPart) => nn(l.map((x) => x?.[k]))
  const avgIf = (l: number[]) => (l.length >= MIN_DAYS ? mean(l) : null)
  const kDays = kc.filter((x) => x && (x.total != null || x.active != null)).length
  const kcal = kDays
    ? { days: kDays, active: mean(vals(kc, 'active')), passive: mean(vals(kc, 'passive')), total: mean(vals(kc, 'total')), prevActive: avgIf(vals(kp, 'active')), prevPassive: avgIf(vals(kp, 'passive')), prevTotal: avgIf(vals(kp, 'total')) }
    : null
  compare('r-kcal', 'Aktive Kalorien pro Tag', vals(kc, 'active'), vals(kp, 'active'), d0, 'kcal', swap('steps'))

  // Gewicht: wenige Messungen, deshalb ab 0,5 kg Unterschied der Mittelwerte und ohne Wertung
  const wx = nn(cur.map((x) => x.weight))
  const wy = nn(prev.map((x) => x.weight))
  if (wx.length >= 2 && wy.length >= 2) {
    const d = mean(wx)! - mean(wy)!
    const same = Math.abs(d) < 0.5
    changes.push({ id: 'r-weight', title: 'Gewicht', value: `${d1(mean(wy)!)} → ${d1(mean(wx)!)} kg`, tone: 'info', w: same ? 0 : 1, text: same ? 'Im Schnitt stabil.' : `Im Schnitt ${d1(Math.abs(d))} kg ${d > 0 ? 'mehr' : 'weniger'} als ${BEFORE}.`, more: { rows: [['Messungen', `${wy.length} → ${wx.length}`]] } })
  }

  const avgOf = (k: 'sleepH' | 'steps', a: DailyRow[], b: DailyRow[]): Avg | null => {
    const l = a.flatMap((x) => { const v = x[k]; return v != null && v > 0 ? [{ v, date: x.date }] : [] }).sort((x, y) => x.v - y.v)
    return l.length ? { avg: mean(l.map((x) => x.v))!, n: l.length, prev: avgIf(pos(b, k)), max: l.at(-1)!, min: l[0] } : null
  }
  const s = avgOf('sleepH', cur, prev)
  const sleep = s && { ...s, reached: cur.filter((x) => x.sleepH != null && x.sleepH >= goalH).length }
  const steps = avgOf('steps', curFull, prevFull)

  const hBy = new Map<string, number>()
  for (const a of ca) hBy.set(a.date, (hBy.get(a.date) ?? 0) + (a.durationSec ?? 0) / 3600)
  const by = new Map(cur.map((x) => [x.date, x]))
  const daily = Array.from({ length: REPORT_DAYS }, (_, i): ReportDay => {
    const date = addDaysIso(from, i)
    const x = by.get(date)
    const now = date === today
    return { date, h: hBy.get(date) ?? 0, sleepH: x?.sleepH || null, steps: now ? null : x?.steps || null, kcal: now ? null : kcalOf(date) }
  })

  const bits = [
    train && (train.n ? `${hmH(train.h)} Stunden Training an ${train.days} ${train.days === 1 ? 'Tag' : 'Tagen'}` : 'kein Training'),
    sleep && `${hmH(sleep.avg)} Stunden Schlaf pro Nacht`,
    steps && `${d0(steps.avg)} Schritte am Tag`,
  ].filter(Boolean) as string[]
  const list = bits.length > 1 ? `${bits.slice(0, -1).join(', ')} und ${bits.at(-1)}` : bits[0]
  return { from, to: end, train, sleep, steps, kcal, daily, changes: changes.sort((a, b) => b.w - a.w).map(({ w: _w, ...p }) => p), open, text: list ? `${list[0].toUpperCase()}${list.slice(1)}.` : '' }
}
