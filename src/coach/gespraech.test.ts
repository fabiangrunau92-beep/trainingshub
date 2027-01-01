/**
 * Alltagsnachrichten mit Tippfehlern und einfachem Deutsch sowie längere Gespräche. Verständnis und sachliche Richtigkeit
 * werden getrennt bewertet: erst, ob das richtige Thema getroffen ist, dann, ob jede Zahl stimmt und keine unzulässige
 * Aussage fällt. Alle Daten sind erfunden.
 */
import { describe, expect, it } from 'vitest'
import type { ChatMsg } from '../store/coachStore'
import { reply } from './dialog'
import { act, back, world, type World } from './testData'
import { groundOf, inspect } from './validate'

const talk = (o: Partial<World>, ...qs: string[]) => { const chat: ChatMsg[] = [], x = world(o); return qs.map((q) => { const r = reply(q, { ...x.dialog, chat }); chat.push({ t: 1, by: 'you', text: q }, { t: 2, by: 'coach', text: r.text, topic: r.topic, data: r.data }); return r }) }
const LOST = /nicht verstanden|keine gute Antwort|komme ich nicht mit/

/** Nachricht → erwarteter Inhalt der Antwort */
const SET: [string, RegExp][] = [
  ['Wieviele schritte bin ich gerstern und heute gelaufen', /Schritte/], ['schrite gestern', /Schritte/], ['wie vil hab ich geschlafen heute nacht', /Stunden/], ['wi is meine hrv heute', /HRV|ms/],
  ['was war mein ruhepuls gestern', /Ruhepuls|Schläge/], ['wieviel km bin ich diese woche gefahren', /km/], ['warum war mein training heute so schlecht', /Minuten/], ['ich war heute schlecht', /Minuten/],
  ['warum is meine hrv gesunken', /HRV/], ['was soll ich heut machen', /Vorschlag|Pause|trainiert/], ['bin ich erholt genug für intervale', /Hartes|Intervalle/], ['wie fit bin ich gerade', /Fitness|Leistung/],
  ['ich komm nicht voran', /Leistung|Training/], ['wie gut ist meine ausdauer', /Fitness|Leistung/], ['werte', /Ruhepuls/], ['puls', /Ruhepuls/], ['mein knie ist besser', /klein ein/], ['mir tut knie weh', /wehtut/],
  ['ist 6 stunden schlaf ok', /zu wenig.*7 bis 9 Stunden/], ['sind 10 stunden schlaf ok', /mehr als üblich/], ['bringt mir laufen was fürs rad', /überträgt/], ['wie viel fett verbrenne ich', /nicht messen/], ['kann ich trotz schlechtem schlaf trainieren', /Eindruck|Harte/],
  ['hab ich heute schon genug gemacht', /Woche|trainiert|Geplant/], ['welches training bringt mir am meisten', /Rad|Training|Einheit/], ['wie reagiere ich auf harte einheiten', /hart/], ['vergleich diese woche mit letzte woche', /Woche/],
  ['was ist Periodisirung', /Abschnitte/], ['wie wichtig ist schlaf', /Leistung/], ['halte ich mich an den plan', /Plan|plan/], ['wieviel watt soll ich fahren', /\d+ bis \d+ W/],
]

describe('Verständnis', () => {
  it('trifft bei allen Alltagsnachrichten das Thema', () => {
    const x = world({}), miss = SET.filter(([q, want]) => { const t = reply(q, { ...x.dialog, chat: [] }).text; return LOST.test(t) || !want.test(t) })
    expect(miss.map(([q]) => q)).toEqual([])
  })
  it('fragt bei Unklarem nach, statt zu raten, und versteht die Auswahl', () => {
    const r = talk({}, 'schlafdings keine ahnung', 'ja')
    expect(r[0].text).toMatch(/Meinst du „.+“/)
    expect(r[0].next.length).toBeGreaterThan(0)
    expect(r[1].text).not.toMatch(LOST)
    expect(r[1].text).not.toMatch(/Meinst du/)
    expect(talk({}, 'schlafdings keine ahnung', 'nein')[1].text).toMatch(/anderen Worten/)
    expect(talk({}, 'blubb')[0].text).toMatch(LOST)
  })
  it('bietet jede Beispielfrage nur an, wenn er sie auch beantworten kann', async () => {
    const { ASKED } = await import('./clarify'), x = world({})
    expect(ASKED.filter(([q]) => { const t = reply(q, { ...x.dialog, chat: [] }); return LOST.test(t.text) || t.topic.startsWith('pick') }).map(([q]) => q)).toEqual([])
  })
  it('bleibt bei fachfremden Fragen ehrlich und bietet nichts Falsches an', () => { for (const q of ['wer wird weltmeister', 'erzähl einen witz', 'wie wird das wetter morgen', 'kennst du ein rezept']) expect(talk({}, q)[0].text, q).toMatch(/nicht aus|nicht meine Stärke|nicht nachsehen/) })
  it('sagt bei gleicher Antwort auf eine andere Frage nicht noch einmal denselben Absatz', () => {
    for (const chat of [['bin ich in form', 'wie fit bin ich'], ['warum werde ich nicht schneller', 'ich komme nicht voran']]) { const r = talk({}, ...chat); expect(r[1].text).not.toBe(r[0].text) }
  })
})

describe('Richtigkeit', () => {
  const LAGEN: [string, Partial<World>][] = [
    ['alles normal', {}],
    ['schlechte Werte', { hrv: (k) => (k < 3 ? 32 : 50), rhr: (k) => (k < 3 ? 61 : 52), sleep: (k) => (k < 3 ? 5 : 7.9) }],
    ['widersprüchlich: HRV hoch, Ruhepuls hoch', { hrv: (k) => (k < 2 ? 64 : 50 + (k % 3)), rhr: (k) => (k < 2 ? 60 : 52 + (k % 2)) }],
    ['veraltet: seit fünf Tagen keine Werte', { hrv: (k) => (k < 5 ? null : 50), rhr: (k) => (k < 5 ? null : 52), sleep: (k) => (k < 5 ? null : 7.8) }],
    ['ohne Training', { train: () => [] }],
    ['jeden Tag hart', { train: (k) => [act(back(k), 'Ride', 75, { hard: true })] }],
    ['neu, drei Tage', { n: 3 }],
  ]
  it.each(LAGEN)('%s: keine unzulässige Aussage', (_, o) => {
    const x = world(o), bad: string[] = []
    for (const [q] of SET) { const t = reply(q, { ...x.dialog, chat: [] }).text; for (const h of inspect(t, groundOf(x.dialog.p))) bad.push(`${q}: ${h.kind}: ${h.sentence}`); if (/NaN|undefined|null|\b1 (Tage|Stunden|Minuten|Schritte)\b/.test(t)) bad.push(`${q}: ${t}`) }
    expect(bad).toEqual([])
  }, 20000)
  it('nennt bei veralteten Werten keinen alten Wert als heutigen', () => {
    const r = talk(LAGEN[3][1], 'wie ist meine hrv heute', 'wie war mein ruhepuls heute', 'wie viel habe ich heute nacht geschlafen')
    for (const x of r) expect(x.text, x.text).toMatch(/kein|noch nicht|nicht da|fehl|zuletzt|Zuletzt/)
  })
  it('hält ein langes Gespräch zusammen', () => {
    const r = talk({ train: (k) => (k === 0 ? [act(back(0), 'Ride', 60, { hard: true })] : k % 2 ? [act(back(k), 'Ride', 60)] : []), hrv: (k) => (k === 0 ? 34 : 50 + (k % 3)), sleep: (k) => (k === 0 ? 5 : 7.8) }, 'Warum war mein Training heute so schlecht?', 'Und woran könnte das liegen?', 'Was soll ich morgen machen?', 'und wie war der schlaf', 'und gestern', 'danke')
    for (const x of r) expect(x.text).not.toMatch(LOST)
    expect(r[1].text).toMatch(/könn|möglich|kann|Ob /)
    expect(r[1].text).not.toMatch(/\b(wegen|deshalb war|verursacht)\b/)
    expect(r[2].text).toMatch(/[Mm]orgen/)
    expect(r[3].text).toMatch(/Stunden/)
    expect(r[4].text).toMatch(/geschlafen|Schlaf/)
  })
})
