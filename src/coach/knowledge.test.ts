import { describe, expect, it } from 'vitest'
import { FACTS } from '../lib/facts'
import type { ChatMsg } from '../store/coachStore'
import { reply } from './dialog'
import { KNOWLEDGE } from './knowledge'
import { SOURCES } from './sources'
import { world } from './testData'
import { inspect } from './validate'

const talk = (...qs: string[]) => { const chat: ChatMsg[] = [], x = world({}); return qs.map((q) => { const r = reply(q, { ...x.dialog, chat }); chat.push({ t: 1, by: 'you', text: q }, { t: 2, by: 'coach', text: r.text, topic: r.topic, data: r.data }); return r }) }

describe('Fachwissen', () => {
  it('hat für jede belegte Aussage eine bekannte Quelle und für Faustregeln keine', () => {
    for (const t of KNOWLEDGE) for (const x of t.say) {
      const n = (x.s?.length ?? 0) + (x.f?.length ?? 0)
      if (x.g === 'regel') expect(n, x.t).toBe(0); else expect(n, x.t).toBeGreaterThan(0)
      for (const k of x.s ?? []) expect(SOURCES[k]?.doi, k).toMatch(/^10\./)
      for (const id of x.f ?? []) expect(FACTS.find((f) => f.id === id)?.src?.doi, id).toMatch(/^10\./)
      expect(inspect(x.t, { claims: [], missing: [] }).map((h) => `${h.kind}: ${h.sentence}`)).toEqual([])
      expect(x.t).not.toMatch(/–|vorläufig/)
    }
  })
  it.each<[string, string]>([['was ist aerob und anaerob', 'aerob'], ['was ist periodisierung', 'period'], ['wie entsteht fortschritt', 'adapt'], ['was bedeutet superkompensation', 'adapt'], ['was ist überlastung', 'overload'], ['wie wichtig ist schlaf', 'sleepwhy'], ['wie wichtig ist regeneration', 'regen'], ['wie zuverlässig ist hrv training', 'hrvuse'], ['was bringt polarisiertes training', 'intensity'], ['wann sieht man fortschritte', 'develop'], ['was ist Periodisirung', 'period']])('„%s“', (q, id) => expect(talk(q)[0].topic).toBe(`k:${id}:0`))
  it('erklärt weiter und nennt auf Nachfrage die Belegstufe', () => {
    const r = talk('Was ist Periodisierung?', 'Wie sicher ist das?', 'Mehr dazu', 'Ist das belegt?', 'mehr', 'mehr')
    expect(r[1].text).toMatch(/Faustregel/)
    expect(r[2].text).toMatch(/Blöcke/)
    expect(r[3].text).toMatch(/teilweise belegt/)
    expect(r[3].data[0]).toMatch(/Mølmen 2019, doi 10\./)
    expect(r[5].text).toMatch(/Mehr Geprüftes habe ich/)
  })
})
