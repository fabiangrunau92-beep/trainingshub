/**
 * Plan im Gespräch umbauen, Folgen durchspielen und Ziele einschätzen.
 *
 * Der Coach ändert nie etwas ohne Bestätigung: Jede Antwort nennt die betroffenen Tage und bietet „Ja, so ändern“ an.
 * Die Änderungen sind dieselben Wünsche wie im Kalender (PlanEdit), den Rest ordnet weekPlan neu. Tageslimits bleiben.
 * „Was wäre, wenn“ rechnet mit utils/whatIf (gleiche Formel wie die Karte), Zielzeiten mit utils/predict.
 */
import { addDaysIso } from '../utils/biometricsEngine'
import { bestVdot } from '../utils/leagues'
import { clockS, timeForVdot } from '../utils/predict'
import { SPORT_RE } from '../utils/sport'
import { project, whatIfBase } from '../utils/whatIf'
import { weightClass } from '../utils/weightClass'
import { f0, f1, join, type Action, type Ctx, type Intent, type Reply } from './dialog'
import { isHard, isSession } from './performance'
import { isHardKind } from './sessions'
import { rel, sessionWord } from './voice'
import type { EditKind, PlanDay } from './weekPlan'

const big = (s: string) => s[0].toUpperCase() + s.slice(1)
const list = (l: string[]) => (l.length < 2 ? l.join('') : `${l.slice(0, -1).join(', ')} und ${l.at(-1)}`)
const DAYS = ['sonntag', 'montag', 'dienstag', 'mittwoch', 'donnerstag', 'freitag', 'samstag']
const wd = (d: string) => new Date(d + 'T12:00:00Z').getUTCDay()
const NUM: Record<string, number> = { ein: 1, eins: 1, einmal: 1, zwei: 2, zweimal: 2, drei: 3, dreimal: 3, vier: 4, viermal: 4 }
const WEEK = ['Plane meine Woche.', 'Und morgen?']
const open = (d: PlanDay) => d.kind !== 'rest' && !d.done
const at = (c: Ctx, d: PlanDay) => rel(d.date, c.p.day)
const named = (c: Ctx, d: PlanDay) => `${at(c, d)} ${sessionWord(d)}`

/** genannte Tage im Plan der nächsten sieben Tage */
export function daysIn(c: Ctx): PlanDay[] {
  const s = ` ${c.s} `, day = c.p.day, out = new Set<string>()
  if (/ heute /.test(s)) out.add(day)
  if (/ uebermorgen /.test(s)) out.add(addDaysIso(day, 2))
  if (/ morgen /.test(s)) out.add(addDaysIso(day, 1))
  for (const d of c.w.days) { const n = wd(d.date); if (s.includes(` ${DAYS[n]} `) || s.includes(` ${DAYS[n]}s `) || ((n === 0 || n === 6) && / wochenende /.test(s)) || (n > 0 && n < 6 && / (unter der woche|werktags) /.test(s))) out.add(d.date) }
  return c.w.days.filter((d) => out.has(d.date))
}
const ask = (text: string, l: { day: string; a: EditKind; to?: string }[]): Reply => ({ topic: 'week', text, data: ['Wochenplan, die Tageslimits gelten weiter'], next: WEEK, actions: [{ t: 'Ja, so ändern', do: 'edits', list: l } as Action] })
const say = (text: string, data: string[] = [], next = WEEK, topic = 'week'): Reply => ({ topic, text, data, next })

function drop(c: Ctx, l: PlanDay[]): Reply {
  const on = l.filter(open)
  if (!l.length) return say('So weit reicht mein Plan nicht, er geht über sieben Tage.')
  if (!on.length) return say(`${big(list(l.map((d) => at(c, d))))} ist ohnehin nichts mehr geplant, du musst nichts ändern.`)
  return ask(`Dann nehme ich das heraus: ${list(on.map((d) => named(c, d)))}. Den Rest ordne ich neu, nachholen musst du nichts. Soll ich das so machen?`, l.filter((d) => !d.done).map((d) => ({ day: d.date, a: 'skip' })))
}
/** nur diese Tage behalten */
function keep(c: Ctx, l: PlanDay[]): Reply {
  const on = l.filter(open), none = l.filter((d) => d.kind === 'rest' && !d.done), off = c.w.days.filter((d) => !l.includes(d) && !d.done), lost = off.filter(open)
  if (!l.length) return say('Welche Tage passen dir denn? Nenn sie mir einfach, zum Beispiel Dienstag und Samstag.')
  if (!lost.length) return say(on.length ? `Das passt schon so: ${list(on.map((d) => named(c, d)))}.` : 'An den anderen Tagen ist ohnehin nichts geplant.')
  return ask(`Dann bleibt ${on.length ? list(on.map((d) => named(c, d))) : `nur Platz ${list(l.map((d) => at(c, d)))}`}. Die übrigen Tage halte ich frei.${on.length && none.length ? ` ${big(list(none.map((d) => at(c, d))))} ist bisher nichts geplant, dort kann ich etwas Kleines einsetzen, wenn der Abstand passt.` : ''} Soll ich das so machen?`, off.map((d) => ({ day: d.date, a: 'skip' })))
}
function onlyN(c: Ctx, n: number): Reply {
  const on = c.w.days.filter(open), rank = (d: PlanDay) => (isHardKind(d.kind) ? 3 : d.kind === 'long' ? 2 : d.sport === 'strength' ? 0 : 1)
  if (on.length <= n) return say(`Geplant ${on.length === 1 ? 'ist ohnehin nur eine Einheit' : `sind ohnehin nur ${f0(on.length)} Einheiten`}, das passt also.`)
  // erst das Wichtigste, aber nur eine harte Einheit
  const best: PlanDay[] = []
  for (const d of [...on].sort((a, b) => rank(b) - rank(a) || a.date.localeCompare(b.date))) { if (best.length >= n) break; if (isHardKind(d.kind) && best.some((x) => isHardKind(x.kind))) continue; best.push(d) }
  for (const d of on) if (best.length < n && !best.includes(d)) best.push(d)
  best.sort((a, b) => a.date.localeCompare(b.date))
  return ask(`Dann würde ich ${n === 1 ? 'diese Einheit' : `diese ${f0(n)}`} behalten: ${list(best.map((d) => named(c, d)))}. Damit bleibt das Wichtigste drin, der Rest wird frei. Soll ich das so machen?`, c.w.days.filter((d) => !best.includes(d) && !d.done).map((d) => ({ day: d.date, a: 'skip' })))
}
function swap(c: Ctx, l: PlanDay[]): Reply {
  const [a, b] = l
  if (a.done || b.done) return say('Einer der beiden Tage ist schon erledigt, da gibt es nichts zu tauschen.')
  if (!open(a) && !open(b)) return say('An beiden Tagen ist nichts geplant.')
  const e = [...(open(a) ? [{ day: a.date, a: 'move' as const, to: b.date }] : []), ...(open(b) ? [{ day: b.date, a: 'move' as const, to: a.date }] : [])]
  return ask(`${big(list([a, b].filter(open).map((d) => `${sessionWord(d)} kommt dann ${at(c, d === a ? b : a)}`)))}. Liegt dadurch zu wenig Abstand zu einem harten Tag, mache ich daraus eine lockere Einheit. Soll ich tauschen?`, e)
}
function lighter(c: Ctx): Reply {
  const on = c.w.days.filter(open), hard = on.filter((d) => isHardKind(d.kind)), long = [...on].sort((a, b) => b.minutes - a.minutes)[0]
  if (!on.length) return say('In den nächsten Tagen ist ohnehin nichts geplant.')
  if (hard.length) return ask(`Dann ${hard.length === 1 ? 'mache ich aus der harten Einheit eine lockere' : `werden ${f0(hard.length)} harte Einheiten locker`}: ${list(hard.map((d) => at(c, d)))}. Dauer und freie Tage bleiben ähnlich. Soll ich das so machen?`, c.w.days.filter((d) => !d.done).map((d) => ({ day: d.date, a: d.kind === 'rest' ? 'skip' : d.sport === 'strength' ? 'accept' : 'easy' }))) // alle Tage, sonst rückt die harte Einheit nur auf einen anderen Tag
  return ask(`Hart ist in dieser Woche nichts. Leichter wird sie, wenn ich die längste Einheit kürze: ${named(c, long)}. Soll ich das so machen?`, [{ day: long.date, a: 'short' }])
}
function harder(c: Ctx): Reply {
  const n = c.w.days.filter((d) => isHardKind(d.kind)).length
  return say(join([n ? `${n === 1 ? 'Eine harte Einheit ist' : `${f0(n)} harte Einheiten sind`} schon drin, mehr plane ich nicht.` : 'Etwas Hartes passt gerade nicht hinein.', 'Härter mache ich die Woche auf Wunsch nicht, denn Abstand und Tageslimits sollen dich vor zu viel schützen. Ein bis zwei harte Tage pro Woche gelten als genug.', 'Lief alles leicht, steigere ich von selbst.']), ['Faustregel, nicht aus deinen Daten', 'Tageslimits'])
}
function longer(c: Ctx): Reply {
  const d = daysIn(c)[0] ?? c.w.days.find(open)
  if (!d || !open(d)) return say(d ? `${big(at(c, d))} ist nichts geplant. Locker bewegen kannst du dich trotzdem.` : 'In den nächsten Tagen ist nichts geplant.')
  const l = d.date === c.p.day ? c.limits?.find((x) => x.sport === d.sport) : undefined
  return say(join([`${big(at(c, d))} plane ich ${sessionWord(d)}.`, l && l.max > 0 ? `Dein Limit für heute sind ${l.unit === 'km' ? `${f1(l.max)} km` : `${f0(l.max)} Minuten`}, bis dahin kannst du locker verlängern.` : isHardKind(d.kind) ? 'Bei harten Einheiten würde ich nur das lockere Ausrollen verlängern.' : 'Wenn es sich leicht anfühlt, kannst du etwas dranhängen. Wie viel genau passt, zeigt dir am Tag selbst das Limit.']), ['Tageslimit'], ['Warum?', ...WEEK], `day:${d.date}`)
}
/** „Zu anstrengend“ oder „zu leicht“ nach einer Einheit */
function felt(c: Ctx): Reply | null {
  const a = c.p.last, easy = / (leicht|einfach|locker|langweilig) /.test(c.s)
  if (!a || a.date < addDaysIso(c.p.day, -1)) return null
  const when = a.date === c.p.day ? 'Die Einheit von heute' : 'Die Einheit von gestern', hard = isHard(a), next = c.w.days.find((d) => isHardKind(d.kind) && !d.done)
  if (easy) return say(join([`${when} war nach den Zonenzeiten ${hard ? 'hart, für dich also gut zu schaffen' : 'locker, und so war sie auch gedacht'}.`, next ? `Mehr Reiz kommt ${at(c, next)}: ${sessionWord(next)}.` : null, hard ? null : 'Lockere Einheiten dürfen sich leicht anfühlen.']), ['Zonenzeiten dieser Einheit'])
  const t = join([`${when} war nach den Zonenzeiten ${hard ? 'hart' : 'nicht hart'}.`, hard ? null : 'Dass sie sich trotzdem schwer angefühlt hat, nehme ich ernst.', 'Dein Gefühl zählt mit.'])
  return next ? { ...ask(`${t} Soll ich die nächste harte Einheit ${at(c, next)} lieber locker machen?`, [{ day: next.date, a: 'easy' }]), data: ['Zonenzeiten dieser Einheit'] } : say(`${t} Hart ist in den nächsten Tagen ohnehin nichts geplant.`, ['Zonenzeiten dieser Einheit'])
}

/* ---------------- Was wäre, wenn ---------------- */
const word = (x: string) => NUM[x] ?? +x
function whatIf(c: Ctx): Reply | null {
  const { s } = c, next = ['Wie fit bin ich?', 'Plane meine Woche.'], data = ['gleiche Formel wie die Fitnesspunkte in Intervals, keine Vorhersage deiner Leistung']
  const stop = / (pause|nicht (trainiere|trainier|fahre|laufe)|nichts mache|aufhoere|aufhoer|kein training|aussetze|krank (bin|werde)) /.test(s), w = / (\d+|eine|ein|einen|zwei|drei|vier|sechs) (wochen?|tage?n?|monate?) /.exec(s)
  if (stop) {
    const k = w ? (word(w[1]) || ({ eine: 1, einen: 1, sechs: 6 } as Record<string, number>)[w[1]] || 1) * (w[2][0] === 'w' ? 7 : w[2][0] === 'm' ? 30 : 1) : / aufhoer/.test(s) ? 84 : 1
    if (/ (krank|fieber) /.test(s)) return say('Dann fällt das Training weg, bis du gesund bist, und danach plane ich vorsichtig wieder ein. Sag mir einfach Bescheid, wenn es so weit ist. Ein paar verlorene Tage machen kaum etwas aus.', ['Faustregel, nicht aus deinen Daten'], next, 'sick')
    if (k <= 3) return say('Kaum etwas. Ein paar freie Tage kosten dich keine messbare Ausdauer, und oft tun sie gut. Den Plan ordne ich danach neu.', ['Faustregel, nicht aus deinen Daten'], next, 'rest')
    const b = c.data && whatIfBase(c.data.activities, c.data.wellness, c.p.day), n = Math.min(12, Math.round(k / 7)), p = b && n ? project(b, 0) : null
    return say(join([p ? `Deine Fitnesspunkte würden von ${f0(p[0])} auf ungefähr ${f0(p[n])} sinken.` : 'Die Fitnesspunkte würden sinken.', k <= 14 ? 'Von der Ausdauer geht in so kurzer Zeit nur wenig verloren.' : 'In einer kleinen Studie mit gut Trainierten sank die VO2max nach drei Wochen ganz ohne Training um etwa 7 %.', 'Hältst du zwei kurze Einheiten pro Woche mit etwas Tempo, bleibt deutlich mehr erhalten.', 'Danach plane ich den Einstieg vorsichtig.']), [...data, 'Coyle 1984, doi 10.1152/jappl.1984.57.6.1857', 'Spiering 2021, doi 10.1519/JSC.0000000000003964'], next, 'rest')
  }
  const h = / (\d+|zwei|drei|vier|sechs)( einhalb|[.,]5)? (stunden|std|h) /.exec(s), km = / (\d+) (km|kilometer) /.exec(s)
  if (h && / (woche|woechentlich) /.test(s)) {
    const b = c.data && whatIfBase(c.data.activities, c.data.wellness, c.p.day), x = word(h[1]) || 6
    if (!b) return say('Dafür habe ich zu wenige Einheiten aus den letzten drei Monaten.', [], next, 'progress')
    const p = project(b, x)
    return say(join([`Mit ${f0(x)} Stunden pro Woche lägen deine Fitnesspunkte in vier Wochen bei etwa ${f0(p[4])} und in zwölf bei ${f0(p[12])}, heute sind es ${f0(p[0])}.`, `Zuletzt waren es ${f1(b.hours)} Stunden pro Woche.`, x > b.hours * 1.3 ? 'Das wäre ein großer Sprung, steigere lieber in kleinen Schritten.' : null, 'Wie viel schneller du davon wirst, sagt die Rechnung nicht.']), data, next, 'progress')
  }
  const ride = / (rad|fahre|fahr|radfahre) /.test(s), run = / (laufe|lauf|jogge) /.test(s)
  if ((h || km) && (ride || run)) {
    const l = c.limits?.find((x) => x.sport === (run ? 'run' : 'ride')), v = h ? (word(h[1]) || 6) * 60 + (h[2] ? 30 : 0) : +km![1], max = l ? (h ? l.maxMin : l.unit === 'km' ? l.max : null) : null
    if (!l || max == null) return say('Dafür habe ich heute kein passendes Limit zum Vergleichen. Entscheide nach Gefühl und bleib locker.', [], next, 'limit')
    return say(v <= max ? 'Das liegt in deinem Rahmen für heute. Bleib dabei locker, dann passt es zur Woche.' : `Das wäre mehr, als ich dir heute empfehle. Dein Limit liegt bei ${l.unit === 'km' ? `${f1(l.max)} km` : `${f0(l.max)} Minuten`}. Einmal mehr ist kein Drama, danach würde ich einen ruhigen Tag einplanen.`, [l.why, 'Tageslimit aus deinen letzten Wochen'], next, 'limit')
  }
  if (run && / (jeden tag|taeglich) /.test(s)) return say('Davon rate ich dir im Moment ab. Sehnen und Knochen brauchen länger als die Ausdauer, um sich anzupassen, und dafür sind Tage ohne Laufen wichtig. Zwischendurch passt das Rad gut. Steigere lieber langsam die Zahl der Lauftage.', ['Faustregel, nicht aus deinen Daten'], next, 'limit')
  return null
}

/* ---------------- Ziele ---------------- */
function rideGoal(c: Ctx, km: number): Reply {
  const l = (c.data?.activities ?? []).filter((a) => SPORT_RE.ride.test(a.type) && a.distanceM && a.date > addDaysIso(c.p.day, -84) && a.date <= c.p.day), max = Math.max(0, ...l.map((a) => a.distanceM! / 1000)), data = [`${l.length} Fahrten in zwölf Wochen`, 'Faustregel, nicht aus Studien'], next = ['Plane meine Woche.', 'Wie werde ich am Rad besser?']
  if (!max) return say('In den letzten zwölf Wochen finde ich keine Fahrt mit Strecke. Fang mit kurzen, lockeren Fahrten an, dann kann ich das einschätzen.', data, next, 'race')
  const n = Math.ceil(Math.log((km * 0.75) / max) / Math.log(1.1))
  return say(join([`Deine längste Fahrt der letzten zwölf Wochen hatte ${f0(max)} km.`, max >= km ? 'Die Strecke hast du also schon drauf.' : n <= 0 ? `Nach einer groben Faustregel sind ${f0(km)} km damit machbar, wenn du ruhig fährst und genug isst und trinkst.` : `Bis ${f0(km)} km ist das noch ein Stück. Wird die längste Fahrt jede Woche etwa ein Zehntel länger, bist du grob in ${n === 1 ? 'einer Woche' : `${f0(n)} Wochen`} so weit.`, n > 0 && max < km ? 'Das ist eine grobe Rechnung und kein Versprechen.' : null, 'Mit einem Termin unter Fitness, Ziele richte ich den Plan danach aus.']), data, next, 'race')
}
function raceTime(c: Ctx): Reply {
  const { s } = c, [km, name] = / halbmarathon\w* /.test(s) ? [21.0975, 'einen Halbmarathon'] : / marathon\w* /.test(s) ? [42.195, 'einen Marathon'] : / (10|zehn) (km|kilometer) /.test(s) ? [10, '10 km'] : [5, '5 km'], next = ['Plane meine Woche.', 'Wie war mein letzter Lauf?']
  const b = c.data && bestVdot(c.data.activities, c.p.day, c.me?.lthr ?? null), long = Math.max(0, ...(c.data?.activities ?? []).filter((a) => SPORT_RE.run.test(a.type) && a.date > addDaysIso(c.p.day, -84) && a.date <= c.p.day).map((a) => (a.distanceM ?? 0) / 1000))
  if (!b) return say('Eine ehrliche Zeit kann ich dir nicht nennen. Dafür brauche ich einen zügigen Lauf über mindestens 3 km aus den letzten vier Monaten, denn lockere Läufe zeigen nicht, was du kannst.', ['Rechnung nach Daniels und Gilbert, nur aus harten Läufen'], next, 'race')
  return say(join([`Gerechnet aus deinem besten harten Lauf wären das für ${name} ungefähr ${clockS(timeForVdot(b.v, km * 1000))}.`, long < km * 0.6 ? `Dein längster Lauf zuletzt war aber nur ${f1(long)} km. Ohne längere Läufe wirst du die Zeit sehr wahrscheinlich nicht halten.` : 'Das gilt für einen guten Tag auf flacher Strecke.']), [`Grundlage: ${f1((b.act.distanceM ?? 0) / 1000)} km in ${clockS(b.act.durationSec ?? 0)} am ${+b.act.date.slice(8)}.${+b.act.date.slice(5, 7)}.`, 'Rechnung nach Daniels und Gilbert'], next, 'race')
}
function ideal(c: Ctx): Reply {
  const kg = (c.rows ?? []).findLast((r) => r.weight)?.weight ?? null, x = weightClass(kg, c.me?.heightCm, c.me?.age), next = ['Wie viel wiege ich?', 'Wie kann ich abnehmen?']
  if (!x) return say(kg ? 'Dafür brauche ich deine Größe. Trag sie in den Einstellungen unter Ich ein.' : 'Dafür brauche ich dein Gewicht und deine Größe.', [], next, 'weight')
  return say(join([`Bei deiner Größe reicht der Normalbereich von ${f1(x.min)} bis ${f1(x.max)} kg.`, x.off === 0 ? 'Da liegst du drin.' : `Zuletzt waren es ${f1(kg!)} kg, also ${f1(Math.abs(x.off))} kg ${x.off > 0 ? 'darüber' : 'darunter'}.`, 'Der BMI kennt den Unterschied zwischen Muskeln und Fett nicht, der Bauchumfang sagt oft mehr.', x.off < 0 ? 'Sprich das bei Gelegenheit ärztlich an.' : null]), ['BMI 18,5 bis unter 25, letztes gemessenes Gewicht'], next, 'weight')
}

const ASKS = / (kann ich|soll ich|sollte ich|darf ich|muss ich|warum|wieso|was|wann|wie) /
export const PLANTALK: Intent[] = [
  { id: 'whatif', re: / (was (passiert|waere|ist)?( \w+)? ?(wenn|falls)|was wenn|und wenn) ich /, go: whatIf },
  { id: 'racetime', re: / (wie schnell|welche zeit|marathonzeit|halbmarathonzeit|zielzeit\w*|was waere meine \w*zeit|in welcher zeit) /, not: / (war|waren|bin ich (gestern|heute)|letzte\w*) /, go: (c) => (/ (marathon\w*|halbmarathon\w*|5 km|10 km|zehn km|fuenf km|5 kilometer|10 kilometer|zielzeit\w*) /.test(c.s) ? raceTime(c) : null) },
  { id: 'ridegoal', re: / (\d{2,3}) (km|kilometer) /, not: / (war|waren|gestern|lauf\w*|gelaufen|joggen|pro woche|diese woche|letzte\w*|habe|hab|bin) /, go: (c) => { const k = +/ (\d{2,3}) (km|kilometer) /.exec(c.s)![1]; return k >= 30 && / (rad|radfahren|fahren|fahre|tour|schaffe\w*|radtour|will|moechte) /.test(c.s) ? rideGoal(c, k) : null } },
  { id: 'ideal', re: / (wie viel sollte ich wiegen|idealgewicht|normalgewicht|bin ich (zu )?(dick|schwer|uebergewichtig|fett|duenn)|uebergewicht) /, go: ideal },
  { id: 'onlydays', re: / (nur|bloss|ausschliesslich) .*(wochenende|montag|dienstag|mittwoch|donnerstag|freitag|samstag|sonntag|morgen|uebermorgen|heute) /, not: / (warum|minuten|stunde|stunden|km|locker\w*|laufen|radfahren|nicht) /, go: (c) => keep(c, daysIn(c)) },
  { id: 'onlysport', re: / (nur|ausschliesslich|lieber) (noch )?(laufen|radfahren|rad fahren|rad|joggen) /, go: (c) => {
    if (!/ (woche|naechste\w* tage|diese tage) /.test(c.s)) return null
    const to = / (laufen|joggen) /.test(c.s) ? 'run' : 'ride', l = c.w.days.filter((d) => open(d) && d.sport !== 'strength' && d.sport !== to), w = to === 'run' ? 'Laufen' : 'Rad'
    return l.length ? ask(`Dann tausche ich auf ${w}: ${list(l.map((d) => at(c, d)))}.${to === 'run' ? ' Beim Laufen bleiben die Einheiten kürzer, damit nichts überlastet.' : ''} Passt es an einem Tag nicht ins Limit, bleibt er, wie er ist. Soll ich das so machen?`, l.map((d) => ({ day: d.date, a: 'sport' }))) : say(`Bei der Ausdauer steht ohnehin nur ${w} im Plan.`)
  } },
  { id: 'onlyn', re: / nur (noch )?(\d|ein|einmal|zwei|zweimal|drei|dreimal|vier|viermal)( mal| tage?n?| einheiten?| trainings?| x)? /, not: / (minuten|min|stunden?|km|kilometer|warum|habe ich|bin ich|war|waren|naechte|geschlafen) /, go: (c) => { const m = / nur (?:noch )?(\d|ein|einmal|zwei|zweimal|drei|dreimal|vier|viermal) /.exec(c.s); const n = m ? word(m[1]) : 0; return n > 0 && n < 7 && / (woche|trainieren|training|mal|zeit|tage|schaffe|einheiten) | (zweimal|dreimal|einmal|viermal) /.test(c.s) ? onlyN(c, n) : null } },
  { id: 'cant', re: / (kann|schaffe|habe|hab|geht|passt|moechte|will) .*(nicht|keine zeit|kein training|nix|nichts|frei haben) /, go: (c) => (ASKS.test(c.s) || /(verstehe|verstanden|geschlafen|schlafen|gestern|mehr leben)/.test(c.s) || !daysIn(c).length || / (trainiert|geschafft|gemacht|gelaufen|gefahren) /.test(c.s) ? null : drop(c, daysIn(c))) },
  { id: 'dropday', re: / (streich\w*|loesch\w*|entfern\w*|ausfallen|weglassen) /, not: / (gewicht|daten|chat|verlauf|merk\w*|warum) /, go: (c) => (daysIn(c).length ? drop(c, daysIn(c)) : null) },
  { id: 'swapdays', re: / (tausch\w*|wechsel\w*|vertausch\w*) /, go: (c) => { const l = daysIn(c); return l.length === 2 ? swap(c, l) : null } },
  { id: 'lighter', re: / (woche|plan|programm) .*(leichter|lockerer|ruhiger|entspannter|weniger|einfacher) | (leichtere|ruhigere|lockere|entspannte) woche /, not: / (warum|wieso|war|als|letzte\w*|trainiert) /, go: lighter },
  { id: 'harder', re: / (woche|plan|programm) .*(haerter|anstrengender|schwerer|intensiver) | (haertere|intensivere) woche /, not: / (warum|wieso|war|als|letzte\w*) /, go: harder },
  { id: 'longer', re: / (laenger|verlaenger\w*) /, not: / (warum|wieso|schlaf\w*|geschlafen|als|wie|bett|war|soll\w*|kann ich|darf ich) /, go: (c) => (/ (training|einheit|fahrt|lauf|fahren|laufen|trainieren|mach|heute|morgen) /.test(c.s) ? longer(c) : null) },
  { id: 'felt', re: / (war|es war|fand|lief) .*(zu |viel zu |sehr |echt |total )(anstrengend|hart|schwer|krass|heftig|leicht|einfach|locker|langweilig) /, not: /^ (war|ist) | (warum|wieso|woche) /, go: felt },
  { id: 'aborted', re: / (abgebrochen|aufgehoert|aufgegeben|nicht durchgehalten|nicht zu ende) /, not: / (rauchen|trinken|arbeit|job|warum) /, go: (c) => { const n = c.w.days.find((d) => isHardKind(d.kind) && !d.done); const t = 'Abbrechen ist völlig in Ordnung, wenn es sich nicht gut angefühlt hat. Gezählt wird, was du gemacht hast. Nachholen musst du nichts. Waren es Schmerzen, Schwindel oder Druck in der Brust, sag es mir bitte genau.'; return n ? ask(`${t} Soll ich die nächste harte Einheit ${at(c, n)} vorsichtshalber locker machen?`, [{ day: n.date, a: 'easy' }]) : say(t) } },
  { id: 'twice', re: / (zweimal|zwei mal|2 mal|2x|doppelt|nochmal|noch mal|noch eine einheit|zwei einheiten) /, not: / (woche|geschlafen|nur) /, go: (c) => { if (!/ (heute|am tag|an einem tag|am selben tag) /.test(c.s) || !/ (kann|darf|soll|sollte|gut|schlimm|ok|okay) /.test(c.s)) return null; const d = c.w.days[0], l = c.limits?.filter((x) => x.maxMin > 0).map((x) => `${x.sport === 'run' ? 'Laufen' : x.sport === 'ride' ? 'Rad' : 'Gehen'} ${x.unit === 'km' ? `${f1(x.max)} km` : `${f0(x.max)} Minuten`}`) ?? []; return say(join(['Möglich ist das, wenn beides zusammen im Limit bleibt und höchstens eine Einheit hart ist. Ein paar Stunden Pause dazwischen und etwas zu essen helfen.', d.done ? 'Für heute hast du schon trainiert, mehr als etwas Lockeres würde ich nicht dranhängen.' : null, l.length ? `Dein Limit für heute: ${list(l)}.` : null, 'Nötig ist es nicht, lieber verteilst du es auf zwei Tage.']), ['Tageslimit', 'Faustregel, nicht aus deinen Daten'], ['Was soll ich heute trainieren?', ...WEEK], 'limit') } },
  { id: 'missedwhich', re: / (ausgelassen|ausgefallen|geschwaenzt|nicht trainiert|nicht geschafft) /, not: / (wochen|monate) /, go: (c) => { const d = / gestern /.test(c.s) ? addDaysIso(c.p.day, -1) : / heute /.test(c.s) ? c.p.day : null, a = d && (c.data?.activities ?? []).find((x) => x.date === d && isSession(x)); return a ? say(`${d === c.p.day ? 'Von heute' : 'Von gestern'} sehe ich eine Einheit mit ${f0((a.durationSec ?? 0) / 60)} Minuten. Meinst du einen anderen Tag, oder war etwas anderes geplant?`, ['Einheiten aus Intervals'], ['Wie lief meine Woche?', 'Plane meine Woche.'], 'session') : null } },
]
