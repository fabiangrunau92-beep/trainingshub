/**
 * Der Coach im Bericht: wo du stehst, was in der letzten Woche war, wie der Monat lief, wohin es geht, was dich weiterbringt.
 * Feste Regeln, keine KI. Jeder Satz hängt an einem Messwert; fehlt der Wert, fehlt der Satz. Formulierungen wechseln je nach Tag,
 * die Aussage bleibt dieselbe.
 *
 * - Einheit = Aufnahme ab 10 min ohne Spaziergänge und Wanderungen (die zählen als Schritte).
 * - Pause = mindestens 7 Tage ohne Einheit. Aufnahmen ohne Angaben (z. B. gesperrte Strava-Einträge) beenden eine Pause.
 * - Veränderung der Fitness: 14 Tage, ab 1,5 Punkten und 5 % des Stands.
 * - Ausblick: CTL_{t+1} = CTL_t + (Last − CTL_t) · (1 − e^(−1/42)) über 28 Tage (wie utils/whatIf). „Wie zuletzt“ = Last der
 *   vergangenen 28 Tage, „mit n Einheiten“ = n × Median der eigenen Einheiten der letzten 60 Tage. Eine Rechnung, keine Vorhersage.
 */
import type { DailyRow } from '../api/queries'
import type { Goal, PhaseKind } from '../store/extrasStore'
import { addDaysIso, type Activity, type WellnessDay } from './biometricsEngine'
import { GOAL_LABEL, isEvent } from './goal'
import { rankOf, RANKS } from './rank'
import { d0, dm, hmH, type MetricKey, type Report } from './report'
import { missing, lack, LACK_H, signs, STEPS_GOOD, word } from './reportCoach'
import { SPORT_RE } from './sport'

const K = 1 - Math.exp(-1 / 42)
export const AHEAD = 28
const PAUSE = 7
const MIN_SEC = 600

export interface TipItem {
  icon: 'rest' | 'go' | 'rhythm' | 'sleep' | 'walk' | 'keep'
  title: string
  why: string
}
export interface WeekDay {
  date: string
  /** Minuten Training ohne Spaziergänge */
  train: number
  steps: number | null
  sleep: number | null
}
export interface Way {
  text: string
  /** Fitness der letzten 30 Tage und die nächsten 28 Tage, je Tag */
  past: { date: string; v: number | null }[]
  usual: number[]
  then: number[] | null
  /** Einheiten pro Woche der zweiten Linie */
  n: number | null
}
export interface Coach {
  head: string
  now: string[]
  stats: { ctl: number; rank: string; form: number | null; rested: 'frisch' | 'im Gleichgewicht' | 'müde' | null; perWeek: number } | null
  week: { text: string; days: WeekDay[] }
  month: string
  way: Way | null
  tips: TipItem[]
}
export interface CoachInput {
  report: Report
  rows: DailyRow[]
  acts: Activity[]
  days: WellnessDay[]
  day: string
  /** der gewählte Tag ist heute */
  now: boolean
  phase?: PhaseKind | null
  /** Grund, warum heute nichts mehr sein soll (Tageslimits) */
  stop?: string | null
  goals?: Goal[]
  /** nächster dienstfreier Tag laut Kalender, null = unbekannt oder keiner */
  free?: string | null
}

const between = (a: string, b: string) => Math.round((Date.parse(b + 'T12:00:00Z') - Date.parse(a + 'T12:00:00Z')) / 864e5)
const mean = (l: number[]) => l.reduce((a, b) => a + b, 0) / l.length
const median = (l: number[]) => { const s = [...l].sort((a, b) => a - b); const m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2 }
/** Sätze verbinden; ein Datum am Satzende bringt seinen Punkt schon mit */
const join = (l: string[]) => l.join(' ').replace(/\.\./g, '.')
const cap = (t: string) => t[0].toUpperCase() + t.slice(1)
const weekday = (iso: string) => new Date(iso + 'T12:00:00').toLocaleDateString('de-DE', { weekday: 'long' })
const monthName = (iso: string, day: string) => new Date(iso + 'T12:00:00').toLocaleDateString('de-DE', { month: 'long', ...(iso.slice(0, 4) !== day.slice(0, 4) ? { year: 'numeric' } : {}) })
const times = (n: number) => (n === 1 ? 'einmal' : n <= 12 ? `${word(n)}mal` : `${n}-mal`)
const units = (n: number) => `${word(n)} Einheit${n === 1 ? '' : 'en'}`
const points = (n: number) => `${d0(n)} ${Math.round(n) === 1 ? 'Punkt' : 'Punkte'}`
const isWalk = (a: Activity) => /Walk|Hike/i.test(a.type)
const isSession = (a: Activity) => !!a.type && (a.durationSec ?? 0) >= MIN_SEC && !isWalk(a)
const DID: [RegExp, string, string][] = [
  [SPORT_RE.ride, 'auf dem Rad gesessen', 'auf dem Rad'],
  [SPORT_RE.run, 'gelaufen', 'Laufen'],
  [SPORT_RE.strength, 'Kraft trainiert', 'Krafttraining'],
]
const kindOf = (a: Activity) => DID.find(([re]) => re.test(a.type))
const minutes = (a: Activity) => Math.round((a.durationSec ?? 0) / 60)
/** „30 Minuten auf dem Rad“ */
const what = (a: Activity) => `${minutes(a)} Minuten ${kindOf(a)?.[2] ?? 'Training'}`
/** alles eine Sportart? */
const oneKind = (l: Activity[]) => { const k = kindOf(l[0]); return k && l.every((a) => kindOf(a) === k) ? k : null }

/** Tag in Worten, vom gewählten Tag aus */
export const when = (iso: string, day: string, now: boolean) => {
  const n = between(iso, day)
  return now && n === 0 ? 'heute' : now && n === 1 ? 'gestern' : n >= 0 && n < 7 ? `am ${weekday(iso)}` : `am ${dm(iso)}`
}
/** Länge einer Pause: „zwölf Tagen“, „gut drei Wochen“ */
export const pauseWord = (n: number) => (n < 14 ? `${word(n)} Tagen` : n > 88 ? `über ${word(Math.floor(n / 30))} Monaten` : `${n % 7 ? 'gut ' : ''}${word(Math.floor(n / 7))} Wochen`)

/** Fitness je Tag bei gleicher täglicher Last, beginnend mit dem heutigen Stand */
export function ahead(ctl: number, daily: number, n = AHEAD): number[] {
  const out = [ctl]
  for (let i = 0; i < n; i++) out.push(out[i] + (daily - out[i]) * K)
  return out
}

/** letzte Pause ab 7 Tagen, die innerhalb der 30 Tage endete */
function comeback(all: Activity[], from: string): { days: number; last: string; back: string } | null {
  const ds = [...new Set(all.filter((a) => !isWalk(a) && (isSession(a) || !a.type)).map((a) => a.date))].sort()
  for (let i = ds.length - 1; i > 0 && ds[i] >= from; i--) {
    const days = between(ds[i - 1], ds[i]) - 1
    if (days >= PAUSE) return { days, last: addDaysIso(ds[i], -1), back: ds[i] }
  }
  return null
}

export function coachReport(o: CoachInput): Coach | null {
  const { report: r, rows, day, now, phase } = o
  const by = new Map(r.metrics.map((m) => [m.id, m] as [MetricKey, typeof m]))
  const row = new Map(rows.map((x) => [x.date, x]))
  const acts = o.acts.filter((a) => a.date <= day).sort((a, b) => a.start.localeCompare(b.start))
  const all = acts.filter(isSession)
  const month = all.filter((a) => a.date >= r.from)
  const last = all.at(-1) ?? null
  const since = last ? between(last.date, day) : null
  const back = comeback(acts, r.from)
  const after = back ? month.filter((a) => a.date >= back.back) : []
  const paused = phase === 'sick' || phase === 'injured' || phase === 'vacation' || phase === 'rest'
  /** wechselt täglich zwischen gleichwertigen Formulierungen */
  const turn = Math.floor(Date.parse(day + 'T12:00:00Z') / 864e5)
  const pick = (...l: string[]) => l[turn % l.length]

  const ctlAt = (n: number) => row.get(addDaysIso(day, -n))?.ctl ?? null
  const ctl = ctlAt(0) ?? ctlAt(1)
  const old = ctlAt(14)
  const d14 = ctl != null && old != null ? ctl - old : 0
  const moved = ctl != null && Math.abs(d14) >= Math.max(1.5, 0.05 * ctl)
  const tsb = row.get(day)?.tsb ?? row.get(addDaysIso(day, -1))?.tsb ?? null
  const rested = tsb == null || ctl == null ? null : tsb >= Math.max(3, 0.2 * ctl) ? 'frisch' : tsb <= -Math.max(6, 0.25 * ctl) ? 'müde' : 'im Gleichgewicht'
  const { bad, good, calm } = signs(by.get('hrv'), by.get('rhr'))
  const warn = bad.length > 0 && !good.length
  const pair = (l: string[]) => (l.length === 2 ? 'HRV und Ruhepuls' : l[0] === 'HRV' ? 'die HRV' : 'der Ruhepuls')
  const verb = (l: string[], one: string, two: string) => `${pair(l)} ${l.length === 2 ? two : one}`

  /* ---------- Überschrift: der Zustand in einem Satz ---------- */
  const returning = back != null && after.length >= 2 && since != null && since < PAUSE
  const head =
    phase === 'sick' ? 'Jetzt zählt nur, dass du gesund wirst.'
    : phase === 'injured' ? 'Gib der Verletzung die Zeit, die sie braucht.'
    : phase === 'vacation' || phase === 'rest' ? 'Du machst gerade bewusst Pause.'
    : !last || since == null || since >= 30 ? 'Es ist gerade ruhig bei dir.'
    : since >= PAUSE ? pick('Zeit, wieder loszulegen.', 'Dein Training wartet auf dich.')
    : tsb != null && tsb < -30 ? 'Ein paar ruhige Tage wären jetzt gut.'
    : warn ? 'Lass es gerade etwas ruhiger angehen.'
    : returning ? pick('Du bist wieder dabei.', 'Du kommst gerade zurück.')
    : moved && d14 > 0 ? pick('Deine Fitnesspunkte steigen gerade.', 'Du trainierst gerade mehr als zuvor.')
    : moved ? pick('Deine Fitnesspunkte gehen gerade zurück.', 'Du trainierst gerade weniger als zuvor.')
    : pick('Du hältst dein Niveau.', 'Du bist stabil unterwegs.')

  const sleep = by.get('sleep')
  const short = !!sleep && lack(sleep) >= LACK_H
  let shortNight = false

  /* ---------- Wo stehst du? ---------- */
  const a: string[] = []
  if (returning && back) {
    const k = oneKind(after)
    const did = k ? `${times(after.length)} ${k[1]}` : `${units(after.length)} geschafft`
    const c0 = ctlAt(between(back.last, day))
    const g0 = ctlAt(between(back.last, day) + Math.min(back.days, 14))
    const span = between(back.back, day)
    // Tempo des Rückgangs in der Pause gegen das Tempo seither
    const was = c0 != null && g0 != null ? (g0 - c0) / Math.min(back.days, 14) : 0
    const is = c0 != null && ctl != null && span >= 5 ? (c0 - ctl) / span : null
    const effect = is == null || was <= 0.05 ? '' : is <= -0.03 ? ', und deine Fitnesspunkte steigen wieder' : is <= 0.03 ? ', und deine Fitnesspunkte halten sich' : is < was * 0.6 ? ', und deine Fitnesspunkte sinken jetzt deutlich langsamer' : ''
    a.push(`Nach ${pauseWord(back.days)} Pause bist du seit dem ${dm(back.back)} zurück. Seitdem hast du ${did}${effect}.`)
  } else if (since != null && since >= PAUSE && last) a.push(`Deine letzte Einheit ist ${since < 14 ? `${word(since)} Tage` : `${since % 7 ? 'gut ' : ''}${word(Math.floor(since / 7))} Wochen`} her${moved && d14 < 0 ? ', und deine Fitnesspunkte sinken seitdem' : ''}.`)
  else if (month.length) {
    const w = (month.length / 30) * 7
    const often = w < 1.5 ? 'etwa einmal pro Woche' : `etwa ${word(Math.round(w))}mal pro Woche`
    a.push(moved && d14 > 0 ? `Du trainierst ${often}, und deine Fitnesspunkte sind in den letzten zwei Wochen gestiegen.` : moved ? `Du trainierst ${often}, das reicht aber gerade nicht ganz, um deinen Stand zu halten.` : `Du trainierst ${often} und hältst damit deinen Stand.`)
  }
  if (ctl != null) {
    const rank = rankOf(ctl)
    const next = RANKS[rank.id + 1]
    const gap = next ? next.min - Math.round(ctl) : null
    const year = o.days.filter((x) => x.ctl != null && x.date <= day && x.date > addDaysIso(day, -365))
    const top = year.reduce<WellnessDay | null>((m, x) => (!m || x.ctl! > m.ctl! ? x : m), null)
    a.push(`Mit ${d0(ctl)} Fitnesspunkt${Math.round(ctl) === 1 ? '' : 'en'} bist du auf der Stufe „${rank.name}“${gap != null && gap > 0 && gap <= 5 ? `, bis „${next.name}“ ${gap === 1 ? 'fehlt nur einer' : `fehlen nur ${word(gap)}`}` : ''}.`)
    if (top && year.length > 180 && top.date < addDaysIso(day, -14) && top.ctl! >= ctl * 1.25) a.push(`Im ${monthName(top.date, day)} waren es schon ${d0(top.ctl!)}, damals hast du also deutlich mehr trainiert.`)
    else if (top && year.length > 180 && ctl >= top.ctl! - 0.5) a.push('Das ist dein bester Stand seit einem Jahr.')
  }
  const b: string[] = []
  const alsoTired = 'Dahinter können wenig Schlaf, Stress oder ein Infekt stecken.'
  if (rested === 'frisch')
    b.push(warn ? `Vom Training her bist du rechnerisch ausgeruht, aber ${verb(bad, 'ist', 'sind')} zuletzt schlechter als sonst. ${alsoTired}` : good.length && !bad.length ? `Vom Training her bist du rechnerisch ausgeruht, und ${verb(good, 'ist', 'sind')} zuletzt besser als sonst.` : calm.length && !bad.length ? `Vom Training her bist du rechnerisch ausgeruht, und ${verb(calm, 'ist', 'sind')} wie gewohnt.` : 'Vom Training her bist du rechnerisch ausgeruht.')
  else if (rested === 'müde')
    b.push(warn ? `Nach dem Training der letzten Tage ist die errechnete Ermüdung hoch, und auch ${verb(bad, 'ist', 'sind')} zuletzt schlechter als sonst.` : `Nach dem Training der letzten Tage ist die errechnete Ermüdung hoch${calm.length + good.length && !bad.length ? `, aber ${verb(good.length ? good : calm, 'passt', 'passen')}${tsb! < -30 ? '' : '. Wenn du aufbaust, ist das üblich'}` : ''}.`)
  else if (warn) b.push(`${cap(verb(bad, 'ist', 'sind'))} zuletzt schlechter als sonst. ${alsoTired}`)
  else if (good.length && !bad.length) b.push(`${cap(verb(good, 'ist', 'sind'))} zuletzt besser als sonst, das ist meist ein gutes Zeichen.`)
  else if (calm.length && !bad.length) b.push(`Dein Training liegt im gewohnten Rahmen, und ${verb(calm, 'ist', 'sind')} wie sonst auch.`)
  // die letzte Nacht gegen die eigenen Nächte derselben Uhr
  const era = row.get(day)?.era
  const night = now ? row.get(day)?.sleepH : null
  const nights = rows.filter((x) => x.date < day && x.date >= r.from && x.era === era && x.sleepH).map((x) => x.sleepH!)
  if (night && nights.length >= 6) {
    const d = night - mean(nights)
    shortNight = d <= -0.75
    b.push(d >= 0.75 ? `Letzte Nacht hast du mit ${hmH(night)} Stunden länger geschlafen als sonst.` : d <= -0.75 ? `Die letzte Nacht war mit ${hmH(night)} Stunden aber kurz, geh den Tag also etwas ruhiger an.` : `Letzte Nacht waren es ${hmH(night)} Stunden Schlaf, etwa so viel wie sonst${short && night < 7 ? ' und auf Dauer zu wenig' : ''}.`)
  }

  /* ---------- Die letzten sieben Tage ---------- */
  const w0 = addDaysIso(day, -6)
  const week = all.filter((x) => x.date >= w0)
  const before = all.filter((x) => x.date >= addDaysIso(day, -13) && x.date < w0)
  const days: WeekDay[] = Array.from({ length: 7 }, (_, i) => {
    const date = addDaysIso(w0, i)
    return { date, train: week.filter((x) => x.date === date).reduce((s, x) => s + minutes(x), 0), steps: row.get(date)?.steps ?? null, sleep: row.get(date)?.sleepH ?? null }
  })
  const c: string[] = []
  if (!week.length) c.push(before.length ? `In dieser Woche war noch nichts los, in der davor ${before.length === 1 ? 'war' : 'waren'} es ${units(before.length)}.` : 'Seit zwei Wochen ist keine Einheit dazugekommen.')
  else {
    const best = week.reduce((m, x) => ((x.load ?? 0) > (m.load ?? 0) ? x : m))
    const first = week.length === 1 ? `Du warst einmal dran, ${when(best.date, day, now)} mit ${what(best)}` : `Du hast ${units(week.length)} geschafft, die stärkste ${when(best.date, day, now)} mit ${what(best)}`
    const diff = week.length - before.length
    c.push(`${first}. ${!before.length ? 'In der Woche davor gab es keine, das ist also ein guter Schritt.' : diff > 0 ? `Das ${diff === 1 ? 'ist eine' : `sind ${word(diff)}`} mehr als in der Woche davor.` : diff < 0 ? `In der Woche davor waren es ${word(before.length)}.` : before.length === 1 ? 'In der Woche davor war es auch eine.' : 'Genauso viele waren es in der Woche davor.'}`)
  }
  const full = days.filter((x) => x.steps != null && !(now && x.date === day))
  if (full.length >= 4) {
    const m = mean(full.map((x) => x.steps!))
    const top = full.reduce((p, x) => (x.steps! > p.steps! ? x : p))
    c.push(m >= STEPS_GOOD ? `${week.length < before.length || !week.length ? 'Dafür' : 'Dazu'} warst du viel zu Fuß unterwegs, am meisten ${when(top.date, day, now)} mit ${d0(Math.round(top.steps! / 100) * 100)} Schritten.` : `Zu Fuß war ${when(top.date, day, now)} dein stärkster Tag mit ${d0(Math.round(top.steps! / 100) * 100)} Schritten.`)
  }

  /* ---------- Der Monat ---------- */
  const e: string[] = []
  // ohne Spaziergänge, wie in der Woche
  const hoursIn = (a: string, b: string) => all.filter((x) => x.date >= a && x.date <= b).reduce((s, x) => s + minutes(x), 0) / 60
  const h = hoursIn(r.from, day)
  const p = hoursIn(addDaysIso(r.from, -30), addDaysIso(r.from, -1))
  if (h || p) {
    const same = p > 0 && Math.abs(h - p) / p < 0.15
    const x = p > 0 ? h / p : 0
    const lost = back && back.days >= PAUSE && back.last >= addDaysIso(r.from, 4)
    if (!h) e.push('In diesen 30 Tagen hast du nicht trainiert.')
    else if (!p) e.push('In den 30 Tagen davor gab es kein Training, jetzt schon. Das ist ein guter Anfang.')
    else if (!same && h > p) e.push(`Unterm Strich hast du ${x >= 2 ? 'viel' : x >= 1.3 ? 'deutlich' : 'etwas'} mehr trainiert als in den 30 Tagen davor${lost ? ', und das trotz der Pause' : ''}.`)
    else if (same) e.push(`Unterm Strich hast du so viel trainiert wie in den 30 Tagen davor${lost ? ', obwohl eine Pause dabei war' : ''}.`)
    else e.push(`Unterm Strich hast du ${x < 0.6 ? 'deutlich' : 'etwas'} weniger trainiert als in den 30 Tagen davor${lost ? `, und das liegt vor allem an der Pause bis zum ${dm(back!.last)}` : ''}.`)
  }
  if (sleep) e.push(short ? `Beim Schlaf ist noch Luft, denn pro Nacht ${missing(lack(sleep))}${sleep.verdict === 'better' ? ', immerhin weniger als davor' : ''}.` : 'Beim Schlaf kommst du im Schnitt auf dein Ziel.')
  const weight = by.get('weight')
  if (weight?.verdict === 'changed' && weight.trend) e.push(`Dein Gewicht ist dabei leicht ${weight.trend === 'up' ? 'gestiegen' : 'gesunken'}.`)
  else if (weight?.verdict === 'same') e.push('Dein Gewicht hält sich.')

  /* ---------- Wohin geht es? ---------- */
  const counted = all.filter((x) => (x.load ?? 0) > 0 && !SPORT_RE.strength.test(x.type))
  const mine = counted.filter((x) => x.date > addDaysIso(day, -60)).map((x) => x.load!)
  let way: Way | null = null
  let need: { n: number; holds: boolean } | null = null
  if (ctl != null && !paused) {
    const daily = acts.filter((x) => x.date > addDaysIso(day, -28) && !SPORT_RE.strength.test(x.type)).reduce((s, x) => s + (x.load ?? 0), 0) / 28
    const usual = ahead(ctl, daily)
    const end = usual[AHEAD]
    const per = mine.length >= 4 ? median(mine) : null
    const freq = counted.filter((x) => x.date > addDaysIso(day, -28)).length / 4
    const plan = (n: number) => ahead(ctl, (n * per!) / 7)
    const falls = Math.round(end) < Math.round(ctl)
    const rises = Math.round(end) > Math.round(ctl)
    /** kleinste Zahl an Einheiten, mit der es mindestens gleich bleibt (fallend) oder weiter steigt */
    let n: number | null = null
    if (per) for (let i = Math.max(1, Math.floor(freq)); i <= 6 && n == null; i++) if (falls ? plan(i)[AHEAD] >= ctl - 0.5 : i > freq && plan(i)[AHEAD] >= end + 1) n = i
    // höchstens zwei Einheiten mehr als bisher und nie über fünf: reicht das nicht, bremst es den Rückgang wenigstens
    const most = Math.min(5, Math.floor(freq + 2))
    if (n != null && n > most) n = null
    const holds = falls && n != null
    if (falls && per && n == null && most > freq && plan(most)[AHEAD] >= end + 1) n = most
    if (falls) need = n != null ? { n, holds } : null
    const then = n != null ? plan(n) : null
    const t: string[] = []
    const next = RANKS.find((x) => x.min > Math.round(ctl))
    if (falls) {
      t.push(`Machst du weiter wie in den letzten vier Wochen, sinken deine Fitnesspunkte bis ${monthEnd(day)} auf etwa ${points(end)}.`)
      if (then && n && !holds) t.push(`Schon ${units(n)} pro Woche, so lang wie deine üblichen, bremsen das auf etwa ${d0(then[AHEAD])}.`)
      else if (then && n) t.push(Math.round(then[AHEAD]) > Math.round(ctl) ? `Mit ${units(n)} pro Woche, so lang wie deine üblichen, drehst du das um und kommst auf etwa ${d0(then[AHEAD])}.` : `Mit ${units(n)} pro Woche, so lang wie deine üblichen, hältst du deinen Stand.`)
    } else {
      t.push(rises ? `Machst du so weiter, steigen deine Fitnesspunkte bis ${monthEnd(day)} auf etwa ${points(end)}${next && Math.round(end) >= next.min ? `, und damit auf die Stufe „${next.name}“` : ''}.` : `Machst du so weiter wie zuletzt, bleiben deine Fitnesspunkte in den nächsten vier Wochen etwa gleich.`)
      if (then && n) t.push(`Mit ${units(n)} pro Woche wären es etwa ${d0(then[AHEAD])}.`)
    }
    const goal = (o.goals ?? []).filter((g) => isEvent(g.kind) && g.kind !== 'fitness' && g.date > day).sort((x, y) => x.date.localeCompare(y.date))[0]
    if (goal) { const left = Math.floor(between(day, goal.date) / 7); t.push(`Bis zu deinem Ziel „${goal.name || GOAL_LABEL[goal.kind]}“ ${left <= 1 ? 'ist es nur noch rund eine Woche' : `sind es noch ${word(left)} Wochen`}.`) }
    way = { text: join(t), past: Array.from({ length: 30 }, (_, i) => { const date = addDaysIso(day, i - 29); return { date, v: row.get(date)?.ctl ?? null } }), usual, then, n }
  }

  /* ---------- Was bringt dich weiter? Höchstens drei, das Wichtigste zuerst ---------- */
  const tips: TipItem[] = []
  if (now && !paused) {
    const rest = warn || rested === 'müde' || !!o.stop
    if (warn) tips.push({ icon: 'rest', title: since != null && since >= 3 ? 'Lass es ruhig angehen' : 'Nimm Tempo raus', why: `Warte, bis sich ${pair(bad)} wieder beruhigt ${bad.length === 2 ? 'haben' : 'hat'}. Ein Spaziergang ist in Ordnung.` })
    else if (o.stop) tips.push({ icon: 'rest', title: 'Für heute reicht es', why: o.stop })
    else if (rested === 'müde') tips.push({ icon: 'rest', title: 'Erst erholen, dann weiter', why: 'Die errechnete Ermüdung ist hoch, ein lockerer Tag ist jetzt die vorsichtigere Wahl.' })
    if (last && since != null && since >= 3 && !rest) {
      const f = o.free ? between(day, o.free) : null
      tips.push({ icon: 'go', title: 'Zeit für die nächste Einheit', why: join([`Deine letzte war ${when(last.date, day, now)}${''}. ${o.free && f != null && !(shortNight && f === 0) ? (f === 0 ? 'Heute hast du frei, das passt gut.' : f === 1 ? 'Morgen hast du frei, das würde gut passen.' : `Am ${weekday(o.free)} hast du frei, das würde gut passen.`) : shortNight ? 'Nach der kurzen Nacht reicht heute eine lockere halbe Stunde, sonst warte bis morgen.' : 'Eine lockere halbe Stunde reicht für den Anfang.'}`]) })
    }
    if (need && !warn && rested !== 'müde') tips.push({ icon: 'rhythm', title: `Peile ${units(need.n)} pro Woche an`, why: need.holds ? 'So viel braucht es bei deiner üblichen Länge, damit deine Fitnesspunkte nicht weiter sinken.' : 'Das bremst den Rückgang spürbar und bleibt machbar. Taste dich langsam heran.' })
    if (short) tips.push({ icon: 'sleep', title: 'Geh etwas früher ins Bett', why: 'Im Schnitt erreichst du dein Schlafziel gerade nicht. Fang an freien Tagen damit an.' })
    const walk = by.get('steps')
    const v = walk ? mean(walk.points.flatMap((x) => (x.v ? [x.v] : []))) : null
    if (tips.length < 3 && v != null && v < 5000) tips.push({ icon: 'walk', title: 'Geh öfter zu Fuß', why: 'Bis etwa 8.000 Schritte am Tag lohnt sich laut Studien jedes bisschen mehr.' })
    else if (tips.length < 3 && v != null && v >= STEPS_GOOD) tips.push({ icon: 'walk', title: 'Behalte deine Wege zu Fuß bei', why: `Im Schnitt sind das rund ${d0((v * 0.7) / 1000)} Kilometer am Tag, und das ist gut für die Gesundheit.` })
    if (tips.length < 2 && month.length) tips.push({ icon: 'keep', title: 'Bleib bei deinem Rhythmus', why: 'Regelmäßig zu trainieren ist wichtiger als einzelne harte Tage.' })
  }

  if (!a.length && !b.length && !week.length && !full.length) return null
  return {
    head,
    now: [join(a), join(b)].filter(Boolean),
    stats: ctl == null ? null : { ctl, rank: rankOf(ctl).name, form: tsb, rested, perWeek: (month.length / 30) * 7 },
    week: { text: join(c), days },
    month: join(e),
    way,
    tips: tips.slice(0, 3),
  }
}

/** „Ende Januar“ in vier Wochen */
export function monthEnd(day: string): string {
  const d = new Date(addDaysIso(day, AHEAD) + 'T12:00:00')
  const n = d.getDate()
  return `${n <= 10 ? 'Anfang' : n <= 20 ? 'Mitte' : 'Ende'} ${d.toLocaleDateString('de-DE', { month: 'long' })}`
}
