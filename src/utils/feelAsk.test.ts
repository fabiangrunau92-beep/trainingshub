import { describe, expect, it } from 'vitest'
import { addDaysIso, type DayMetrics } from './biometricsEngine'
import { answerTips, BODY, nextAsk, painSpots, rank, spotName, topicStat, type Answer, type AskInput } from './feelAsk'
import { estimate, learn, situation, type FeelCtx, type FeelId } from './feelModel'

const day = (i: number) => addDaysIso('2026-03-01', i)
const at = (i: number, h = 14) => { const [y, m, d] = day(i).split('-').map(Number); return new Date(y, m - 1, d, h).getTime() }
const ctx = (m: Partial<DayMetrics> = {}, load = 0): FeelCtx => ({ metrics: () => ({ hrvZ: 0, rhrZ: 0, sleepPct: 90, sleepSecs: 27000, need: { debtH: 0 }, ...m }) as DayMetrics, tsb: () => 0, acts: new Map(load ? [[day(9), [{ end: at(9, 18), load }]]] : []), shifts: [], covered: () => true, sleeps: new Map(), usualWake: 420 })
const inp = (c: FeelCtx, tap: FeelId | null = null, p: Partial<AskInput> = {}): AskInput => { const s = situation(c, at(10)); return { s, e: estimate(learn([]), s), tap, lowDays: 0, answers: [], skips: {}, loadOn: (d) => (c.acts.get(d) ?? []).reduce((a, x) => a + x.load, 0), ...p } }
const A = (i: number, q: Answer['q'], v: number, o: Partial<Answer> = {}): Answer => ({ t: at(i), q, v, ...o })

describe('Welche Frage', () => {
  it('nach hartem Training zuerst Muskelkater', () => expect(nextAsk(inp(ctx({}, 120)))).toMatchObject({ id: 'sore', why: 'Gestern war dein Training fordernd, Last 120.' }))
  it('ohne hartes Training keine Frage nach Muskelkater', () => expect(rank(inp(ctx())).map((x) => x.id)).not.toContain('sore'))
  it('HRV tief und Puls hoch: Krankheit', () => expect(nextAsk(inp(ctx({ hrvZ: -1.5, rhrZ: -1.5 })))!.id).toBe('ill'))
  it('Schmerz von gestern wird nachgefragt, Stelle bleibt', () => expect(nextAsk(inp(ctx({}, 120), null, { answers: [A(9, 'pain', 2, { at: 'knee-l' })] }))).toMatchObject({ id: 'pain', at: 'knee-l', q: 'Knie links: Wie ist es heute?' }))
  it('Schmerz ist weg: keine Nachfrage mehr', () => expect(nextAsk(inp(ctx({}, 120), null, { answers: [A(8, 'pain', 2, { at: 'knee-l' }), A(9, 'pain', 0)] }))!.id).toBe('sore'))
  it('müde ohne Grund in den Daten: nach Ursachen fragen', () => expect(nextAsk(inp(ctx(), 'exhausted'))!.id).toBe('stress'))
  it('höchstens drei am Tag, übersprungene zählen mit', () => {
    expect(nextAsk(inp(ctx({}, 120), null, { answers: [A(10, 'pain', 0), A(10, 'mood', 0)], skips: { stress: at(10, 9) } }))).toBeNull()
    expect(nextAsk(inp(ctx({}, 120), null, { answers: [A(10, 'pain', 0)], skips: { sore: at(10, 9) } }))!.id).not.toBe('sore')
  })
})

describe('Auswertung', () => {
  const c = ctx()
  const list = Array.from({ length: 20 }, (_, i) => ({ a: A(i, 'pain', i % 2 ? 2 : 0), s: { ...situation(c, at(i)), load7: i % 2 ? 300 + i : 100 + i } }))
  it('klarer Unterschied wird genannt, fehlender nicht', () => {
    const st = topicStat(list, 'pain', new Map())
    expect(st).toMatchObject({ days: 20, bad: 10, from: 1 })
    expect(st.links.filter((x) => x.clear).map((x) => x.text)).toEqual(['In der Woche vor Tagen mit Schmerzen war deine Last höher.'])
  })
  it('zu wenige Tage: kein Vergleich', () => expect(topicStat(list.slice(0, 6), 'pain', new Map()).links).toEqual([]))
  it('Stellen', () => expect(painSpots([A(1, 'pain', 1, { at: 'knee-l', on: 'run' }), A(2, 'pain', 3, { at: 'knee-l', on: 'run' }), A(2, 'pain', 1, { at: 'head' })], at(3))).toMatchObject([{ at: 'knee-l', days: 2, max: 3, on: 'run', last: day(2) }, { at: 'head', days: 1 }]))
  it('jeder Punkt der Figur hat einen Namen', () => { for (const p of [...BODY.front, ...BODY.back]) expect(spotName(p.id)).toMatch(/^[A-ZÄÖÜ]/) })
})

describe('Ratschläge', () => {
  const k = (l: Answer[]) => answerTips(l, at(10, 15)).map((x) => `${x.key}:${x.tone}`)
  it('Brust immer als Warnung', () => expect(k([A(10, 'pain', 1, { at: 'chest' })])).toEqual(['chest:warn']))
  it('mehrere Tage dieselbe Stelle', () => expect(k([A(8, 'pain', 1, { at: 'knee-l' }), A(9, 'pain', 1, { at: 'knee-l' }), A(10, 'pain', 1, { at: 'knee-l' })])).toEqual(['pain:warn']))
  it('Fieber', () => expect(answerTips([A(10, 'ill', 3)], at(10, 15))[0].t).toContain('48 Stunden'))
  it('Antworten von gestern zählen nicht', () => expect(k([A(9, 'ill', 1), A(9, 'sore', 2)])).toEqual([]))
  it('Fieber wirkt zwei Tage nach, auch über Mitternacht', () => {
    expect(k([A(9, 'ill', 3)])).toEqual(['ill:warn'])
    expect(k([A(9, 'ill', 3), A(10, 'ill', 0)])).toEqual(['ill:warn'])
    expect(k([A(7, 'ill', 3)])).toEqual([])
  })
  it('neue Stelle verdrängt die Brust nicht, „keine Schmerzen“ schon', () => {
    const chest = A(10, 'pain', 1, { at: 'chest' })
    expect(k([chest, { ...A(10, 'pain', 1, { at: 'knee-l' }), t: at(10, 14) + 60000 }])).toEqual(['chest:warn'])
    expect(k([chest, { ...A(10, 'pain', 0), t: at(10, 14) + 60000 }])).toEqual([])
  })
})
