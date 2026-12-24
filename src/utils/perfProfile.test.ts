import { describe, expect, it } from 'vitest'
import { powerProfile, runProfile } from './perfProfile'

const pc = (id: string, w: number[]) => ({ id, label: id, secs: [5, 60, 300, 1200, 3600], watts: w, activityId: [], cp: null, wPrime: null, ftp: null })

describe('Leistungsprofil', () => {
  it('Stärke und Schwäche im Vergleich zum eigenen Bestwert', () => {
    const p = powerProfile([pc('90d', [800, 400, 300, 270, 240]), pc('1y', [900, 420, 310, 275, 245]), pc('all', [1000, 420, 310, 280, 250])])
    expect(p.rows).toHaveLength(5)
    expect(p.strong!.label).toBe('5 min')
    expect(p.weak!.label).toBe('5 s')
  })
  it('Lauf: kürzere Zeit = besser', () => {
    const c = (id: string, t: number[]) => ({ id, label: id, distance: [1000, 5000, 10000], secs: t, activityId: [] })
    const p = runProfile([c('90d', [240, 1300, 2800]), c('all', [230, 1250, 2600])])
    expect(p.rows[0].pct).toBeCloseTo(230 / 240)
    expect(p.weak!.label).toBe('10 km')
  })
})
