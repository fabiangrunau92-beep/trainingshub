/**
 * Eine einzelne Einheit verstehen: War sie wirklich schlecht, was fiel an dem Tag zusammen, und was heißt das für morgen?
 *
 * Verglichen wird nur mit ähnlichen Einheiten der 180 Tage davor: gleiche Gruppe (Rad draußen, Rolle, Laufen), Dauer ±35 %,
 * ähnlich hart, beim Laufen ähnlich viel Anstieg, mindestens drei. Diese Grenzen sind eigene technische Regeln.
 * Auffälligkeiten an dem Tag sind Begleitumstände, keine Ursachen; das sagt jede Antwort dazu.
 * Das Thema `s:<id>` hält die Einheit fest, `m:<wert>` den erklärten Messwert, darauf bauen die Nachfragen auf.
 */
import { addDaysIso, activityLoad, type Activity } from '../utils/biometricsEngine'
import { effOf } from '../utils/effect'
import { nightEndingOn } from '../utils/shifts'
import { SPORT_RE } from '../utils/sport'
import type { Ctx, Reply } from './dialog'
import { aboutDay, dayIn } from './dialog'
import { effGroup, isHard, isSession } from './performance'
import { isHardKind } from './sessions'
import { Ev, METRICS, place, usual, lastValue, whenIn, type Key } from './values'
import { rel } from './voice'

const big = (s: string) => s[0].toUpperCase() + s.slice(1)
const list = (l: string[]) => (l.length < 2 ? l.join('') : `${l.slice(0, -1).join(', ')} und ${l.at(-1)}`)
const median = (l: number[]) => { const s = [...l].sort((a, b) => a - b), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2 }
const climb = (a: Activity) => (a.elevationM && a.distanceM ? a.elevationM / (a.distanceM / 1000) : 0)
const done = (c: Ctx) => (c.data?.activities ?? []).filter((a) => a.date <= c.p.day && isSession(a)).sort((a, b) => a.start.localeCompare(b.start))
const sportWord = (a: Activity) => (SPORT_RE.run.test(a.type) ? 'gelaufen' : SPORT_RE.ride.test(a.type) ? 'Rad gefahren' : '')

export function similar(a: Activity, acts: Activity[]): Activity[] {
  const g = effGroup(a), from = addDaysIso(a.date, -180), d = a.durationSec ?? 0, hard = isHard(a)
  if (!g) return []
  return acts.filter((x) => x.id !== a.id && x.date < a.date && x.date >= from && effGroup(x) === g && Math.abs((x.durationSec ?? 0) - d) <= d * 0.35 && isHard(x) === hard && !x.hrIssue && x.avgHr && (g !== 'run' || Math.abs(climb(x) - climb(a)) <= 8))
}

type Read = { verdict: 'worse' | 'better' | 'same' | 'open'; text: string; n: number }
/** Puls, Tempo oder Leistung gegen ähnliche Einheiten */
function compare(a: Activity, acts: Activity[], e: Ev): Read {
  const g = effGroup(a)
  if (!g) return { verdict: 'open', text: 'Krafttraining kann ich nicht bewerten, dafür gibt es keine passenden Messwerte.', n: 0 }
  if (a.hrIssue || !a.avgHr) return { verdict: 'open', text: 'Der Puls fehlt oder ist fehlerhaft, deshalb kann ich sie nicht mit anderen vergleichen.', n: 0 }
  const l = similar(a, acts), run = g === 'run'
  if (l.length < 3) return { verdict: 'open', text: 'Ähnliche Einheiten zum Vergleichen habe ich noch zu wenige.', n: l.length }
  const val = (x: Activity) => (run ? x.avgSpeed : x.np ?? x.avgWatts) ?? null
  const hr = median(l.map((x) => x.avgHr!)), dh = Math.round(a.avgHr - hr)
  const ov = l.map(val).filter((v): v is number => v != null && v > 0), v0 = ov.length >= 3 ? median(ov) : null, v = val(a)
  const oe = l.map(effOf).filter((x): x is number => x != null), eff = effOf(a), e0 = oe.length >= 3 ? median(oe) : null
  // übliche Streuung ähnlicher Einheiten, mindestens 3 %
  const noise = e0 ? Math.max(0.03, median(oe.map((x) => Math.abs(x / e0 - 1))) * 1.5) : 0.03
  const d = eff != null && e0 ? eff / e0 - 1 : null
  const pace = (ms: number) => { const s = Math.round(1000 / ms), t = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; e.seen.add(t); return t }
  const what = v != null && v > 0 && v0 ? (Math.abs(v / v0 - 1) < 0.03 ? `${run ? 'das Tempo' : 'die Leistung'} ungefähr wie sonst` : run ? `das Tempo mit ${pace(v)} min/km ${v > v0 ? 'schneller' : 'langsamer'} als sonst (${pace(v0)})` : `die Leistung mit ${e.n(Math.round(v))} Watt ${v > v0 ? 'höher' : 'niedriger'} als sonst (${e.n(Math.round(v0))})`) : null
  const puls = Math.abs(dh) < 3 ? 'der Puls wie sonst' : `der Puls mit ${e.n(Math.round(a.avgHr))} ${dh > 0 ? 'höher' : 'niedriger'} als sonst (${e.n(Math.round(hr))})`
  const verdict = d == null ? 'open' : d < -noise ? 'worse' : d > noise ? 'better' : 'same'
  const sum = verdict === 'worse' ? `Für ${run ? 'dasselbe Tempo' : 'dieselbe Leistung'} war also mehr Puls nötig als sonst.` : verdict === 'better' ? `Für ${run ? 'dasselbe Tempo' : 'dieselbe Leistung'} war also weniger Puls nötig als sonst.` : verdict === 'same' ? 'Das Verhältnis von beidem lag im üblichen Rahmen.' : ''
  return { verdict, n: l.length, text: `Gegen ${e.n(l.length)} ähnliche Einheiten verglichen war ${puls}${what ? ` und ${what}` : ''}. ${what ? sum : ''}`.trim() }
}

export interface Factor { k: string; state: 'hit' | 'ok' | 'missing'; name: string; t: string }
/** Was an einem Tag aus dem Rahmen fiel: Begleitumstände, keine Ursachen */
export function influences(c: Ctx, date: string, e: Ev, a?: Activity, skip: Key[] = []): Factor[] {
  const out: Factor[] = [], row = (c.rows ?? []).find((r) => r.date === date), today = date === c.p.day
  const val = (k: Key) => { const v = row && METRICS[k].day?.(row); return v == null ? null : v }
  const one = (k: Key, name: string, bad: -1 | 1, t: (v: string, u: string) => string) => {
    if (skip.includes(k)) return
    const v = val(k), u = usual(c, k, null, date)
    if (v == null) out.push({ k, state: 'missing', name, t: '' })
    else if (u) out.push({ k, state: place(k, v, u) === bad ? 'hit' : 'ok', name, t: t(METRICS[k].show(e, v), METRICS[k].show(e, u.mean)) })
  }
  one('sleep', 'Schlaf', -1, (v, u) => `In der Nacht davor waren es nur ${v} Stunden Schlaf, üblich sind bei dir ${u}.`)
  one('hrv', 'HRV', -1, (v, u) => `Die HRV war mit ${v} ms niedriger als dein Schnitt von ${u}.`)
  one('rhr', 'Ruhepuls', 1, (v, u) => `Der Ruhepuls war mit ${v} höher als dein Schnitt von ${u}.`)
  const acts = done(c), before = acts.filter((x) => x.date < date && x.date >= addDaysIso(date, -2) && isHard(x)).at(-1)
  const load = (from: number, to: number) => { const a0 = addDaysIso(date, -from), b0 = addDaysIso(date, -to); return acts.filter((x) => x.date >= a0 && x.date <= b0).reduce((s, x) => s + (activityLoad(x) ?? 0), 0) }
  const l3 = load(3, 1), l28 = (load(31, 4) / 28) * 3
  if (before) out.push({ k: 'load', state: 'hit', name: 'Belastung davor', t: `${before.date === addDaysIso(date, -1) ? 'Am Tag davor' : 'Zwei Tage davor'} hattest du eine harte Einheit.` })
  else if (l28 > 20 && l3 > l28 * 1.6) out.push({ k: 'load', state: 'hit', name: 'Belastung davor', t: 'In den drei Tagen davor war deine Trainingslast deutlich höher als üblich.' })
  else if (l28 > 0) out.push({ k: 'load', state: 'ok', name: 'Belastung davor', t: '' })
  if (c.shifts ? nightEndingOn(c.shifts, date) : today && c.p.shift.after) out.push({ k: 'night', state: 'hit', name: 'Nachtdienst', t: 'Du kamst aus dem Nachtdienst.' })
  if (a?.avgTemp != null && !a.indoor) out.push({ k: 'heat', state: a.avgTemp >= 25 ? 'hit' : 'ok', name: 'Temperatur', t: `Es war warm, deine Uhr hat im Schnitt ${e.n(Math.round(a.avgTemp))} °C gemessen.` })
  if (a) { const prev = acts.filter((x) => x.date < date).at(-1), gap = prev ? Math.round((Date.parse(date) - Date.parse(prev.date)) / 864e5) : 0; if (gap >= 8) out.push({ k: 'gap', state: 'hit', name: 'Pause davor', t: `Davor hattest du ${e.n(gap)} Tage kein Training.` }) }
  return out
}
const COIN = ['Das fiel zeitlich zusammen, ein Beweis für die Ursache ist es nicht.', 'Ob es wirklich daran lag, lässt sich aus den Daten nicht sicher sagen.']
function factorText(fs: Factor[], about: string): string {
  const hit = fs.filter((f) => f.state === 'hit').slice(0, 3), ok = fs.filter((f) => f.state === 'ok').map((f) => f.name), miss = fs.filter((f) => f.state === 'missing').map((f) => f.name)
  const gone = miss.length ? `Für ${list(miss)} fehlt mir an dem Tag ein Wert.` : ''
  if (!hit.length) return [ok.length ? `In deinen Werten finde ich dafür keine Erklärung. Unauffällig ${ok.length === 1 ? 'war' : 'waren'} ${list(ok)}.` : 'Dafür fehlen mir Werte aus diesen Tagen.', ok.length ? gone : '', 'Stress, Essen, Strecke und Wind messe ich nicht, auch das kann eine Rolle spielen.'].filter(Boolean).join(' ')
  return [`${hit.length === 1 ? 'Eine Sache fällt auf, die' : `${hit.length === 2 ? 'Zwei' : 'Drei'} Dinge fallen auf, die`} ${about} passen ${hit.length === 1 ? 'kann' : 'können'}.`, ...hit.map((f) => f.t), COIN[hit.length > 1 ? 0 : 1], ok.length ? `Unauffällig ${ok.length === 1 ? 'war' : 'waren'} ${list(ok)}.` : '', gone].filter(Boolean).join(' ')
}

const BAD = / (schlecht\w*|schwer|langsam\w*|muehsam|mies\w*|anstrengend|zaeh|schlimm|katastrophe|nicht gut|schlapp) /, GOOD = / (gut|super|leicht|schnell|stark|klasse|toll) /
const SESSION = / (training|einheit|lauf|fahrt|ausfahrt|workout|tour|gelaufen|gefahren|trainiert) /
const WHY = / (warum|wieso|weshalb|woran|wodurch|grund|gruende|ursache|liegt das|lag das|liegen) /

/** genannter Tag in der Vergangenheit, „am Samstag“ meint hier den letzten */
const pastDay = (c: Ctx) => { const w = whenIn(c.s, c.p.day); return w && 'days' in w ? w.days.at(-1)! : null }
/** die gemeinte Einheit: genannter Tag und Sport, sonst die letzte */
function pick(c: Ctx): { a: Activity | null; asked: string | null } {
  const l = done(c), d = pastDay(c), run = / (lauf|gelaufen|joggen) /.test(c.s), ride = / (fahrt|ausfahrt|gefahren|rad|tour) /.test(c.s)
  const ok = l.filter((a) => (!run || SPORT_RE.run.test(a.type)) && (!ride || SPORT_RE.ride.test(a.type)))
  const on = d && d <= c.p.day ? ok.filter((a) => a.date === d) : []
  return { a: on.at(-1) ?? ok.at(-1) ?? null, asked: d && d <= c.p.day && !on.length ? d : null }
}

function judge(c: Ctx, one?: Activity): Reply {
  const { a, asked } = one ? { a: one, asked: null } : pick(c), e = new Ev(), next = ['Und woran könnte das liegen?', 'Was soll ich morgen machen?', 'Wie ist meine Erholung?']
  if (!a) return { topic: 'session', text: 'Ich finde keine Einheit, die ich mir ansehen könnte.', data: [], next: ['Was soll ich heute trainieren?'] }
  const r = compare(a, done(c), e), day = big(rel(a.date, c.p.day)), min = e.n(Math.round((a.durationSec ?? 0) / 60)), w = sportWord(a), far = Math.round((Date.parse(c.p.day) - Date.parse(a.date)) / 864e5) > 6
  const date = far ? `Am ${e.date(a.date)}` : day
  const head = `${asked ? `${asked === c.p.day ? 'Von heute ist noch keine Einheit angekommen' : `An dem Tag finde ich ${/ (lauf|gelaufen|joggen|gejoggt) /.test(c.s) ? 'keinen Lauf' : / (rad|gefahren|geradelt|radfahrt|tour) /.test(c.s) ? 'keine Radfahrt' : 'keine Einheit'}`}. Ich nehme deine letzte. ` : ''}${date} ${w ? `bist du ${min} Minuten ${w}` : `hast du ${min} Minuten Krafttraining gemacht`}${isHard(a) ? ', nach den Zonenzeiten hart' : ''}.`
  const bad = BAD.test(c.s), good = !bad && GOOD.test(c.s) && !/ wie gut /.test(c.s)
  const fit = bad ? (r.verdict === 'worse' ? 'Das passt zu deinem Eindruck.' : r.verdict === 'open' ? 'Dein Eindruck zählt trotzdem.' : 'In den Zahlen sieht die Einheit also nicht schlecht aus. Dein Eindruck zählt trotzdem, nicht alles lässt sich messen.') : good ? (r.verdict === 'worse' ? 'Dein Gefühl und die Zahlen gehen hier auseinander.' : '') : r.verdict === 'worse' ? 'Eine einzelne Einheit sagt noch wenig.' : ''
  return { topic: `s:${a.id}`, text: [head, r.text, fit].filter(Boolean).join(' '), data: [r.n >= 3 ? 'Verglichen mit Einheiten gleicher Art, ähnlicher Dauer und Härte aus den 180 Tagen davor' : 'Einheiten aus Intervals'], next, seen: e.seen }
}

function reasons(c: Ctx, a: Activity): Reply {
  const e = new Ev(), fs = influences(c, a.date, e, a)
  return { topic: `s:${a.id}`, text: factorText(fs, 'dazu'), data: ['Schlaf, HRV, Ruhepuls, Last, Dienst und Temperatur an diesem Tag gegen deine 30 Tage davor'], next: ['Was soll ich morgen machen?', 'Wie ist meine Erholung?'], seen: e.seen }
}
/** der Plan bleibt die einzige Empfehlung, hier kommt nur dazu, was zuletzt auffiel */
function tomorrow(c: Ctx, a: Activity): Reply {
  const d = dayIn(c.s, c.p.day) ?? addDaysIso(c.p.day, 1), r = aboutDay(c, d), p = c.w.days.find((x) => x.date === d), e = new Ev()
  const hits = influences(c, a.date, e, a).filter((f) => f.state === 'hit')
  if (!p || !isHardKind(p.kind) || p.done || a.date < addDaysIso(c.p.day, -1) || hits.length < 2) return r
  return { ...r, text: `${r.text} Weil zuletzt mehreres zusammenkam (${list(hits.slice(0, 3).map((f) => f.name))}), kannst du daraus auch etwas Lockeres machen.`, actions: [{ t: 'Lieber locker', do: 'edit', day: d, a: 'easy' }, ...(r.actions ?? []).slice(0, 1)] }
}

const LOOK: Partial<Record<Key, { re: RegExp; down: string; up: string; sign: -1 | 1 }>> = {
  hrv: { re: / (hrv|herzratenvariabilitaet) /, down: 'niedriger', up: 'höher', sign: -1 }, rhr: { re: / (ruhepuls|ruheherzfrequenz) /, down: 'niedriger', up: 'höher', sign: 1 },
}
/** „Warum ist meine HRV gesunken?“: erst prüfen, ob es stimmt, dann Verlauf und Begleitumstände */
function metricWhy(c: Ctx, k: Key, day = c.p.day): Reply | null {
  const e = new Ev(), L = LOOK[k]!, m = METRICS[k], row = (c.rows ?? []).find((r) => r.date === day), v = row && m.day!(row), u = usual(c, k, null, day), now = day === c.p.day, n = k === 'hrv' ? 'Deine HRV' : 'Dein Ruhepuls', un = k === 'hrv' ? ' ms' : ''
  const next = ['Was soll ich heute trainieren?', k === 'hrv' ? 'Was bedeutet HRV?' : 'Wie ist meine HRV?', 'Wie schlafe ich zurzeit?']
  if (v == null || !u) return null
  const p = place(k, v, u), week = Array.from({ length: 7 }, (_, i) => c.rows!.find((r) => r.date === addDaysIso(day, -i))).map((r) => (r && (r.era ?? 0) === (row!.era ?? 0) ? m.day!(r) : null)).filter((x): x is number => x != null)
  const w = week.length >= 4 ? week.reduce((a, b) => a + b, 0) / week.length : null, wp = w == null ? 0 : Math.abs(w - u.mean) < Math.abs(u.mean) * m.min ? 0 : w > u.mean ? 1 : -1
  const head = `${n} ${now ? 'liegt' : 'lag'} ${rel(day, c.p.day)} bei ${m.show(e, v)}${un}, dein Schnitt der 30 Tage davor bei ${m.show(e, u.mean)}.`
  e.seen.add('30')
  const want = / (gesunken|niedrig\w*|runter|gefallen|schlecht\w*|weniger|tief) /.test(c.s) ? (k === 'hrv' ? -1 : / (schlecht\w*) /.test(c.s) ? 1 : -1) : / (gestiegen|hoch|hoeher|erhoeht|hoehere\w*) /.test(c.s) ? 1 : null
  const trend = w == null || !now ? '' : wp === 0 ? 'Über die letzten sieben Tage ist sie im üblichen Bereich.' : `Über die letzten sieben Tage ist sie im Mittel ${wp > 0 ? 'höher' : 'niedriger'} als üblich (${m.show(e, w)}).`
  const he = (t: string) => (k === 'rhr' ? t.replace(' ist sie ', ' ist er ') : t)
  const data = ['heute, die letzten sieben Tage und die 30 Tage davor, nur dieselbe Uhr', 'Schlaf, Last, Dienst und weitere Werte an diesem Tag']
  const topic = `m:${k}`
  // die Frage setzt etwas voraus, das die Werte nicht zeigen
  if (p === 0 && wp === 0) return { topic, text: `${head} ${want ? `${k === 'hrv' ? 'Sie' : 'Er'} ist also nicht ${want < 0 ? 'gesunken' : 'gestiegen'}. ` : ''}Das ist normale Schwankung, da muss es keinen besonderen Grund geben.`, data, next, seen: e.seen }
  if (want && p !== want && wp !== want) return { topic, text: `${head} ${k === 'hrv' ? 'Sie' : 'Er'} ist also nicht ${want < 0 ? 'niedriger' : 'höher'} als sonst, ${p === 0 && wp === 0 ? 'sondern wie üblich' : 'eher im Gegenteil'}. ${he(trend)}`.trim(), data, next, seen: e.seen }
  const bad = p === L.sign || (p === 0 && wp === L.sign)
  if (!bad) return { topic, text: `${head} ${he(trend)} Das ist meist kein schlechtes Zeichen, einen einzelnen Grund kann ich daraus nicht ablesen.`.replace('  ', ' '), data, next, seen: e.seen }
  const fs = influences(c, day, e, undefined, [k]), other = fs.find((f) => f.k === (k === 'hrv' ? 'rhr' : 'hrv') && f.state === 'hit')
  return { topic, text: [head, he(trend), factorText(fs, 'dazu'), other ? 'Mehrere Werte zeigen in dieselbe Richtung, das wiegt mehr als einer allein.' : '', !fs.some((f) => f.state === 'hit') ? 'Ein einzelner Tag sagt wenig, warte den nächsten Morgen ab.' : ''].filter(Boolean).join(' '), data, next, seen: e.seen }
}

/** Einheiten und Messwerte erklären, mit Zusammenhang über mehrere Fragen; null, wenn es um etwas anderes geht */
export function explainDay(c: Ctx): Reply | null {
  const { s } = c, n = s.trim().split(' ').length, prev = c.last?.startsWith('s:') ? done(c).find((a) => a.id === c.last!.slice(2)) : undefined
  const why = WHY.test(s), met = (Object.keys(LOOK) as Key[]).find((k) => LOOK[k]!.re.test(s))
  if (why && met && !/ (wichtig|messen|misst|gemessen|sinnvoll|zeigst) /.test(s) && !SESSION.test(s)) return metricWhy(c, met)
  if (why && !met && n <= 6 && !SESSION.test(s)) { const l = lastValue(c.last), k = l?.k ?? (c.last?.startsWith('m:') ? c.last.slice(2) as Key : null); if (k && LOOK[k]) return metricWhy(c, k, l?.days[0]) }
  if (prev) {
    if (/^ (und )?(war|ist|wie war) (das|es|der|die|sie) (\w+ )?(gut|schlecht|normal|ok|okay|hart|viel|besser|so)?( als sonst)? ?$/.test(s)) return judge(c, prev)
    if (why && n <= 9 && !/ (pause|hrv|ruhepuls|plan|intervalle|hart) /.test(s)) return reasons(c, prev)
    if (/ (was (soll|sollte|mache|kann) ich|was jetzt|was nun|und jetzt|wie weiter|wie geht es weiter|und morgen|was heisst das fuer morgen) /.test(s)) return tomorrow(c, prev)
  }
  if (!SESSION.test(s) || / (soll|sollte|kann|darf|will|moechte|plan\w*|naechste\w*|oft|viele?|weit|lange|woche\w*|monat\w*|bringt|zu (hart|viel|schwer|lang)|mach\w*|nicht (schneller|besser)|immer|zurzeit|in letzter zeit|ich glaube|sinnvoll) /.test(s)) return null
  const past = !!pastDay(c) || / (letzte\w*|war|lief|gelaufen|gefahren|trainiert) /.test(s)
  if (!past || / (morgen|uebermorgen) /.test(s)) return null
  if (BAD.test(s) || (/ (wie|war|analysier\w*|bewerte) /.test(s) && GOOD.test(s)) || / (wie war|wie lief|analysier\w*|bewerte) (mein\w*|das|die|der) /.test(s)) return judge(c)
  return null
}
