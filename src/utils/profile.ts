/**
 * „Das weiß ich über dich“: Sätze aus der ganzen Historie, dazu aus Diensten, Schlafzeiten und deinen Eingaben.
 * Zwei Arten: gezählt (reine Beschreibung, z. B. übliche Trainingszeit) und Unterschied (nur wenn klar größer als die
 * normale Schwankung, siehe je Quelle). Was noch fehlt, steht in `gaps`. Nichts davon ändert Tageslimits.
 */
import type { DailyRow } from '../api/queries'
import type { SleepSession } from '../store/healthStore'
import { addDaysIso, type Activity } from './biometricsEngine'
import { dutyCompare, dutyVerdict } from './dutyCompare'
import { painSpots, PAIN_ON, spotName, topicOf, type Answer, type TopicStat } from './feelAsk'
import { apart, CAUSE_Z, mean, type Cause } from './feelModel'
import { patterns } from './patterns'
import { shiftOn, type Shift } from './shifts'
import { isRide } from './workoutInsights'

export type Group = 'Training' | 'Körper und Schlaf' | 'Dienst' | 'Gefühl'
export interface Fact {
  id: string
  group: Group
  t: string
  /** count = gezählt, diff = klarer Unterschied */
  kind: 'count' | 'diff'
  /** Grundlage in Worten */
  base: string
}
export interface Gap { t: string; need: string }

export interface ProfileInput {
  today: string
  /** alle Einheiten, beliebige Reihenfolge */
  acts: Activity[]
  /** Tageszeilen bis heute, 365 Tage, aufsteigend */
  rows: DailyRow[]
  shifts: Shift[]
  /** weiß der Kalender an diesem Tag, ob Dienst ist? */
  covered: (day: string) => boolean
  sleeps: SleepSession[]
  feel: { days: number; causes: Cause[]; course: string | null; topics: TopicStat[] }
  answers: Answer[]
  now: number
}

const DAY = 86400000
const WD = ['Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag', 'Sonntag']
const wd = (d: string) => (new Date(d + 'T12:00:00Z').getUTCDay() + 6) % 7
const isRun = (t: string) => /Run/.test(t)
const startMin = (a: Activity) => +a.start.slice(11, 13) * 60 + +a.start.slice(14, 16)
const clock = (m: number) => { const x = ((Math.round(m / 5) * 5) % 1440 + 1440) % 1440; return `${Math.floor(x / 60)}:${String(x % 60).padStart(2, '0')}` }
const hm = (h: number) => { const m = Math.round(h * 60); return `${Math.floor(m / 60)}:${String(m % 60).padStart(2, '0')}` }
const d0 = (v: number) => Math.round(v).toLocaleString('de-DE')
const date = (d: string) => `${+d.slice(8, 10)}.${+d.slice(5, 7)}.${d.slice(0, 4)}`
/** Quantil, linear */
const qu = (l: number[], p: number) => { const s = [...l].sort((a, b) => a - b), i = (s.length - 1) * p, k = Math.floor(i); return s[k] + (s[Math.min(k + 1, s.length - 1)] - s[k]) * (i - k) }
const secs = (l: Activity[]) => l.reduce((s, a) => s + (a.durationSec ?? 0), 0)
const nn = (l: (number | null | undefined)[]) => l.filter((x): x is number => x != null && Number.isFinite(x))

const PARTS = [
  { from: 0, to: 4, t: 'nachts, zwischen 0 und 4 Uhr' },
  { from: 4, to: 9, t: 'früh am Morgen, zwischen 4 und 9 Uhr' },
  { from: 9, to: 12, t: 'am Vormittag, zwischen 9 und 12 Uhr' },
  { from: 12, to: 16, t: 'am Nachmittag, zwischen 12 und 16 Uhr' },
  { from: 16, to: 20, t: 'am späten Nachmittag und Abend, zwischen 16 und 20 Uhr' },
  { from: 20, to: 24, t: 'spät am Abend, nach 20 Uhr' },
]

/** immer wieder gefahrene oder gelaufene Strecken: gleiche Länge (±3 %), ähnliche Startzeit (±75 min) */
function repeats(l: Activity[]): { n: number; km: number; min: number }[] {
  let pool = l.filter((a) => (a.distanceM ?? 0) >= 3000 && !a.indoor && a.type !== 'VirtualRide')
  const out: { n: number; km: number; min: number }[] = []
  for (let k = 0; k < 2; k++) {
    let best: Activity[] = []
    for (const a of pool) {
      const g = pool.filter((b) => Math.abs(b.distanceM! - a.distanceM!) <= 0.03 * a.distanceM! && Math.abs(startMin(b) - startMin(a)) <= 75)
      if (g.length > best.length) best = g
    }
    if (best.length < 8) break
    out.push({ n: best.length, km: qu(best.map((a) => a.distanceM! / 1000), 0.5), min: qu(best.map(startMin), 0.5) })
    const used = new Set(best)
    pool = pool.filter((a) => !used.has(a))
  }
  return out
}

function training(i: ProfileInput): Fact[] {
  const out: Fact[] = []
  const add = (id: string, t: string, base: string) => out.push({ id, group: 'Training', t, kind: 'count', base })
  const from = addDaysIso(i.today, -365)
  const yr = i.acts.filter((a) => a.date > from && a.date <= i.today)
  const base = `${yr.length} Einheiten der letzten 12 Monate`
  if (yr.length >= 20) {
    const p = PARTS.map((x) => ({ x, n: yr.filter((a) => startMin(a) >= x.from * 60 && startMin(a) < x.to * 60).length })).sort((a, b) => b.n - a.n)
    if (p[0].n / yr.length >= 0.35) add('time', `Du trainierst am häufigsten ${p[0].x.t}: ${Math.round((p[0].n / yr.length) * 100)} % deiner Einheiten starten dann.`, base)
    const total = secs(yr)
    const kinds = [
      { t: 'Radfahren', s: secs(yr.filter((a) => isRide(a.type))) },
      { t: 'Laufen', s: secs(yr.filter((a) => isRun(a.type))) },
      { t: 'Kraft und Workouts', s: secs(yr.filter((a) => /Weight|Workout|Crossfit/.test(a.type))) },
      { t: 'Gehen und Wandern', s: secs(yr.filter((a) => /Walk|Hike/.test(a.type))) },
    ].filter((x) => total && x.s / total >= 0.05).sort((a, b) => b.s - a.s)
    if (kinds.length) add('mix', kinds.length === 1 ? `Dein Sport ist ${kinds[0].t}: ${Math.round((kinds[0].s / total) * 100)} % deiner Trainingszeit.` : `Deine Trainingszeit verteilt sich so: ${kinds.map((k) => `${k.t} ${Math.round((k.s / total) * 100)} %`).join(', ')}.`, base)
    // Tage zählen, nicht Einheiten: zwei Pendelfahrten sind ein Trainingstag
    const days = [...new Set(yr.map((a) => a.date))]
    const c = WD.map((_, k) => days.filter((d) => wd(d) === k).length)
    const hi = c.indexOf(Math.max(...c)), lo = c.indexOf(Math.min(...c))
    if (days.length >= 60 && c[hi] >= 1.4 * c[lo] && c[hi] - c[lo] >= 8) add('weekday', `Am häufigsten bewegst du dich am ${WD[hi]} (${c[hi]} Tage), am seltensten am ${WD[lo]} (${c[lo]} Tage).`, `${days.length} Trainingstage der letzten 12 Monate`)
    for (const [k, l, verb] of [['ride', yr.filter((a) => isRide(a.type)), 'gefahren'], ['run', yr.filter((a) => isRun(a.type)), 'gelaufen']] as const)
      repeats(l).forEach((r, n) => add(`rep-${k}-${n}`, `Eine Strecke von rund ${d0(r.km)} km bist du ${r.n}-mal ${verb}, meist gegen ${clock(r.min)} Uhr.`, 'Einheiten draußen mit gleicher Länge und Startzeit, letzte 12 Monate'))
    const sorted = days.sort()
    const gaps = sorted.slice(1).filter((d, k) => Date.parse(d) - Date.parse(sorted[k]) > 10 * DAY).length
    if (gaps >= 2) add('pause', `Du machst öfter längere Pausen: In den letzten 12 Monaten waren es ${gaps} mit mindestens 10 Tagen ohne Einheit.`, base)
  }
  const prev = i.acts.filter((a) => a.date > addDaysIso(from, -365) && a.date <= from)
  if (yr.length >= 20 && prev.length >= 20) {
    const a = secs(yr) / 3600, b = secs(prev) / 3600
    if (Math.abs(a - b) / b >= 0.1) add('year', `In den letzten 12 Monaten hast du ${d0(a)} Stunden trainiert, ${a > b ? 'mehr' : 'weniger'} als in den 12 Monaten davor (${d0(b)} Stunden).`, `${yr.length} und ${prev.length} Einheiten`)
  }
  // Jahreszeit: volle Kalenderjahre mit Einheiten in beiden Hälften
  const y0 = +i.today.slice(0, 4)
  const years = [1, 2, 3, 4].map((k) => String(y0 - k)).map((y) => {
    const l = i.acts.filter((a) => a.date.startsWith(y))
    const sum = l.filter((a) => +a.date.slice(5, 7) >= 4 && +a.date.slice(5, 7) <= 9)
    return { y, s: secs(sum) / 3600, w: (secs(l) - secs(sum)) / 3600 }
  }).filter((x) => x.s >= 10 && x.w >= 10)
  if (years.length >= 2) {
    const s = mean(years.map((x) => x.s / 6)), w = mean(years.map((x) => x.w / 6))
    const all = years.every((x) => x.s > x.w) || years.every((x) => x.s < x.w)
    if (all && Math.max(s, w) / Math.min(s, w) >= 1.25) add('season', `Du bist ein ${s > w ? 'Sommersportler' : 'Wintersportler'}: Von April bis September trainierst du im Schnitt ${d0(s)} Stunden im Monat, von Oktober bis März ${d0(w)}.`, `Kalenderjahre ${years.map((x) => x.y).sort().join(', ')}`)
  }
  for (const [k, f, t] of [['ride', (a: Activity) => isRide(a.type), 'Deine längste Radfahrt'], ['run', (a: Activity) => isRun(a.type), 'Dein längster Lauf']] as const) {
    const m = i.acts.filter((a) => f(a) && (a.distanceM ?? 0) > 0 && a.date <= i.today).reduce<Activity | null>((x, a) => (!x || a.distanceM! > x.distanceM! ? a : x), null)
    if (m) add(`long-${k}`, `${t}: ${d0(m.distanceM! / 1000)} km am ${date(m.date)}.`, 'alle gespeicherten Einheiten')
  }
  return out
}

/** ab so vielen Messwerten gilt ein eigener Normalbereich */
export const RANGE_N = 14
function body(i: ProfileInput): Fact[] {
  const out: Fact[] = []
  const add = (id: string, t: string, kind: Fact['kind'], base: string) => out.push({ id, group: 'Körper und Schlaf', t, kind, base })
  const era = i.rows.at(-1)?.era
  const own = i.rows.filter((r) => r.era === era).slice(-90)
  const rng = (f: (r: DailyRow) => number | null, fmt: (v: number) => string) => { const l = nn(own.map(f)); return l.length >= RANGE_N ? { a: fmt(qu(l, 0.1)), b: fmt(qu(l, 0.9)), n: l.length } : null }
  const sl = rng((r) => r.sleepH, hm), hv = rng((r) => r.hrv, d0), rh = rng((r) => r.rhr, d0)
  if (sl) add('n-sleep', `Du schläfst meist zwischen ${sl.a} und ${sl.b} Stunden.`, 'count', `8 von 10 Nächten, ${sl.n} gemessen`)
  if (hv) add('n-hrv', `Deine HRV liegt meist zwischen ${hv.a} und ${hv.b} ms. Das ist dein Normal, nicht das von anderen.`, 'count', `8 von 10 Messungen, ${hv.n} mit deiner jetzigen Uhr`)
  if (rh) add('n-rhr', `Dein Ruhepuls liegt meist zwischen ${rh.a} und ${rh.b}.`, 'count', `8 von 10 Messungen, ${rh.n} mit deiner jetzigen Uhr`)
  const bed = i.sleeps.slice(-60).map((s) => (s.startMin - 1080 + 1440) % 1440)
  if (bed.length >= RANGE_N) add('n-bed', `Du schläfst meist zwischen ${clock(qu(bed, 0.2) + 1080)} und ${clock(qu(bed, 0.8) + 1080)} Uhr ein.`, 'count', `6 von 10 Nächten, ${bed.length} mit Uhrzeit`)
  // Schlaf nach Trainingstagen gegen Ruhetage, nur jetzige Uhr
  const after = (hard: boolean) => own.flatMap((r, k) => (k && (own[k - 1].load >= 20) === hard && r.sleepH != null ? [r.sleepH] : []))
  const a = after(true), b = after(false)
  if (a.length >= 8 && b.length >= 8 && apart(a, b, CAUSE_Z)) add('s-train', `Nach Trainingstagen schläfst du im Schnitt ${Math.round(Math.abs(mean(a) - mean(b)) * 60)} Minuten ${mean(a) > mean(b) ? 'länger' : 'kürzer'} als nach Ruhetagen.`, 'diff', `${a.length} und ${b.length} Nächte`)
  for (const p of patterns(i.rows, i.acts)) add(`p-${p.key}`, p.text, 'diff', `${p.n} Tage`)
  return out
}

function duty(i: ProfileInput): Fact[] {
  const out: Fact[] = []
  const add = (id: string, t: string, base: string) => out.push({ id, group: 'Dienst', t, kind: 'diff', base })
  const known = i.rows.filter((r) => r.date < i.today && i.covered(r.date))
  const on = known.filter((r) => shiftOn(i.shifts, r.date)), off = known.filter((r) => !shiftOn(i.shifts, r.date))
  if (on.length >= 10 && off.length >= 10) {
    const did = new Set(i.acts.map((a) => a.date))
    const sh = (l: DailyRow[]) => l.map((r) => (did.has(r.date) ? 100 : 0))
    if (apart(sh(on), sh(off), CAUSE_Z)) add('d-train', `An Diensttagen trainierst du an ${d0(mean(sh(on)))} % der Tage, an freien Tagen an ${d0(mean(sh(off)))} %.`, `${on.length} Diensttage, ${off.length} freie`)
    const so = nn(on.map((r) => r.steps)), sf = nn(off.map((r) => r.steps))
    if (so.length >= 8 && sf.length >= 8 && apart(so, sf, CAUSE_Z)) add('d-steps', `An Diensttagen gehst du im Schnitt ${d0(mean(so))} Schritte, an freien Tagen ${d0(mean(sf))}.`, `${so.length} Diensttage, ${sf.length} freie`)
  }
  const list = dutyCompare(i.shifts, i.rows, i.covered)
  if (list.some((x) => Object.values(x.diff).some((d) => d?.clear))) {
    const v = dutyVerdict(list, i.shifts)
    if (v) add('d-body', v, 'Nächte nach Diensten gegen Nächte nach freien Tagen')
  }
  return out
}

function feeling(i: ProfileInput): Fact[] {
  const out: Fact[] = []
  const add = (id: string, t: string, kind: Fact['kind'], base: string) => out.push({ id, group: 'Gefühl', t, kind, base })
  const f1 = (v: number) => v.toFixed(1).replace('.', ',')
  for (const c of i.feel.causes) if (c.clear) add(`f-${c.key}`, c.text, 'diff', `${f1(c.a)} gegen ${f1(c.b)} von 5, ${c.na} und ${c.nb} Tage`)
  if (i.feel.course) add('f-course', i.feel.course, 'diff', 'deine Eingaben nach Uhrzeit')
  for (const s of i.feel.topics) for (const l of s.links) if (l.clear) add(`t-${s.id}-${l.t}`, l.text, 'diff', `${l.t}: ${l.a} gegen ${l.b}, ${s.bad} und ${s.days - s.bad} Tage`)
  const p = painSpots(i.answers, i.now)[0]
  if (p && p.days >= 3) add('t-spot', `Am häufigsten schmerzt bei dir: ${spotName(p.at)}${p.on ? `, meist ${PAIN_ON.find((x) => x.id === p.on)!.s}` : ''}.`, 'count', `${p.days} Tage der letzten 90`)
  return out
}

export function profile(i: ProfileInput): Fact[] {
  return [...feeling(i), ...training(i), ...body(i), ...duty(i)]
}

/** So viele Tage mit Eingaben braucht es ungefähr für erste Muster (5 je Seite plus Reserve) */
export const FEEL_DAYS = 14
/** Was die App noch nicht weiß und was dafür fehlt */
export function gaps(i: ProfileInput): Gap[] {
  const out: Gap[] = []
  const days = (n: number) => `${n} ${n === 1 ? 'Tag' : 'Tage'}`
  if (i.feel.days < FEEL_DAYS) out.push({ t: 'Was dein Gefühl hebt oder drückt', need: `noch etwa ${days(FEEL_DAYS - i.feel.days)} mit Eingaben` })
  const era = i.rows.at(-1)?.era
  const own = i.rows.filter((r) => r.era === era).slice(-90)
  for (const [t, f] of [['Dein eigener HRV-Bereich', (r: DailyRow) => r.hrv], ['Dein üblicher Schlaf', (r: DailyRow) => r.sleepH]] as const) {
    const n = nn(own.map(f)).length
    if (n < RANGE_N) out.push({ t, need: `noch ${days(RANGE_N - n)} mit Messwert` })
  }
  if (!i.shifts.length) out.push({ t: 'Wie Dienste auf dich wirken', need: 'Kalender freigeben in Einstellungen, Extras' })
  for (const q of ['pain', 'stress'] as const) {
    const s = i.feel.topics.find((x) => x.id === q)
    if (!s || s.days < 10) out.push({ t: `Zusammenhänge bei ${topicOf(q).t}`, need: `noch etwa ${days(10 - (s?.days ?? 0))} mit Antwort` })
  }
  return out
}
