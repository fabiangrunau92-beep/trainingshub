import { describe, expect, it } from 'vitest'
import { calmAxis } from './dayChart'

describe('calmAxis', () => {
  it('lässt Luft um HRV und Ruhepuls', () => {
    expect(calmAxis([30, 44], 30)).toEqual({ lo: 20, hi: 60, ticks: [20, 30, 40, 50, 60] })
    expect(calmAxis([52, 59], 16)).toEqual({ lo: 45, hi: 65, ticks: [45, 50, 55, 60, 65] })
  })
  it('geht nicht über den höchsten möglichen Wert und nicht unter 0', () => {
    expect(calmAxis([95, 99], 8, 100)).toMatchObject({ lo: 92, hi: 100 })
    expect(calmAxis([2, 3], 30).lo).toBe(0)
  })
})
