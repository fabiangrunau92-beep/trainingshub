/**
 * Alltagsfragen an den Coach: Überblick, Rückblick, Limits, Zeit, Begriffe, Gewohnheiten, kurze Nachfragen und Wissen.
 *
 * Gleiche Regeln wie coach/dialog: feste Muster, Zahlen nur aus Bild und Plan, Faustregeln heißen so, Studien kommen mit
 * Quelle aus der geprüften Sammlung lib/facts. Hier steht keine zweite Empfehlung: Was heute dran ist, sagt immer der Plan.
 * Die Liste wird erst beim Antworten gelesen, deshalb dürfen sich dialog und talk gegenseitig benutzen.
 */
import { stabWeek } from './stability'
import { FACTS, type Fact } from '../lib/facts'
import { addDaysIso, type Activity } from '../utils/biometricsEngine'
import { normalize } from '../utils/ask'
import { word } from '../utils/reportCoach'
import { fmtLimit, type Limit } from '../utils/limits'
import { SPORT_RE } from '../utils/sport'
import { has, type FindingId } from './coachEngine'
import { aboutDay, big, change, dayIn, f0, f1, improve, join, progress, recovery, rhr, sensible, strained, tell, today, top, v, week, why, type Ctx, type Intent, type Reply } from './dialog'
import { isCardio, isHard, isSession } from './performance'
import { allToday, weekCompare } from './values'
import { isHardKind, minFor, type PlanKind } from './sessions'
import { brakeText, brief, explain, rel, reviewText, say, sessionWord, whyDay } from './voice'
import { HARD_GAP, MAX_RUN, type PlanDay } from './weekPlan'

const r = (topic: string, text: string, next: string[], data: string[] = [], actions?: Reply['actions']): Reply => ({ topic, text, data, next, ...(actions?.length ? { actions } : {}) })
const RULE = 'Faustregel, nicht aus deinen Daten'
const fact = (id: string) => FACTS.find((f) => f.id === id)!
export const cite = (f: Fact) => (f.src ? `${f.src.by} ${f.src.y}, doi ${f.src.doi}` : 'Grundwissen')
/** geprüfter Satz aus der Sammlung, unverändert */
const facts = (...ids: string[]) => ({ text: ids.map((i) => fact(i).t).join(' '), data: ids.map((i) => cite(fact(i))) })

const sportIn = (s: string): 'run' | 'ride' | null => (/ (lauf\w*|jogg\w*|gelaufen|renn\w*) /.test(s) ? 'run' : / (rad|radel\w*|radfahr\w*|fahrrad|fahren|fahre|gefahren|rolle|rollentrainer|bike|zwift) /.test(s) ? 'ride' : null)
const mins = (l: Activity[]) => l.reduce((s, a) => s + (a.durationSec ?? 0) / 60, 0)
const hours = (m: number) => (m < 60 ? `${f0(m)} Minuten` : m < 65 ? 'eine Stunde' : `${f1(m / 60)} Stunden`)
const acts = (c: Ctx, from: string, to: string) => (c.data?.activities ?? []).filter((a) => a.date >= from && a.date <= to && isSession(a)).sort((a, b) => a.start.localeCompare(b.start))
const noun = (a: Activity) => (SPORT_RE.run.test(a.type) ? 'gelaufen' : SPORT_RE.ride.test(a.type) ? 'Rad gefahren' : 'Krafttraining')
const list = (l: string[]) => (l.length < 2 ? l.join('') : `${l.slice(0, -1).join(', ')} und ${l.at(-1)}`)
const nextHard = (c: Ctx) => c.w.days.find((d) => isHardKind(d.kind) && !d.done)
const wasTopic = (c: Ctx) => (c.last?.startsWith('f:') ? has(c.p, c.last.slice(2) as FindingId) : undefined)

/** Was war an einem vergangenen Tag? */
function pastDay(c: Ctx, d: string): Reply {
  const l = acts(c, d, d), t = big(rel(d, c.p.day))
  if (!l.length) return r('session', `${t} finde ich kein Training von dir.${v(c, 'pd', [' Ein freier Tag ist nichts Schlechtes.', ' Nachholen musst du nichts.'])}`, ['Was soll ich heute trainieren?', 'Wie lief meine Woche?'], ['Einheiten aus Intervals'])
  const hard = l.some(isHard)
  return r('session', `${t}: ${list(l.map((a) => `${f0((a.durationSec ?? 0) / 60)} Minuten ${noun(a)}`))}.${l.some(isCardio) ? (hard ? ' Nach den Zonenzeiten war das eine harte Einheit.' : l.every((a) => !isCardio(a) || a.hrZoneSecs || a.powerZoneSecs) ? ' Nach den Zonenzeiten war das nicht hart.' : '') : ''}`, ['Was soll ich heute trainieren?', 'Wie lief meine Woche?'], ['Einheiten und Zonenzeiten aus Intervals'])
}

/** Rückblick auf diese oder die letzte Kalenderwoche, verglichen mit denselben Tagen der Woche davor */
function pastWeek(c: Ctx): Reply {
  const day = c.p.day, wd = (new Date(day + 'T12:00:00Z').getUTCDay() + 6) % 7
  const old = / (letzte\w*|vorige\w*|vergangene\w*) /.test(c.s)
  const from = addDaysIso(day, -wd - (old ? 7 : 0)), to = old ? addDaysIso(from, 6) : day
  const now = acts(c, from, to), before = acts(c, addDaysIso(from, -7), addDaysIso(to, -7))
  const name = old ? 'Letzte Woche' : 'Diese Woche', next = ['Plane meine Woche.', 'Was läuft gerade gut?', 'Was sollte ich verbessern?']
  const data = [`Training vom ${+from.slice(8)}.${+from.slice(5, 7)}. bis ${+to.slice(8)}.${+to.slice(5, 7)}., verglichen mit denselben Wochentagen davor`]
  if (!now.length) return r('session', join([`${name} finde ich ${old ? '' : 'bisher '}kein Training.`, !old && nextLine(c)]), next, data)
  const m = mins(now), b = mins(before), hard = now.filter(isHard).length, zoned = now.some((a) => isCardio(a) && (a.hrZoneSecs || a.powerZoneSecs))
  const cmp = !before.length ? '' : m > b * 1.15 ? ` Das ist mehr als in der Woche davor${old ? '' : ' bis zum gleichen Tag'}.` : m < b * 0.85 ? ` Das ist weniger als in der Woche davor${old ? '' : ' bis zum gleichen Tag'}.` : ' Das ist ungefähr so viel wie in der Woche davor.'
  const sports = (['run', 'ride', 'strength'] as const).map((k) => [k, now.filter((a) => SPORT_RE[k].test(a.type)).length] as const).filter(([, n]) => n)
  const mix = sports.map(([k, n]) => `${n === 1 ? 'einmal' : `${word(n)}mal`} ${k === 'run' ? 'Laufen' : k === 'ride' ? 'Radfahren' : 'Kraft'}`)
  return r('session', join([`${name} ${now.length === 1 ? 'war es' : 'waren es'} ${old ? '' : 'bisher '}${now.length === 1 ? 'eine Einheit' : `${word(now.length)} Einheiten`} mit zusammen ${hours(m)}, nämlich ${list(mix)}.${cmp}`, zoned && (hard ? `${hard === 1 ? 'Eine Einheit war' : `${big(word(hard))} Einheiten waren`} nach den Zonenzeiten hart.` : 'Nach den Zonenzeiten war nichts Hartes dabei.'), !old && reviewText(c.w)]), next, data)
}
const nextLine = (c: Ctx) => { const d = c.w.days.find((x) => x.kind !== 'rest' && !x.done); return d ? `Als Nächstes plane ich ${rel(d.date, c.p.day)}: ${sessionWord(d)}.` : '' }

/** Obergrenze für heute oder einen Plantag */
function limit(c: Ctx): Reply {
  const sp = sportIn(c.s), d = dayIn(c.s, c.p.day) ?? c.p.day, next = ['Was soll ich heute trainieren?', 'Plane meine Woche.']
  const pd = c.w.days.find((x) => x.date === d)
  if (d !== c.p.day) return pd?.maxKm != null && sp !== 'ride' ? r(`day:${d}`, `${big(rel(d, c.p.day))} höchstens ${f1(pd.maxKm)} km Laufen. Die Grenze rechne ich an dem Tag mit deinen Werten neu.`, next, ['deine Läufe der letzten Wochen']) : aboutDay(c, d)
  const l = (c.limits ?? []).filter((x) => !sp || x.sport === sp)
  if (!l.length) return r('limit', 'Dafür fehlen mir gerade Werte.', next)
  const one = (x: Limit) => {
    const n = x.sport === 'run' ? 'Laufen' : 'Radfahren', left = x.max - x.done
    if (x.state === 'pause' || x.max === 0) return `${n}: heute besser gar nicht. ${x.why}`
    if (x.state === 'over') return `${n}: Du bist mit ${fmtLimit(x.done, x.unit)} schon über meiner Obergrenze von ${fmtLimit(x.max, x.unit)}. Für heute reicht es.`
    if (x.state === 'done') return `${n}: Die Obergrenze von ${fmtLimit(x.max, x.unit)} ist erreicht, mehr würde ich heute nicht machen.`
    return `${n}: höchstens ${fmtLimit(x.max, x.unit)}${x.done > 0 ? `, davon hast du schon ${fmtLimit(x.done, x.unit)} gemacht, also bleiben ${fmtLimit(left, x.unit)}` : ''}.`
  }
  const same = l.length > 1 && l.every((x) => x.state === 'pause' && x.why === l[0].why)
  return r('limit', join([same ? `Heute besser gar nicht. ${l[0].why}` : l.map(one).join(' '), !same && l.some((x) => x.state === 'ok' || x.state === 'near') && 'Das ist eine Obergrenze und kein Ziel.']), next, l.map((x) => x.why))
}

const WORDS: Record<string, number> = { ein: 1, eine: 1, einer: 1, zwei: 2, drei: 3, vier: 4, fuenf: 5 }
/** verfügbare Minuten in der Frage */
export function minutesIn(s: string): number | null {
  const half = / (halbe|halben) (stunde|std) /.test(s)
  const m = / (\d+|eine|ein|einer|zwei|drei|vier|fuenf)( einhalb)? (min|minuten|minute|h|std|stunde|stunden) /.exec(s)
  if (/ (anderthalb|eineinhalb) (stunden|std) /.test(s)) return 90
  if (!m) return half ? 30 : / dreiviertelstunde /.test(s) ? 45 : / viertelstunde /.test(s) ? 15 : null
  const n = WORDS[m[1]] ?? +m[1]
  return /^min/.test(m[3]) ? n : Math.round((n + (m[2] ? 0.5 : 0)) * 60)
}
function time(c: Ctx, have: number): Reply {
  const d = c.w.days.find((x) => x.date === (dayIn(c.s, c.p.day) ?? c.p.day)) ?? c.w.days[0], t = rel(d.date, c.p.day), next = ['Was soll ich heute trainieren?', 'Plane meine Woche.']
  if (d.done || d.kind === 'rest') return aboutDay(c, d.date)
  const topic = `day:${d.date}`
  if (have >= d.minutes) return r(topic, `${have >= d.minutes + 30 ? 'Das reicht gut.' : 'Das passt.'} ${big(t)} plane ich ${sessionWord(d)}.${have >= d.minutes + 30 ? ' Die restliche Zeit musst du nicht füllen, der Umfang passt so in deine Woche.' : ''}`, ['Wie läuft die Einheit ab?', ...next], ['Wochenplan'])
  const short = Math.round(d.minutes / 2 / 5) * 5
  if (isHardKind(d.kind) && d.sport !== 'strength' && d.sport && have < minFor(d.kind, d.sport)) return r(topic, `Für ${d.title} sind ${f0(have)} Minuten zu knapp, allein Aufwärmen und Ausklang brauchen ihren Platz. Nimm die Zeit lieber für etwas Lockeres, den harten Tag lege ich dann neu.`, next, [RULE], [{ t: 'Ja, locker machen', do: 'edit', day: d.date, a: 'easy' }])
  return r(topic, `Geplant sind ${d.minutes} Minuten. ${have >= short - 5 ? 'Ich kann die Einheit auf gut die Hälfte kürzen.' : 'Dann mach einfach so viel, wie geht, und lass es locker angehen.'} ${v(c, 'short', ['Kurz zählt auch.', 'Eine kurze Einheit ist besser als eine verschobene.', 'Regelmäßig ist wichtiger als lang.'])}`, next, ['Wochenplan'], have >= short - 5 ? [{ t: 'Ja, kürzen', do: 'edit', day: d.date, a: 'short' }] : undefined)
}

/** Ablauf einer geplanten Einheit */
function steps(c: Ctx, d: PlanDay | undefined): Reply {
  if (!d) return r('week', 'In den nächsten sieben Tagen steht so eine Einheit nicht im Plan.', ['Plane meine Woche.'], ['Wochenplan'])
  const t = c.targets(d)
  return r(`day:${d.date}`, join([`${big(rel(d.date, c.p.day))}: ${d.title}, ${d.minutes} Minuten.`, d.parts.length > 0 && `${d.parts.map((x) => big(x)).join('. ')}.`, (t.watt || t.hr) && `Richte dich dabei nach ${t.watt ?? t.hr}${isHardKind(d.kind) ? ' in den harten Abschnitten' : ''}.`, d.sport === 'ride' && 'Für Zwift kannst du die Einheit im Trainingskalender eintragen, dort stehen auch andere Abläufe zur Wahl.']), ['Warum?', 'Mach es kürzer.'], [...t.notes, 'Aufbau nach üblichen Formen (Faustregel)'])
}

function zoneFor(c: Ctx): Reply {
  const hard = / (hart\w*|intervall\w*|schnell\w* einheit) /.test(c.s), sp = sportIn(c.s) ?? c.w.days.find((d) => d.sport === 'run' || d.sport === 'ride')?.sport ?? 'ride'
  const kind: PlanKind = hard ? 'intervals' : 'easy', t = c.targets({ ...c.w.days[0], kind, sport: sp })
  const parts = [t.hr && `beim Puls ${t.hr.replace(/^bis (\d+) Schläge$/, 'höchstens $1 Schläge')}`, t.watt, t.pace].filter(Boolean) as string[]
  const n = `${hard ? 'Harte Abschnitte' : 'Locker'} ${sp === 'run' ? 'beim Laufen' : 'auf dem Rad'}`
  return r('zones', parts.length ? `${n} heißt bei dir: ${list(parts)}. ${hard ? 'Der Puls hinkt am Anfang hinterher, also nicht gleich überziehen.' : 'Die einfachste Probe ist Reden: Ganze Sätze müssen dabei gehen.'}` : `${n} kann ich dir nicht in Zahlen sagen, dafür fehlen Zonen in Intervals. ${hard ? 'Hart heißt, dass nur noch einzelne Worte gehen.' : 'Locker heißt, dass du in ganzen Sätzen reden kannst.'}`, ['Was ist Zone 2?', 'Was soll ich heute trainieren?'], [...t.notes, 'deine Zonen aus Intervals'])
}

/** Was ist seit gestern anders? */
function sinceYesterday(c: Ctx): Reply {
  const w = (d: string) => c.data?.wellness.find((x) => x.date === d), a = w(c.p.day), b = w(addDaysIso(c.p.day, -1))
  const row = (n: string, x: number | null | undefined, y: number | null | undefined, u: string, k = 1) => (x != null && y != null ? `${n} ${f1(x / k)} ${u} (gestern ${f1(y / k)})` : null)
  const l = [row('Schlaf', a?.sleepSecs, b?.sleepSecs, 'Stunden', 3600), row('HRV', a?.hrv, b?.hrv, 'ms'), row('Ruhepuls', a?.restingHR, b?.restingHR, 'Schläge')].filter(Boolean) as string[]
  return r('recovery', l.length ? `${l.join(', ')}. Solche Unterschiede von einem Tag auf den nächsten sind normal. Mehr sagt der Vergleich mit deinem Schnitt.` : 'Dafür fehlen Werte von heute oder gestern.', ['Wie ist meine Erholung?', 'Was soll ich heute trainieren?'], ['Tageswerte von heute und gestern'])
}

/** „Was kann ich dagegen tun?“ zum letzten Thema */
function remedy(c: Ctx): Reply {
  const f = wasTopic(c) ?? top(c.p, 1, (x) => x.tone === 'warn')[0], next = ['Plane meine Woche.', 'Was soll ich heute trainieren?']
  if (!f) return c.last === 'perf' || c.last === 'progress' || c.last === 'improve' ? improve(c) : r(c.last ?? 'none', 'Im Moment sehe ich nichts, wogegen du etwas tun müsstest.', next)
  const t = `f:${f.id}`, n = nextHard(c)
  if (f.area === 'schlaf') return r(t, join([c.bed && `Geh heute möglichst gegen ${c.bed} Uhr ins Bett.`, 'Koffein am Nachmittag weglassen und das Handy früher weglegen sind zwei einfache Versuche.', 'Solange die Nächte kurz sind, würde ich nichts Hartes erzwingen.']), ['Wie schlafe ich besser?', ...next], [cite(fact('drake13')), cite(fact('chang15')), ...f.data])
  if (f.area === 'körper') return r(t, join(['Steuern lassen sich solche Werte nicht direkt.', 'Was du in der Hand hast: ein paar ruhige Tage, genug Schlaf, kein Alkohol am Abend.', n ? `Die nächste harte Einheit liegt deshalb erst ${rel(n.date, c.p.day)}, und auch das prüfe ich jeden Morgen neu.` : 'Etwas Hartes steht in den nächsten Tagen nicht im Plan.']), next, ['Pietilä 2018, doi 10.2196/mental.9519', ...f.data])
  if (f.area === 'belastung' && f.id !== 'gap' && f.id !== 'loaddrop') return r(t, `Ein paar Tage weniger machen, dann beruhigt sich das von selbst. Mein Plan rechnet das schon ein.${n ? ` Hart wird es wieder ${rel(n.date, c.p.day)}.` : ''}`, next, [RULE, ...f.data])
  return f.area === 'leistung' || f.area === 'belastung' ? improve(c) : r(t, explain(f, c.p), next, f.data)
}

const SKY = ['Was soll ich heute trainieren?', 'Plane meine Woche.']
/** kurze Erklärungen; Werte der App so, wie METRIKEN.md sie beschreibt */
const TERMS: [RegExp, string, string[]?][] = [
  [/ (sweet spot|sweetspot) /, 'Sweet Spot ist zügiges Fahren knapp unter deiner Schwelle, etwa bei 88 bis 94 % davon. Anstrengend, aber über längere Abschnitte durchzuhalten.', ['übliche Definition, so steht sie auch im Plan']],
  [/ (vo2max intervalle|vo2 max intervalle|intervalle|intervalltraining) /, 'Intervalle sind kurze harte Abschnitte mit lockeren Pausen dazwischen. So kommst du auf mehr harte Minuten, als du am Stück schaffen würdest. Ein bis zwei solcher Einheiten pro Woche gelten als genug.', [RULE]],
  [/ (tempodauerlauf|tempolauf|schwellentraining) /, 'Das ist Laufen in zügigem, aber noch kontrolliertem Tempo, meist in Abschnitten von 5 bis 15 Minuten. Reden geht dabei nur noch in kurzen Sätzen.', [RULE]],
  [/ (grundlage|grundlagentraining|ga1|locker|lockeres training) /, 'Locker heißt, dass du dich dabei in ganzen Sätzen unterhalten kannst. Das sind Zone 1 und 2. Es ermüdet wenig, deshalb kannst du davon am meisten machen.', [RULE]],
  [/ (hrv|herzfrequenzvariabilitaet|herzratenvariabilitaet) /, 'Die HRV misst, wie stark die Abstände zwischen deinen Herzschlägen schwanken. Wichtig ist nur der Vergleich mit dir selbst über mehrere Tage, ein einzelner Wert sagt wenig.', ['Plews 2014, doi 10.1123/ijspp.2013-0455', 'Buchheit 2014, doi 10.3389/fphys.2014.00073']],
  [/ (ruhepuls) /, 'Der Ruhepuls ist dein Puls in völliger Ruhe, gemessen meist im Schlaf. Bei jedem Menschen ist er recht stabil, deshalb fallen Abweichungen von deinem eigenen Schnitt auf.', ['Quer 2020, doi 10.1371/journal.pone.0227709']],
  [/ (erholungswert|erholung|recovery) /, 'Der Erholungswert ist eine Schätzung aus HRV, Ruhepuls und Schlaf, jeweils verglichen mit deinem üblichen Bereich. Solche Gesamtwerte sind kaum geprüft. Nimm ihn als Hinweis, dein Gefühl zählt mit.', ['Doherty 2025, doi 10.1515/teb-2025-0001', 'Saw 2016, doi 10.1136/bjsports-2015-094758']],
  [/ (tageslast|strain) /, 'Die Tageslast geht von 0 bis 21 und fasst Training und Schritte eines Tages zusammen. Nach oben wird es immer schwerer, noch mehr Punkte zu sammeln.', ['Rechenweg im Reiter Training']],
  [/ (trainingslast|load|last) /, 'Die Trainingslast zählt, wie lang und wie hart eine Einheit war. Eine Stunde an deiner Schwelle entspricht ungefähr 100 Punkten.', ['übliche Skala, wie in Intervals']],
  [/ (schlafkonto|schlafschuld) /, 'Das Schlafkonto zählt zusammen, wie viel Schlaf dir in den letzten sieben Nächten gegenüber deinem Bedarf gefehlt hat. Es ist eine Rechnung, kein Messwert.', ['Schlafdauer und Schlafbedarf']],
  [/ (kadenz|trittfrequenz|schrittfrequenz) /, 'Die Kadenz zählt Schritte oder Kurbelumdrehungen pro Minute. Eine Zahl, die für alle richtig ist, gibt es nicht.', [RULE]],
  [/ (taper|tapering|wettkampfvorbereitung) /, 'Tapern heißt, vor einem Wettkampf den Umfang zu senken und die Intensität zu halten. In einer Auswertung vieler Studien brachten zwei Wochen mit etwa halbem Umfang im Mittel am meisten.', ['Bosquet 2007, doi 10.1249/mss.0b013e31806010e0']],
  [/ (regenerationswoche|entlastungswoche) /, 'In einer Regenerationswoche trainierst du bewusst weniger, damit du die Wochen davor verarbeiten kannst. Alle paar Wochen ist eine übliche Faustregel.', [RULE]],
  [/ (zonen|pulszonen|trainingszonen) /, 'Zonen teilen die Anstrengung in Stufen, meist fünf: 1 und 2 sind locker, 3 ist zügig, 4 liegt um die Schwelle, 5 ist sehr hart.', ['allgemeines Trainingswissen, deine Grenzen stehen im Reiter Training']],
]

export const MORE: Intent[] = [
  { id: 'dizzy', re: / (schwindel\w*|schwindlig|benommen|herz (stolpert|rast|setzt aus|stolpern)|herzstolpern|herzaussetzer) /, go: () => r('chest', 'Dann heute bitte kein Training. Kommen Druck in der Brust, Atemnot oder Ohnmacht dazu, ruf die 112. Auch wenn es wieder weggeht, lass es ärztlich abklären, bevor du wieder anstrengend trainierst.', []) },
  { id: 'headache', re: / (kopfschmerz\w*|kopfweh|kopf tut weh|migraene) /, go: () => r('sick', 'Dann heute nichts Hartes. Woher die Kopfschmerzen kommen, kann ich nicht beurteilen. Sind sie plötzlich und sehr stark oder kommen Fieber, ein steifer Nacken, Sehstörungen, Lähmungen oder ein Sturz dazu, hol sofort ärztliche Hilfe, im Notfall über die 112.', ['Ich bin krank', 'Was soll ich heute trainieren?']) },
  { id: 'meds', re: / (medikament\w*|tabletten|antibiotik\w*|betablocker|blutdrucksenker|operation|operiert|impfung|geimpft|schwanger\w*) /, go: () => r('sick', 'Ob du damit trainieren kannst, gehört in ärztliche Hände oder in die Apotheke, das kann ich nicht beurteilen. Bis das geklärt ist, würde ich nichts Anstrengendes machen.', ['Lieber frei.', 'Plane meine Woche.'], ['keine Daten, das ist eine medizinische Frage']) },
  { id: 'mydata', re: / (meine|alle|die) (\w+ )?(werte|daten|messwerte) /, not: / (warum|wieso|falsch|stimm\w*|normal|gut|schlecht|woher|erklaer\w*|bedeut\w*|gestern|letzte\w*|loesch\w*|speicher\w*) /, go: allToday },
  { id: 'weekcmp', re: / vergleich\w* .*woche| (besser|schlechter|anders) als (letzte\w*|vorige\w*|in der letzten) woche | (diese|dieser) woche (mit|gegen|und) (der )?(letzte\w*|vorige\w*) /, go: weekCompare },
  { id: 'pulsehigh', re: / mein puls (\w+ ){0,3}(hoch|hoeher|erhoeht|niedrig) /, not: / (beim|im|waehrend) /, go: rhr },
  { id: 'stresslevel', re: / (wie (viel|hoch|stark|war)|zeig\w*) (\w+ ){0,2}stress\w* /, go: () => r('none', 'Den Stress schätzt die App aus Puls und Schritten. Die Kurve steht im Reiter Erholung unter „Stress im Tagesverlauf“. Hier im Gespräch habe ich diesen Wert nicht.', ['Ich bin gestresst', 'Wie ist meine Erholung?']) },
  { id: 'adhere', re: / (halte|hielt|halt) ich .*plan |an den plan gehalten/, go: (c) => { const l = c.w.review; return r('week', !l.length ? 'Aus den letzten drei Tagen habe ich keinen gespeicherten Plan zum Vergleichen.' : reviewText(c.w) ?? 'In den letzten drei Tagen hast du es so gemacht, wie es geplant war.', ['Plane meine Woche.', 'Und morgen?'], ['gespeicherter Plan der letzten drei Tage gegen deine Einheiten']) } },
  { id: 'enoughmin', re: / (reichen|reicht|genug|genuegt|genuegen|bringen) /, go: (c) => { const m = minutesIn(c.s), d = c.w.days[0]; return !m ? null : r('today', join(['Auch kurze Einheiten zählen, wenn du sie regelmäßig machst.', d.done ? 'Für heute hast du schon trainiert.' : d.kind === 'rest' ? 'Heute ist sowieso Pause geplant.' : m >= d.minutes ? `Für heute sind ${f0(d.minutes)} Minuten geplant, das reicht also.` : `Geplant sind heute ${f0(d.minutes)} Minuten. Ich kann die Einheit kürzen.`]), ['Mach es kürzer.', 'Was soll ich heute trainieren?'], [RULE, 'Wochenplan']) } },
  { id: 'recoverhow', re: / (was|wie) .*(gut fuer|hilft|foerder\w*|unterstuetz\w*|schneller|besser) .*(regeneration|erholung|erholen|regenerier\w*) /, not: / (warum|wieso|meine erholung) /, go: (c) => r('recovery', join(['Am wichtigsten sind genug Schlaf und lockere Tage nach harten. Das kannst du selbst steuern.', c.p.sleep.d7 != null && (c.p.sleep.d7 < c.p.sleep.goal - 0.5 ? `Beim Schlaf ist bei dir noch Luft: zuletzt ${f1(c.p.sleep.d7)} Stunden im Schnitt, dein Ziel sind ${f1(c.p.sleep.goal)}.` : 'Beim Schlaf bist du zurzeit nah an deinem Ziel.'), 'Alkohol am Abend stört den Schlaf. Dehnen und Ähnliches kannst du machen, wenn es dir guttut, nötig ist es nicht.']), ['Wann soll ich ins Bett?', 'Was bringt Dehnen?', 'Plane meine Woche.'], [RULE, cite(fact('ebrahim13')), cite(fact('herbert11')), 'Schlafdauer der letzten sieben Nächte']) },
  { id: 'whyplan', re: / (warum|wieso|weshalb) .*(pause|ruhetag|frei|kraft|hart|locker|intervalle|rad|laufen) /, not: / (muede|puls|hrv|schneller|besser|langsam|schlecht|schwer|trainieren|trainiere|soll|werde|bin|brauche|bringt|wichtig|gestern) /, go: (c) => { const d = c.w.days.find((x) => x.date === dayIn(c.s, c.p.day)); if (!d || d.done) return null; const rest = / (pause|ruhetag|frei) /.test(c.s), q = aboutDay(c, d.date); return rest && d.kind !== 'rest' ? { ...q, text: `${big(rel(d.date, c.p.day))} ist gar keine Pause geplant. ${q.text}` } : { ...q, text: whyDay(d, c.w) || q.text } } },
  { id: 'toohard', re: / (trainiere|trainier|mache|mach|fahre|laufe) ich (\w+ )?zu (hart|viel|intensiv|locker|wenig hart) /, go: (c) => { const h = c.p.habit; if (/ viel /.test(c.s)) return strained(c); return h.zoned ? r('improve', `In den letzten sechs Wochen waren es im Schnitt ${f1(h.hardWeek)} harte Einheiten pro Woche. Ein bis zwei gelten als üblich. ${c.p.brakes[0] ? brakeText(c.p.brakes[0]) : 'Das passt also zusammen, ändern würde ich daran nichts.'}`, ['Warum?', 'Plane meine Woche.'], ['Zonenzeiten der letzten sechs Wochen', RULE]) : r('improve', 'Dafür fehlen mir bei zu vielen Einheiten die Zonenzeiten. Als Faustregel gilt: Ein bis zwei harte Einheiten pro Woche, der Rest so locker, dass du reden kannst.', ['Plane meine Woche.'], [RULE]) } },
  /* ---------------- kurze Nachfragen ---------------- */
  { id: 'yes', re: /^ (ja|jo|jep|genau|gerne?|klar|mach das|ja gerne?|ja mach das|ja klar) $/, go: (c) => r(c.last ?? 'none', v(c, 'yes', ['Gut. Wenn ich etwas ändern soll, sag mir genau, was: kürzer, lockerer, verschieben oder frei.', 'Alles klar. Ändern tue ich den Plan erst, wenn du sagst, was anders werden soll.']), ['Mach es kürzer.', 'Lieber frei.', 'Und morgen?']) },
  { id: 'no', re: /^ (nein danke|nee|noe|ne|nein lass|lass es|lass so|nichts aendern|so lassen|egal|schon gut) $/, go: (c) => r(c.last ?? 'none', v(c, 'no', ['Gut, dann bleibt alles, wie es ist.', 'In Ordnung, ich lasse es so.', 'Alles klar, es bleibt dabei.']), ['Und morgen?', 'Was läuft gerade gut?']) },
  { id: 'more', re: /^ (mehr|weiter|mehr davon|erzaehl mehr|sag mehr|und weiter|noch was|sonst noch was|was noch) $/, go: (c) => {
    const said = (t: string) => c.chat.slice(-12).some((m) => m.by === 'coach' && m.text.includes(t))
    const f = c.p.findings.find((x) => x.area !== 'daten' && `f:${x.id}` !== c.last && !said(say(x, c.p.day)))
    return f ? r(`f:${f.id}`, tell(c, f), ['Warum?', 'Was soll ich heute trainieren?'], f.data) : r(c.last ?? 'none', v(c, 'more', ['Mehr Auffälliges sehe ich im Moment nicht.', 'Das war das Wichtigste, der Rest ist unauffällig.']), SKY)
  } },
  { id: 'remedy', re: / (dagegen|daran aendern|dafuer tun|damit anfangen|was hilft (da|dabei|jetzt)?) |^ was hilft $|^ was (kann|soll|sollte) ich (da |jetzt )?tun $/, not: / muskelkater /, go: remedy },
  { id: 'meaning', re: /^ (was heisst das|was bedeutet das|und was heisst das|versteh\w* ich nicht|ich versteh\w* (das |es )?nicht|wie meinst du das|haeh?|was meinst du|heisst was)( (fuer mich|genau|jetzt|konkret))? $/, go: (c) => { const f = wasTopic(c); return f ? r(`f:${f.id}`, join([explain(f, c.p), f.tone === 'warn' ? 'Für heute heißt das: eher ruhig.' : 'Ändern musst du deshalb nichts.']), ['Was kann ich dagegen tun?', 'Wie sicher bist du dir?'], f.data) : why(c) } },
  { id: 'isgood', re: /^ (und )?(ist|war) das (jetzt )?(gut|okay|ok|viel|wenig|in ordnung)( oder schlecht)? $/, go: (c) => { const f = wasTopic(c); return r(c.last ?? 'none', f ? (f.tone === 'good' ? 'Ja, das ist ein gutes Zeichen.' : f.tone === 'warn' ? 'Nicht ideal, aber auch kein Grund zur Sorge. Ein paar ruhigere Tage kosten wenig.' : 'Weder noch, das ist erst einmal nur eine Beobachtung.') : 'Dafür brauche ich den Zusammenhang. Meinst du deinen Erholungswert, deinen Schlaf oder dein Training?', f ? ['Warum?', ...SKY] : ['Wie ist meine Erholung?', 'Wie schlafe ich zurzeit?', 'War mein Training sinnvoll?'], f?.data) } },
  { id: 'whatnow', re: /^ (und )?(was )?(jetzt|nun|und jetzt|und nun|mache ich jetzt|mach ich jetzt|jetzt machen)( machen)? $|^ was geht( heute| so)? $|^ was liegt( heute)? an $|^ was ist heute dran $|^ (training|trainieren|sport|workout|einheit)( heute)? $/, go: today },

  /* ---------------- Überblick und Rückblick ---------------- */
  { id: 'howareyou', re: / (wie geht es dir|wie gehts dir|wie gehts|alles gut bei dir|was machst du) /, not: / heute training /, go: (c) => r('none', v(c, 'hay', ['Ich bin ein Programm, mir geht es jeden Tag gleich. Spannender ist, wie es dir geht.', 'Danke der Nachfrage, bei mir läuft alles. Wie fühlst du dich heute?']), ['Wie stehe ich da?', 'Ich bin müde.', 'Mir geht es gut.']) },
  { id: 'overview', re: / (wie geht es mir|wie gehts mir|wie stehe ich|wie steh ich|ueberblick|zusammenfassung|fass|status|lage|was ist (heute )?wichtig|was muss ich (heute )?wissen|wie sieht es (heute )?aus|wie siehts (heute )?aus|was gibt es neues|was ist los|gibt es (was|etwas) neues) /, not: / (woche|monat|plan|wochenende|training) /, go: (c) => { const b = brief(c.p, c.w); return r(b.used[0] ? `f:${b.used[0]}` : 'brief', b.text.join(' '), ['Warum?', 'Mehr', 'Und morgen?'], b.used.flatMap((id) => has(c.p, id)?.data ?? [])) } },
  { id: 'sinceyesterday', re: / (seit gestern|gegenueber gestern|im vergleich zu gestern|anders als gestern) /, go: sinceYesterday },
  { id: 'pastweek', re: / (diese|letzte|vorige|vergangene|meine|der|die)( \w+)? woche .*(lief|gelaufen|gemacht|geschafft|trainiert|war|zusammen\w*|rueckblick|bilanz)|(lief|liefs|war|waren|rueckblick|bilanz|gemacht|geschafft|fass) .*woche |^ (wochenrueckblick|wochenbilanz|letzte woche|und letzte woche) $/, not: / (wie viel\w*|wie oft|kilometer|km|stunden|naechste\w*|plan\w*|soll|geschlafen|schlaf) /, go: pastWeek },
  { id: 'pastday', re: / (gestern|vorgestern) /, not: / (empfohlen|vorgeschlagen|geraten|geplant|gesagt|alkohol|bier|wein|getrunken|gefeiert|party|geschlafen|schlaf|wie viel\w*|hrv|ruhepuls|erholung) /, go: (c) => {
    if (/ (nichts|nicht|kein\w*|ausgelassen|ausgefallen|verpasst) /.test(c.s)) return null
    if (/ (muskelkater|muede|platt|kaputt|schmerz\w*) /.test(c.s)) return null
    return pastDay(c, dayIn(c.s, c.p.day)!)
  } },
  { id: 'missed', re: / (ausgelassen|ausgefallen|verpasst|geschwaenzt|nicht geschafft|nicht trainiert|nichts gemacht|nichts geschafft|nachholen|nachzuholen|aufholen) /, not: / (wochen|monate|lange|ewig) /, go: (c) => r('week', join([v(c, 'miss', ['Nachholen musst du nichts.', 'Kein Problem, das holt man nicht nach.', 'Ein ausgelassenes Training ändert fast nichts.']), nextLine(c) || 'Der Plan läuft einfach weiter.', 'Zwei Einheiten auf einmal wären keine gute Idee.']), ['Plane meine Woche.', 'Und morgen?'], [cite(fact('lally10')), 'Wochenplan']) },
  { id: 'best', re: / (beste\w*|haerteste\w*|staerkste\w*) (training|einheit|workout|lauf|fahrt) /, go: (c) => {
    const sp = sportIn(c.s), l = acts(c, addDaysIso(c.p.day, -90), c.p.day).filter((a) => (!sp || SPORT_RE[sp].test(a.type)) && a.load != null).sort((a, b) => b.load! - a.load!)[0]
    return l ? r('session', `Nach der Trainingslast war das in den letzten 90 Tagen die Einheit vom ${+l.date.slice(8)}.${+l.date.slice(5, 7)}.: ${f0((l.durationSec ?? 0) / 60)} Minuten ${noun(l)}. Ob es auch die beste war, weißt nur du.`, ['Analysiere meine Fortschritte.', 'Wie lief meine Woche?'], ['Einheiten der letzten 90 Tage, sortiert nach Trainingslast']) : null
  } },

  /* ---------------- Planen ---------------- */
  { id: 'limit', re: / (limit|limits|tageslimit|obergrenze|hoechstens|maximal) | wie (viel|weit|lange|viele kilometer|viel km) (darf|kann|soll|sollte|koennte) ich /, not: / (schlafen|trinken|essen|watt|kalorien|eiweiss|protein|koffein|kaffee) /, go: (c) => (/ (lange|weit) (soll|sollte) /.test(c.s) && !/ limit /.test(c.s) ? aboutDay(c, dayIn(c.s, c.p.day) ?? c.p.day) : limit(c)) },
  { id: 'time', re: / (zeit|minuten|stunde|stunden|min|std) /, not: / (warum|wieso|wie viel\w*|wie oft|geschlafen|schlaf|schlafen|war|bin|beste) /, go: (c) => { const m = minutesIn(c.s); return m && / (zeit|nur|habe|hab) /.test(c.s) ? time(c, m) : null } },
  { id: 'longer', re: / (laenger|mehr|weiter|noch was|noch etwas|zusaetzlich) (machen|trainieren|fahren|laufen|drauflegen|sport)|(will|moechte|kann|darf|soll) ich .*(laenger|mehr machen|noch mehr) /, not: / (wie (werde|kann|komme|schaffe)|schlafen|nicht mehr) /, go: (c) => { const l = limit(c), d = c.w.days[0], sp = sportIn(c.s), open = (c.limits ?? []).some((x) => (!sp || x.sport === sp) && (x.state === 'ok' || x.state === 'near')); if (!open) return l; return { ...l, text: join([d.done ? 'Für heute hast du schon trainiert.' : d.kind === 'rest' ? `Geplant ist heute Pause.` : `Geplant sind ${d.minutes} Minuten, und das passt zu deiner Woche.`, `Wenn du mehr willst, dann locker und in diesem Rahmen. ${l.text}`]) } } },
  { id: 'gohard', re: / (will|moechte|wuerde gern|lust auf|habe lust|hab lust) .*(hart|harte|intensiv\w*|vollgas|intervalle|gas geben|ballern|auspowern|richtig trainieren) /, go: (c) => {
    const d = c.w.days[0], n = nextHard(c)
    if (!d.done && isHardKind(d.kind)) return { ...steps(c, d), text: `Dann passt es heute gut. ${steps(c, d).text}` }
    return r('today', join([d.done ? 'Für heute hast du schon trainiert, eine zweite harte Einheit würde ich nicht draufsetzen.' : 'Die Lust ist gut, heute würde ich sie mir trotzdem aufheben.', n ? `Hart wird es ${rel(n.date, c.p.day)}: ${sessionWord(n)}.` : 'In dieser Woche passt nichts Hartes hinein.']), ['Warum?', 'Plane meine Woche.'], ['Plan, Erholung und Tageslimits'])
  } },
  { id: 'nexthard', re: / wann .*(wieder|naechste\w*) .*(hart|harte\w*|intensiv\w*|intervalle|gas geben|vollgas) /, go: (c) => { const n = nextHard(c); return n ? r(`day:${n.date}`, `${big(rel(n.date, c.p.day))} plane ich ${sessionWord(n)}. Zwischen zwei harten Tagen halte ich mindestens ${word(c.w.hard ? HARD_GAP * 24 : 48)} Stunden Abstand, das ist eine Faustregel.`, ['Warum?', 'Wie läuft die Einheit ab?'], ['Wochenplan', RULE]) : r('week', 'In den nächsten sieben Tagen habe ich nichts Hartes vorgesehen.', ['Warum?', 'Plane meine Woche.'], ['Wochenplan']) } },
  { id: 'whenrested', re: / (wann|wie lange) .*(erholt|erholung|regeneriert|regeneration|fit) /, not: / wie fit /, go: (c) => { const q = recovery(c), n = nextHard(c); return { ...q, text: join(['Auf die Stunde vorhersagen kann ich das nicht, wie schnell sich jemand erholt, ist sehr verschieden.', 'Als Faustregel lasse ich nach harten Einheiten zwei Tage Abstand.', n ? `Die nächste harte ist ${rel(n.date, c.p.day)} geplant, und am Morgen schaue ich mir deine Werte an.` : 'Morgen früh schaue ich mir deine Werte neu an.']), data: [RULE, ...q.data] } } },
  { id: 'weekend', re: / wochenende /, not: / (war|gelaufen ist|gemacht|geschlafen|letzte\w*|wie viel\w*|wie oft) /, go: (c) => { const l = c.w.days.filter((d) => [0, 6].includes(new Date(d.date + 'T12:00:00Z').getUTCDay()) && !d.done); return r('week', l.map((d) => (d.kind === 'rest' ? `${big(rel(d.date, c.p.day))} ist frei.` : `${big(rel(d.date, c.p.day))} plane ich ${sessionWord(d)}.`)).join(' '), ['Plane meine Woche.', 'Warum?'], ['Wochenplan']) } },
  { id: 'workout', re: / (gib|gibst|hast du|zeig|zeige|mach|schlag|brauche|moechte|such) .*(workout|intervalltraining|intervalle|einheit|uebungen|zwift)|(ablauf|wie laeuft die einheit|wie mache ich (das|die einheit)|was genau soll ich (machen|tun)|(mache|mach|trainiere) ich auf der rolle) /, not: / (lockerer|kuerzer|leichter|laenger|wann) /, go: (c) => {
    const ride = / (zwift|rad|rolle) /.test(c.s), hard = / (intervall\w*|hart\w*) /.test(c.s), named = c.last?.startsWith('day:') ? c.w.days.find((d) => d.date === c.last!.slice(4)) : undefined
    const ok = (d: PlanDay) => d.kind !== 'rest' && !d.done && (!ride || d.sport === 'ride') && (!hard || isHardKind(d.kind))
    return steps(c, named && ok(named) ? named : c.w.days.find(ok))
  } },
  { id: 'twice', re: / (zweimal|zwei|2|2x|doppelt)( einheiten)? (am|pro) tag | (nach|vor) dem (radfahren|laufen|lauf|radeln) (noch )?(laufen|rad\w*|fahren|krafttraining) | (laufen|radfahren|krafttraining|kraft) (nach|vor) dem (radfahren|laufen|radeln|krafttraining) /, go: (c) => r('none', join(['Zwei kurze lockere Einheiten an einem Tag gehen, hart sollte höchstens eine davon sein. Zusammen zählen sie auf dein Tageslimit.', c.p.today.length > 0 && 'Trainiert hast du heute schon, also nur noch etwas Lockeres.']), ['Was ist mein Limit heute?', 'Plane meine Woche.'], [RULE]) },
  { id: 'restdays', re: / (ruhetage?|pausentage?|freie tage) (pro|in der|die) woche | wie viele? (ruhetage?|pausentage?|freie tage|pausen?) | jeden tag (laufen|trainieren|sport|fahren|rad\w*|joggen)|(taeglich|jeden tag) .*(laufen|trainieren|sport|fahren|joggen) /, not: / (hatte|habe ich|war|waren) /, go: (c) => { const n = c.w.days.filter((d) => d.kind === 'rest').length; return r('week', join([`Mindestens einen freien Tag pro Woche halte ich für sinnvoll, das ist eine übliche Faustregel. In deinem Plan ${n === 1 ? 'ist in den nächsten sieben Tagen einer frei' : n ? `sind in den nächsten sieben Tagen ${word(n)} frei` : 'ist gerade keiner eingeplant'}.`, / (jeden tag|taeglich) /.test(c.s) && `Mehr als ${word(MAX_RUN)} Trainingstage hintereinander plane ich in der Regel nicht.`]), ['Wann ist mein nächster Ruhetag?', 'Plane meine Woche.'], [RULE, 'Wochenplan']) } },
  { id: 'stab', re: / (wann|wie oft|was|ist|steht|mache|soll) .*(stabi|stabilitaet|becken|fussuebung\w*|fussmuskel\w*|balance) /, not: / (weh|schmerz\w*|bringt|nuetzt|hilft|verletzt) /, go: (c) => {
    const x = c.stab
    if (!x) return null
    if (x.off) return r('week', 'Stabi habe ich gerade ausgesetzt, weil du krank, verletzt oder in einer Pause eingetragen bist.', ['Plane meine Woche.'], ['dein Eintrag'])
    const n = stabWeek(x, c.p.day), d = x.days[0], what = d?.focus === 'knee' ? 'das Knie' : d?.focus === 'hip' ? 'die Hüfte' : 'Becken und Fuß'
    return r('week', join([d ? `${big(rel(d.date, c.p.day))} sind 15 Minuten für ${what} geplant.` : 'In den nächsten sieben Tagen ist keine Stabi-Einheit mehr geplant.', `Diese Woche hast du ${n} von ${x.per} Einheiten gemacht.`, 'Die Übungen öffnest du im Kalender.']), ['Plane meine Woche.'], ['Stabi-Einheiten, die du mit dem Timer gemacht hast', RULE])
  } },
  { id: 'howoftenstrength', re: / (soll ich|sollte ich|lohnt|lohnen) .*(gewichte|krafttraining|kraft|hanteln)|wie oft (sollte ich |soll ich )?(krafttraining|kraft) /, go: (c) => { const n = c.w.days.filter((d) => d.sport === 'strength' && !d.done); const f = facts('lauersen14'); return r('none', join(['Ja, ein bis zwei Einheiten pro Woche sind eine übliche Empfehlung.', f.text, n.length ? `Im Plan steht Kraft ${list(n.map((d) => rel(d.date, c.p.day)))}.` : 'In deinem Plan steht gerade keine, weil ich mich an deinem bisherigen Training orientiere.']), ['Plane meine Woche.', 'Was bringt mir Krafttraining?'], [...f.data, RULE]) } },

  /* ---------------- besser werden, dranbleiben ---------------- */
  { id: 'goal', re: / (mein|meinem|meinen|meiner|das|am|ans|dem) (ziel|ziele|wettkampf|rennen)|(ziel|ziele) (erreichen|schaffen)|im zeitplan /, not: / (halbmarathon|marathon|10 km|5 km|ultra) /, go: (c) => { const g = c.w.goal, f = has(c.p, 'goal'); return g ? r(f ? 'f:goal' : 'none', join([f ? tell(c, f) : g.plan.text, g.plan.weeks > 1 && `Bis dahin ${Math.round(g.plan.weeks) === 1 ? 'ist es noch eine Woche' : `sind es noch rund ${word(Math.round(g.plan.weeks))} Wochen`}.`]), ['Plane meine Woche.', 'Analysiere meine Fortschritte.'], f?.data ?? ['Fitnesspunkte gegen den Erfahrungswert für dieses Ziel (Faustregel)']) : r('none', 'Ein Ziel hast du bei mir noch nicht eingetragen. Unter Fitness, Ziele kannst du eins mit Datum anlegen, dann richte ich den Plan danach aus.', ['Analysiere meine Fortschritte.', 'Was sollte ich verbessern?']) } },
  { id: 'getbetter', re: / (will|moechte) .*(besser|schneller|fitter|staerker|ausdauernder) (werden|sein)| wie (werde|kann|komme|schaffe|verbesser\w*|laufe|steiger\w*) ich .*(schneller|besser|fitter|staerker|ausdauer|kondition|weiter|laenger|mehr km|form)/, not: / (hrv|ruhepuls|schlaf\w*|schlafen|erholung|ftp|schwelle|erholen|einschlafen) /, go: (c) => {
    if (has(c.p, 'gap')) return improve(c)
    const sp = sportIn(c.s), b = c.p.brakes[0]
    return r('improve', join([b ? `Bei dir würde ich hier anfangen: ${brakeText(b)}` : 'Einen groben Fehler sehe ich in deinem Training nicht, jetzt zählen Geduld und Regelmäßigkeit.', / (weiter|laenger|mehr km) /.test(c.s) && sp === 'run' ? 'Verlängere deinen längsten Lauf in kleinen Schritten, höchstens um 10 % gegenüber dem längsten der letzten 30 Tage.' : 'Bewährt hat sich viel lockeres Training, dazu ein bis zwei harte Einheiten und eine lange pro Woche.', sp === 'ride' && nextHard(c)?.sport === 'ride' && `Die nächste harte Fahrt plane ich ${rel(nextHard(c)!.date, c.p.day)}.`]), ['Plane meine Woche.', 'Analysiere meine Fortschritte.', 'Warum?'], ['Training der letzten zwölf Wochen', 'Silva Oliveira 2024, doi 10.1007/s40279-024-02034-z', ...(sp === 'run' ? ['Schuster Brandt Frandsen 2025, doi 10.1136/bjsports-2024-109380'] : [])])
  } },
  { id: 'restart', re: / (wieder (rein|anfangen|einsteigen|loslegen|starten)|fange ich (wieder )?an|einstieg|wiedereinstieg|lange (nichts|nicht|pause)|(wochen|monate)lang nicht\w*|(wochen|monaten?) (nichts|nicht) (gemacht|trainiert)|aus der form) /, not: / geschlafen /, go: (c) => { const g = has(c.p, 'gap') ?? has(c.p, 'loaddrop'); return r(g ? `f:${g.id}` : 'week', join([g ? tell(c, g) : c.p.last ? `So lange ist es gar nicht her: Deine letzte Einheit war ${rel(c.p.last.date, c.p.day)}.` : null, 'Für den Anfang reichen zwei bis drei lockere Einheiten pro Woche. Erst öfter, dann länger, und hart erst zum Schluss.', nextLine(c)]), ['Plane meine Woche.', 'Was ist mein Limit heute?'], [...(g?.data ?? []), RULE]) } },
  { id: 'motivate', re: / (motivier\w*|motivation|schaffe (das|es) nicht|schaff (das|es) nicht|aufgeben|hinschmeissen|innerer schweinehund|schweinehund|keine lust|null lust|kein bock|kein lust) /, go: (c) => {
    const d = c.w.days[0], h = c.p.habit, l = c.p.last, n = l ? Math.round((Date.parse(c.p.day) - Date.parse(l.date)) / 864e5) : null
    const fact1 = h.steady >= 6 ? `In ${h.steady} der letzten 12 Wochen hast du mindestens zweimal trainiert. Das war auch nicht jedes Mal nach Lust.` : n != null && n <= 3 ? `Deine letzte Einheit war ${rel(l!.date, c.p.day)}. Du bist also dran.` : 'Du musst heute nichts aufholen, nur wieder anfangen.'
    const go = d.done ? 'Und für heute bist du schon fertig.' : d.kind === 'rest' ? 'Heute ist sowieso frei, das darfst du genießen.' : v(c, 'go', ['Zieh dich um und mach zehn lockere Minuten. Danach darfst du aufhören, ohne schlechtes Gewissen.', 'Mach heute die kleinste Version davon: zehn Minuten, ganz locker. Oft wird dann doch mehr daraus.', 'Nimm dir nur den Anfang vor, zehn Minuten reichen. Entscheiden kannst du danach.'])
    return r('tired', join([v(c, 'mo', ['Solche Tage hat jeder.', 'Das gehört dazu und geht meist vorbei.', 'Lust kommt oft erst beim Machen.']), fact1, go]), d.kind === 'rest' || d.done ? SKY : ['Mach es kürzer.', 'Lieber frei.'], ['Training der letzten zwölf Wochen'])
  } },
  { id: 'worthit', re: / (lohnt|lohnen|bringt) (sich |es )?(das |es |sich )?(heute |jetzt |ueberhaupt |noch )*(was|etwas|noch)? ?$| lohnt (sich|es) .*(heute|noch|minuten) /, go: (c) => { const d = c.w.days[0]; return d.done || d.kind === 'rest' ? today(c) : r('today', join(['Ja, auch 20 lockere Minuten zählen.', c.p.hour >= 17 && 'Hart würde ich am späten Abend nicht mehr trainieren, sehr anstrengende Einheiten kurz vor dem Schlafen können das Einschlafen verzögern.']), ['Mach es kürzer.', 'Was soll ich heute trainieren?'], [cite(fact('stutz19')), RULE]) } },
  { id: 'besttime', re: / (beste (zeit|uhrzeit|tageszeit)|morgens oder abends|abends oder morgens|frueh oder abends|wann (trainieren|trainiere ich am besten|sollte ich am besten)|abends trainieren|spaet (noch )?trainieren|vor dem schlafen trainieren) /, go: (c) => { const f = facts('stutz19'); const d = c.w.days[0]; return r('none', join(['Die beste Zeit ist die, zu der du es regelmäßig schaffst.', f.text, d.win && !d.done && d.kind !== 'rest' && today(c).text]), SKY, [...f.data, RULE]) } },

  /* ---------------- Körper ---------------- */
  { id: 'sore', re: / (muskelkater|beine (sind |sind noch )?(schwer|muede|dicht)|schwere beine|dicke beine) /, not: / (warum|wieso) /, go: (c) => { const d = c.w.days[0], hard = isHardKind(d.kind) && !d.done; return r('tired', join([v(c, 'sore', ['Mit Muskelkater ist locker bewegen in Ordnung, Hartes würde ich lassen.', 'Lockeres geht trotzdem, solange es beim Bewegen nicht schlimmer wird.']), 'Nach ein bis drei Tagen ist er meist am stärksten, danach lässt er nach. Dehnen ändert daran kaum etwas.', hard ? 'Heute wäre eigentlich eine harte Einheit dran. Soll ich sie auf locker stellen?' : !d.done && d.kind !== 'rest' && `Geplant ist ohnehin nichts Hartes: ${sessionWord(d)}.`, 'Ein stechender Schmerz an einer Stelle ist etwas anderes, dann lieber Pause.']), ['Was soll ich heute trainieren?', 'Lieber frei.'], [cite(fact('herbert11')), 'Grundwissen', RULE], hard ? [{ t: 'Ja, heute locker', do: 'edit', day: d.date, a: 'easy' }] : undefined) } },
  { id: 'cold', re: / (schnupfen|halsschmerzen|halsweh|husten|huste|nase laeuft) /, go: (c) => r('sick', 'Nur etwas Schnupfen ohne Fieber: Locker und kurz gilt als vertretbar, wenn du dich sonst gut fühlst. Mit Fieber, Husten, Halsschmerzen oder Gliederschmerzen bitte gar nicht. Das ist eine Faustregel und ersetzt keinen ärztlichen Rat.', ['Was soll ich heute trainieren?', 'Mach es kürzer.'], [RULE], c.p.phase === 'sick' ? undefined : [{ t: 'Ich bin krank', do: 'phase', kind: 'sick' }]) },
  { id: 'gettingsick', re: / (werde ich|werd ich|bin ich|brueten?) .*(krank|erkaeltet|aus)( \w+)? /, not: / (ausgeruht|aus der|nicht|uebertrain\w*) /, go: (c) => { const f = has(c.p, 'signs3') ?? has(c.p, 'signs1') ?? has(c.p, 'rhrhigh') ?? has(c.p, 'hrvlow'); return r(f ? `f:${f.id}` : 'recovery', join(['Das kann ich aus den Daten einer Uhr nicht erkennen.', f ? tell(c, f) : c.p.missing.length || c.p.rec.now == null ? 'Von heute fehlen mir außerdem noch Werte.' : 'HRV und Ruhepuls fallen heute nicht auf, das schließt aber nichts aus.', 'Fühlst du dich angeschlagen, lass das Training heute weg.']), ['Ich bin krank', 'Wie ist meine Erholung?'], f?.data) } },
  { id: 'workoutpulse', re: / puls .*(beim|waehrend|im) (\w+ )?(laufen|training|fahren|radfahren|sport|joggen|rad) .*(hoch|schnell|niedrig)|(hoch|hoher|hoeher) .*puls (beim|im) /, go: () => r('none', 'Bei gleichem Tempo schwankt der Puls von Tag zu Tag um mehrere Schläge. Wärme, wenig Schlaf, Kaffee, Stress oder ein zu flotter Start können ihn zusätzlich anheben. Auch Messfehler am Handgelenk kommen vor. Aussagekräftig wird es erst über mehrere ähnliche Einheiten.', ['Analysiere meine Fortschritte.', 'Wie ist meine Erholung?'], ['Lamberts 2009, doi 10.1519/JSC.0b013e3181a2dcdc', 'allgemeines Trainingswissen']) },
  { id: 'pulsenormal', re: / (ist|sind) mein\w* (puls|werte|herzfrequenz) (\w+ )?(normal|gut|ok|okay|in ordnung) /, go: (c) => (/ werte /.test(c.s) ? recovery(c) : rhr(c)) },
  { id: 'hrvup', re: / (hrv|ruhepuls) .*(verbessern|erhoehen|steigern|senken|runter|hoeher|niedriger bekommen)|(verbesser\w*|erhoeh\w*|steiger\w*|senke\w*|senken) .*(hrv|ruhepuls) /, go: () => r('recovery', 'Direkt steuern lässt sich das nicht, und ein einzelner Wert ist kein Ziel für sich. In der Hand hast du die Umstände: genug Schlaf, wenig Alkohol am Abend, Stress abbauen und regelmäßig trainieren. Ob es wirkt, siehst du erst am Schnitt über Wochen.', ['Wie schlafe ich besser?', 'Wie ist meine HRV?'], ['Pietilä 2018, doi 10.2196/mental.9519', 'Kim 2018, doi 10.30773/pi.2017.08.17', 'allgemeines Trainingswissen']) },
  { id: 'sleepneed', re: / (wie viel|wieviel|wie viele|wie lange) .*(schlaf|schlafen|stunden schlaf) /, not: / (habe ich|hab ich|geschlafen|schnitt|durchschnitt|im) /, go: (c) => r('sleep', join([`Ich rechne bei dir mit einem Ziel von ${f1(c.p.sleep.goal)} Stunden.`, c.p.sleep.d7 != null && `Im Schnitt der letzten sieben Nächte waren es ${f1(c.p.sleep.d7)}.`, 'Für die meisten Erwachsenen gelten 7 bis 9 Stunden als passend. Wachst du ohne Wecker auf und fühlst dich gut, ist das ein gutes Zeichen.']), ['Wann soll ich ins Bett?', 'Wie schlafe ich besser?'], ['Hirshkowitz 2015, Empfehlung der National Sleep Foundation', 'Schlafziel aus deinen Einstellungen oder aus der App']) },
  { id: 'sleepbetter', re: / (schlafe ich besser|besser schlafen|besser einschlafen|schlaf verbessern|einschlafen|durchschlafen|(warum|wieso) schlafe ich .*(schlecht|wenig|kurz|unruhig)) /, go: (c) => { const f = facts('drake13', 'chang15'); return r('sleep', join([/ (warum|wieso) /.test(c.s) ? 'Den Grund kann ich nicht messen, ich sehe nur, wie lange du schläfst. Zwei Dinge sind gut untersucht.' : 'Zwei Dinge sind gut untersucht.', f.text, c.bed && `Für heute wäre ${c.bed} Uhr eine gute Bettzeit.`, / (warum|wieso|durchschlafen) /.test(c.s) && 'Hält schlechter Schlaf über Wochen an, sprich ärztlich darüber.']), ['Wann soll ich ins Bett?', 'Wie schlafe ich zurzeit?'], f.data) } },
  { id: 'sleptwell', re: / (gut|super|prima|herrlich|lange) geschlafen /, not: / (nicht|wie|wann|warum|habe ich gut) /, go: (c) => { const h = c.p.sleep.now, d = today(c); return { ...d, text: join([v(c, 'sw', ['Sehr gut.', 'Das hört man gern.', 'Schön.']), h != null && `Gemessen wurden ${f1(h)} Stunden.`, d.text]) } } },
  { id: 'stress', re: / (gestresst|stress|angespannt|nervoes) /, not: / (warum|wieso|stressige \w+|zeig\w*|wie (hoch|war)|kein\w*) /, go: (c) => { const f = facts('balban23'), d = c.w.days[0], hard = isHardKind(d.kind) && !d.done; return r('stress', join([v(c, 'st', ['Dann darf das Training heute guttun und muss nichts beweisen.', 'An solchen Tagen ist locker oft die bessere Wahl.']), f.text, hard && 'Heute wäre eine harte Einheit dran. Soll ich sie auf locker stellen?', c.p.phase !== 'stress' && 'Geht das schon länger so, trag eine stressige Zeit ein, dann plane ich so lange nichts Hartes.']), ['Was soll ich heute trainieren?', 'Mach es kürzer.'], f.data, [...(hard ? [{ t: 'Ja, heute locker', do: 'edit' as const, day: d.date, a: 'easy' as const }] : []), ...(c.p.phase !== 'stress' ? [{ t: 'Stressige Zeit eintragen', do: 'phase' as const, kind: 'stress' as const }] : [])]) } },

  /* ---------------- Wissen ---------------- */
  { id: 'stretch', re: / (dehn\w*|stretch\w*|faszienrolle|blackroll) /, go: () => { const f = facts('herbert11', 'lauersen14'); return r('none', `Dehnen kannst du, wenn es dir guttut, nötig ist es nicht. ${f.text}`, ['Was bringt mir Krafttraining?', 'Wie wärme ich mich auf?'], f.data) } },
  { id: 'warmup', re: / (aufwaermen|aufwaerm\w*|waerme ich|einlaufen|einrollen|cooldown|abwaermen|auslaufen) /, go: () => r('none', 'Vor lockeren Einheiten reicht es, die ersten fünf bis zehn Minuten sehr ruhig anzugehen. Vor harten plane ich 15 Minuten locker und steigere langsam. Danach fünf bis zehn Minuten ausklingen lassen, das sind übliche Faustregeln.', ['Was soll ich heute trainieren?', 'Bringt Dehnen etwas?'], [RULE]) },
  { id: 'drink', re: / (trinken|trinke|durst|wasser|elektrolyte|isotonisch\w*) /, not: / (kaffee|alkohol|bier|wein|koffein) /, go: () => { const f = facts('goulet11'); return r('none', `${f.text} Unter einer Stunde brauchst du unterwegs meist nichts, bei Wärme und auf langen Einheiten nimm etwas mit.`, ['Was soll ich vor dem Training essen?', 'Was soll ich heute trainieren?'], [...f.data, RULE]) } },
  { id: 'coffee', re: / (kaffee|koffein|espresso|energydrink\w*|energy drink) /, go: () => { const f = facts('guest21', 'drake13'); return r('none', `${f.text} Also vor dem Training gern, am Nachmittag und Abend lieber nicht.`, ['Wie schlafe ich besser?', 'Wann soll ich ins Bett?'], f.data) } },
  { id: 'aftereat', re: / nach (dem|einem|der|harten?) (training|sport|laufen|radfahren|einheit|fahrt|krafttraining) .*(essen|esse|ess|trinken)|(essen|esse) .*nach (dem|der) (training|sport|laufen|radfahren|einheit)|(eiweiss|protein\w*) /, go: () => { const f = facts('morton18'); return r('none', `Nach langen oder harten Einheiten passt eine normale Mahlzeit mit Kohlenhydraten und Eiweiß. ${f.text}`, ['Was soll ich vor dem Training essen?', 'Und morgen?'], [...f.data, 'Thomas 2016, doi 10.1249/MSS.0000000000000852']) } },
  { id: 'nap', re: / (mittagsschlaf|nickerchen|powernap|power nap|hinlegen|vorschlafen) /, go: (c) => { const f = facts('brooks06'); return r('sleep', join([f.text, c.p.shift.today?.kind === 'nacht' && 'Vor deinem Nachtdienst heute ist das eine gute Idee.', 'Zu spät am Tag kann es dir abends das Einschlafen schwer machen.']), ['Wann soll ich ins Bett?', 'Wie schlafe ich zurzeit?'], f.data) } },
  { id: 'music', re: / (musik|podcast|hoerbuch) /, go: () => { const f = facts('terry20'); return r('none', f.text, SKY, f.data) } },
  { id: 'nightduty', re: / (nachtdienst|nachtschicht|nachtdiensten) /, not: / (wie viel\w*|wie oft|wann) /, go: (c) => { const s = c.p.shift, f = facts('ruggiero14'); return r('week', join([s.after ? 'Nach dem Nachtdienst plane ich Pause, schlaf dich erst aus.' : s.today?.kind === 'nacht' ? 'Vor dem Nachtdienst bleibt es heute ruhig, morgen ist Pause.' : 'Am Tag nach einem Nachtdienst plane ich Pause, davor nichts Hartes.', 'Wenn du dich danach bewegen willst, dann kurz und locker.', f.text]), ['Plane meine Woche.', 'Wann soll ich ins Bett?'], ['dein Dienstplan', ...f.data]) } },
  { id: 'weather', re: / (regnet|regen|wetter|schnee|schneit|glatt|eis|kalt|kaelte|heiss|hitze|warm|sturm|wind|gewitter) /, not: / (wie viel\w*|wie oft|duschen|essen|eisbad|aufwaermen|warum|gefahren|gelaufen|wie (warm|kalt|heiss|wird)|wird es) /, go: (c) => {
    const d = c.w.days.find((x) => x.date === (dayIn(c.s, c.p.day) ?? c.p.day)) ?? c.w.days[0], n = c.weather?.(d)
    const t = / (heiss|hitze|warm) /.test(c.s) ? 'Bei Hitze früh oder spät starten, nach Puls statt nach Tempo gehen und etwas zu trinken mitnehmen. Langsamer zu sein ist dann normal.'
      : / (kalt|kaelte|schnee|schneit|glatt|eis) /.test(c.s) ? 'Kälte allein ist kein Hindernis: mehrere dünne Schichten, und die ersten Minuten ruhig. Ist es glatt, geh auf die Rolle oder lass es.'
        : / (sturm|gewitter) /.test(c.s) ? 'Bei Sturm oder Gewitter bitte nicht draußen trainieren, auf der Rolle geht es genauso.'
          : d.sport === 'run' ? 'Leichter Regen ist beim Laufen kein Problem, zieh dich danach gleich um.' : 'Bei Regen ist die Rolle die einfachste Lösung, dort reicht oft auch etwas weniger Zeit.'
    return r(`day:${d.date}`, join([n ?? t, d.kind !== 'rest' && !d.done && `Geplant ist ${rel(d.date, c.p.day)}: ${sessionWord(d)}.`]), ['Was soll ich heute trainieren?', 'Lieber frei.'], [n ? 'Wettervorhersage für deinen Ort' : RULE, 'Ely 2007, doi 10.1249/mss.0b013e31802d3aba'])
  } },
  { id: 'target', re: / (welche\w*|wie hoch|wie schnell|wie langsam|wie viel|wieviel|auf was|worauf) .*(puls|watt|pace|tempo|herzfrequenz|laufen|fahren) /, not: / (war|waren|bin|habe|hab|schnitt|durchschnitt|hoechste\w*|kilometer|km|ruhepuls|oft|kalorien|geht|gelaufen|gefahren) /, go: (c) => (/ (soll|sollte|locker\w*|hart\w*|richtig\w*|zone|trainieren|optimal\w*|darf) /.test(c.s) ? zoneFor(c) : null) },
  { id: 'whyslow', re: / (warum|wieso|weshalb|wozu) .*(so )?(langsam|locker|ruhig) (trainieren|laufen|fahren|machen|sein) /, go: () => r('none', 'Lockeres Training ermüdet wenig, deshalb schaffst du davon viel und bist für die harten Tage ausgeruht genug. Sehr gute Ausdauersportler trainieren überwiegend locker. Welche Aufteilung genau am besten ist, ist noch nicht geklärt.', ['Was ist Zone 2?', 'Plane meine Woche.'], ['Silva Oliveira 2024, doi 10.1007/s40279-024-02034-z', 'allgemeines Trainingswissen']) },
  { id: 'term', re: / (was (ist|sind|bedeutet|heisst|meint|meinst du mit|bringt|bringen)|was (ist|sind) (ein|eine|die|der|das)|erklaer\w*|definition) /, not: / (mein|meine|heute|los|falsch|gut|dran) /, go: (c) => { const t = TERMS.find(([re]) => re.test(c.s)); return t ? r('term', t[1], SKY, t[2]) : null } },

  /* ---------------- Drumherum ---------------- */
  { id: 'can', re: / (was kannst du|was kann ich (dich|dir|hier|alles)|hilfe|was weisst du|wie funktionierst du|was fragen|wobei hilfst du|deine funktionen) /, not: / ueber mich /, go: () => r('none', 'Ich erkläre deine Werte, plane deine Woche und ändere den Plan, wenn du es sagst. Frag zum Beispiel nach heute, morgen oder einem Wochentag, nach deinem Limit, deiner letzten Woche oder nach Begriffen wie Sweet Spot. Auch Sätze wie „Ich habe nur 30 Minuten Zeit“ oder „Ich habe Muskelkater“ verstehe ich. Zu Schlaf, Ernährung und Training kenne ich geprüfte Studien.', ['Wie stehe ich da?', 'Wie lief meine Woche?', 'Was ist mein Limit heute?']) },
  { id: 'bye', re: /^ (gute nacht|tschuess|tschau|ciao|bis (morgen|spaeter|dann|bald)|schlaf gut|schoenen (tag|abend)|feierabend)( \w+)? $/, go: (c) => r('none', join([/ (nacht|schlaf) /.test(c.s) ? 'Gute Nacht, schlaf gut.' : v(c, 'bye', ['Bis dann.', 'Bis bald.', 'Mach es gut.']), c.w.days[1] && (c.w.days[1].kind === 'rest' ? 'Morgen ist frei.' : `Morgen plane ich ${sessionWord(c.w.days[1])}.`)]), ['Und morgen?'], ['Wochenplan']) },
  { id: 'rude', re: / (doof|dumm|bloed|bescheuert|nervst|nutzlos|schlechter coach|scheisse|mist) /, go: (c) => r('wrong', v(c, 'rude', ['Das war wohl nicht das, was du gebraucht hast. Sag mir, worum es dir geht, dann versuche ich es noch einmal.', 'Verstanden. Ich kann nicht alles, aber Plan, Erholung, Schlaf und Training kann ich. Was brauchst du?']), ['Was kannst du?', 'Was soll ich heute trainieren?', 'Plane meine Woche.']) },
  { id: 'trained', re: /^ (ich )?(war|bin|hab|habe) (?!ich )(.* )?(joggen|gelaufen|gefahren|trainiert|laufen|radfahren|schwimmen|spazieren|wandern|geradelt|im gym|beim sport) $/, not: / (nicht|nichts|kein\w*|wann|wie|warum|gestern|vorgestern|woche|schlecht) /, go: (c) => (c.p.today.length ? sensible(c) : r('session', 'Gut gemacht. Bei mir ist die Einheit noch nicht angekommen. Sobald sie in Intervals steht und die App sie geholt hat, rechne ich den Plan damit neu.', ['Und morgen?', 'Was soll ich nach dem Training essen?'])) },
  { id: 'amfit', re: / (bin ich (wieder )?fit|wie fit bin ich|werde ich (fitter|besser|staerker)|(guten|richtigen) weg|besser als (letzten|vor)|werde ich besser) /, not: / (genug|fuer|jahr) /, go: progress },
  { id: 'weekthis', re: /^ (und )?(die )?(woche|diese woche|naechste woche) $/, go: week },
  { id: 'changeplain', re: /^ (kuerzer|locker(er)?|frei|pause) $/, go: (c) => (/ kuerzer /.test(c.s) ? change(c, 'short', (d) => `Dann kürze ich „${d.title}“ ${rel(d.date, c.p.day)} auf gut die Hälfte.`) : / locker/.test(c.s) ? change(c, 'easy', (d) => `Gut, ${rel(d.date, c.p.day)} bleibt es dann locker.`) : change(c, 'skip', (d) => `Dann ist ${rel(d.date, c.p.day)} frei.`)) },
]

/* ------------------------------ Wissen aus der Sammlung ------------------------------ */

/** Stichwort in der Frage → Wortanfang in den geprüften Texten */
const TOPICS = ['kreatin', 'magnesium', 'vitamin d', 'vitamin c', 'eisen', 'omega', 'zink', 'bcaa', 'melatonin', 'nitrat', 'rote bete', 'kirsch', 'probiotika', 'massage', 'sauna', 'kompression', 'eisbad', 'kaltes wasser', 'laufschuh', 'daempfung', 'meditation', 'achtsamkeit', 'atemuebung', 'natur', 'spazier', 'bildschirm', 'zucker', 'ballaststoff', 'fasten', 'blutdruck', 'cholesterin', 'arthrose', 'knochen', 'sitzen', 'treppen', 'rauchen', 'darm', 'gedaechtnis', 'gehirn', 'sonnencreme', 'nuesse', 'gemuese', 'obst', 'kaelte', 'hoehe', 'hafer', 'salz', 'ausschlafen', 'freunde', 'einsamkeit', 'dankbarkeit', 'gewohnheit']
const RANK = { meta: 0, rev: 1, exp: 2, obs: 3, mouse: 9 }
export function study(c: Ctx): Reply | null {
  if (/ (wie viel\w*|wie oft|wann) (habe|hab|bin|war) /.test(c.s)) return null
  const key = TOPICS.find((k) => c.s.includes(` ${k}`) || (k.length > 6 && c.s.includes(k)))
  if (!key) return null
  const seen = (f: Fact) => c.chat.some((m) => m.by === 'coach' && m.text.includes(f.t))
  const l = FACTS.filter((f) => f.src && f.src.kind !== 'mouse' && normalize(f.t).includes(` ${key}`)).sort((a, b) => +seen(a) - +seen(b) || RANK[a.src!.kind] - RANK[b.src!.kind] || b.src!.y - a.src!.y)
  const f = l[0]
  if (!f || (seen(f) && l.length > 1)) return null
  return r('study', join([v(c, 'study', ['Dazu kenne ich eine Studie.', 'Dazu habe ich etwas Geprüftes.', 'Das ist untersucht worden.']), f.t, 'Ob das bei dir genauso ist, lässt sich daraus nicht sicher ablesen.']), [`Mehr über ${key === 'kirsch' ? 'Kirschen' : 'Training'}`, ...SKY].slice(1), [cite(f), ...(f.src!.how ? [f.src!.how] : [])])
}
