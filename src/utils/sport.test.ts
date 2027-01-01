import { describe, expect, it } from 'vitest'
import type { Activity } from './biometricsEngine'
import { sportStats } from './sport'

describe('sportStats', () => {
  it('Trittfrequenz: einbeinig und beidbeinig gezählte Läufe werden erst angeglichen', () => {
    const act = (id: string, cadence: number) => ({ id, date: '2026-01-10', type: 'Run', cadence, durationSec: 1800 }) as unknown as Activity
    expect(sportStats([act('a', 85), act('b', 170)], 'run', '2026-01-10').cadence).toBe(170)
  })
})
