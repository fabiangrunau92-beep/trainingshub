import { describe, expect, it } from 'vitest'
import { groundOf, inspect } from './validate'
import { reply, type Action } from './dialog'
import { isHardKind } from './sessions'
import { editOf } from './useCoachEngine'
import { apart, spans } from './review'
import { act, back, world, type World } from './testData'
import { dateIn, monthIn } from './values'

const LOST = /komme ich nicht mit|nicht verstanden|keine gute Antwort|nicht sicher, was du meinst/
function talk(o: Partial<World>, ...qs: string[]) {
  const x = world(o), chat: { t: number; by: 'you' | 'coach'; text: string; topic?: string; data?: string[] }[] = []
  return qs.map((q, i) => { const r = reply(q, { ...x.dialog, chat }); chat.push({ t: 2 * i, by: 'you', text: q }, { t: 2 * i + 1, by: 'coach', text: r.text, topic: r.topic, data: r.data }); return r })
}
/** Alltagsnachrichten der zweiten Runde und was die Antwort mindestens enthalten muss */
const SET: [string, RegExp][] = [
  ['wie war mein dezember', /^Im Dezember waren es \d+ Einheiten/], ['wie war letzter monat', /^Im Februar/], ['vergleich dezember mit november', /Im Dezember.*im November/], ['bin ich fitter als letztes jahr', /[Vv]or einem Jahr/], ['mein bester monat', /Am meisten trainiert/],
  ['wie war 2029', /Im Jahr 2029.*Daten beginnen/], ['wie war ich im sommer', /Im Sommer 2029/], ['wie viel bin ich dieses jahr gefahren', /km Rad gefahren/], ['wie war ich am 3. februar', /^Am 3\.2\./],
  ['welche zone war mein letztes training', /Zone 2/], ['wie hoch war mein puls gestern', /im Schnitt \d+ Schläge/], ['wie schnell war mein letzter lauf', /\d:\d\d Minuten pro Kilometer/], ['wie viel watt hatte ich letztes mal', /Watt/], ['warum war mein puls gestern so hoch', /nicht sicher sagen/],
  ['wie viel locker und wie viel hart trainiere ich', /% der Ausdauerzeit locker/], ['wie viel war ich in zone 2', /Zone 2/], ['wie viele tage am stück trainiert', /hintereinander|ein Tag|Serie/], ['wann hatte ich das letzte mal pause', /letzte Tag ohne Training/], ['welcher tag ist mein schwächster', /Wochentag|niedrigsten/], ['schlafe ich besser wenn ich trainiere', /Nach Training/], ['trainiere ich eher morgens oder abends', /abends/], ['was fällt dir auf', /./],
  ['ich kann morgen nicht', /Soll ich das so machen/], ['ich hab nur am wochenende zeit', /Soll ich das so machen/], ['ich kann diese woche nur 2 mal', /behalten/], ['mach die woche leichter', /locker/], ['mach die woche härter', /nicht/], ['tausch samstag und sonntag', /tauschen/], ['mach das training morgen länger', /Morgen plane ich/], ['ich will diese woche nur laufen', /tausche ich auf Laufen/],
  ['das war viel zu anstrengend', /Einheit von gestern/], ['hab abgebrochen', /in Ordnung/], ['ich hab gestern ausgelassen', /sehe ich eine Einheit/], ['warum soll ich nur 30 minuten', /orientiere/], ['kann ich heute zweimal trainieren', /Limit/], ['ist das nicht zu viel', /Limit/],
  ['was passiert wenn ich 2 wochen pause mache', /Fitnesspunkte würden/], ['was wenn ich heute 2 stunden fahre', /Limit/], ['was wenn ich krank werde', /gesund/], ['ich will 100 km rad fahren schaffe ich das', /längste Fahrt/], ['wie schnell kann ich 10 km laufen', /zügigen Lauf|10 km/], ['wie viel sollte ich wiegen', /Größe/],
  ['brauche ich gels', /Kohlenhydrate/], ['soll ich nüchtern trainieren', /locker/], ['warum ist mein puls am berg so hoch', /Bergauf/], ['warum ist mein puls beim laufen höher als beim rad', /Gewicht/], ['ich hab wadenkrampf', /dehnen/], ['mein rücken zwickt', /reizt/], ['ich hab gestern gesoffen', /Alkohol/], ['bin seit 3 tagen krank', /gestrichen/], ['warum wache ich nachts auf', /normal/], ['ist kreatin gut', /Kraft/],
  ['schick das nach zwift', /Intervals-Kalender/], ['erinner mich morgen ans training', /Mitteilungen/], ['was ist dein job', /plane/], ['du verstehst mich nicht', /Wörtern/],
]
describe('Zweite Runde Alltagsnachrichten', () => {
  const x = world({})
  it('trifft das Thema', () => expect(SET.filter(([q, want]) => { const t = reply(q, { ...x.dialog, chat: [] }).text; return LOST.test(t) || !want.test(t) }).map(([q]) => q)).toEqual([]))
  it('bleibt in jeder Lage ehrlich: keine Lücken im Satz, keine verbotenen Aussagen', () => {
    const bad: string[] = []
    for (const o of [{}, { n: 3 }, { train: () => [] }, { hrv: () => null, rhr: () => null, sleep: () => null }, { phase: 'sick' as const }]) {
      const w = world(o)
      for (const [q] of SET) { const r = reply(q, { ...w.dialog, chat: [] }); for (const h of inspect(r.text, groundOf(w.dialog.p))) bad.push(`${q}: ${h.kind}: ${h.sentence}`); if (/NaN|undefined|null|Infinity| {2}|\.\./.test(r.text)) bad.push(`${q}: ${r.text}`) }
    }
    expect(bad).toEqual([])
  }, 30000)
  it('erkennt Warnzeichen in der Brust immer zuerst', () => { for (const q of ['druck auf der brust', 'ich hab seit 2 tagen druck auf der brust', 'stechen in der brust beim laufen', 'das drückt auf die brust', 'ich bekomme schlecht luft']) expect(reply(q, { ...x.dialog, chat: [] }).text, q).toContain('112') })
  it('merkt sich Gesagtes, auch wenn andere Stichwörter darin vorkommen', () => { for (const q of ['Merk dir, dass ich montags nach dem Frühdienst nur wenig Zeit für ein Training habe', 'Merk dir, dass ich nüchtern nicht gern trainiere']) expect(talk({}, q)[0].memo, q).toBeTruthy() })
  it('hält den Zeitraum und die letzte Antwort fest', () => {
    const r = talk({}, 'wie war mein dezember', 'und davor', 'und im oktober', 'was meinst du damit', 'nochmal')
    expect(r[1].text).toMatch(/^Im November/)
    expect(r[2].text).toMatch(/^Im Oktober/)
    expect(r[3].text).toMatch(/^Kurz gesagt/)
    expect(r[4].text).toMatch(/^Gern/)
  })
})
describe('Rückblick rechnet richtig', () => {
  const o = { train: (k: number) => { const d = back(k); return d.startsWith('2030-02') && +d.slice(8) <= 4 ? [act(d, 'Ride', 60)] : d.startsWith('2030-01') && +d.slice(8) <= 10 ? [act(d, 'Ride', 120)] : [] } }
  it('zählt Einheiten und Stunden genau dieses Monats', () => {
    const [a, b] = talk(o, 'wie war der februar', 'vergleich januar mit februar')
    expect(a.text).toMatch(/^Im Februar waren es 4 Einheiten mit zusammen 4:00 Stunden/)
    expect(b.text).toContain('1:00 Stunden pro Woche') // 4 h in 28 Tagen
    expect(b.text).toContain('4:31') // 20 h in 31 Tagen
  })
  it('ordnet Monate und Tage richtig zu', () => {
    expect(monthIn(' im dezember ', '2030-03-15')).toBe('2029-12')
    expect(monthIn(' im maerz ', '2030-03-15')).toBe('2030-03')
    expect(dateIn(' am 31 februar ', '2030-03-15')).toBeNull()
    expect(dateIn(' am 24 dezember ', '2030-03-15')).toBe('2029-12-24')
    expect(spans(' letzter monat ', '2030-01-10')[0]).toMatchObject({ from: '2029-12-01', to: '2029-12-31' })
  })
  it('nennt einen Unterschied erst bei genug Werten und klarem Abstand', () => {
    expect(apart([1, 2, 3], [4, 5, 6])).toBeNull()
    expect(Math.abs(apart([7, 8, 7, 8, 7, 8, 7, 8], [7, 8, 7, 8, 7, 8, 8, 7])!)).toBeLessThan(3)
    const t = talk({ sleep: (k: number) => (new Date(back(k) + 'T12:00:00Z').getUTCDay() === 0 ? 9 : 7) + (k % 3) * 0.1 }, 'an welchem tag schlafe ich am besten')[0].text
    expect(t).toMatch(/Am höchsten.*Sonntag/)
    expect(t).not.toMatch(/weil|wegen/)
  })
})
describe('Plan im Gespräch', () => {
  const apply = (q: string, o: Partial<World> = {}) => {
    const a = talk(o, q)[0].actions?.find((y): y is Extract<Action, { do: 'edits' }> => y.do === 'edits')
    return { a, w: world({ ...o, edits: (a?.list ?? []).map((e, i) => ({ ...editOf(e.day, e.a, world(o).plan.days.find((d) => d.date === e.day), e.to), at: i + 1 })) }).plan }
  }
  it('ändert nie ohne Bestätigung und immer mit einem Ja-Knopf', () => { for (const q of ['ich kann morgen nicht', 'nur dienstag und samstag', 'ich kann nur 2 mal diese woche', 'mach die woche leichter', 'tausch samstag und montag']) { const r = talk({}, q)[0]; expect(r.actions?.[0].t, q).toMatch(/^Ja/); expect(r.text, q).toMatch(/Soll ich/) } })
  it('hält danach wirklich nur die gewünschten Tage', () => {
    const { a, w } = apply('ich kann nur dienstag und samstag')
    expect(a).toBeTruthy()
    for (const d of w.days) if (![2, 6].includes(new Date(d.date + 'T12:00:00Z').getUTCDay())) expect(d.kind, d.date).toBe('rest')
  })
  it('lässt bei „nur 2 mal“ höchstens zwei Einheiten und eine harte', () => { const l = apply('ich kann diese woche nur 2 mal').w.days.filter((d) => d.kind !== 'rest'); expect(l.length).toBeLessThanOrEqual(2); expect(l.length).toBeGreaterThan(0) })
  it('macht den abgesagten Tag frei', () => expect(apply('ich kann morgen nicht').w.days[1].kind).toBe('rest'))
  it('nimmt das Harte heraus, wenn die Woche leichter werden soll', () => expect(apply('mach die woche leichter').w.days.filter((d) => isHardKind(d.kind))).toEqual([]))
  it('tauscht zwei Tage wirklich', () => { const v = world({}).plan.days, { a, w } = apply('tausch samstag und montag'); expect(a?.list.length).toBeGreaterThan(0); expect(w.days[1].sport).toBe(v[3].sport); expect(w.days[3].sport).toBe(v[1].sport) })
  it('hält eine leichte Woche auch bei kurzer Vorgeschichte ein', () => { for (const n of [30, 60, 120]) { const l = apply('mach die woche leichter', { n }).w.days; expect(l.filter((d) => isHardKind(d.kind)), String(n)).toEqual([]) } })
  it('überredet in der Krankheitsphase zu nichts', () => { for (const q of ['mach die woche härter', 'mach das training morgen länger', 'ich will 100 km rad fahren schaffe ich das']) expect(talk({ phase: 'sick' }, q)[0].actions ?? []).toEqual([]) })
})
