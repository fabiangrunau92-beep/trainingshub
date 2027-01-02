/**
 * Rückblick: Monate und Jahre zusammenfassen und vergleichen, Einzelheiten einer Einheit, Serien, Wochentage, Auffälliges.
 *
 * Jede Zahl läuft über `Ev` (coach/values). Zeiträume ungleicher Länge werden auf die Woche umgerechnet. HRV und Ruhepuls
 * vergleicht der Coach nur innerhalb derselben Messreihe. Unterschiede zwischen Gruppen von Tagen gelten erst ab drei
 * Standardfehlern und je acht Werten als klar (eigene technische Regel), sonst sagt er, dass nichts Klares zu sehen ist.
 * Thema `r:<von>..<bis>` hält den Zeitraum fest, damit „und davor?“ funktioniert.
 */
import { addDaysIso, type Activity } from '../utils/biometricsEngine'
import { SPORT_RE } from '../utils/sport'
import { tell, top, type Ctx, type Intent, type Reply } from './dialog'
import { effort, isCardio, isHard, isSession } from './performance'
import { dateIn, dayName, Ev, mean, METRICS, MONTHS, monthIn, series, weekCompare, whenIn, type Key } from './values'

const big = (s: string) => s[0].toUpperCase() + s.slice(1)
const list = (l: string[]) => (l.length < 2 ? l.join('') : `${l.slice(0, -1).join(', ')} und ${l.at(-1)}`)
const gap = (a: string, b: string) => Math.round((Date.parse(b) - Date.parse(a)) / 864e5)
const lastDay = (ym: string) => addDaysIso(`${addDaysIso(`${ym}-28`, 7).slice(0, 7)}-01`, -1)
const sessions = (c: Ctx, a = '', b = c.p.day) => (c.data?.activities ?? []).filter((x) => x.date >= a && x.date <= b && isSession(x)).sort((x, y) => x.start.localeCompare(y.start))

export interface Span { from: string; to: string; label: string }
const month = (ym: string, day: string): Span => ({ from: `${ym}-01`, to: ym === day.slice(0, 7) ? day : lastDay(ym), label: `im ${MONTHS[+ym.slice(5) - 1][1]}${gap(`${ym}-01`, day) > 360 ? ` ${ym.slice(0, 4)}` : ''}` })
const before = (ym: string) => addDaysIso(`${ym}-01`, -1).slice(0, 7)
/** alle genannten Monate und Jahre, in der Reihenfolge der Nachricht */
export function spans(s: string, day: string): Span[] {
  if (dateIn(s, day)) return []
  const ym = day.slice(0, 7), y = +day.slice(0, 4), out: { at: number; x: Span }[] = []
  const add = (re: RegExp, f: () => Span) => { const m = re.exec(s); if (m) out.push({ at: m.index, x: f() }) }
  add(/ vorletzte\w* monat /, () => month(before(before(ym)), day))
  add(/ (letzte\w*|vorige\w*|vergangene\w*) monat /, () => month(before(ym), day))
  add(/ (diese\w*|aktuelle\w*) monat /, () => month(ym, day))
  if (/ (letzte\w*|vorige\w*) jahr um diese zeit | vor einem jahr /.test(s) || / (fitter|besser|schlechter|staerker|schneller|form) .*(letzte\w*|vorige\w*) jahr | vergleich\w* .*(letzte\w*|vorige\w*) jahr /.test(s) && !monthIn(s, day)) out.push({ at: 0, x: { from: addDaysIso(day, -27), to: day, label: 'in den letzten vier Wochen' } }, { at: 1, x: { from: addDaysIso(day, -391), to: addDaysIso(day, -364), label: 'vor einem Jahr' } })
  else if (!monthIn(s, day)) {
    add(/ (letzte\w*|vorige\w*|vergangene\w*) jahr /, () => ({ from: `${y - 1}-01-01`, to: `${y - 1}-12-31`, label: 'letztes Jahr' }))
    add(/ (diese\w*|dies) jahr /, () => ({ from: `${y}-01-01`, to: day, label: 'dieses Jahr' }))
  }
  add(/ sommer /, () => { const k = ym >= `${y}-06` ? y : y - 1; return { from: `${k}-06-01`, to: ym <= `${k}-08` && k === y ? day : `${k}-08-31`, label: k === y ? 'im Sommer' : `im Sommer ${k}` } })
  if (!MONTHS.some(([re]) => re.test(s))) for (const m of s.matchAll(/ (20\d\d)(?= )/g)) if (+m[1] <= y && +m[1] > y - 20) out.push({ at: m.index, x: { from: `${m[1]}-01-01`, to: +m[1] === y ? day : `${m[1]}-12-31`, label: `im Jahr ${m[1]}` } })
  for (const [re] of MONTHS) { const m = monthIn(re.test(s) ? ` ${re.exec(s)![0].trim()}${/ (20\d\d) /.exec(s.slice(re.exec(s)!.index))?.[0] ?? ' '}` : ' ', day); if (m) out.push({ at: re.exec(s)!.index, x: month(m, day) }) }
  return out.sort((a, b) => a.at - b.at).map((o) => o.x)
}

interface Sum { n: number; h: number; km: Record<'run' | 'ride', number>; by: [number, number, number]; hard: number | null; days: number; weeks: number; avg: Partial<Record<Key, number>>; era: number | null }
/** Zeitraum erst ab dem ersten eigenen Datentag, sonst wirkt ein halb erfasstes Jahr wie wenig Training */
const clip = (c: Ctx, x: Span): Span => { const f = starts(c); return f > x.from && f <= x.to ? { ...x, from: f } : x }
function sumOf(c: Ctx, x0: Span): Sum {
  const x = clip(c, x0)
  const l = sessions(c, x.from, x.to), km = (k: 'run' | 'ride') => l.filter((a) => SPORT_RE[k].test(a.type)).reduce((s, a) => s + (a.distanceM ?? 0) / 1000, 0), cardio = l.filter(isCardio), zoned = cardio.filter((a) => effort(a))
  const avg: Partial<Record<Key, number>> = {}, days = gap(x.from, x.to) + 1, rows = (c.rows ?? []).filter((r) => r.date >= x.from && r.date <= x.to)
  const eras = new Set(rows.filter((r) => r.hrv != null || r.rhr != null).map((r) => r.era ?? 0))
  for (const k of ['sleep', 'hrv', 'rhr', 'recovery', 'steps'] as Key[]) { const v = [...series(c, k, null)].filter(([d]) => d >= x.from && d <= x.to && !(k === 'steps' && d === c.p.day)).map((y) => y[1]); if (v.length >= Math.min(7, days) && v.length >= days * 0.5) avg[k] = mean(v) }
  return { n: l.length, h: l.reduce((s, a) => s + (a.durationSec ?? 0), 0) / 3600, km: { run: km('run'), ride: km('ride') }, by: [l.filter((a) => SPORT_RE.ride.test(a.type)).length, l.filter((a) => SPORT_RE.run.test(a.type)).length, l.filter((a) => SPORT_RE.strength.test(a.type)).length], hard: cardio.length && zoned.length >= cardio.length * 0.7 ? zoned.filter(isHard).length : null, days, weeks: days / 7, avg, era: eras.size === 1 ? [...eras][0] : null }
}
const label = (e: Ev, x: Span) => { for (const n of x.label.match(/\d+/g) ?? []) e.seen.add(n); return x.label }
const topic = (x: Span) => `r:${x.from}..${x.to}`
const times = (e: Ev, n: number, w: string) => (n ? `${n === 1 ? 'einmal' : `${e.n(n)}-mal`} ${w}` : null)
const starts = (c: Ctx) => (c.data?.activities ?? []).reduce((m, a) => (a.date < m ? a.date : m), c.p.day)

function prevOf(x: Span, day: string): Span {
  if (/-01-01$/.test(x.from) && gap(x.from, x.to) > 40) { const y = +x.from.slice(0, 4) - 1; return { from: `${y}-01-01`, to: `${y}-12-31`, label: `im Jahr ${y}` } }
  return month(before(x.from.slice(0, 7)), day)
}
export function reviewSpan(c: Ctx, x: Span): Reply {
  const e = new Ev(), a = sumOf(c, x), open = x.to === c.p.day, L = big(label(e, x)), p = prevOf(x, c.p.day), b = sumOf(c, p), next = [`Und ${p.label.replace(/^im Jahr /, '')}?`.replace('Und im', 'Und im'), 'Analysiere meine Fortschritte.', 'Und diese Woche?']
  if (!a.n && a.avg.sleep == null) return { topic: topic(x), text: `${L} finde ich keine Einheiten und zu wenige Messwerte.${starts(c) > x.to ? ` Deine Daten beginnen am ${e.date(starts(c))}${starts(c).slice(0, 4) !== c.p.day.slice(0, 4) ? (e.seen.add(starts(c).slice(0, 4)), starts(c).slice(0, 4)) : ''}` : ''}`.replace(/(\d)$/, '$1.'), data: [], next, seen: e.seen }
  const t: string[] = [], parts = [times(e, a.by[0], 'Radfahren'), times(e, a.by[1], 'Laufen'), times(e, a.by[2], 'Kraft')].filter(Boolean) as string[]
  t.push(a.n ? `${L} ${a.n === 1 ? (open ? 'ist' : 'war') : open ? 'sind' : 'waren'} es ${open ? 'bisher ' : ''}${a.n === 1 ? 'eine Einheit' : `${e.n(a.n)} Einheiten`} mit ${a.n === 1 ? '' : 'zusammen '}${e.h(a.h)} Stunden${parts.length > 1 ? `, nämlich ${list(parts)}` : ''}.` : `${L} finde ich keine Einheit.`)
  if (clip(c, x).from !== x.from) t.push(`Deine Daten beginnen dort erst am ${e.date(clip(c, x).from)}`)
  const km = [a.km.ride >= 1 && `${e.n(a.km.ride)} km auf dem Rad`, a.km.run >= 1 && `${e.n(a.km.run)} km zu Fuß`].filter(Boolean) as string[]
  if (km.length) t.push(`Das ${a.n === 1 ? 'waren' : 'sind'} ${list(km)}${a.hard ? `, ${a.hard === 1 ? 'eine Einheit war' : `${e.n(a.hard)} Einheiten waren`} nach den Zonenzeiten hart` : ''}.`)
  if (b.n && starts(c) <= p.from && a.weeks >= 1) { const va = a.h / a.weeks, vb = b.h / b.weeks, d = va - vb; t.push(`Auf die Woche gerechnet ist das ${Math.abs(d) < vb * 0.12 ? 'ungefähr so viel' : d > 0 ? 'mehr' : 'weniger'} ${Math.abs(d) < vb * 0.12 ? 'wie' : 'als'} ${label(e, p)}${Math.abs(d) < vb * 0.12 ? '' : ` (${e.h(va)} statt ${e.h(vb)} Stunden)`}.`) }
  if (a.avg.sleep != null) t.push(`Geschlafen hast du im Schnitt ${e.h(a.avg.sleep)} Stunden${a.avg.rhr != null && a.era != null ? `, der Ruhepuls lag bei ${e.n(a.avg.rhr)}` : ''}.`)
  return { topic: topic(x), text: t.join(' '), data: [`${e.n(a.n)} Einheiten ab 15 Minuten aus Intervals`, 'Schlaf und Ruhepuls nur, wenn an mindestens der Hälfte der Tage ein Wert da ist'], next, seen: e.seen }
}

export function compareSpans(c: Ctx, x: Span, y: Span): Reply {
  // der spätere Zeitraum ist das „Jetzt“
  const [p, q] = x.from >= y.from ? [x, y] : [y, x], e = new Ev(), a = sumOf(c, p), b = sumOf(c, q), t: string[] = []
  const since = (x: Span) => (clip(c, x).from !== x.from ? ` (Daten ab ${e.date(clip(c, x).from)})` : ''), A = label(e, p) + since(p), B = label(e, q) + since(q)
  if (b.days < 14 && b.days < a.days / 2) return { topic: topic(p), text: `${big(B)} habe ich zu wenige Tage für einen Vergleich.`, data: [], next: ['Analysiere meine Fortschritte.'], seen: e.seen }
  if (!b.n && b.avg.sleep == null) return { topic: topic(p), text: `${big(B)} habe ich keine Werte von dir, deshalb kann ich nicht vergleichen.`, data: [], next: ['Analysiere meine Fortschritte.', 'Wie war letzter Monat?'], seen: e.seen }
  const va = a.h / a.weeks, vb = b.h / b.weeks, d = va - vb, same = Math.abs(d) < Math.max(vb, 0.5) * 0.12
  t.push(`${big(A)} hast du ${e.h(va)} Stunden pro Woche trainiert, ${B} ${same ? 'ungefähr genauso viel' : `${d > 0 ? 'nur ' : ''}${e.h(vb)}`}.`)
  const km = (['ride', 'run'] as const).filter((k) => a.km[k] + b.km[k] >= 5).map((k) => `${k === 'ride' ? 'auf dem Rad' : 'zu Fuß'} ${e.n(a.km[k] / a.weeks)} statt ${e.n(b.km[k] / b.weeks)} km`)
  if (km.length) t.push(`Pro Woche waren es ${list(km)}.`)
  const up: string[] = [], eq: string[] = []
  for (const k of ['sleep', 'hrv', 'rhr'] as Key[]) { const u = a.avg[k], w = b.avg[k], n = { sleep: 'der Schlaf', hrv: 'die HRV', rhr: 'der Ruhepuls' }[k as 'hrv']; if (u == null || w == null || (k !== 'sleep' && (a.era == null || a.era !== b.era))) continue; if (Math.abs(u - w) < Math.abs(w) * METRICS[k].min) eq.push(n); else up.push(`${n} ${k === 'sleep' ? (u > w ? 'länger' : 'kürzer') : u > w ? 'höher' : 'niedriger'} (${METRICS[k].show(e, u)} statt ${METRICS[k].show(e, w)})`) }
  if (up.length) t.push(`Dazu war ${list(up)}.`)
  if (eq.length) t.push(`${big(list(eq))} ${eq.length === 1 ? 'war' : 'waren'} ungefähr gleich.`)
  const ca = ctlAt(c, p.to), cb = ctlAt(c, q.to)
  if (ca != null && cb != null) { const f = ca - cb; t.push(Math.abs(f) < 3 ? 'Deine Fitnesspunkte lagen am Ende beide Male ungefähr gleich.' : `Deine Fitnesspunkte lagen am Ende bei ${e.n(ca)} statt ${e.n(cb)}.`) }
  return { topic: topic(p), text: t.join(' '), data: ['Werte je Woche, damit verschieden lange Zeiträume vergleichbar sind', 'Fitnesspunkte sind aus der Trainingslast errechnet und keine Messung', ...(a.era !== b.era ? ['HRV und Ruhepuls nicht verglichen, andere Uhr oder zu wenige Werte'] : [])], next: ['Analysiere meine Fortschritte.', 'Plane meine Woche.'], seen: e.seen }
}
const ctlAt = (c: Ctx, d: string) => c.data?.wellness.findLast((w) => w.date <= d && w.date > addDaysIso(d, -5) && w.ctl != null)?.ctl ?? null

/** „Und davor?“, „und im November?“ nach einem Rückblick */
function again(c: Ctx): Reply | null {
  const m = /^r:(.+)\.\.(.+)$/.exec(c.last ?? '')
  if (!m || c.s.trim().split(' ').length > 5) return null
  const x = spans(c.s, c.p.day)[0]
  if (x && /^ (und|aber) /.test(c.s)) return reviewSpan(c, x)
  if (/ wie war (der|das|er|es) /.test(c.s)) { const ym = m[1].slice(0, 7); return gap(m[1], m[2]) < 32 && m[1].endsWith('-01') ? reviewSpan(c, month(ym, c.p.day)) : null }
  return / (davor|vorher|der monat davor|das jahr davor) /.test(c.s) ? reviewSpan(c, prevOf({ from: m[1], to: m[2], label: '' }, c.p.day)) : null
}

/** Einheit, auf die sich die Frage bezieht */
function pickAct(c: Ctx): { a: Activity | null; asked: string | null } {
  const sport = / (lauf|laufen|gelaufen|joggen) /.test(c.s) ? SPORT_RE.run : / (rad|fahrt|gefahren|radfahren|tour|watt|rolle) /.test(c.s) ? SPORT_RE.ride : null, l = sessions(c).filter((a) => !sport || sport.test(a.type)), w = whenIn(c.s, c.p.day), d = w && 'days' in w ? w.days.at(-1)! : null
  if (d) return { a: l.findLast((a) => a.date === d && isCardio(a)) ?? l.findLast((a) => a.date === d) ?? null, asked: d }
  const prev = c.last?.startsWith('s:') ? l.find((a) => a.id === c.last!.slice(2)) : null
  return { a: prev ?? l.findLast(isCardio) ?? null, asked: null }
}
function detail(c: Ctx): Reply {
  const e = new Ev(), { a, asked } = pickAct(c), next = ['War das gut?', 'Woran lag das?', 'Und morgen?']
  if (!a) return { topic: 'session', text: asked ? `${big(dayName(asked, c.p.day, e))} finde ich dazu keine Einheit.` : 'Dazu finde ich keine Einheit.', data: [], next: ['Wie war mein letztes Training?'], seen: e.seen }
  const run = SPORT_RE.run.test(a.type), ride = SPORT_RE.ride.test(a.type), t: string[] = [], m = Math.round((a.durationSec ?? 0) / 60)
  const head = `${big(dayName(a.date, c.p.day, e))}, ${e.n(m)} Minuten ${run ? 'Laufen' : ride ? 'Rad' : 'Kraft'}:`
  if (/ (zone|zonen) /.test(c.s)) {
    const z = a.hrZoneSecs ?? a.powerZoneSecs
    if (!z || z.reduce((x, y) => x + y, 0) < 60) t.push('Zonenzeiten fehlen für diese Einheit.')
    else { const l = z.map((x, i) => [i + 1, Math.round(x / 60)] as const).filter((x) => x[1] >= 1), ef = effort(a); t.push(`${list(l.map(([i, x]) => `${e.n(x)} ${x === 1 ? 'Minute' : 'Minuten'} in Zone ${e.n(i)}`))}.`, ef ? `Insgesamt ${ef.level === 'hard' ? 'war das hart' : ef.level === 'mid' ? 'war das zügig' : 'war das locker'}.` : '') }
  } else {
    const q = { puls: / (puls|herzfrequenz|schlaege) /.test(c.s), v: / (schnell|tempo|pace|geschwindigkeit|langsam) /.test(c.s), w: / (watt|leistung) /.test(c.s) }
    if (q.puls) t.push(a.hrIssue ? 'Der Puls wurde dort fehlerhaft gemessen, deshalb nenne ich ihn nicht.' : a.avgHr ? `im Schnitt ${e.n(Math.round(a.avgHr))} Schläge${a.maxHr ? `, höchstens ${e.n(Math.round(a.maxHr))}` : ''}.` : 'Ein Puls wurde nicht aufgezeichnet.')
    if (q.puls && a.avgHr && / (warum|wieso|weshalb) /.test(c.s)) t.push('Ein höherer Puls kommt oft von harten Abschnitten, Bergen, Wärme oder wenig Schlaf. Was davon hier zutrifft, kann ich nicht sicher sagen.')
    if (q.v) { const v = a.avgSpeed; if (v && run) { const s = Math.round(1000 / v), p = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; e.seen.add(p); t.push(`im Schnitt ${p} Minuten pro Kilometer.`) } else t.push(v && ride ? `im Schnitt ${e.n(v * 3.6, 1)} km/h. Bei Wind und Bergen sagt das allein wenig.` : 'Ein Tempo wurde nicht aufgezeichnet.') }
    if (q.w) t.push(a.avgWatts ? `im Schnitt ${e.n(Math.round(a.avgWatts))} Watt${a.np && Math.round(a.np) !== Math.round(a.avgWatts) ? `, nach Schwankungen gewichtet ${e.n(Math.round(a.np))}` : ''}.` : 'Eine Leistung in Watt wurde nicht aufgezeichnet.')
  }
  return { topic: `s:${a.id}`, text: `${head} ${t.filter(Boolean).map((x, i) => (i ? big(x) : x)).join(' ')}`, data: ['Werte dieser Einheit aus Intervals'], next, seen: e.seen }
}

/** locker, zügig, hart und einzelne Zonen über einen Zeitraum */
function share(c: Ctx): Reply {
  const e = new Ev(), w = whenIn(c.s, c.p.day), from = w && 'from' in w ? w.from : addDaysIso(c.p.day, -27), to = w && 'from' in w ? w.to : c.p.day, name = w && 'from' in w ? w.label : 'in den letzten vier Wochen', l = sessions(c, from, to).filter((a) => isCardio(a) && effort(a)), all = sessions(c, from, to).filter(isCardio), next = ['Trainiere ich zu hart?', 'Was sollte ich verbessern?', 'Plane meine Woche.']
  for (const x of name.match(/\d+/g) ?? []) e.seen.add(x)
  if (!l.length) return { topic: 'improve', text: `${big(name)} finde ich keine Ausdauereinheit mit Zonenzeiten.`, data: [], next, seen: e.seen }
  const zn = / zone (\d) /.exec(c.s), data = [`${e.n(l.length)} von ${e.n(all.length)} Ausdauereinheiten haben Zonenzeiten`]
  if (zn) { const k = +zn[1], h = l.filter((a) => a.hrZoneSecs), s = h.reduce((x, a) => x + (a.hrZoneSecs![k - 1] ?? 0), 0), g = h.reduce((x, a) => x + a.hrZoneSecs!.reduce((p, q) => p + q, 0), 0); e.seen.add(zn[1]); if (g) return { topic: 'improve', text: `${big(name)} waren es ${e.h(s / 3600)} Stunden in Zone ${k}. Das sind ${e.n((s / g) * 100)} % deiner Ausdauerzeit mit Pulszonen.`, data, next, seen: e.seen } }
  const tot = l.reduce((s, a) => s + (a.durationSec ?? 0) / 60, 0), mid = l.reduce((s, a) => s + effort(a)!.mid, 0), high = l.reduce((s, a) => s + effort(a)!.high, 0), pct = (v: number) => e.n(Math.round((v / tot) * 100))
  const hard = l.filter((a) => isHard(a)).length
  return { topic: 'improve', text: `${big(name)} waren ${pct(tot - mid - high)} % der Ausdauerzeit locker, ${pct(mid)} % zügig und ${pct(high)} % hart. Von ${e.n(l.length)} Einheiten ${hard === 1 ? 'war eine' : `waren ${hard ? e.n(hard) : 'keine'}`} insgesamt zügig oder hart. Als Faustregel gilt: das meiste locker.`, data: [...data, 'Zeiten in den Puls- oder Leistungszonen'], next, seen: e.seen }
}

function streak(c: Ctx): Reply {
  const e = new Ev(), days = new Set(sessions(c).map((a) => a.date)), day = c.p.day, next = ['Wann ist mein nächster Ruhetag?', 'Plane meine Woche.'], run = (d: string) => { let n = 0; while (days.has(d)) { n++; d = addDaysIso(d, -1) } return n }
  if (/ (pause|ruhetag|frei|freier tag|nicht trainiert) /.test(c.s)) { let d = addDaysIso(day, -1), n = 0; while (days.has(d) && n++ < 400) d = addDaysIso(d, -1); return { topic: 'session', text: `Der letzte Tag ohne Training war ${dayName(d, day, e).replace(/^am /, 'am ')}.${days.size ? '' : ' Einheiten finde ich allerdings gar keine.'}`, data: ['Tage ohne Einheit ab 15 Minuten'], next, seen: e.seen } }
  const now = run(days.has(day) ? day : addDaysIso(day, -1)); let best = 0
  for (let k = 0; k < 90; k++) best = Math.max(best, run(addDaysIso(day, -k)))
  return { topic: 'session', text: `${now === 0 ? 'Gestern war frei, gerade läuft also keine Serie.' : now === 1 ? 'Gerade ist es ein Tag.' : `Gerade sind es ${e.n(now)} Tage hintereinander mit Training.`} In den letzten drei Monaten waren es höchstens ${best === 1 ? 'einer' : e.n(best)}. Ruhetage dazwischen gehören dazu, eine lange Serie ist kein Ziel für sich.`, data: ['Tage mit mindestens einer Einheit ab 15 Minuten'], next, seen: e.seen }
}

const sd = (l: number[]) => { const m = mean(l); return Math.sqrt(l.reduce((s, x) => s + (x - m) ** 2, 0) / Math.max(1, l.length - 1)) }
/** Abstand zweier Gruppen in Standardfehlern; null bei zu wenigen Werten */
export const apart = (a: number[], b: number[]): number | null => (a.length < 8 || b.length < 8 ? null : (mean(a) - mean(b)) / Math.max(1e-6, Math.hypot(sd(a) / Math.sqrt(a.length), sd(b) / Math.sqrt(b.length))))
const WD = ['Sonntag', 'Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag']
const wd = (d: string) => new Date(d + 'T12:00:00Z').getUTCDay()
/** Werte der letzten 180 Tage aus der jetzigen Messreihe */
function recent(c: Ctx, k: Key): [string, number][] { const era = new Map((c.rows ?? []).map((r) => [r.date, r.era ?? 0])), now = era.get(c.p.day) ?? 0; return [...series(c, k, null)].filter(([d]) => d > addDaysIso(c.p.day, -180) && d < c.p.day && (k === 'steps' || k === 'sleep' || era.get(d) === now)) }
function weekdays(c: Ctx): Reply {
  const k: Key = / (schlaf\w*|geschlafen) /.test(c.s) ? 'sleep' : / schritt\w* /.test(c.s) ? 'steps' : / hrv /.test(c.s) ? 'hrv' : 'recovery', e = new Ev(), m = METRICS[k], l = recent(c, k), name = { sleep: 'Schlaf', steps: 'Schritte', hrv: 'HRV', recovery: 'Erholungswert' }[k as 'hrv'], next = ['Wie ist meine Erholung?', 'Plane meine Woche.']
  const g = WD.map((n, i) => ({ n, v: l.filter(([d]) => wd(d) === i).map((x) => x[1]), rest: l.filter(([d]) => wd(d) !== i).map((x) => x[1]) })).map((x) => ({ ...x, z: apart(x.v, x.rest) })).filter((x) => x.z != null)
  if (g.length < 7) return { topic: k === 'sleep' ? 'sleep' : 'recovery', text: `Für einen Vergleich der Wochentage habe ich beim ${name} noch zu wenige Werte. Ich brauche von jedem Wochentag mindestens acht.`.replace('beim Schritte', 'bei den Schritten').replace('beim HRV', 'bei der HRV'), data: [], next, seen: new Set(['8']) }
  const low = [...g].sort((a, b) => a.z! - b.z!), t: string[] = [], say = (x: (typeof g)[0]) => `${x.n} mit ${m.show(e, mean(x.v))}${k === 'sleep' ? ' Stunden' : k === 'steps' ? ' Schritten' : k === 'hrv' ? ' ms' : ' %'}`
  if (low[0].z! <= -3) t.push(`Am niedrigsten ist ${say(low[0])} im Schnitt.`.replace('Am niedrigsten ist', `Am niedrigsten (${name}) ist der`))
  if (low.at(-1)!.z! >= 3) t.push(`Am höchsten (${name}) ist der ${say(low.at(-1)!)} im Schnitt.`)
  return { topic: k === 'sleep' ? 'sleep' : 'recovery', text: t.length ? `${t.join(' ')} Woran das liegt, zeigen die Zahlen nicht.` : `Einen klar besseren oder schlechteren Wochentag sehe ich nicht (${name}). Die Unterschiede sind nicht größer als die normale Schwankung.`, data: [`${e.n(l.length)} Tage aus den letzten sechs Monaten`, 'klar ab drei Standardfehlern, technische Regel'], next, seen: e.seen }
}
/** Nacht nach Trainingstagen gegen Nacht nach freien Tagen */
function sleepAfter(c: Ctx): Reply {
  const e = new Ev(), days = new Set(sessions(c).map((a) => a.date)), l = recent(c, 'sleep'), a = l.filter(([d]) => days.has(addDaysIso(d, -1))).map((x) => x[1]), b = l.filter(([d]) => !days.has(addDaysIso(d, -1))).map((x) => x[1]), z = apart(a, b), next = ['Wie kann ich besser schlafen?', 'Wie habe ich geschlafen?'], data = [`${e.n(a.length)} Nächte nach Training, ${e.n(b.length)} nach freien Tagen`]
  if (z == null) return { topic: 'sleep', text: 'Das kann ich noch nicht vergleichen. Dafür brauche ich mindestens acht Nächte nach Training und acht nach freien Tagen.', data, next, seen: new Set() }
  return { topic: 'sleep', text: `${Math.abs(z) < 3 ? 'Einen klaren Unterschied sehe ich nicht.' : `Nach Trainingstagen schläfst du im Schnitt ${z > 0 ? 'länger' : 'kürzer'}.`} Nach Training waren es ${METRICS.sleep.show(e, mean(a))} Stunden, nach freien Tagen ${METRICS.sleep.show(e, mean(b))}. Das vergleicht nur die Dauer, und auch der Dienst kann dahinterstecken.`, data, next, seen: e.seen }
}
function clock(c: Ctx): Reply {
  const e = new Ev(), l = sessions(c, addDaysIso(c.p.day, -89)).map((a) => +a.start.slice(11, 13)).filter(Number.isFinite), g: [string, number][] = [['vormittags', l.filter((h) => h < 12).length], ['nachmittags', l.filter((h) => h >= 12 && h < 17).length], ['abends', l.filter((h) => h >= 17).length]]
  const s = g.filter((x) => x[1]).sort((a, b) => b[1] - a[1])
  return { topic: 'improve', text: l.length < 5 ? 'Dafür habe ich aus den letzten drei Monaten zu wenige Einheiten.' : `Meistens ${s[0][0]}: ${e.n(s[0][1])} von ${e.n(l.length)} Einheiten der letzten drei Monate${s[1] ? `, dazu ${list(s.slice(1).map((x) => `${e.n(x[1])} ${x[0]}`))}` : ''}. Die beste Zeit ist die, zu der du es regelmäßig schaffst.`, data: ['Startzeiten der Einheiten', 'Abend ab 17 Uhr'], next: ['Plane meine Woche.', 'Wann soll ich ins Bett?'], seen: e.seen }
}
/** der umfangreichste Monat */
function bestMonth(c: Ctx): Reply {
  const e = new Ev(), ms = new Map<string, number>()
  for (const a of sessions(c)) ms.set(a.date.slice(0, 7), (ms.get(a.date.slice(0, 7)) ?? 0) + (a.durationSec ?? 0) / 3600)
  const l = [...ms].sort((a, b) => b[1] - a[1])
  if (l.length < 2) return { topic: 'progress', text: 'Dafür brauche ich mindestens zwei Monate mit Einheiten.', data: [], next: ['Analysiere meine Fortschritte.'], seen: e.seen }
  const n = (m: string) => { e.seen.add(m.slice(0, 4)); return `${MONTHS[+m.slice(5) - 1][1]} ${m.slice(0, 4)}` }
  return { topic: `r:${l[0][0]}-01..${month(l[0][0], c.p.day).to}`, text: `Am meisten trainiert hast du im ${n(l[0][0])} mit ${e.h(l[0][1])} Stunden, danach kommt der ${n(l[1][0])} mit ${e.h(l[1][1])}. Mehr Umfang heißt nicht automatisch bessere Form.`, data: ['Stunden aller Einheiten ab 15 Minuten je Monat'], next: ['Wie war letzter Monat?', 'Analysiere meine Fortschritte.'], seen: e.seen }
}
/** „Was fällt dir auf?“: Veränderung der Woche, wichtigste Beobachtung, neue Erkenntnis */
function noticed(c: Ctx): Reply {
  const w = weekCompare(c), f = top(c.p, 1, (x) => x.area !== 'daten')[0], n = c.insights.filter((x) => !x.old && x.since > addDaysIso(c.p.day, -14))[0]
  return { topic: f ? `f:${f.id}` : 'weekcmp', text: [f && tell(c, f), w.text, n && `Neu dazugelernt habe ich: ${n.t}`].filter(Boolean).join(' '), data: [...(f?.data ?? []), ...w.data, ...(n ? [n.base] : [])], next: ['Warum?', 'Was sollte ich verbessern?', 'Plane meine Woche.'] }
}

const PAST = / (war|waren|hatte|gestern|vorgestern|letzte\w*|heute|gelaufen|gefahren|bin) /
/** kommt vor der allgemeinen Trainingsantwort, sonst fehlt die gefragte Zahl */
export const DETAIL: Intent[] = [
  { id: 'detail', re: / (welche\w* zone\w*|zonen|wie hoch .*puls|wie schnell|wie langsam|welche\w* (tempo|pace|geschwindigkeit)|wie viel\w* watt|(mein|der|das|die) (puls|tempo|pace|watt|leistung)) /, go: (c) => (PAST.test(c.s) && / (war|waren|hatte|bin ich|lief|letzte\w*|gestern|vorgestern) /.test(c.s) && !/ (ruhepuls|soll|sollte|kann|werde|normal|hoechste\w*|schnellste\w*|woche|monat|jahr) /.test(c.s) ? detail(c) : null) },
]
export const REVIEW: Intent[] = [
  { id: 'again', re: /./, go: again },
  { id: 'ondate', re: / (wie|was|zeig) /, not: / (schritt\w*|schlaf\w*|geschlafen|hrv|ruhepuls|gewicht|wiege|km|kilometer|watt|puls|zone\w*|schnell|tempo) /, go: (c) => {
    const d = dateIn(c.s, c.p.day)
    if (!d || d > c.p.day) return null
    const e = new Ev(), l = sessions(c, d, d), v = (k: Key) => series(c, k, null).get(d), sl = v('sleep'), hv = v('hrv'), rp = v('rhr'), yr = d.slice(0, 4) === c.p.day.slice(0, 4) ? '' : ` ${d.slice(0, 4)}`; e.seen.add(d.slice(0, 4))
    const m = [sl != null && `${METRICS.sleep.show(e, sl)} Stunden Schlaf in der Nacht davor`, hv != null && `HRV ${METRICS.hrv.show(e, hv)} ms`, rp != null && `Ruhepuls ${METRICS.rhr.show(e, rp)}`].filter(Boolean) as string[]
    return { topic: l.length ? `s:${l.at(-1)!.id}` : 'session', text: `Am ${e.date(d)}${yr} ${l.length ? `${l.length === 1 ? 'war es' : 'waren es'} ${list(l.map((a) => `${e.n(Math.round((a.durationSec ?? 0) / 60))} Minuten ${SPORT_RE.ride.test(a.type) ? 'Rad' : SPORT_RE.run.test(a.type) ? 'Laufen' : SPORT_RE.strength.test(a.type) ? 'Kraft' : 'Sport'}`))}` : 'finde ich keine Einheit'}.${m.length ? ` Dazu ${list(m)}.` : ''}`, data: ['Werte dieses Tages'], next: l.length ? ['War das gut?', 'Wie hoch war mein Puls?'] : ['Wie war mein letztes Training?'], seen: e.seen }
  } },
  { id: 'bestmonth', re: / (beste\w*|staerkste\w*|aktivste\w*) monat /, go: bestMonth },
  { id: 'streak', re: / (am stueck|hintereinander|in folge|serie|streak) | (letzte\w*|zuletzt) (\w+ )*(pause|ruhetag|frei|freien tag|freier tag) /, not: / (kann|darf|soll|sollte) /, go: streak },
  { id: 'span', re: /./, not: / (wie viele?|wie oft|wie lange|wie hoch|wie weit|wann|warum|wieso|soll|sollte|werde|will|plan\w*|schritt\w*|schlaf\w*|geschlafen|hrv|ruhepuls|gewicht|wiege|kilometer|km|watt|gewogen|entwickel\w*|entwicklung|fortschritt\w*|fitness|form|laengste\w*|hoechste\w*|beste\w*|schnellste\w*|niedrigste\w*) /, go: (c) => {
    const l = spans(c.s, c.p.day)
    if (!l.length) return null
    if (l.length > 1) return compareSpans(c, l[0], l[1])
    if (/ (vergleich\w*|als|gegen|mehr|besser|schlechter|fitter) /.test(c.s)) { const day = c.p.day, now = l[0].from.slice(5) === '01-01' ? { from: addDaysIso(day, -27), to: day, label: 'in den letzten vier Wochen' } : month(day.slice(0, 7), day); return l[0].to === day ? compareSpans(c, l[0], prevOf(l[0], day)) : compareSpans(c, now, l[0]) }
    return / (wie|was|rueckblick|zusammenfassung|fass|ueberblick|bericht|bilanz|zeig|erzaehl) /.test(c.s) ? reviewSpan(c, l[0]) : null
  } },
  { id: 'much', re: / wie viel (bin|habe|hab|war) ich /, not: / (wiege|gewicht|geschlafen|schlaf|schritt\w*|zone|watt|getrunken|gegessen|verbrannt) /, go: (c) => {
    const x = spans(c.s, c.p.day)[0], k = / (gefahren|rad|geradelt) /.test(c.s) ? 'ride' : / (gelaufen|gejoggt) /.test(c.s) ? 'run' : null
    if (!x || (!k && !/ trainiert /.test(c.s))) return null
    if (!k) return reviewSpan(c, x)
    const e = new Ev(), l = sessions(c, x.from, x.to).filter((a) => SPORT_RE[k].test(a.type)), L = big(label(e, x)), w = k === 'ride' ? 'Rad gefahren' : 'gelaufen', next = ['Wie war letzter Monat?', 'Analysiere meine Fortschritte.']
    if (!l.length) return { topic: topic(x), text: `${L} finde ich dazu keine Einheit.`, data: [], next, seen: e.seen }
    return { topic: topic(x), text: `${L} bist du ${x.to === c.p.day ? 'bisher ' : ''}${e.n(l.reduce((s, a) => s + (a.distanceM ?? 0) / 1000, 0))} km ${w}, in ${l.length === 1 ? 'einer Einheit' : `${e.n(l.length)} Einheiten`} mit ${e.h(l.reduce((s, a) => s + (a.durationSec ?? 0), 0) / 3600)} Stunden.${clip(c, x).from !== x.from ? ` Deine Daten beginnen dort erst am ${e.date(clip(c, x).from)}` : ''}`, data: ['Einheiten ab 15 Minuten aus Intervals'], next, seen: e.seen }
  } },
  { id: 'weekday', re: / (welche\w*|an welchem) (wochen)?tag(en)? /, not: / (training|trainieren|hart|frei|laufen|fahren|naechste\w*|soll\w*|heute|haben wir) /, go: weekdays },
  { id: 'sleepafter', re: / (schlafe ich .*(wenn|nach) .*(trainier\w*|training|sport)|(training|sport) .*schlaf (schlechter|besser|kaputt|stoeren|stoert)) /, go: sleepAfter },
  { id: 'clock', re: / (trainiere|trainier|mache|laufe|fahre) ich (eher|meistens|meist|oefter|mehr) .*(morgens|abends|vormittags|nachmittags) | (um welche uhrzeit|zu welcher uhrzeit|zu welcher zeit) .*(trainiere|trainier) ich /, go: clock },
  { id: 'share', re: / (wie viel\w*|anteil|verteilung|verhaeltnis) .*(locker\w*|hart\w*|zone \d|zonen|intensiv\w*) /, not: / (soll|sollte|muss|darf|letzte\w* (training|einheit|lauf|fahrt)|gestern|heute) /, go: share },
  { id: 'noticed', re: / (was (faellt|ist) dir (so )?(auf|aufgefallen)|gibt es (was|etwas) neues|gibts (was|etwas) neues|was gibt es neues|was ist neu|was hat sich (veraendert|getan|geaendert)|was hast du (neues )?(gelernt|bemerkt)) /, go: noticed },
]
