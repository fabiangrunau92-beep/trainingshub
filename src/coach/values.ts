/**
 * Messwerte nachschlagen und einordnen: „Wie viele Schritte gestern und heute?“, „Und letzte Woche?“, „Ist das viel?“
 *
 * Das Thema einer Antwort hält Wert und Zeitraum fest (`v:steps:2030-03-14:2030-03-15`), darauf beziehen sich Nachfragen.
 * Jede Zahl im Text läuft über `Ev`: Was dort nicht eingetragen ist, darf nicht im Satz stehen (Prüfung in coach/dialog).
 * Fehlt ein Wert, steht das da. Der heutige Tag läuft noch, deshalb heißt es bei Summen „bisher“.
 */
import type { DailyRow } from '../api/queries'
import { addDaysIso, type Activity } from '../utils/biometricsEngine'
import { SPORT_RE } from '../utils/sport'
import type { Ctx, Reply } from './dialog'

/** Zahlen mit Herkunft: nur was hier formatiert wurde, darf in der Antwort stehen */
export class Ev {
  seen = new Set<string>()
  /** Zahl mit `d` Nachkommastellen; glatte Werte ohne „,0“ */
  n(v: number, d = 0): string {
    const t = v.toLocaleString('de-DE', { minimumFractionDigits: 0, maximumFractionDigits: d })
    this.seen.add(t)
    return t
  }
  /** Stunden als 7:24 */
  h(v: number): string {
    const m = Math.round(v * 60), t = `${Math.floor(m / 60)}:${String(m % 60).padStart(2, '0')}`
    this.seen.add(t)
    return t
  }
  date(iso: string): string {
    const t = `${+iso.slice(8)}.${+iso.slice(5, 7)}.`
    this.seen.add(t)
    return t
  }
}
/** Zahlen im Text, die niemand eingetragen hat */
export const untraced = (text: string, seen: Set<string>): string[] => (text.match(/\d[\d.:,]*\d|\d/g) ?? []).filter((x) => !seen.has(x) && ![...seen].some((s) => s.replace(/\.$/, '') === x))

export type Key = 'steps' | 'floors' | 'sleep' | 'hrv' | 'rhr' | 'recovery' | 'strain' | 'weight' | 'ctl' | 'eftp' | 'km' | 'h' | 'n' | 'elev' | 'kcal'
type Sport = 'run' | 'ride' | 'strength' | null
interface Metric {
  re: RegExp
  /** „Schritte“ für „waren es 9.000 Schritte“ */
  unit: string
  /** „deine HRV“ bzw. null, wenn „waren es … Schritte“ natürlicher ist */
  name: string | null
  kind: 'sum' | 'avg' | 'state'
  day?: (r: DailyRow) => number | null | undefined
  act?: (a: Activity) => number | null
  show: (e: Ev, v: number) => string
  /** Anteil, ab dem ein Tag aus dem Rahmen fällt, falls die Streuung kleiner ist */
  min: number
}
const pos = (v: number | null | undefined) => (v != null && v > 0 ? v : null)
const big = (s: string) => s[0].toUpperCase() + s.slice(1)
export const METRICS: Record<Key, Metric> = {
  steps: { re: / (schritte?n?|schrittzahl|schrittanzahl) /, unit: 'Schritte', name: null, kind: 'sum', day: (r) => pos(r.steps), show: (e, v) => e.n(v), min: 0.15 },
  floors: { re: / (etagen?|stockwerke?|treppen) /, unit: 'Etagen', name: null, kind: 'sum', day: (r) => r.floors, show: (e, v) => e.n(v), min: 0.3 },
  sleep: { re: / (schlaf|schlafe|schlafen|geschlafen|schlafdauer|schlafzeit|geschlaf) /, unit: 'Stunden Schlaf', name: null, kind: 'avg', day: (r) => pos(r.sleepH), show: (e, v) => e.h(v), min: 0.07 },
  hrv: { re: / (hrv|herzratenvariabilitaet|herzfrequenzvariabilitaet) /, unit: 'ms', name: 'deine HRV', kind: 'avg', day: (r) => pos(r.hrv), show: (e, v) => e.n(v), min: 0.06 },
  rhr: { re: / (ruhepuls|ruheherzfrequenz) /, unit: 'Schläge', name: 'dein Ruhepuls', kind: 'avg', day: (r) => pos(r.rhr), show: (e, v) => e.n(v), min: 0.03 },
  recovery: { re: / (erholung|erholungswert|recovery) /, unit: '%', name: 'dein Erholungswert', kind: 'avg', day: (r) => r.recovery, show: (e, v) => e.n(v), min: 0.1 },
  strain: { re: / (tageslast|strain) /, unit: 'von 21', name: 'deine Tageslast', kind: 'avg', day: (r) => r.strain, show: (e, v) => (e.seen.add('21'), e.n(v, 1)), min: 0.2 },
  weight: { re: / (gewicht|wiege|wog|gewogen|koerpergewicht|abgenommen|zugenommen|kilos?|kg) /, unit: 'kg', name: 'dein Gewicht', kind: 'state', day: (r) => pos(r.weight), show: (e, v) => e.n(v, 1), min: 0.01 },
  ctl: { re: / (fitnesspunkte|ctl) /, unit: 'Punkte', name: 'deine Fitness', kind: 'state', day: (r) => r.ctl, show: (e, v) => e.n(v), min: 0.04 },
  eftp: { re: / (ftp|eftp|schwellenleistung) /, unit: 'Watt', name: 'deine geschätzte Schwelle', kind: 'state', day: (r) => pos(r.eftp), show: (e, v) => e.n(v), min: 0.03 },
  km: { re: / (kilometern?|km|strecke|distanz|weit) /, unit: 'km', name: null, kind: 'sum', act: (a) => (a.distanceM ? a.distanceM / 1000 : null), show: (e, v) => e.n(v, v < 100 ? 1 : 0), min: 0.15 },
  elev: { re: / (hoehenmetern?|hm) /, unit: 'Höhenmeter', name: null, kind: 'sum', act: (a) => a.elevationM ?? null, show: (e, v) => e.n(v), min: 0.15 },
  kcal: { re: / (kalorien|kcal|energieverbrauch) /, unit: 'kcal', name: null, kind: 'sum', act: (a) => pos(a.kcal), show: (e, v) => e.n(v), min: 0.15 },
  h: { re: / (trainingszeit|trainingsstunden|trainingsdauer) /, unit: 'Stunden Training', name: null, kind: 'sum', act: (a) => (a.durationSec ? a.durationSec / 3600 : null), show: (e, v) => e.h(v), min: 0.15 },
  n: { re: / (einheiten|trainings|workouts) /, unit: 'Einheiten', name: null, kind: 'sum', act: () => 1, show: (e, v) => e.n(v), min: 0.15 },
}
const KEYS = Object.keys(METRICS) as Key[]
const DAYS = ['sonntag', 'montag', 'dienstag', 'mittwoch', 'donnerstag', 'freitag', 'samstag']
const NUM: Record<string, number> = { zwei: 2, drei: 3, vier: 4, fuenf: 5, sechs: 6, sieben: 7, acht: 8, zehn: 10, vierzehn: 14, dreissig: 30, paar: 3 }
const between = (a: string, b: string) => Math.round((Date.parse(b) - Date.parse(a)) / 864e5)
const wd = (d: string) => new Date(d + 'T12:00:00Z').getUTCDay()

/** einzelne Tage oder ein Zeitraum */
export const MONTHS: [RegExp, string][] = [['januar', 'Januar'], ['februar', 'Februar'], ['maerz', 'März'], ['april', 'April'], ['mai', 'Mai'], ['juni', 'Juni'], ['juli', 'Juli'], ['august', 'August'], ['september', 'September'], ['oktober', 'Oktober'], ['november', 'November'], ['dezember', 'Dezember']].map(([a, b]) => [new RegExp(` ${a} `), b])
/** genannter Monat als JJJJ-MM: mit Jahr genau dieser, sonst der letzte, der schon begonnen hat */
export function monthIn(s: string, day: string): string | null {
  const i = MONTHS.findIndex(([re]) => re.test(s))
  if (i < 0) return null
  const y = / (20\d\d) /.exec(s), m = String(i + 1).padStart(2, '0'), now = +day.slice(0, 4)
  return y ? `${y[1]}-${m}` : `${m <= day.slice(5, 7) ? now : now - 1}-${m}`
}
/** „3. Februar“, „am 24 Dezember 2026“: der genannte oder der letzte vergangene Tag */
export function dateIn(s: string, day: string): string | null {
  for (let i = 0; i < 12; i++) {
    const m = new RegExp(` (\\d{1,2}) ${MONTHS[i][1].toLowerCase().replace('ä', 'ae')}(?: (20\\d\\d))? `).exec(s)
    if (!m || +m[1] < 1 || +m[1] > 31) continue
    const md = `${String(i + 1).padStart(2, '0')}-${m[1].padStart(2, '0')}`, d = `${m[2] ?? (md <= day.slice(5) ? day.slice(0, 4) : +day.slice(0, 4) - 1)}-${md}`
    return Number.isNaN(Date.parse(d)) || new Date(d + 'T12:00:00Z').toISOString().slice(0, 10) !== d ? null : d
  }
  return null
}
export type When = { days: string[] } | { from: string; to: string; label: string; back: { from: string; to: string; label: string } | null }
export function whenIn(s: string, day: string, sleep = false): When | null {
  const mon = addDaysIso(day, -((wd(day) + 6) % 7)), ym = day.slice(0, 7), m0 = `${ym}-01`, pm = addDaysIso(m0, -1), y = day.slice(0, 4), since = between(mon, day)
  const two = / (diese|dieser) woche .*(letzte\w*|vorige\w*|vergangene\w*) woche |(letzte\w*|vorige\w*) woche .*(diese|dieser) woche /.test(s)
  if (/ (diese|dieser|aktuelle|der|die) woche /.test(s) && !/ (letzte\w*|vorige\w*|vergangene\w*) woche /.test(s) || two) return { from: mon, to: day, label: 'diese Woche', back: { from: addDaysIso(mon, -7), to: addDaysIso(mon, since - 7), label: 'bis zum gleichen Tag der Vorwoche' } }
  if (/ (letzte\w*|vorige\w*|vergangene\w*) woche /.test(s)) return { from: addDaysIso(mon, -7), to: addDaysIso(mon, -1), label: 'letzte Woche', back: { from: addDaysIso(mon, -14), to: addDaysIso(mon, -8), label: 'in der Woche davor' } }
  if (/ (diese\w*|aktuelle\w*) monat /.test(s)) return { from: m0, to: day, label: 'diesen Monat', back: null }
  if (/ (letzte\w*|vorige\w*|vergangene\w*) monat /.test(s)) return { from: `${pm.slice(0, 7)}-01`, to: pm, label: 'letzten Monat', back: null }
  if (/ (diese\w*|dies) jahr /.test(s)) return { from: `${y}-01-01`, to: day, label: 'dieses Jahr', back: null }
  const one = dateIn(s, day)
  if (one && one <= day) return { days: [one] }
  const mo = monthIn(s, day)
  if (mo && mo <= ym) { const end = addDaysIso(`${addDaysIso(`${mo}-28`, 7).slice(0, 7)}-01`, -1), pv = addDaysIso(`${mo}-01`, -1); return { from: `${mo}-01`, to: mo === ym ? day : end, label: `im ${MONTHS[+mo.slice(5) - 1][1]}${/ 20\d\d /.test(s) ? ` ${mo.slice(0, 4)}` : ''}`, back: mo === ym ? null : { from: `${pv.slice(0, 7)}-01`, to: pv, label: `im ${MONTHS[+pv.slice(5, 7) - 1][1]}` } } }
  const n = / (?:letzten?|vergangenen?) (\d+|zwei|drei|vier|fuenf|sechs|sieben|acht|zehn|vierzehn|dreissig|paar)? ?(tagen?|naechten?|wochen|monaten?) /.exec(s)
  if (n) {
    const k = (n[1] ? NUM[n[1]] ?? +n[1] : n[2][0] === 't' || n[2][0] === 'n' ? 7 : 4) * (n[2][0] === 'w' ? 7 : n[2][0] === 'm' ? 30 : 1)
    if (k > 0 && k <= 180) return { from: addDaysIso(day, 1 - k), to: day, label: `in den letzten ${k} Tagen`, back: { from: addDaysIso(day, 1 - 2 * k), to: addDaysIso(day, -k), label: `in den ${k} Tagen davor` } }
  }
  const out: string[] = [], add = (d: string) => { if (!out.includes(d)) out.push(d) }
  if (/ vorgestern /.test(s)) add(addDaysIso(day, -2))
  // „gestern Nacht“ und „heute Nacht“ meinen dieselbe Nacht, sie steht beim heutigen Morgen
  if (/ (gestern|heute|letzte|diese) nacht /.test(s) && sleep) add(day)
  else if (/ gestern /.test(s)) add(addDaysIso(day, -1))
  DAYS.forEach((name, i) => { if (s.includes(` ${name} `)) add(addDaysIso(day, -((wd(day) - i + 7) % 7))) })
  if (/ (heute|heutige\w*|jetzt|bisher) /.test(s)) add(day)
  return out.length ? { days: out.sort() } : null
}

const sportOf = (s: string): Sport => (/ (gelaufen|laufen|lauf|laufe|joggen|gejoggt|joggt|laeufe) /.test(s) ? 'run' : / (rad|fahrrad|radfahren|geradelt|gefahren|fahren|fahre|rolle|zwift|rennrad) /.test(s) ? 'ride' : / (kraft|krafttraining|gewichte) /.test(s) ? 'strength' : null)
const SPORT = { run: 'Laufen', ride: 'Radfahren', strength: 'Kraft' } as const

export const series = (c: Ctx, k: Key, sport: Sport): Map<string, number> => {
  const m = METRICS[k], out = new Map<string, number>()
  if (m.day) for (const r of c.rows ?? []) { const v = m.day(r); if (v != null && Number.isFinite(v)) out.set(r.date, v) }
  if (m.act) for (const a of c.data?.activities ?? []) { if (a.date > c.p.day || (sport && !SPORT_RE[sport].test(a.type))) continue; const v = m.act(a); if (v != null) out.set(a.date, (out.get(a.date) ?? 0) + v) }
  return out
}
export const mean = (l: number[]) => l.reduce((a, b) => a + b, 0) / l.length
/** eigener Rahmen aus den 30 Tagen vor `day`; Uhrwerte nur aus derselben Messreihe */
export function usual(c: Ctx, k: Key, sport: Sport, day: string): { mean: number; sd: number; n: number } | null {
  const s = series(c, k, sport), era = new Map((c.rows ?? []).map((r) => [r.date, r.era ?? 0])), e = era.get(day) ?? 0
  const l = Array.from({ length: 30 }, (_, i) => addDaysIso(day, -i - 1)).filter((d) => !METRICS[k].day || (era.get(d) ?? 0) === e).map((d) => s.get(d)).filter((v): v is number => v != null)
  if (l.length < 7) return null
  const m = mean(l)
  return { mean: m, sd: Math.sqrt(mean(l.map((x) => (x - m) ** 2))), n: l.length }
}
/** −1 klar darunter, 0 im üblichen Bereich, 1 klar darüber */
export const place = (k: Key, v: number, u: { mean: number; sd: number }) => (Math.abs(v - u.mean) < Math.max(u.sd, Math.abs(u.mean) * METRICS[k].min) ? 0 : v > u.mean ? 1 : -1)

const unit = (k: Key, t: string) => (t === '1' ? METRICS[k].unit.replace('Schritte', 'Schritt').replace('Etagen', 'Etage').replace('Einheiten', 'Einheit').replace('Punkte', 'Punkt') : METRICS[k].unit)
export function dayName(d: string, day: string, e: Ev): string {
  const n = between(d, day)
  return n === 0 ? 'heute' : n === 1 ? 'gestern' : n === 2 ? 'vorgestern' : `am ${big(DAYS[wd(d)])}${n > 6 ? `, den ${e.date(d)}` : ''}`
}
const nightName = (d: string, day: string) => { const n = between(d, day); return n === 0 ? 'letzte Nacht' : n === 1 ? 'in der Nacht auf gestern' : n === 2 ? 'in der Nacht auf vorgestern' : `in der Nacht auf ${big(DAYS[wd(d)])}` }

export const topicOf = (k: Key, sport: Sport, w: When) => `v:${k}${sport ? `.${sport}` : ''}:${'days' in w ? w.days.join(',') : `${w.from}..${w.to}`}`
/** Wert und Zeitraum der letzten Antwort */
export function lastValue(t: string | null): { k: Key; sport: Sport; days: string[]; range: [string, string] | null } | null {
  const m = /^v:(\w+)(?:\.(\w+))?:(.+)$/.exec(t ?? '')
  if (!m || !(m[1] in METRICS)) return null
  const r = /^(.+)\.\.(.+)$/.exec(m[3])
  return { k: m[1] as Key, sport: (m[2] as Sport) ?? null, days: r ? [] : m[3].split(','), range: r ? [r[1], r[2]] : null }
}

/** Antwort für einzelne Tage */
function forDays(c: Ctx, k: Key, sport: Sport, days: string[], judge = false): Reply {
  const e = new Ev(), m = METRICS[k], s = series(c, k, sport), today = c.p.day, name = (d: string) => (k === 'sleep' ? nightName(d, today) : dayName(d, today, e))
  const got = days.filter((d) => s.has(d)), gone = days.filter((d) => !s.has(d)), text: string[] = [], data: string[] = []
  const say = (d: string, i: number) => {
    const t = m.show(e, s.get(d)!), isNow = d === today && k !== 'sleep', open = isNow && m.kind === 'sum', n = name(d)
    if (i > 0) return `${n} ${isNow ? 'sind' : 'waren'} es ${open ? 'bisher ' : ''}${t}`
    if (m.name && m.kind !== 'state') return `${big(n)} ${isNow ? 'liegt' : 'lag'} ${m.name} bei ${t} ${k === 'rhr' ? 'Schlägen' : m.unit}`
    return `${big(n)} ${t === '1' ? (isNow ? 'ist' : 'war') : isNow ? 'sind' : 'waren'} es ${open ? 'bisher ' : ''}${t} ${unit(k, t)}`
  }
  if (got.length) text.push(`${got.map(say).join(got.length > 2 ? ', ' : ' und ')}${sport && k !== 'n' ? ` beim ${SPORT[sport].replace('Kraft', 'Krafttraining')}` : ''}.`)
  if (gone.length) {
    const where = sport ? ` beim ${SPORT[sport].replace('Kraft', 'Krafttraining')}` : ''
    if (m.act) { const any = (c.data?.activities ?? []).some((a) => gone.includes(a.date) && (!sport || SPORT_RE[sport].test(a.type))); text.push(`${big(gone.map(name).join(' und '))} finde ich keine Einheit${where}${any ? ' mit diesem Wert' : ''}.${k === 'kcal' ? ' Kalorien kann ich hier nur für Einheiten nennen, den ganzen Tag zeigt der Reiter Fitness unter Kalorien.' : ''}`) }
    else text.push(`Für ${gone.map((d) => (k === 'sleep' ? name(d).replace('in der Nacht', 'die Nacht').replace('letzte Nacht', 'die letzte Nacht') : name(d).replace(/^am /, ''))).join(' und ')} ${k === 'floors' ? 'sind keine Etagen angekommen' : 'ist noch kein Wert angekommen'}.`)
  }
  // Einordnung: nur abgeschlossene Tage vergleichen, sonst wäre der Vormittag immer „wenig“
  const closed = got.filter((d) => !(d === today && m.kind === 'sum')).at(-1)
  const u = closed && !m.act ? usual(c, k, sport, closed) : null
  if (closed && u && m.kind !== 'state') {
    const p = place(k, s.get(closed)!, u), avg = m.show(e, u.mean), level = m.name != null, one = got.length === 1
    if (p === 0) text.push(`Dein Schnitt liegt bei ${avg}, ${one ? 'das ist also ganz normal für dich' : k === 'sleep' ? `${name(closed)} war es also ganz normal` : `${name(closed)} war also ganz normal`}.`)
    else text.push(`${one ? 'Das ist' : `${big(name(closed))} war das`} ${p > 0 ? (level ? 'höher' : 'mehr') : level ? 'niedriger' : 'weniger'} als bei dir üblich, dein Schnitt liegt bei ${avg}.`)
    data.push(`Schnitt aus ${e.n(u.n)} Tagen davor${(c.rows ?? []).some((r) => (r.era ?? 0) > 0) ? ', nur dieselbe Uhr' : ''}`)
  } else if (judge && !got.length) text.push('Ohne Wert kann ich das nicht einordnen.')
  else if (judge && closed == null) { const x = usual(c, k, sport, today); if (x) { text.push(`Der Tag läuft noch. An einem ganzen Tag sind es bei dir im Schnitt ${m.show(e, x.mean)}.`) } }
  if (k === 'weight' && got.length) { const st = change(c, k, e); if (st) text.push(st) }
  if (k === 'kcal') data.push('nur Kalorien aus aufgezeichneten Einheiten, ohne Grundumsatz')
  if (days.includes(today) && m.kind === 'sum' && !m.act) data.push('Heute zählt, was deine Uhr bis zur letzten Übertragung geschickt hat')
  return { topic: topicOf(k, sport, { days }), text: text.join(' '), data: [m.act ? 'Einheiten aus Intervals' : 'Tageswerte aus Intervals und Health Connect', ...data], next: nextFor(k, days.length === 1 && days[0] === today), seen: e.seen }
}
/** Gewicht, Fitness, Schwelle: Veränderung über vier Wochen */
function change(c: Ctx, k: Key, e: Ev): string | null {
  const s = [...series(c, k, null)].sort((a, b) => a[0].localeCompare(b[0])), now = s.filter(([d]) => d > addDaysIso(c.p.day, -7)).map((x) => x[1]), old = s.filter(([d]) => d <= addDaysIso(c.p.day, -21) && d > addDaysIso(c.p.day, -35)).map((x) => x[1])
  if (!now.length || !old.length) return null
  const d = mean(now) - mean(old), m = METRICS[k]
  return Math.abs(d) < Math.abs(mean(old)) * m.min ? 'Gegenüber der Zeit vor vier Wochen hat sich kaum etwas verändert.' : `Gegenüber der Zeit vor vier Wochen sind das im Schnitt ${m.show(e, Math.abs(d))} ${m.unit} ${d > 0 ? 'mehr' : 'weniger'}.`
}
const nextFor = (k: Key, today: boolean) => [today ? 'Und gestern?' : 'Und heute?', 'Und letzte Woche?', ...(k === 'hrv' ? ['Warum ist meine HRV so?'] : k === 'rhr' ? ['Warum ist mein Ruhepuls so?'] : ['Ist das viel?'])]

function forRange(c: Ctx, k: Key, sport: Sport, w: Extract<When, { from: string }>): Reply {
  const e = new Ev(), m = METRICS[k], s = series(c, k, sport), today = c.p.day
  const pick = (a: string, b: string) => [...s].filter(([d]) => d >= a && d <= b).map((x) => x[1])
  const l = pick(w.from, w.to), topic = topicOf(k, sport, w), days = between(w.from, w.to) + 1
  for (const x of w.label.match(/\d+/g) ?? []) e.seen.add(x)
  for (const x of w.back?.label.match(/\d+/g) ?? []) e.seen.add(x)
  const where = sport && k !== 'n' ? ` beim ${SPORT[sport].replace('Kraft', 'Krafttraining')}` : ''
  if (!l.length) return { topic, text: m.act ? `${big(w.label)} finde ich${where} keine Einheit${k === 'n' || k === 'h' ? '' : ' mit diesem Wert'}.` : `${big(w.label)} ist dafür kein Wert angekommen.`, data: [], next: nextFor(k, false), seen: e.seen }
  const sum = l.reduce((a, b) => a + b, 0), text: string[] = [], open = w.to === today
  const val = m.kind === 'sum' ? sum : m.kind === 'state' ? l.at(-1)! : mean(l), t = m.show(e, val)
  if (m.kind === 'sum') text.push(`${big(w.label)} ${open ? 'sind' : 'waren'} es ${open ? 'bisher ' : ''}${t} ${unit(k, t)}${where}${!m.act && l.length > 1 ? `, im Schnitt ${m.show(e, mean(l))} am Tag` : ''}.`.replace(/(sind|waren) es (bisher )?1 /, (_, a, b) => `${a === 'sind' ? 'ist' : 'war'} es ${b ?? ''}1 `))
  else if (m.kind === 'state') { const a = l[0], d = l.at(-1)! - a; text.push(`${big(w.label)}: zuletzt ${t} ${m.unit}.`, l.length > 1 ? (Math.abs(d) < Math.abs(a) * m.min ? 'In dieser Zeit hat sich kaum etwas verändert.' : `Am Anfang waren es ${m.show(e, a)}.`) : '') }
  else text.push(`${big(w.label)} ${m.name ? `${open ? 'liegt' : 'lag'} ${m.name} im Schnitt bei ${t} ${m.unit.replace('Schläge', 'Schlägen')}` : `${open ? 'sind' : 'waren'} es im Schnitt ${t} ${m.unit} pro Nacht`}.`)
  if (!m.act && l.length < days - (open ? 1 : 0)) text.push(`Gemessen ${l.length === 1 ? 'ist davon ein Tag' : `sind davon ${e.n(l.length)} von ${e.n(days)} Tagen`}.`)
  if (w.back && m.kind !== 'state') {
    const b = pick(w.back.from, w.back.to)
    if (b.length && (m.act || b.length >= Math.min(3, l.length))) {
      const o = m.kind === 'sum' && !m.act ? mean(b) : m.kind === 'sum' ? b.reduce((x, y) => x + y, 0) : mean(b), v = m.kind === 'sum' && !m.act ? mean(l) : val, d = v - o
      const daily = m.kind === 'sum' && !m.act
      text.push(Math.abs(d) < Math.abs(o) * m.min ? `${big(w.back.label)} war es ungefähr genauso${m.name ? '' : ' viel'}.` : `${big(w.back.label)} waren es ${daily ? 'im Schnitt ' : ''}${m.show(e, o)}${daily ? ' am Tag' : ''}, also ${d > 0 ? 'weniger' : 'mehr'}.`)
    } else if (!b.length && m.act) text.push(`${big(w.back.label)} ${k === 'n' ? 'war es keine' : 'steht dafür nichts da'}.`)
  }
  return { topic, text: text.filter(Boolean).join(' '), data: [m.act ? `${e.n(l.length)} Tage mit Einheiten aus Intervals` : `${e.n(l.length)} Tage mit Messwert`, ...(k === 'kcal' ? ['nur Kalorien aus aufgezeichneten Einheiten, ohne Grundumsatz'] : [])], next: [w.label === 'letzte Woche' ? 'Und diese Woche?' : 'Und letzte Woche?', 'Und gestern?', 'Was soll ich heute trainieren?'], seen: e.seen }
}

const WHY = / (warum|wieso|weshalb|woran|wodurch) /
/** hier geht es nicht ums Nachschlagen */
const NOT = / (soll|sollte|sollten|darf|muss|brauche|brauch|will|moechte|werde|plane|plan|bedeutet|heisst|erklaer\w*|verbesser\w*|erhoehen|senken|steiger\w*|besser|gesund|optimal|ideal|normal\w*|zone|noetig|bringt|hilft|ins bett|wann|welche\w*|wochentag|wie oft|laengste\w*|hoechste\w*|niedrigste\w*|meiste\w*|wenigste\w*|beste\w*|rekord|ueber|unter|mindestens|stimmt|falsch|seit|jahr|januar|februar|maerz|april|mai|juni|juli|august|september|oktober|november|dezember|pro|20\d\d) /
const ASKING = / (wie viele?|wie lange|wie hoch|wie weit|wie war|wie waren|was war|was waren|wie ist|wie sind|was ist|zeig|zeige|sag|wo liegt|habe ich|bin ich|hatte ich) /

/** „Wie viele Schritte gestern und heute?“; null, wenn es keine Frage nach Messwerten ist */
export function lookup(c: Ctx): Reply | null {
  const { s } = c
  const prev = lastValue(c.last), words = s.trim().split(' ')
  let keys = KEYS.filter((k) => METRICS[k].re.test(s))
  const acting = / (trainiert|training|sport|bewegt) /.test(s), sport = sportOf(s)
  const when = whenIn(s, c.p.day, keys.includes('sleep') || (!keys.length && prev?.k === 'sleep'))
  // Nachfragen zum letzten Wert
  if (prev && !WHY.test(s)) {
    if (/^ (und |aber )?(ist|war|sind|waren) (das|es) (\w+ )?(viel|wenig|gut|schlecht|ok|okay|normal|genug|zu viel|zu wenig)( \w+)*? $|^ (viel|wenig|normal|gut) $/.test(s)) return judge(c, prev)
    if (!keys.length && when && words.length <= 5 && !NOT.test(s)) return answerFor(c, prev.k, sport ?? prev.sport, when)
    if (keys.length === 1 && !when && words.length <= 4 && !NOT.test(s) && !/ (wie ist|was ist) /.test(s)) return answerFor(c, keys[0], sport, prev.range ? { from: prev.range[0], to: prev.range[1], label: `vom ${prev.range[0].slice(8)}`, back: null } : { days: prev.days })
  }
  // Schritte und Etagen zähle ich nur, der Grund steht in keinem Messwert
  if (WHY.test(s) && keys.length === 1 && ['steps', 'floors'].includes(keys[0]) && !/ (soll|wichtig|zaehl\w*) /.test(s)) { const a = answerFor(c, keys[0], null, when ?? { days: [addDaysIso(c.p.day, -1), c.p.day] }); return { ...a, text: `${a.text} Den Grund kenne ich nicht, ich sehe nur die Zahl.` } }
  if (WHY.test(s) || NOT.test(s)) return null
  // „gelaufen“ gehört bei Schritten dazu, und „weit“ ist nur mit Sport eine Strecke
  if (keys.includes('steps')) keys = ['steps', ...keys.filter((k) => !['steps', 'km', 'n'].includes(k))]
  if (keys.includes('km') && / kalorien |kcal/.test(s)) keys = keys.filter((k) => k !== 'km')
  if (!keys.length && (/ wie (viel|lange) .*(trainiert|sport gemacht|gelaufen|gefahren|bewegt) /.test(s) || (/ viel (trainiert|gelaufen|gefahren) /.test(s) && when))) keys = [sport && !/ wie lange /.test(s) ? 'km' : 'h']
  if (!keys.length) return null
  const compare = / (mehr|weniger|hoeher|niedriger|laenger|kuerzer|vergleich\w*|gegen|als) /.test(s) && when && 'days' in when
  const asks = ASKING.test(s) || !!when || words.length <= 3
  if (!asks) return null
  // Heute ohne Zeitangabe: für HRV, Ruhepuls, Erholung und Schlaf gibt es ausführlichere Antworten
  const soft: Key[] = ['hrv', 'rhr', 'recovery', 'sleep', 'strain', 'ctl', 'eftp']
  const onlyToday = !when || ('days' in when && when.days.length === 1 && when.days[0] === c.p.day)
  if (onlyToday && keys.every((k) => soft.includes(k)) && !(/ (wie viele?|wie lange|wie hoch|was war|zeig|zeige|wert|nacht) /.test(s) && (keys[0] !== 'sleep' || when))) return null
  if (acting && !keys.some((k) => METRICS[k].act) && !keys.includes('steps') && !when) return null
  const w = when ?? ({ days: [c.p.day] } as When)
  if (compare && w && 'days' in w && !w.days.includes(c.p.day)) w.days = [...w.days, c.p.day]
  // Zustände ohne Zeitangabe: letzter vorhandener Wert
  if (!when && METRICS[keys[0]].kind === 'state') return latest(c, keys[0])
  const l = keys.slice(0, 2).map((k) => answerFor(c, k, METRICS[k].act ? sport : null, w))
  const a = l[0]
  if (!l[1]) return a
  return { ...a, text: `${a.text} ${l[1].text}`, data: [...new Set([...a.data, ...l[1].data])], seen: new Set([...a.seen!, ...l[1].seen!]) }
}
function answerFor(c: Ctx, k: Key, sport: Sport, w: When): Reply { return 'days' in w ? forDays(c, k, sport, w.days) : forRange(c, k, sport, w) }
function latest(c: Ctx, k: Key): Reply {
  const e = new Ev(), s = [...series(c, k, null)].filter(([d]) => d <= c.p.day).sort((a, b) => b[0].localeCompare(a[0]))[0], m = METRICS[k]
  if (!s) return { topic: topicOf(k, null, { days: [c.p.day] }), text: `Dafür ist noch kein Wert da. ${k === 'weight' ? 'Trag dein Gewicht ein oder nutze eine Waage, die es an Intervals oder Health Connect schickt.' : ''}`.trim(), data: [], next: ['Was kannst du?'], seen: e.seen }
  const ask = / (abgenommen|zugenommen) /.test(c.s), ch = change(c, k, e)
  const head = `Zuletzt ${k === 'weight' ? 'waren es' : `lag ${m.name} bei`} ${m.show(e, s[1])} ${m.unit}${s[0] === c.p.day ? '' : `, gemessen ${dayName(s[0], c.p.day, e)}`}.`
  return { topic: topicOf(k, null, { days: [s[0]] }), text: ask ? [ch ?? 'Für einen Vergleich über vier Wochen fehlen mir Messungen.', head].join(' ') : [head, ch].filter(Boolean).join(' '), data: ['letzter Messwert, Vergleich der letzten sieben Tage mit der Zeit vor vier Wochen'], next: ['Und letzten Monat?', 'Analysiere meine Fortschritte.'], seen: e.seen }
}
function judge(c: Ctx, p: NonNullable<ReturnType<typeof lastValue>>): Reply {
  if (p.range) { const e = new Ev(), s = series(c, p.k, p.sport), pick = (a: string, b: string) => [...s].filter(([d]) => d >= a && d <= b).map((x) => x[1]), l = pick(...p.range), o = pick(addDaysIso(p.range[0], -28), addDaysIso(p.range[0], -1)), m = METRICS[p.k]
    if (!l.length || o.length < (m.act ? 1 : 7)) return { topic: c.last!, text: 'Dafür fehlen mir Vergleichswerte aus den Wochen davor.', data: [], next: ['Und letzte Woche?'], seen: e.seen }
    const per = (x: number[], n: number) => (m.act ? (x.reduce((a, b) => a + b, 0) / n) * 7 : mean(x)), a = per(l, between(...p.range) + 1), b = per(o, 28), d = Math.abs(a - b) < Math.abs(b) * m.min ? 0 : a > b ? 1 : -1
    return { topic: c.last!, text: `Verglichen mit den vier Wochen davor ist das ${d === 0 ? 'ganz normal für dich' : d > 0 ? 'mehr als sonst' : 'weniger als sonst'}. Da waren es im Schnitt ${m.show(e, b)} ${m.unit}${m.act ? ' pro Woche' : m.kind === 'sum' ? ' am Tag' : ''}.`, data: ['die 28 Tage davor'], next: ['Und gestern?', 'Was soll ich heute trainieren?'], seen: e.seen } }
  const r = forDays(c, p.k, p.sport, p.days.slice(-1), true)
  return METRICS[p.k].act ? { ...r, text: `${r.text} Ob das viel ist, sieht man besser über eine ganze Woche.`, next: ['Und diese Woche?', 'Und letzte Woche?'] } : { ...r, topic: c.last! }
}

/** Alle Werte von heute in einer Antwort */
export function allToday(c: Ctx): Reply {
  const e = new Ev(), get = (k: Key) => series(c, k, null).get(c.p.day), l: string[] = [], day = c.p.day
  const add = (k: Key, t: (v: string) => string) => { const x = get(k); if (x != null) { const u = usual(c, k, null, day), p = u && METRICS[k].kind === 'avg' ? place(k, x, u) : null; l.push(`${t(METRICS[k].show(e, x))}${p == null ? '' : p === 0 ? ' (wie üblich)' : p > 0 ? ' (höher als üblich)' : ' (niedriger als üblich)'}`) } }
  add('recovery', (x) => `Erholungswert ${x} %`); add('hrv', (x) => `HRV ${x} ms`); add('rhr', (x) => `Ruhepuls ${x}`)
  const sl = get('sleep'); if (sl != null) { const u = usual(c, 'sleep', null, day), p = u && place('sleep', sl, u); l.push(`Schlaf ${METRICS.sleep.show(e, sl)} Stunden${p == null ? '' : p === 0 ? ' (wie üblich)' : p > 0 ? ' (mehr als üblich)' : ' (weniger als üblich)'}`) }
  add('steps', (x) => `bisher ${x} Schritte`)
  const miss = (['hrv', 'rhr', 'sleep'] as Key[]).filter((k) => get(k) == null).map((k) => ({ hrv: 'HRV', rhr: 'Ruhepuls', sleep: 'Schlaf' })[k as 'hrv'])
  return { topic: 'recovery', text: `${l.length ? `Heute: ${l.join(', ')}.` : 'Von heute ist noch kein Wert angekommen.'}${l.length && miss.length ? ` Es ${miss.length === 1 ? 'fehlt' : 'fehlen'} noch ${miss.join(' und ')}.` : ''}`, data: ['Tageswerte aus Intervals und Health Connect, üblich = deine 30 Tage davor'], next: ['Was soll ich heute trainieren?', 'Und gestern?', 'Wie war meine Woche?'], seen: e.seen }
}

/** Die letzten sieben Tage gegen die sieben davor, nur was sich wirklich unterscheidet */
export function weekCompare(c: Ctx): Reply {
  const e = new Ev(), day = c.p.day, out: string[] = [], same: string[] = []
  const avg = (k: Key, a: number, b: number) => { const s = series(c, k, null), l = Array.from({ length: a - b }, (_, i) => s.get(addDaysIso(day, -b - i))).filter((v): v is number => v != null); return l.length >= 4 ? mean(l) : null }
  const sum = (a: number, b: number) => { const s = series(c, 'h', null); return Array.from({ length: a - b }, (_, i) => s.get(addDaysIso(day, -b - i)) ?? 0).reduce((x, y) => x + y, 0) }
  const LIST: [Key, string, string, string][] = [['recovery', 'der Erholungswert', 'höher', 'niedriger'], ['hrv', 'die HRV', 'höher', 'niedriger'], ['rhr', 'der Ruhepuls', 'höher', 'niedriger'], ['sleep', 'der Schlaf', 'länger', 'kürzer']]
  for (const [k, n, up, low] of LIST) {
    const a = avg(k, 7, 0), b = avg(k, 14, 7)
    if (a == null || b == null) continue
    if (Math.abs(a - b) < Math.abs(b) * METRICS[k].min) same.push(n)
    else out.push(`${n} ist ${a > b ? up : low} (${METRICS[k].show(e, a)} statt ${METRICS[k].show(e, b)}${k === 'recovery' ? ' %' : k === 'hrv' ? ' ms' : k === 'sleep' ? ' Stunden' : ''})`)
  }
  const h = sum(7, 0), g = sum(14, 7), train = h + g === 0 ? '' : `Trainiert hast du ${METRICS.h.show(e, h)} Stunden, davor waren es ${METRICS.h.show(e, g)}.`
  if (!out.length && !same.length) return { topic: 'weekcmp', text: `Für einen Vergleich fehlen mir zu viele Tageswerte. ${train}`.trim(), data: [], next: ['Wie ist meine Erholung?'], seen: e.seen }
  const list = (l: string[]) => (l.length < 2 ? l.join('') : `${l.slice(0, -1).join(', ')} und ${l.at(-1)}`)
  return { topic: 'weekcmp', text: [`${out.length ? `In den letzten sieben Tagen hat sich etwas bewegt: ${big(list(out))}.` : 'Deine Messwerte sind in den letzten sieben Tagen ungefähr so wie in der Woche davor.'}`, out.length && same.length ? `${big(list(same))} ${same.length === 1 ? 'ist' : 'sind'} ungefähr gleich geblieben.` : '', train, / geht es mir /.test(c.s) ? 'Wie du dich fühlst, sagen diese Zahlen nicht.' : ''].filter(Boolean).join(' '), data: ['Schnitt der letzten sieben Tage gegen die sieben davor, mindestens vier Werte je Woche'], next: ['Warum ist meine Erholung so?', 'Plane meine Woche.', 'Was sollte ich verbessern?'], seen: e.seen }
}
