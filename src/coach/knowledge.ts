/**
 * Fachwissen des Coaches: je Thema kurze Aussagen mit Belegstufe und Quelle.
 *
 * Belegstufen (eigene Einteilung, in METRIKEN.md beschrieben):
 * - gut: Übersichtsarbeit, Meta-Analyse oder Konsens mit klarem Ergebnis
 * - teils: einzelne oder kleine Studien, uneinheitliche Ergebnisse oder nur Beobachtung
 * - regel: übliche Trainingslehre ohne geprüfte Quelle
 * Quellen kommen nur aus coach/sources und lib/facts, dort wurde jede DOI aufgelöst. Keine Aussage hier beschreibt deine Werte.
 * Das Thema `k:<id>:<n>` merkt sich, bis wohin erklärt wurde: „Mehr dazu“ nennt das Nächste, „Wie sicher?“ die Stufe.
 */
import { FACTS } from '../lib/facts'
import type { Ctx, Intent, Reply } from './dialog'
import { SOURCES, type SourceKey } from './sources'

export type Grade = 'gut' | 'teils' | 'regel'
export const GRADE_T: Record<Grade, string> = { gut: 'gut belegt', teils: 'teilweise belegt', regel: 'eine Faustregel ohne feste Quelle' }
export interface Statement { t: string; g: Grade; /** Schlüssel aus SOURCES */ s?: SourceKey[]; /** Kennung aus FACTS */ f?: string[] }
export interface Topic { id: string; re: RegExp; name: string; say: Statement[]; next: string }

export const KNOWLEDGE: Topic[] = [
  { id: 'aerob', name: 'aerob und anaerob', re: / (aerob\w*|anaerob\w*|sauerstoffschuld|energiesystem\w*) /, next: 'Was bringt lockeres Training?', say: [
    { t: 'Aerob heißt, dass deine Muskeln Energie mit Sauerstoff gewinnen, aus Kohlenhydraten und Fett. Anaerob geht ohne Sauerstoff, sehr schnell, aber nur kurz. Beides läuft fast immer gleichzeitig.', g: 'gut', s: ['gastin'] },
    { t: 'Bei voller Anstrengung liefern beide Wege nach etwa ein bis zwei Minuten gleich viel. Alles, was länger dauert, lebt vor allem vom aeroben Weg. Deshalb zählt er beim Radfahren und Laufen am meisten.', g: 'gut', s: ['gastin'] },
    { t: 'Die Uhr misst das nicht direkt. Sie schließt nur aus Puls oder Leistung darauf.', g: 'regel' }] },
  { id: 'intensity', name: 'Intensität', re: / (80 20|80 zu 20|polarisiert\w*|intensitaetsverteilung|trainingsintensitaet|wie hart soll(te)? man|grundlagenausdauer|ausdauertraining) /, next: 'Wie entsteht Fortschritt?', say: [
    { t: 'Sehr gute Ausdauersportler machen rund 80 % ihrer Einheiten locker und etwa 20 % hart. Das beschreibt, was sie tun, und beweist nicht, dass genau diese Aufteilung für jeden die beste ist.', g: 'teils', s: ['seiler'] },
    { t: 'Im Vergleich verschiedener Aufteilungen verbesserte viel locker und wenig sehr hart die VO2max etwas mehr. Bei anderen Leistungswerten war es ähnlich.', g: 'gut', s: ['tid'] },
    { t: 'Für den Alltag reicht meist: das meiste locker, ein bis zwei harte Einheiten pro Woche und dazwischen Abstand.', g: 'regel' }] },
  { id: 'adapt', name: 'Anpassung', re: / (superkompensation|anpassung\w*|trainingseffekt|trainingsreiz|entsteht fortschritt|wird man (fitter|besser|schneller)|warum wird man|trainingswirkung) /, next: 'Was ist Periodisierung?', say: [
    { t: 'Training setzt einen Reiz, besser wirst du in der Zeit danach. Dafür müssen Reiz und Pause zusammenpassen und sich über Wochen wiederholen.', g: 'regel' },
    { t: 'Fast jeder wird durch Training fitter. Wer in einer Studie mit wenigen Einheiten keine Wirkung zeigte, verbesserte sich, sobald zwei dazukamen.', g: 'teils', f: ['montero17'] },
    { t: 'Das Bild der Superkompensation mit einem festen besten Zeitpunkt ist stark vereinfacht. Wie schnell sich jemand anpasst, ist sehr verschieden und vom Zufall schwer zu trennen.', g: 'teils', s: ['kiely', 'response'] }] },
  { id: 'period', name: 'Periodisierung', re: / (periodisier\w*|blocktraining|trainingsblock|trainingsbloecke|trainingsphase\w*|makrozyklus|mesozyklus|aufbauphase) /, next: 'Was ist Überlastung?', say: [
    { t: 'Periodisierung heißt, das Training in Abschnitte mit verschiedenen Schwerpunkten zu teilen, statt immer dasselbe zu machen.', g: 'regel' },
    { t: 'Blöcke mit einem klaren Schwerpunkt brachten trainierten Sportlern im Mittel etwas mehr als eine gleichmäßige Mischung. Die Studien waren aber klein und nicht sehr gut gemacht.', g: 'teils', s: ['molmen'] },
    { t: 'Einen festen Ablauf, der für alle passt, gibt es nicht. Die alten Annahmen dahinter werden auch in der Forschung angezweifelt.', g: 'teils', s: ['kiely'] }] },
  { id: 'overload', name: 'Überlastung', re: / (ueberlastung\w*|overreaching|ueberlastungszeichen|trainingslast steigern|10 prozent regel|10 regel|belastung steigern) /, next: 'Wie wichtig ist Regeneration?', say: [
    { t: 'Ein kurzes Formtief nach harten Tagen gehört dazu. Hält es trotz Pause über Wochen an, kann es zu viel geworden sein. Einen einzelnen Messwert, der das beweist, gibt es nicht.', g: 'gut', s: ['ots'] },
    { t: 'Beim Laufen gingen einzelne Läufe, die mehr als 10 % länger waren als der längste der letzten 30 Tage, mit mehr Überlastungsverletzungen einher. Deshalb rechnet dein Lauflimit damit.', g: 'teils', s: ['runspike'] },
    { t: 'Das Verhältnis aus kurzer und langer Last, oft ACWR genannt, taugt nicht als sichere Grenze gegen Verletzungen.', g: 'teils', s: ['acwr'] }] },
  { id: 'regen', name: 'Regeneration', re: / (wichtig ist (die )?(regeneration|erholung|pause)|warum (braucht man )?(pausen|ruhetage|regeneration)|wie lange dauert (die )?(regeneration|erholung)|erholungszeit|regenerationszeit) /, next: 'Wie wichtig ist Schlaf?', say: [
    { t: 'Nach lockerem Training hat sich die Herzsteuerung in Studien meist binnen 24 Stunden erholt, nach hartem frühestens nach etwa 48 Stunden. Muskeln und Sehnen können länger brauchen, das misst die Uhr nicht.', g: 'gut', f: ['stanley13'] },
    { t: 'Eigene Angaben zum Befinden zeigen die Belastung oft besser als gemessene Werte. Dein Gefühl zählt also mit.', g: 'gut', s: ['saw'] },
    { t: 'Schon kurze Trainingspausen senken die Ausdauer etwas, einzelne Ruhetage sind dafür aber kein Grund zur Sorge.', g: 'teils', s: ['detrain'] }] },
  { id: 'sleepwhy', name: 'Schlaf', re: / (wichtig ist (der )?schlaf|warum ist schlaf|schlaf (so )?wichtig|schlafmangel|schlaf und (training|leistung)) /, next: 'Wie schlafe ich zurzeit?', say: [
    { t: 'Zu wenig Schlaf senkt die körperliche Leistung im Mittel, nachmittags eher als morgens.', g: 'gut', s: ['craven'] },
    { t: 'Mehrere kurze Nächte verschlechtern die Aufmerksamkeit immer weiter, oft ohne dass man es selbst merkt.', g: 'gut', s: ['chronic'] },
    { t: 'Länger zu schlafen half Sportlern am ehesten. Die Studien dazu sind aber nicht besonders gut.', g: 'teils', s: ['extend'] }] },
  { id: 'hrvuse', name: 'HRV', re: / (wofuer ist (die )?hrv|nach hrv trainieren|hrv training|hrv gesteuert\w*|sagt (mir )?(die )?hrv|aussagekraft|hrv (genau|zuverlaessig|wichtig)|wichtig ist (die )?hrv) /, next: 'Wie ist meine HRV?', say: [
    { t: 'Die HRV zeigt, wie dein Herz gesteuert wird. Brauchbar ist sie nur im Verlauf: mindestens drei Messungen pro Woche, verglichen mit deinem eigenen Bereich.', g: 'gut', s: ['plews', 'buchheit'] },
    { t: 'Eine hohe HRV ist nicht immer gut und eine niedrige nicht immer schlecht. Auch bei Überlastung kann sie steigen.', g: 'gut', s: ['bellenger', 'lemeur'] },
    { t: 'Training nach HRV zu steuern, brachte im Mittel nur einen kleinen Vorteil, der nicht gesichert ist.', g: 'teils', s: ['duking'] }] },
  { id: 'develop', name: 'Leistungsentwicklung', re: / (leistungsentwicklung|leistungssteigerung|wie lange dauert es bis|ab wann sieht man|wann sieht man (fortschritt\w*|erfolge)|wie schnell wird man|form halten|form verlieren|verliere ich (meine )?(form|fitness|kondition)) /, next: 'Analysiere meine Fortschritte.', say: [
    { t: 'In Studien mit harten Intervallen stieg die VO2max schon in etwa acht Wochen messbar. Bei gut Trainierten sind die Schritte kleiner.', g: 'teils', f: ['helgerud07'] },
    { t: 'Form zu halten kostet weniger als sie aufzubauen: Zwei Einheiten pro Woche reichten bis zu 15 Wochen, solange die Intensität blieb.', g: 'teils', f: ['spiering21'] },
    { t: 'Ganz ohne Training sank die VO2max gut trainierter Sportler nach drei Wochen um 7 %. Das war eine sehr kleine Studie.', g: 'teils', f: ['coyle84'] }] },
]

const cite = (x: Statement) => [...(x.s ?? []).map((k) => `${SOURCES[k].by}, doi ${SOURCES[k].doi}`), ...(x.f ?? []).map((id) => { const f = FACTS.find((y) => y.id === id)!; return `${f.src!.by} ${f.src!.y}, doi ${f.src!.doi}` })]
const answer = (t: Topic, n: number): Reply => {
  const x = t.say[n]
  return { topic: `k:${t.id}:${n}`, text: `${x.t}${x.g === 'regel' ? ' Das ist eine Faustregel.' : ''}`, data: [`Belegstufe: ${GRADE_T[x.g]}`, ...cite(x), 'allgemeines Wissen, nicht aus deinen Daten'], next: [...(n + 1 < t.say.length ? ['Mehr dazu'] : []), 'Wie sicher ist das?', t.next] }
}
const lastOf = (c: Ctx) => { const m = /^k:(\w+):(\d)$/.exec(c.last ?? ''); const t = m && KNOWLEDGE.find((k) => k.id === m[1]); return t ? { t, n: +m![2] } : null }

/** Nachfragen zum letzten Wissensthema, vor allen anderen Nachfragen */
export const FOLLOW: Intent = { id: 'knowmore', re: /./, go: (c) => {
  const l = lastOf(c)
  if (!l) return null
  if (/^ (und )?(mehr|mehr dazu|weiter|erzaehl mehr|noch was|noch mehr|genauer|und weiter|warum|wieso|erklaer (das|es)?( genauer)?) $/.test(c.s)) return l.n + 1 < l.t.say.length ? answer(l.t, l.n + 1) : { topic: c.last!, text: `Mehr Geprüftes habe ich zum Thema ${l.t.name} nicht.`, data: [], next: [l.t.next, 'Was soll ich heute trainieren?'] }
  if (/ (wie sicher|stimmt das|bewiesen|belegt|studie\w*|quelle\w*|woher weisst|wirklich|ist das sicher) /.test(c.s)) { const x = l.t.say[l.n], q = cite(x); return { topic: c.last!, text: x.g === 'regel' ? 'Das ist eine Faustregel aus der Trainingslehre, eine geprüfte Studie habe ich dafür nicht.' : `Das ist ${GRADE_T[x.g]}. ${x.g === 'gut' ? 'Es stützt sich auf eine Übersicht mehrerer Arbeiten oder einen Konsens.' : 'Einzelne Studien sprechen dafür, sie sind klein, uneinheitlich oder reine Beobachtungen.'} Ob es bei dir genauso ist, sagt das nicht.`, data: q, next: ['Mehr dazu', l.t.next] } }
  return null
} }
export const KNOW: Intent[] = KNOWLEDGE.map((t) => ({ id: `know-${t.id}`, re: t.re, not: / (bin ich|habe ich|habe|bei mir|mein\w*) /, go: () => answer(t, 0) }))
