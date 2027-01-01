import { expect, it, describe } from 'vitest'
import type { ChatMsg } from '../store/coachStore'
import { reply, type Reply } from './dialog'
import { world, type World } from './testData'
import { Ev, untraced, whenIn } from './values'

const talk = (o: Partial<World>, ...qs: string[]): Reply[] => {
  const chat: ChatMsg[] = [], x = world(o)
  return qs.map((q) => { const r = reply(q, { ...x.dialog, chat, bed: '22:30' }); chat.push({ t: 1, by: 'you', text: q }, { t: 2, by: 'coach', text: r.text, topic: r.topic, data: r.data }); return r })
}
/** gestern 9.000, heute bisher 3.000, sonst 8.000 */
const steps = (k: number) => (k === 0 ? 3000 : k === 1 ? 9000 : 8000)

describe('Messwerte nachschlagen', () => {
  it.each(['Wieviele schritte bin ich gerstern und heute gelaufen', 'schrite gestern und heute', 'wie viele Schritte hatte ich gestern und heute?', 'zeig mal schritte von gestern un heut', 'wievil schritte hab ich gestern gemacht und heute'])('versteht „%s“', (q) => {
    const t = talk({ steps }, q)[0].text
    expect(t).toContain('Gestern waren es 9.000 Schritte und heute sind es bisher 3.000')
  })
  it('führt das Gespräch weiter', () => {
    const r = talk({ steps }, 'wieviel schritte gestern', 'und vorgestern?', 'ist das viel?', 'und schlaf?', 'und letzte woche?', 'und heute?').map((x) => x.text)
    expect(r[0]).toMatch(/^Gestern waren es 9\.000/)
    expect(r[1]).toMatch(/^Vorgestern waren es 8\.000/)
    expect(r[2]).toMatch(/8\.000.*ganz normal/)
    expect(r[3]).toMatch(/Nacht auf vorgestern waren es \d:\d\d Stunden Schlaf/)
    expect(r[4]).toMatch(/^Letzte Woche waren es im Schnitt \d:\d\d Stunden Schlaf pro Nacht/)
    expect(r[5]).toMatch(/^Letzte Nacht waren es/)
  })
  it('ordnet gegen den eigenen Schnitt ein und beurteilt den laufenden Tag nicht', () => {
    expect(talk({ steps: (k) => (k === 1 ? 16000 : 8000) }, 'schritte gestern')[0].text).toContain('mehr als bei dir üblich, dein Schnitt liegt bei 8.000')
    expect(talk({ steps }, 'schritte heute')[0].text).toBe('Heute sind es bisher 3.000 Schritte.')
    expect(talk({ steps }, 'schritte heute', 'ist das wenig?')[1].text).toMatch(/Der Tag läuft noch/)
  })
  it('sagt, was fehlt, statt etwas zu erfinden', () => {
    expect(talk({ steps: (k) => (k === 1 ? null : 8000) }, 'schritte gestern')[0].text).toBe('Für gestern ist noch kein Wert angekommen.')
    expect(talk({ steps: (k) => (k === 0 ? null : 8000) }, 'schritte gestern und heute')[0].text).toMatch(/^Gestern waren es 8\.000 Schritte\. Für heute ist noch kein Wert/)
    expect(talk({ weight: () => null }, 'wieviel wiege ich')[0].text).toMatch(/noch kein Wert/)
    expect(talk({ n: 3 }, 'schritte gestern')[0].text).not.toMatch(/Schnitt/)
    expect(talk({ steps }, 'warum hab ich so wenig schritte')[0].text).toMatch(/Den Grund kenne ich nicht/)
  })
  it('lässt keine Zahl ohne Herkunft stehen', () => {
    const e = new Ev(); e.n(9000); e.h(7.5)
    expect(untraced('Es waren 9.000 Schritte und 7:30 Stunden.', e.seen)).toEqual([])
    expect(untraced('Es waren 9.001 Schritte.', e.seen)).toEqual(['9.001'])
    const worlds: Partial<World>[] = [{}, { n: 2 }, { n: 12 }, { sleep: () => null, hrv: () => null }, { steps: () => null }, { train: () => [] }]
    const qs = ['schritte gestern und heute', 'schritte diese woche', 'schlaf letzte woche', 'hrv gestern', 'ruhepuls letzte 14 tage', 'kilometer diese woche gefahren', 'gewicht letzten monat', 'wie viele einheiten letzte woche', 'wie lange hab ich am montag trainiert', 'zeig mir meine werte', 'geht es mir besser als letzte woche', 'etagen gestern', 'tageslast gestern', 'hab ich abgenommen', 'kalorien letzte woche']
    for (const o of worlds) for (const q of qs) for (const r of talk(o, q, 'ist das viel?', 'und gestern?')) {
      expect(r.text, q).not.toMatch(/undefined|NaN|null|Infinity|–| {2}|\.\.|keinen sicheren Wert|(^|[^\d.,])1 (Tage|Stunden|Einheiten|Schritte)\b/)
      if (r.seen) expect(untraced(r.text, r.seen), `${q}: ${r.text}`).toEqual([])
    }
  })
  it('liest Zeiträume', () => {
    expect(whenIn(' gestern und heute ', '2030-03-15')).toEqual({ days: ['2030-03-14', '2030-03-15'] })
    expect(whenIn(' gestern nacht ', '2030-03-15', true)).toEqual({ days: ['2030-03-15'] })
    expect(whenIn(' letzte woche ', '2030-03-15')).toMatchObject({ from: '2030-03-04', to: '2030-03-10' })
    expect(whenIn(' am montag ', '2030-03-15')).toEqual({ days: ['2030-03-11'] })
  })
})

/** Alltägliche Nachrichten mit Fehlern: woran man die passende Antwort erkennt */
describe('Einfaches Deutsch und Tippfehler', () => {
  it.each<[string, RegExp]>([
    ['wi is meine hrv heute', /HRV/], ['was war mein ruhepuls gestern', /Ruhepuls bei \d+ Schlägen/], ['wieviel wiege ich', /kg/], ['hab ich abgenommen', /vier Wochen/], ['wieviel km bin ich diese woche gefahren', /km beim Radfahren/],
    ['wie viel hab ich trainirt letzte woche', /Stunden Training/], ['wieso ist mein puls so hoch heute', /Ruhepuls/], ['was mach ich heute training', /Vorschlag/], ['ich will besser werden rad', /Training/], ['wie werd ich schneler beim laufen', /Training/],
    ['geht es mir besser als letzte woche', /sieben Tagen/], ['zeig mir meine werte von heute', /Erholungswert .*HRV .*Ruhepuls .*Schlaf/], ['ist 30 min genug', /regelmäßig/], ['trainier ich zu wenig', /12 Wochen/], ['hab kopfschmerzen', /nichts Hartes.*112/],
    ['halte ich mich an den plan', /Plan/], ['vergleich diese woche mit letzte woche', /Trainiert hast du/], ['wie viel stress habe ich', /Stress im Tagesverlauf/], ['wann soll ich schlafen gehn', /22:30/], ['was ist gut für regeneration', /Schlaf/],
    ['was heist tsb', /Form/], ['verschieb das training auf sontag', /übermorgen/], ['mir tut knie weh', /wehtut/], ['soll ich heute trainiren oder pause', /Vorschlag/], ['wie is meine erholung', /Erholungswert/],
    ['wer wird weltmeister', /nicht verstanden|keine gute Antwort|nicht mit|kenne ich mich nicht aus|nicht nachsehen|nicht meine Stärke/], ['wie wird das wetter morgen', /nicht verstanden|keine gute Antwort|nicht mit|Wetter/], ['erzähl einen witz', /nicht verstanden|keine gute Antwort|nicht mit|kenne ich mich nicht aus|nicht nachsehen|nicht meine Stärke/],
  ])('%s', (q, re) => expect(talk({}, q)[0].text).toMatch(re))
})
