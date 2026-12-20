import { describe, expect, it } from 'vitest'
import { suggest } from './suggest'

describe('suggest', () => {
  it('Ruhe bei niedriger Bereitschaft', () => expect(suggest({ level: 'rest', score: 20, tsb: 0, ctl: 40, sport: 'run', hardDaysAgo: null }).kind).toBe('rest'))
  it('Intervalle bei hoher Bereitschaft und frischer Form', () => expect(suggest({ level: 'high', score: 85, tsb: 5, ctl: 40, sport: 'ride', hardDaysAgo: 4 }).kind).toBe('intervals'))
  it('keine Intervalle direkt nach harter Einheit', () => expect(suggest({ level: 'high', score: 85, tsb: 5, ctl: 40, sport: 'run', hardDaysAgo: 1 }).kind).toBe('endurance'))
  it('reduziert → locker', () => expect(suggest({ level: 'reduced', score: 50, tsb: -5, ctl: 40, sport: 'run', hardDaysAgo: null }).kind).toBe('easy'))
})
