/**
 * Unklare Nachrichten: erst umformulieren, dann nachfragen, nie raten.
 *
 * 1. `ALIAS`: kurze oder umgangssprachliche Nachrichten, die eindeutig eine bekannte Frage meinen.
 * 2. `offer`: Ähnlichkeit zu festen Beispielfragen über Wortstämme. Seltene Wörter zählen mehr als häufige. Der Coach
 *    antwortet darauf nicht, sondern fragt „Meinst du …?“. Thema `pick:<nr>,<nr>`.
 * 3. `picked`: „ja“, „1“, „das zweite“ wählt eine der angebotenen Fragen.
 * Fachfremde Fragen erkennt `foreign`, dort wird nichts angeboten, was nicht passt.
 */
import type { Ctx, Reply } from './dialog'

export const ALIAS: [RegExp, string][] = [
  [/^ (meine )?(werte|daten|zahlen)( heute| von heute)? $/, 'zeig mir meine werte von heute'],
  [/^ (mein )?(puls|ruhepuls) $/, 'wie ist mein ruhepuls heute'],
  [/^ (meine )?hrv $/, 'wie ist meine hrv heute'],
  [/^ (mein )?gewicht $/, 'wie viel wiege ich'],
  [/^ (meine )?schritte $/, 'wie viele schritte heute'],
  [/ (komme? nicht (voran|weiter|vorwaerts)|trete auf der stelle|stagnier\w*|es tut sich nichts) /, 'warum werde ich nicht schneller'],
  [/^ (wie (gut|stark) ist|was macht) meine (ausdauer|kondition|form) $|^ wie (gut|stark) bin ich( in form)? $/, 'wie fit bin ich'],
  [/ wie (gut|stark) bin ich (am|auf dem|im) (rad|fahrrad|radfahren) /, 'wie hoch ist meine ftp'],
  [/^ (ich war|das war|war|es lief|lief) (heute )?(echt |so |sehr |total |richtig )?(schlecht|mies|schlimm|furchtbar)( heute)? $/, 'warum war mein training heute so schlecht'],
  [/ (habe|hab) ich (heute )?(schon )?genug (gemacht|trainiert|getan|bewegt) /, 'sollte ich heute noch mehr machen'],
  [/ (was|habe|hab) .*letzte woche (gefehlt|falsch|zu wenig|vergessen) /, 'wie lief letzte woche'],
  [/ (was|habe|hab) .*diese woche (gefehlt|falsch|zu wenig|vergessen) /, 'wie lief meine woche'],
]

/** Beispielfragen, die sicher beantwortet werden; dahinter weitere Wörter, an denen man sie erkennt */
export const ASKED: [string, string][] = [
  ['Was soll ich heute trainieren?', 'training workout einheit machen vorschlag empfehlung'],
  ['Plane meine Woche.', 'plan wochenplan planen training kalender'],
  ['Wie lief meine Woche?', 'rueckblick bilanz zusammenfassung woche'],
  ['Wie war mein letztes Training?', 'einheit lauf fahrt tour training letzte auswertung bewerten'],
  ['Analysiere meine Fortschritte.', 'fortschritt entwicklung verbessert leistung fitness trend'],
  ['Was sollte ich verbessern?', 'schwaeche fehler besser steigern tipps'],
  ['Bin ich übertrainiert?', 'uebertraining ueberlastet viel belastung last'],
  ['Wie ist meine Erholung?', 'erholung regeneriert recovery erholungswert koerper'],
  ['Warum bin ich heute so müde?', 'muede schlapp energie kraftlos antrieb'],
  ['Wie habe ich geschlafen?', 'schlaf nacht geschlafen schlafdauer'],
  ['Wie kann ich besser schlafen?', 'einschlafen durchschlafen schlafqualitaet schlaf verbessern'],
  ['Wann soll ich ins Bett?', 'bett bettzeit schlafenszeit'],
  ['Wie viele Schritte habe ich heute?', 'schritte gehen gelaufen bewegung'],
  ['Wie ist meine HRV heute?', 'hrv herzfrequenzvariabilitaet herz'],
  ['Wie ist mein Ruhepuls heute?', 'ruhepuls puls herz herzfrequenz'],
  ['Wie viel wiege ich?', 'gewicht kilo abnehmen waage'],
  ['Wie viel bin ich diese Woche gelaufen?', 'laufen lauf kilometer joggen'],
  ['Wie viel bin ich diese Woche gefahren?', 'rad radfahren kilometer fahrrad'],
  ['Wie werde ich am Rad besser?', 'rad radfahren watt ftp schwelle staerker'],
  ['Wie viel darf ich heute laufen?', 'laufen limit grenze hoechstens weit'],
  ['Was weißt du über mich?', 'profil gelernt merken erkenntnisse'],
  ['Wie wichtig ist Regeneration?', 'pause ruhetag regeneration erholen'],
  ['Wie wichtig ist Schlaf?', 'schlafmangel schlaf leistung'],
  ['Wie entsteht Fortschritt?', 'anpassung trainingsreiz superkompensation'],
  ['Was soll ich vor dem Training essen?', 'essen ernaehrung trinken mahlzeit kohlenhydrate eiweiss'],
]
const SMALL = new Set('wie was wann wo wer warum wieso ist sind bin war waren hat habe haben hab ich du er sie es wir mir mich mein meine meinen meiner dein deine dir dich der die das den dem des ein eine einen einem einer und oder aber auch noch schon nur so sehr viel viele wenig mehr gut schlecht besser heute gestern morgen woche monat jahr tag letzte letztes letzten diese dieses dieser nicht kein keine soll sollte kann koennte muss darf will moechte werde wird werden von vom zu zum zur mit bei beim auf am an im in ins fuer ueber nach vor aus um als wenn dann da hier mal machen mache gemacht geht gibt sag sage zeig zeige wichtig'.split(' '))
const stem = (w: string) => w.replace(/(ungen|ung|en|er|es|em|e|n|s|t)$/, '').slice(0, 7)
const words = (s: string) => s.trim().split(/\s+/).filter((w) => w.length > 2 && !SMALL.has(w)).map(stem)
let index: { q: string; own: Set<string> }[] | null = null
let rare: Map<string, number> | null = null
function build(norm: (s: string) => string) {
  index = ASKED.map(([q, more]) => ({ q, own: new Set([...words(norm(q)), ...words(norm(more))]) }))
  const n = new Map<string, number>()
  for (const x of index) for (const w of x.own) n.set(w, (n.get(w) ?? 0) + 1)
  rare = new Map([...n].map(([w, k]) => [w, 1 / k]))
}

const FOREIGN = / (wetter|regnet|sonnig|politik|wahl\w*|bundeskanzler\w*|weltmeister\w*|bundesliga|fussball\w*|aktie\w*|bitcoin|hauptstadt|witz\w*|gedicht\w*|rezept\w*|kochen|programmier\w*|uebersetz\w*|urlaubsziel|film\w*|serie\w*|musik|lied|lieder|nachrichten|auto|horoskop) /
export function foreign(c: Ctx): Reply | null {
  if (!FOREIGN.test(c.s)) return null
  const t = / (wetter|regnet|sonnig) /.test(c.s) ? 'Das Wetter kann ich hier im Gespräch nicht nachsehen.' : / witz/.test(c.s) ? 'Witze sind nicht meine Stärke, da bleibe ich lieber beim Training.' : 'Damit kenne ich mich nicht aus, ich bin nur für Training, Erholung und Schlaf da.'
  return { topic: c.last ?? 'none', text: t, data: [], next: ['Was soll ich heute trainieren?', 'Wie ist meine Erholung?'] }
}

/** „Meinst du …?“ oder null, wenn nichts davon ähnlich genug ist */
export function offer(c: Ctx, norm: (s: string) => string): Reply | null {
  if (!index) build(norm)
  const ws = [...new Set(words(c.s))]
  if (!ws.length || ws.length > 12) return null
  const l = index!.map((x, i) => ({ i, n: ws.reduce((s, w) => s + (x.own.has(w) ? 1 + rare!.get(w)! : 0), 0) })).filter((x) => x.n > 0).sort((a, b) => b.n - a.n || a.i - b.i)
  if (!l.length) return null
  const two = l.slice(0, 2).filter((x) => x.n >= l[0].n * 0.6), q = two.map((x) => ASKED[x.i][0])
  return { topic: `pick:${two.map((x) => x.i).join(',')}`, text: q.length > 1 ? `Da bin ich nicht sicher, was du meinst. Meinst du „${q[0]}“ oder „${q[1]}“?` : `Da bin ich nicht sicher. Meinst du „${q[0]}“?`, data: [], next: q }
}

/** Auswahl aus der Rückfrage: gibt die gewählte Frage zurück, '' bei Nein */
export function picked(s: string, last: string | null): string | null {
  const m = /^pick:([\d,]+)$/.exec(last ?? '')
  if (!m) return null
  const l = m[1].split(',').map((i) => ASKED[+i][0])
  if (/^ (nein|ne|nee|noe|nichts davon|keins|keine|keins davon|weder noch|beides nicht)( danke)? $/.test(s)) return ''
  if (/^ (das |die )?(2|zwei|zweite|zweites|letztere|letzteres) $/.test(s)) return l[1] ?? l[0]
  if (/^ (ja|jo|jep|genau|ja genau|richtig|stimmt|(das |die )?(1|eins|erste|erstes)) $/.test(s)) return l[0]
  return null
}
