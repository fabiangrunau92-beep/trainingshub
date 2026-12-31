import { describe, expect, it } from 'vitest'
import { areaUnder, curve } from './curve'

describe('curve', () => {
  it('läuft gerade von Messwert zu Messwert', () => {
    expect(curve([[0, 10], [10, 40.123], [20, 38]])).toBe('M0,10L10,40.12L20,38')
  })
  it('Fläche schließt am unteren Rand', () => {
    expect(areaUnder([[0, 10], [10, 40]], 100)).toBe('M0,10L10,40L10,100L0,100Z')
  })
  it('kommt mit wenigen Punkten zurecht', () => {
    expect(curve([])).toBe('')
    expect(curve([[1, 2]])).toBe('M1,2')
    expect(areaUnder([[1, 2]], 10)).toBe('')
  })
})
