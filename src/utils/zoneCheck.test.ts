import { describe, expect, it } from 'vitest'
import { rideCheck, runCheck, speedAtVo2 } from './zoneCheck'

const pc = (id: string, p20: number, ftp: number | null = null) => ({ id, label: id, secs: [300, 1200], watts: [p20 * 1.1, p20], activityId: [], cp: null, wPrime: null, ftp })

describe('Zonen-Check', () => {
  it('Rad: 95 % der 20 min', () => {
    expect(rideCheck(250, [pc('90d', 280)])!.est).toBe(266)
    expect(rideCheck(265, [pc('90d', 280)])).toBeNull()
    expect(rideCheck(250, [pc('42d', 0, 230), pc('90d', 280)])!.est).toBe(230)
  })
  it('Lauf: Daniels-Schwelle', () => {
    // VDOT 50 → T-Tempo ≈ 4:15 /km (Daniels-Tabelle 4:15)
    const v = speedAtVo2(0.88 * 50)
    expect(1000 / v).toBeGreaterThan(250)
    expect(1000 / v).toBeLessThan(262)
    const c = { id: '90d', label: '90d', distance: [5000], secs: [19 * 60 + 57], activityId: [] }
    expect(runCheck(1000 / 290, [c])!.rel).toBeGreaterThan(0.05)
  })
})
