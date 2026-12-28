import { describe, expect, it } from 'vitest'
import { EMPTY_LOG, markSeen, personal, pickFact, WHEN, WISH, type FactData } from './factPick'
import { FACTS, type FactTopic } from './facts'

const TOPICS = [...new Set(FACTS.flatMap((x) => x.tp))] as FactTopic[]

describe('Wissen: Bestand', () => {
  it('Kennungen, Texte und DOIs sind eindeutig und vollständig', () => {
    expect(new Set(FACTS.map((x) => x.id)).size).toBe(FACTS.length)
    expect(new Set(FACTS.map((x) => x.t)).size).toBe(FACTS.length)
    const dois = FACTS.flatMap((x) => (x.src ? [x.src.doi.toLowerCase()] : []))
    expect(new Set(dois).size).toBe(dois.length)
    for (const d of dois) expect(d).toMatch(/^10\.\d{4,5}\/\S+$/)
    for (const x of FACTS) expect(x.t.length, x.id).toBeLessThan(260)
    // Grundwissen trägt die Vorsilbe k-, alles andere braucht eine Quelle
    for (const x of FACTS) expect(!x.src, x.id).toBe(x.id.startsWith('k-'))
  })
  it('genug Einträge je Thema', () => {
    for (const t of TOPICS) expect(FACTS.filter((x) => x.tp.includes(t)).length, t).toBeGreaterThanOrEqual(7)
  })
})

describe('Wissen: Auswahl', () => {
  it('bleibt am selben Tag gleich und steht nie doppelt', () => {
    let log = EMPTY_LOG
    const ids: string[] = []
    for (const s of ['home', 'sleep', 'recovery', 'training']) {
      const r = pickFact(log, s, null, null, '2026-12-26')
      log = r.log
      ids.push(r.fact.id)
    }
    expect(new Set(ids).size).toBe(4)
    expect(pickFact(log, 'home', null, null, '2026-12-26').fact.id).toBe(ids[0])
  })
  it('wiederholt sich erst, wenn alles gezeigt wurde, dann das Älteste zuerst', () => {
    let log = EMPTY_LOG
    const ids: string[] = []
    for (let i = 0; i <= FACTS.length; i++) {
      const r = pickFact(log, 'home', null, null, `Tag ${i}`)
      log = markSeen(r.log, r.fact.id)
      ids.push(r.fact.id)
    }
    expect(new Set(ids.slice(0, FACTS.length)).size).toBe(FACTS.length)
    expect(ids[FACTS.length]).toBe(ids[0])
  })
  it('wechselt jeden Tag, auch wenn niemand die Karte gesehen hat', () => {
    const f: FactData = { sleepH: 5.5, sleepGoalH: 8, steps: 9000 }
    let log = EMPTY_LOG
    let last = ''
    for (let i = 0; i < 40; i++) {
      const r = pickFact(log, 'home', null, f, `2027-01-${i}`)
      expect(r.fact.id).not.toBe(last)
      last = r.fact.id
      log = r.log
    }
  })
  it('Wunschthemen kommen auch dran, wenn andere Einträge besser zur Lage passen', () => {
    const f: FactData = { sleepH: 5.5, sleepGoalH: 8, steps: 9000, acwr: 1, ctl: 40 }
    let log = EMPTY_LOG
    let n = 0
    for (let i = 0; i < 40; i++) {
      const r = pickFact(log, 'home', null, f, `2027-02-${i}`)
      log = markSeen(r.log, r.fact.id)
      if (r.fact.tp.some((t) => WISH.includes(t))) n++
    }
    expect(n).toBeGreaterThan(12)
  })
  it('nicht gesehene Einträge gelten nicht als verbraucht', () => {
    const r = pickFact(EMPTY_LOG, 'sleep', ['sleep'], null, 'a')
    expect(r.log.seen).toEqual({})
  })
  it('wählt passend zur Lage und nennt den eigenen Wert', () => {
    const f: FactData = { sleepH: 5.5, sleepGoalH: 8 }
    const r = pickFact(EMPTY_LOG, 'sleep', ['sleep'], f, '2026-12-26')
    expect(r.fact.when).toContain('short')
    expect(personal(r.fact, f)).toBe('Letzte Nacht waren es bei dir 5:30 h, dein Ziel sind 8:00 h.')
  })
  it('Gegensätze gelten nie gleichzeitig, ohne Daten gilt nichts', () => {
    for (const a of [0.5, 1, 1.6]) {
      const f = { acwr: a }
      expect([WHEN.loadLow(f), WHEN.loadOk(f), WHEN.loadHigh(f)].filter(Boolean)).toHaveLength(1)
    }
    for (const k of Object.keys(WHEN) as (keyof typeof WHEN)[]) expect(WHEN[k]({}), k).toBeNull()
  })
})
