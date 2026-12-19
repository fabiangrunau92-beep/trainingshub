import { describe, expect, it } from 'vitest'
import { computeDay } from './biometricsEngine'
import { coachTip } from './coach'

describe('coachTip', () => {
  it('ohne Daten und ohne Historie', () => {
    expect(coachTip(null, true).title).toBe('Keine Daten')
    expect(coachTip(computeDay([], [], '2026-12-19'), true).title).toBe('Keine Morgenwerte')
  })
})
