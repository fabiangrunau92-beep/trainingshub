import { describe, expect, it } from 'vitest'
import { capSuggestion, suggest } from './suggest'

describe('suggest', () => {
  it('Ruhe bei niedriger Bereitschaft', () => expect(suggest({ level: 'rest', score: 20, tsb: 0, ctl: 40, sport: 'run', hardDaysAgo: null }).kind).toBe('rest'))
  it('Intervalle bei hoher Bereitschaft und frischer Form', () => expect(suggest({ level: 'high', score: 85, tsb: 5, ctl: 40, sport: 'ride', hardDaysAgo: 4 }).kind).toBe('intervals'))
  it('keine Intervalle direkt nach harter Einheit', () => expect(suggest({ level: 'high', score: 85, tsb: 5, ctl: 40, sport: 'run', hardDaysAgo: 1 }).kind).toBe('endurance'))
  it('reduziert → locker', () => expect(suggest({ level: 'reduced', score: 50, tsb: -5, ctl: 40, sport: 'run', hardDaysAgo: null }).kind).toBe('easy'))
  it('Vorschlag bleibt unter dem Tageslimit', () => {
    const s = suggest({ level: 'high', score: 85, tsb: 5, ctl: 40, sport: 'run', hardDaysAgo: 4 })
    const c = capSuggestion(s, { max: 2.5, maxMin: 22, why: 'w', state: 'ok' })
    expect([c.kind, c.minutes, c.steps]).toEqual(['easy', 22, '- 22m Z2 HR'])
    expect(capSuggestion(s, { max: 0, maxMin: 0, why: 'w', state: 'ok' }).kind).toBe('rest')
    expect(capSuggestion(s, { max: 20, maxMin: 180, why: 'w', state: 'ok' })).toBe(s)
  })
})
