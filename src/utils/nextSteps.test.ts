import { expect, it } from 'vitest'
import { nextSteps, standing, TIERS, tierMin, type Part } from './leagues'

const part = (k: string, v: number, w: number): Part => ({ k, label: k, v, w, raw: '' })
it('nächste Stufe: der genannte Wert reicht genau, das Nächstliegende steht vorn', () => {
  const parts = [part('vdot', 0.3, 0.65), part('km', 0.2, 0.25), part('n', 0.4, 0.1)]
  const s = standing(parts, 'run')!
  const steps = nextSteps(s, 'run')
  expect(steps.length).toBeGreaterThan(0)
  const km = Number(/^(\d+) km/.exec(steps[0])![1])
  const after = standing([parts[0], part('km', km / 70, 0.25), parts[2]], 'run')!
  expect(after.score).toBeGreaterThanOrEqual(tierMin(s.league + 1))
  expect(standing([parts[0], part('km', (km - 1.5) / 70, 0.25), parts[2]], 'run')!.league).toBe(s.league)
})
it('nicht selbst Steuerbares und Unerreichbares wird nicht genannt, ganz oben nichts', () => {
  expect(nextSteps(standing([part('hrv', 0.5, 0.5), part('rhr', 0.5, 0.5)], 'recovery')!, 'recovery')).toEqual([])
  expect(nextSteps(standing([part('freq', 1, 1)], 'training')!, 'training')).toEqual([])
  expect(standing([part('freq', 1, 1)], 'training')!.league).toBe(TIERS - 1)
})
