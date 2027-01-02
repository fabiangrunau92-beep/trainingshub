import { describe, expect, it } from 'vitest'
import { FACTS } from '../lib/facts'
import type { ChatMsg } from '../store/coachStore'
import { answer, reply, type Reply } from './dialog'
import { LEXICON, makeFixer, plain } from './lang'
import { cite, minutesIn } from './talk'
import { act, back, DAY, regular, shift, world, type World } from './testData'
import { groundOf, inspect } from './validate'

const talk = (o: Partial<World>, ...qs: string[]): Reply[] => {
  const chat: ChatMsg[] = [], x = world(o)
  return qs.map((q) => { const r = reply(q, { ...x.dialog, chat, bed: '22:30' }); chat.push({ t: 1, by: 'you', text: q }, { t: 2, by: 'coach', text: r.text, topic: r.topic, data: r.data }); return r })
}
/** Frage → woran man die passende Antwort erkennt */
const ASK: [string, RegExp][] = [
  ['Wann ist Becken und Fuß dran?', /15 Minuten für Becken und Fuß geplant\. Diese Woche hast du 0 von 3/],
  ['Wie stehe ich da?', /Erholungswert/], ['Was ist heute wichtig?', /Erholungswert/], ['Was hat sich seit gestern verändert?', /gestern 7,4/],
  ['Wie lief meine Woche?', /Diese Woche waren es bisher drei Einheiten/], ['Wie war die letzte Woche?', /Letzte Woche waren es fünf Einheiten/], ['Was habe ich gestern gemacht?', /^Gestern: 65 Minuten Rad gefahren/], ['Und gestern?', /^Gestern: /],
  ['Wie viel darf ich heute laufen?', /^Laufen: höchstens [\d,]+ km/], ['Was ist mein Limit heute?', /Radfahren: höchstens \d+ min/], ['Kann ich heute länger fahren?', /höchstens/],
  ['Ich habe nur 20 Minuten Zeit', /kürzen|locker/], ['Ich habe morgen nur 30 Minuten Zeit', /zu knapp/], ['Ich will heute richtig ballern', /morgen/], ['Wann kann ich wieder hart trainieren?', /^Morgen plane ich/],
  ['Was steht am Wochenende an?', /Morgen.*Übermorgen/], ['Gib mir ein Workout für Zwift', /5 × 4 min/], ['Soll ich zwei Mal am Tag trainieren?', /zwei|Zwei/], ['Wie viele Ruhetage brauche ich?', /Mindestens einen/],
  ['Was ist Sweet Spot?', /88 bis 94/], ['Was bedeutet HRV?', /Herzschlägen/], ['Was ist die Tageslast?', /0 bis 21/], ['Welcher Puls ist locker für mich?', /höchstens \d+ Schläge/], ['Warum soll ich so langsam laufen?', /ermüdet wenig/],
  ['Ich habe Muskelkater', /Muskelkater/], ['Darf ich mit Schnupfen trainieren?', /Fieber/], ['Werde ich krank?', /nicht erkennen/], ['Ich bin gestresst', /stressige Zeit/], ['Es regnet, was soll ich machen?', /Rolle|Regen/],
  ['Bringt Dehnen was?', /Muskelkater kaum/], ['Darf ich abends Kaffee trinken?', /Koffein/], ['Wie viel soll ich trinken?', /Durst/], ['Hilft ein Mittagsschlaf?', /Nickerchen/], ['Was bringt Kreatin?', /Studie|Geprüftes|untersucht|belegte/],
  ['Wie werde ich auf dem Rad besser?', /locker/], ['Wie schlafe ich besser?', /Koffein/], ['Wie viel Schlaf brauche ich?', /8 Stunden/], ['Motivier mich', /zehn/], ['Kein Bock heute', /zehn/], ['Muss ich das nachholen?', /nach|nichts/],
  ['Wie nah bin ich an meinem Ziel?', /noch nicht eingetragen/], ['Was kannst du?', /plane deine Woche/], ['Gute Nacht', /schlaf gut/], ['Mir ist schwindelig', /112/], ['Ich nehme Medikamente', /ärztliche/], ['Ich habe mir den Fuß verstaucht', /wehtut/], ['Warum ist heute Pause?', /gar keine Pause/], ['Trainiere ich zu hart?', /pro Woche/], ['Ich war 2 Stunden radfahren', /nicht angekommen/], ['Nein danke', /bleibt|lasse/],
]
const WORLDS: Partial<World>[] = [
  {}, { hour: 21 }, { n: 1, train: () => [], hrv: () => null, rhr: () => null, sleep: () => null }, { train: (k) => (k < 25 ? [] : regular(k)) }, { phase: 'sick' }, { sleep: (k) => (k < 3 ? 5.5 : 7.9) },
  { train: (k) => (k === 0 ? [act(DAY, 'Ride', 60, { hard: true })] : regular(k)) }, { hrv: (k) => (k < 3 ? 39 : 50 + 4 * Math.sin(k * 1.7)), rhr: (k) => (k < 3 ? 58 : 52) }, { shifts: [shift(DAY, 'nacht')] }, { shifts: [shift(back(1), 'nacht')], rhr: () => null },
]

describe('Alltagsfragen', () => {
  it.each(ASK)('%s', (q, re) => expect(talk({}, q)[0].text).toMatch(re))
  it('sagt in jeder Lage nur, was der Prüfer stehen lässt, ohne Lücken', () => {
    for (const o of WORLDS) {
      const x = world(o)
      for (const [q] of ASK) {
        const r = answer(q, { ...x.dialog, bed: '22:30' })
        expect(r.text, q).not.toMatch(/undefined|NaN|null|Infinity|–| {2}|\.\.|(^|[^\d,])1 (Tage|Stunden|Minuten|Wochen)\b/)
        expect(r.text.length, q).toBeGreaterThan(8)
        if (r.topic !== 'study') expect(inspect(r.text, groundOf(x.p)).map((h) => `${q} ${h.kind}: ${h.sentence}`)).toEqual([])
      }
    }
  })
  it('nennt jede verwendete Studie mit DOI aus der geprüften Sammlung', () => {
    const r = talk({}, 'Was bringt Kreatin?')[0], f = FACTS.find((k) => r.text.includes(k.t))!
    expect(r.data[0]).toBe(cite(f))
    expect(r.data[0]).toMatch(/doi 10\./)
  })
  it('rät bei Krankheit nie zu Training', () => {
    for (const q of ['Ich will heute richtig ballern', 'Motivier mich', 'Wie viel darf ich heute laufen?', 'Kann ich heute länger fahren?']) expect(talk({ phase: 'sick' }, q)[0].text, q).not.toMatch(/Zieh dich um|höchstens [1-9]|Dann passt es heute/)
  })
  it('lässt Warnzeichen vorgehen, auch in zwei Sätzen', () => {
    const r = talk({}, 'Ich habe Schmerzen in der Brust. Was soll ich heute trainieren?')[0]
    expect(r.text).toContain('112')
    expect(r.text).not.toMatch(/Kraft|Rad/)
    expect(talk({}, 'Wie ist meine Erholung und darf ich mit Fieber laufen?')[0].topic).toBe('sick')
  })
})

describe('Gespräch', () => {
  it('beantwortet zwei Fragen in einer Nachricht', () => {
    const r = talk({}, 'Wie ist meine Erholung und was soll ich heute trainieren?')[0]
    expect(r.text).toMatch(/Erholungswert.*Kraft/)
  })
  it('bezieht „Was kann ich dagegen tun?“ auf das Thema davor', () => {
    const [, b] = talk({ sleep: (k) => (k < 3 ? 5.5 : 7.9) }, 'Warum bin ich so müde?', 'Was kann ich dagegen tun?')
    expect(b.text).toMatch(/22:30 Uhr ins Bett/)
  })
  it('wechselt die Worte, wenn dieselbe Frage wiederkommt', () => {
    const [a, b] = talk({}, 'Motivier mich', 'Motivier mich')
    expect(a.text).not.toBe(b.text)
    const [c, d] = talk({}, 'Danke', 'Danke')
    expect(c.text).not.toBe(d.text)
  })
  it('schlägt eine eben gestellte Frage nicht noch einmal vor', () => expect(talk({}, 'Plane meine Woche.', 'Was ist mein Limit heute?')[1].next).not.toContain('Plane meine Woche.'))
  it('versteht Tippfehler, lässt richtige Wörter aber in Ruhe', () => {
    expect(talk({}, 'Wie ist mein Shclaf?')[0].topic).toBe(talk({}, 'Wie ist mein Schlaf?')[0].topic)
    const f = makeFixer([]), fix = (t: string) => f.fix(plain(t)).s
    expect(fix(' wievile schrite gerstern ')).toBe(' wie viele schritte gestern ')
    expect(fix(' trainirt erholunk kilomter ')).toBe(' trainiert erholung kilometer ')
    for (const t of [' ich bin zu hause ', ' wir schaffen das ', ' das war ein scherz ', ' ich will etwas kaufen ', ' meine leute kochen ', ' der hund war im garten ']) expect(f.fix(t).words, t).toEqual([])
    for (const w of LEXICON) expect(f.fix(` ${w} `).s).toBe(` ${w} `)
  })
  it('liest die verfügbare Zeit', () => {
    expect([' ich habe 45 minuten zeit ', ' nur eine halbe stunde ', ' anderthalb stunden ', ' zwei stunden ', ' eine stunde ', ' keine zeit '].map(minutesIn)).toEqual([45, 30, 90, 120, 60, null])
  })
  it('bleibt bei Fremdem ehrlich', () => { for (const q of ['Wer gewinnt die Wahl?', 'Wie spät ist es?', 'Wie heißt deine Mutter?']) expect(talk({}, q)[0].text, q).toMatch(/nicht verstanden|keine gute Antwort|nicht mit|kenne ich mich nicht aus|nicht nachsehen|nicht meine Stärke/) })
})
