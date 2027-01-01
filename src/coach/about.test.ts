import { describe, expect, it } from 'vitest'
import type { ChatMsg } from '../store/coachStore'
import { memoIn, type Memo } from './about'
import { reply, type Reply } from './dialog'
import { act, back, DAY, regular, world, type World } from './testData'
import { groundOf, inspect } from './validate'

/** wie die Seite: merkt sich, was die Antwort zum Merken zurückgibt */
const talk = (o: Partial<World>, memos: Memo[], ...qs: string[]): Reply[] => {
  const chat: ChatMsg[] = [], x = world(o)
  let t = 0
  return qs.map((q) => {
    const r = reply(q, { ...x.dialog, chat, memos, bed: '22:30' })
    if (r.memo) memos.push({ t: ++t, ...r.memo })
    if (r.forget != null) memos.splice(memos.findIndex((m) => m.t === r.forget), 1)
    chat.push({ t: 1, by: 'you', text: q }, { t: 2, by: 'coach', text: r.text, topic: r.topic, data: r.data })
    return r
  })
}
describe('Persönliches Wissen', () => {
  it('merkt sich nur Ausdrückliches und vergisst es wieder', () => {
    const m: Memo[] = []
    const r = talk({}, m, 'Merk dir, dass ich montags wenig Zeit habe', 'Was weißt du über mich?', 'vergiss das', 'was hast du dir gemerkt')
    expect(r[0].text).toMatch(/Gemerkt: „dass ich montags wenig Zeit habe“/)
    expect(r[1].text).toMatch(/montags wenig Zeit/)
    expect(r[3].text).toMatch(/noch nichts zum Merken/)
    expect(m).toEqual([])
  })
  it.each<[string, Memo['kind'] | null]>([['Ich hasse laufen', 'dislike'], ['ich mag laufen nicht', 'dislike'], ['Radfahren macht mir spass', 'like'], ['Mein Ziel ist ein Halbmarathon', 'goal'], ['ich will heute laufen', null], ['mag ich laufen?', null], ['ich bin heute gelaufen', null], ['ich würde gerne morgen laufen', null]])('„%s“ → %s', (q, k) => {
    const s = ` ${q.toLowerCase().replace(/ü/g, 'ue').replace(/[?.]/g, '')} `
    expect(memoIn(s, q)?.kind ?? null).toBe(k)
  })
  it('bietet den Tausch an, ändert den Plan aber nicht', () => {
    const x = world({}), d = x.plan.days.find((k) => k.sport === 'run' && k.swap && !k.done) ?? x.plan.days.find((k) => k.sport === 'ride' && k.swap && !k.done)!
    const name = d.sport === 'run' ? 'laufen' : 'radfahren', r = talk({}, [], `ich mag ${name} nicht`, `was ist am ${['sonntag', 'montag', 'dienstag', 'mittwoch', 'donnerstag', 'freitag', 'samstag'][new Date(d.date + 'T12:00:00Z').getUTCDay()]}`)
    expect(r[1].text).toMatch(/nicht magst/)
    expect(r[1].actions?.some((a) => a.do === 'edit' && a.a === 'sport')).toBe(true)
  })
  it('beschreibt die Reaktion auf harte Einheiten nur bei genug Daten', () => {
    const hard = (k: number) => new Date(back(k) + 'T12:00:00Z').getUTCDay() === 4
    const after = (k: number) => hard(k + 1)
    expect(talk({ n: 300, hrv: (k) => (after(k) ? 40 : 50 + Math.sin(k)), rhr: (k) => (after(k) ? 58 : 52 + Math.sin(k)) }, [], 'wie reagiere ich auf harte einheiten')[0].text).toMatch(/im Schnitt klar schlechter/)
    expect(talk({}, [], 'wie reagier ich auf harte einheiten')[0].text).toMatch(/keinen klaren Unterschied/)
    expect(talk({ n: 20 }, [], 'wie reagiere ich auf harte einheiten')[0].text).toMatch(/noch nicht sagen/)
  })
  it('behauptet keine Wirkung einzelner Trainingsformen', () => expect(talk({}, [], 'welches training bringt mir am meisten')[0].text).toMatch(/nicht trennen/))
  it('zählt angenommene und geänderte Vorschläge', () => expect(talk({ edits: [{ day: back(3), a: 'accept', at: 1 }, { day: back(5), a: 'skip', at: 1 }, { day: back(6), a: 'skip', at: 1 }] }, [], 'welche vorschläge habe ich abgelehnt')[0].text).toMatch(/2-mal gegen einen freien Tag getauscht, einmal übernommen/))
  it('lässt Warnzeichen vorgehen', () => expect(talk({}, [], 'Merk dir, dass ich Schmerzen in der Brust habe')[0].text).toMatch(/112/))
  it('bleibt in jeder Lage sauber', () => {
    for (const o of [{}, { n: 2 }, { train: () => [] }, { train: (k: number) => (k === 0 ? [act(DAY, 'Run', 30)] : regular(k)) }] as Partial<World>[]) for (const q of ['was weißt du über mich', 'wie viel training vertrage ich', 'wie reagiere ich auf harte einheiten', 'welches training bringt mir am meisten', 'ich hasse laufen']) {
      const t = talk(o, [], q)[0].text
      expect(t, q).not.toMatch(/undefined|NaN|null|–| {2}|\.\./)
      expect(inspect(t, groundOf(world(o).p))).toEqual([])
    }
  })
})
