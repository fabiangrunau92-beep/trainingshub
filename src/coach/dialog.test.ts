import { describe, expect, it } from 'vitest'
import type { ChatMsg } from '../store/coachStore'
import { QUESTIONS, askAbout, learn, merge, rules } from './learn'
import { dayIn, reply, type Reply } from './dialog'
import { coachNotice } from './notice'
import { allSay, brief, say } from './voice'
import { act, back, DAY, regular, world, type World } from './testData'

/** Gespräch der Reihe nach, mit Gedächtnis */
function talk(o: Partial<World>, ...qs: string[]): Reply[] {
  const chat: ChatMsg[] = [], x = world(o)
  return qs.map((q) => {
    const r = reply(q, { ...x.dialog, chat })
    chat.push({ t: 1, by: 'you', text: q }, { t: 2, by: 'coach', text: r.text, topic: r.topic, data: r.data })
    return r
  })
}
const tired: Partial<World> = { sleep: (k) => (k < 3 ? 5.5 : 7.9) }

describe('Gespräch', () => {
  it('versteht die Beispielfragen', () => {
    const want: [string, RegExp][] = [
      ['Was soll ich heute trainieren?', /^today|nodata/], ['Warum ist meine Recovery so schlecht?', /^recovery/], ['Warum werde ich beim Radfahren nicht schneller?', /^f:|perf/],
      ['Bin ich übertrainiert?', /strained|^f:/], ['Wie hat sich meine Fitness im letzten Monat entwickelt?', /progress|^f:/], ['War mein Training heute sinnvoll?', /session/], ['Sollte ich morgen pausieren?', /^day:/],
      ['Wie sollte ich nächste Woche trainieren?', /week/], ['Warum ist mein Ruhepuls gestiegen?', /rhr/], ['Was läuft besonders gut?', /^f:|good/], ['Was mache ich falsch?', /improve|^f:/], ['Wie kann ich meine FTP verbessern?', /ftp/],
      ['Warum bin ich heute so müde?', /tired|^f:/], ['Plane meine Woche.', /week/], ['Analysiere meine Fortschritte.', /progress|^f:/], ['Was sollte ich verbessern?', /improve|^f:/], ['Wie schlafe ich zurzeit?', /^f:|sleep/],
    ]
    for (const [q, t] of want) expect(talk({}, q)[0].topic, q).toMatch(t)
  })
  it('trägt Urlaub, Reise und stressige Zeit auf Nachfrage ein', () => {
    for (const [q, k] of [['Ich habe Urlaub', 'vacation'], ['Ich bin ab morgen auf Reisen', 'travel'], ['Ich habe gerade eine stressige Zeit', 'stress'], ['Ich bin krank', 'sick']]) expect(talk({}, q)[0].actions?.[0], q).toMatchObject({ do: 'phase', kind: k })
    expect(talk({}, 'Mein Urlaub ist vorbei')[0].actions?.[0]).not.toMatchObject({ kind: 'vacation' })
  })
  it('bezieht Nachfragen auf die letzte Antwort', () => {
    const [a, b, c, d] = talk(tired, 'Warum bin ich so müde?', 'Warum ist das so?', 'Wie sicher bist du dir?', 'Woher weißt du das?')
    expect(a.topic).toBe('f:nights')
    expect(b.topic).toBe('f:nights')
    expect(b.text).not.toBe(a.text)
    expect(c.text).toMatch(/gemessen|berechnet|Schätzung/)
    expect(d.text).toContain('stützt sich darauf')
    const [, e] = talk({}, 'Was soll ich heute trainieren?', 'Und morgen?')
    expect(e.topic).toBe('day:2030-03-16')
  })
  it('wiederholt sich im selben Gespräch nicht wörtlich', () => {
    const x = world(tired), f = x.p.findings[0], first = say(f, DAY)
    expect(say(f, DAY, (t) => t === first)).not.toBe(first)
  })
  it('nimmt Widerspruch und falsche Werte an', () => {
    expect(talk({}, 'Der Wert stimmt nicht, ich hatte die Uhr nicht an')[0].topic).toBe('wrong')
    expect(talk({}, 'Nein, das stimmt nicht')[0].topic).toBe('wrong')
    expect(talk({}, 'Ich bin krank')[0].actions?.[0]).toMatchObject({ do: 'phase', kind: 'sick' })
  })
  it('kennt die Empfehlung von gestern oder sagt, dass sie fehlt', () => {
    const planned = { [back(1)]: { kind: 'easy' as const, sport: 'ride' as const, minutes: 50, title: 'Lockere Grundlage', load: 30 } }
    expect(talk({ planned }, 'Was hast du mir gestern empfohlen?')[0].text).toContain('Lockere Grundlage')
    expect(talk({}, 'Was hast du mir gestern empfohlen?')[0].text).toContain('keine Empfehlung gespeichert')
  })
  it('ändert den Plan nur mit Bestätigung', () => {
    const [a] = talk({}, 'Mach es morgen kürzer')
    expect(a.actions).toEqual([{ t: 'Ja, so ändern', do: 'edit', day: '2030-03-16', a: 'short' }])
    const [m] = talk({}, 'Verschieb das Training von morgen auf Sonntag')
    expect(m.actions?.[0]).toMatchObject({ a: 'move', day: '2030-03-16', to: '2030-03-17' })
  })
  it('gibt bei Warnzeichen keinen Trainingsrat', () => {
    expect(talk({}, 'Ich habe Schmerzen in der Brust')[0].text).toContain('112')
    expect(talk({}, 'Ich will nicht mehr leben')[0].text).toContain('0800 1110111')
  })
  it('urteilt ohne Daten nicht', () => {
    const none: Partial<World> = { n: 1, train: () => [], hrv: () => null, rhr: () => null, sleep: () => null }
    for (const q of ['Bin ich übertrainiert?', 'Was läuft gut?', 'Warum bin ich so müde?', 'Wie ist meine Erholung?']) expect(talk(none, q)[0].text).toContain('noch nicht beurteilen')
  })
  it('beantwortet Zählfragen aus den Daten und rät bei Unbekanntem nicht', () => {
    expect(talk({}, 'Wie viele Kilometer bin ich in den letzten 30 Tagen gelaufen?')[0].topic).toMatch(/^v:km\.run:/)
    expect(talk({}, 'Was ist mein längster Lauf?')[0].topic).toBe('ask')
    expect(talk({}, 'Wer gewinnt die Wahl?')[0].text).toMatch(/nicht verstanden|keine gute Antwort|kenne ich mich nicht aus/)
  })
  it('findet den gemeinten Tag', () => {
    expect(dayIn(' was mache ich am montag ', DAY)).toBe('2030-03-18')
    expect(dayIn(' guten morgen ', DAY)).toBeNull()
  })
})

describe('Sprache', () => {
  it('hat in keiner Fassung Lücken, Gedankenstriche oder falsche Einzahl', () => {
    const worlds = [{}, tired, { train: (k: number) => (k < 25 ? [] : regular(k)) }, { train: (k: number) => (k > 0 && k <= 5 ? [act(back(k), 'Ride', 110)] : regular(k)) }, { hrv: (k: number) => (k < 3 ? 38 : 50 + 4 * Math.sin(k * 1.7)), rhr: (k: number) => (k < 3 ? 59 : 52) }, { n: 12 }]
    for (const o of worlds) {
      const x = world(o)
      for (const t of [...x.p.findings.flatMap(allSay), ...brief(x.p, x.plan).text]) expect(t).not.toMatch(/undefined|NaN|null|–|\b1 (Tage|Stunden|Minuten|Wochen)\b|vorläufig| {2}|\.\./)
    }
  })
  it('gibt für heute höchstens vier Gedanken', () => expect(brief(world(tired).p, world(tired).plan).text.length).toBeLessThanOrEqual(4))
})

describe('Lernen', () => {
  const x = world()
  it('fragt nur nach ausgewählten Einheiten, höchstens dreimal pro Woche', () => {
    const hard = act(DAY, 'Ride', 60, { hard: true, start: `${DAY}T08:00:00` }), now = new Date(`${DAY}T12:00:00`).getTime()
    const n = (id: string, k: number) => ({ id, day: back(k), t: now - k * 864e5, effort: 2 })
    expect(askAbout([...x.acts, hard], {}, now)?.id).toBe(hard.id)
    expect(askAbout([...x.acts, hard], { [hard.id]: n(hard.id, 0) }, now)).toBeNull()
    expect(askAbout([...x.acts, hard], { a: n('a', 2), b: n('b', 3), c: n('c', 4) }, now)).toBeNull()
    expect(QUESTIONS.length).toBeGreaterThan(3)
  })
  it('behauptet bei wenigen Daten nichts', () => {
    const y = world({ n: 20 })
    expect(learn({ day: DAY, acts: y.acts, rows: y.rows, notes: {}, big: [] })).toEqual([])
  })
  it('behält das erste Datum, markiert Überholtes und lässt Gelöschtes weg', () => {
    const f = { id: 'row' as const, t: 'x', base: 'y', v: 3 }
    const a = merge([], [f], '2030-01-01'), b = merge(a, [f], '2030-02-01')
    expect(b[0]).toMatchObject({ since: '2030-01-01', checked: '2030-02-01' })
    expect(merge(b, [], '2030-02-02')[0].old).toBe(true)
    expect(rules(b, ['row'])).toEqual({})
  })
})

describe('Hinweise', () => {
  const bad: Partial<World> = { hrv: (k) => (k < 3 ? 39 : 50 + 4 * Math.sin(k * 1.7)), rhr: (k) => (k < 3 ? 58 : 52 + 1.5 * Math.sin(k * 1.7)) }
  it('meldet Auffälliges einmal und dann mehrere Tage nicht', () => {
    const x = world(bad), t = '2030-03-16'
    expect(coachNotice(x.p, x.plan, {}, t)?.id).toBe('signs3')
    expect(coachNotice(x.p, x.plan, { signs3: t }, t)?.id).toBe('signs3')
    expect(coachNotice(x.p, x.plan, { signs3: DAY, regen: DAY }, t)?.id).not.toBe('signs3')
  })
  it('schweigt an gewöhnlichen Tagen', () => { const x = world(); expect(coachNotice(x.p, x.plan, {}, '2030-03-16')).toBeNull() })
})

describe('Freie Alltagsfragen', () => {
  const x = world(), ask = (q: string) => reply(q, { ...x.dialog, chat: [], bed: '22:30' })
  it.each([
    ['Wie viel Uhr soll ich ins Bett?', /22:30/], ['ich hab schlecht geschlafen', /Eindruck zählt|Dann würde ich|steckst du/], ['Ich hatte gestern Alkohol getrunken', /Alkohol/],
    ['Was bringt mir Krafttraining?', /Studien/], ['Bin ich fit genug für einen Halbmarathon?', /sechs Wochen|längster Lauf/], ['Wie gut bin ich im Vergleich zum letzten Jahr?', /Vor einem Jahr|vor einem Jahr/],
    ['Wann habe ich das letzte Mal hart trainiert?', /Das war|finde ich nicht/],
  ])('%s', (q, re) => expect(ask(q).text).toMatch(re))
  it('behauptet ohne Bettzeit keine Uhrzeit', () => expect(reply('Wann soll ich ins Bett?', x.dialog).text).not.toMatch(/\d/))
  it('antwortet auf Unklares ehrlich und nicht mit Zahlen', () => expect(ask('Wie findest du mein neues Fahrrad?').text).not.toMatch(/\d/))
})
