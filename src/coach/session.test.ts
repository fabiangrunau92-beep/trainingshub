import { describe, expect, it } from 'vitest'
import type { ChatMsg } from '../store/coachStore'
import { reply, type Reply } from './dialog'
import { similar } from './session'
import { act, back, DAY, regular, shift, world, type World } from './testData'
import { groundOf, inspect } from './validate'
import { untraced } from './values'

const talk = (o: Partial<World>, ...qs: string[]): Reply[] => {
  const chat: ChatMsg[] = [], x = world(o)
  return qs.map((q) => { const r = reply(q, { ...x.dialog, chat, bed: '22:30' }); chat.push({ t: 1, by: 'you', text: q }, { t: 2, by: 'coach', text: r.text, topic: r.topic, data: r.data }); return r })
}
const night = (k: number) => (k === 0 ? 5.2 : 7.8 + 0.3 * Math.sin(k))
/** heute mit weniger Leistung und mehr Puls, kurze Nacht, gestern hart */
const bad: Partial<World> = { sleep: night, train: (k) => (k === 0 ? [act(DAY, 'Ride', 62, { w: 150, avgHr: 146 })] : k === 1 ? [act(back(1), 'Ride', 65, { hard: true })] : regular(k)) }
const low: Partial<World> = { hrv: (k) => (k < 3 ? 39 : 50 + 4 * Math.sin(k * 1.7)), rhr: (k) => (k < 3 ? 58 : 52), sleep: (k) => (k < 2 ? 5.5 : 7.9) }
/** Ursache behauptet */
const PROOF = /(weil du (schlecht|wenig|kurz) geschlafen|liegt an |lag an |ist der Grund|verursacht|deshalb war dein)/

describe('Einzelne Einheit erklären', () => {
  it('führt Fabians Beispiel über drei Fragen', () => {
    const [a, b, c] = talk(bad, 'Warum war mein Training heute so schlecht?', 'Und woran könnte das liegen?', 'Was soll ich morgen machen?')
    expect(a.text).toMatch(/Heute bist du 62 Minuten Rad gefahren.*Puls mit 146 höher.*Leistung mit 150 Watt niedriger.*passt zu deinem Eindruck/)
    expect(b.topic).toBe(a.topic)
    expect(b.text).toMatch(/5:12 Stunden Schlaf.*harte Einheit.*Beweis für die Ursache ist es nicht/)
    expect(b.text).not.toMatch(PROOF)
    expect(c.text).toMatch(/^Morgen .*etwas Lockeres/)
    expect(c.actions?.[0]).toMatchObject({ do: 'edit', a: 'easy' })
  })
  it.each(['training heut war schlecht', 'mein trainig war heute mies', 'wieso war die fahrt heute so anstrengend', 'warum bin ich heute so langsam gefahren'])('versteht „%s“ gleich', (q) => expect(talk(bad, q)[0].topic).toBe(`s:${talk(bad, 'Warum war mein Training heute so schlecht?')[0].topic.slice(2)}`))
  it('widerspricht, wenn die Zahlen nicht schlecht sind, und nennt den Tag ohne Training', () => {
    const [a, b] = talk({}, 'warum war mein training heute so schlecht', 'woran lag das')
    expect(a.text).toMatch(/Von heute ist noch keine Einheit angekommen.*nicht schlecht aus/)
    expect(b.text).toMatch(/keine Erklärung.*messe ich nicht/)
  })
  it('sagt, was fehlt', () => {
    expect(talk({ ...bad, sleep: (k) => (k === 0 ? null : 7.8) }, 'warum war mein training heute so schlecht', 'warum')[1].text).toMatch(/Für Schlaf fehlt mir an dem Tag ein Wert/)
    expect(talk({ n: 20, train: (k) => (k === 0 ? [act(DAY, 'Run', 30)] : []) }, 'wie war mein training heute')[0].text).toMatch(/noch zu wenige/)
    expect(talk({ n: 3, train: () => [] }, 'mein training war schlecht')[0].text).toMatch(/keine Einheit/)
    expect(talk({ train: (k) => (k === 0 ? [act(DAY, 'WeightTraining', 40)] : regular(k)) }, 'wie war mein training heute')[0].text).toMatch(/Krafttraining kann ich nicht bewerten/)
  })
  it('kennt Nachtdienst, Hitze und Pause', () => {
    expect(talk({ ...bad, shifts: [shift(back(1), 'nacht')] }, 'warum war mein training heute so schlecht', 'warum')[1].text).toMatch(/Nachtdienst/)
    expect(talk({ sleep: () => 7.8, train: (k) => (k === 0 ? [act(DAY, 'Ride', 60, { avgTemp: 31 })] : k < 12 ? [] : regular(k)) }, 'warum war mein training heute so schlecht', 'warum')[1].text).toMatch(/31 °C.*Tage kein Training/)
  })
  it('vergleicht nur Ähnliches', () => {
    const a = act(DAY, 'Ride', 60), l = [act(back(3), 'Ride', 60), act(back(4), 'Ride', 150), act(back(5), 'Run', 60), act(back(6), 'Ride', 60, { hard: true }), act(back(7), 'Ride', 60, { indoor: true }), act(back(300), 'Ride', 60)]
    expect(similar(a, l).map((x) => x.date)).toEqual([back(3)])
  })
})
describe('Messwert erklären', () => {
  it('prüft erst, ob die Frage stimmt', () => {
    expect(talk({}, 'warum is meine hrv gesunken')[0].text).toMatch(/nicht gesunken.*normale Schwankung/)
    expect(talk(low, 'Warum ist meine HRV so hoch?')[0].text).toMatch(/nicht höher als sonst/)
  })
  it('nennt Verlauf, Begleitwerte und die Grenze', () => {
    const t = talk(low, 'Warum ist meine HRV gesunken?')[0].text
    expect(t).toMatch(/39 ms.*sieben Tage.*Schlaf.*Ruhepuls.*kein|39 ms.*sieben Tage.*Schlaf.*Ruhepuls.*Beweis für die Ursache ist es nicht/)
    expect(t).not.toMatch(PROOF)
  })
  it('erklärt den zuletzt genannten Tag', () => expect(talk(low, 'hrv gestern', 'warum?')[1].text).toMatch(/^Deine HRV lag gestern bei 39/))
  it('erfindet für Schritte keinen Grund', () => expect(talk({}, 'schritte gestern', 'warum?')[1].text).toMatch(/Grund dafür sehe ich/))
})
it('bleibt in jeder Lage belegbar und lückenlos', () => {
  const worlds: Partial<World>[] = [{}, bad, low, { n: 2 }, { n: 12 }, { sleep: () => null, hrv: () => null, rhr: () => null }, { train: () => [] }, { shifts: [shift(back(1), 'nacht')] }, { phase: 'sick' }, { train: (k) => (k < 25 ? [] : regular(k)) }]
  for (const o of worlds) { const g = groundOf(world(o).p); for (const q of ['Warum war mein Training heute so schlecht?', 'Wie war mein letzter Lauf?', 'Warum ist meine HRV gesunken?', 'Warum ist mein Ruhepuls so hoch?', 'mein training gestern war super']) for (const r of talk(o, q, 'Und woran könnte das liegen?', 'Was soll ich morgen machen?')) {
    expect(r.text, q).not.toMatch(/undefined|NaN|null|Infinity|–| {2}|\.\.|keinen sicheren Wert|(^|[^\d.,:])1 (Tage|Stunden|Minuten|Einheiten)\b/)
    if (r.seen) expect(untraced(r.text, r.seen), r.text).toEqual([])
    expect(inspect(r.text, g).map((h) => `${h.kind} ${h.sentence}`)).toEqual([])
    if (o.phase === 'sick') expect(r.text).not.toMatch(/Morgen plane ich: \d/)
  } }
}, 20000)
