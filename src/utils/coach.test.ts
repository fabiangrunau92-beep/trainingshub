import { describe, expect, it } from 'vitest'
import { computeDay, type DayMetrics } from './biometricsEngine'
import { coachTip } from './coach'

describe('coachTip', () => {
  it('ohne Daten und ohne Historie', () => {
    expect(coachTip(null, true).title).toBe('Keine Daten')
    expect(coachTip({ status: 'ok', zone: 'green', recovery: 80, target: [8, 12] } as DayMetrics, true, 'Pause.').title).toBe('Für heute genug')
    expect(coachTip(computeDay([], [], '2026-12-19'), true).title).toBe('Keine Morgenwerte')
  })
})
