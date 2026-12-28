import { describe, expect, it } from 'vitest'
import { reasons } from './reasons'
import { dataStatus } from './dataStatus'

const base = { provisional: false, missing: [], hrvZ: null, rhrZ: null, sleepH: null, needH: null, tsb: null, hardDaysAgo: null, afterNight: false, shiftToday: null }

describe('Begründung und Datenqualität', () => {
  it('höchstens drei Gründe, stärkster zuerst', () => {
    const r = reasons({ ...base, hrvZ: -1.8, rhrZ: -0.6, sleepH: 5.5, needH: 8, tsb: -25, hardDaysAgo: 1 })
    expect(r).toHaveLength(3)
    expect(r[0]).toMatch(/HRV ist deutlich niedriger/)
    expect(r.join(' ')).toMatch(/5:30 h geschlafen, das sind 2:30 h weniger/)
  })
  it('fehlende Werte von heute → Hinweis zuerst', () => {
    const r = reasons({ ...base, provisional: true, missing: ['HRV', 'Ruhepuls'], hrvZ: 1 })
    expect(r[0]).toMatch(/^Von heute fehlen noch HRV und Ruhepuls/)
  })
  it('heute fehlt etwas = verspätet, früher = lückenhaft', () => {
    const w = [{ date: '2026-12-23', hrv: 40, hrvSDNN: null, restingHR: 55, sleepSecs: 25000 }, { date: '2026-12-24', hrv: null, hrvSDNN: null, restingHR: null, sleepSecs: null }] as never
    const t = dataStatus(w, [], '2026-12-24', 1000, 1000 + 30 * 60000, true)
    expect(t).toMatchObject({ state: 'verspätet', provisional: true, lastHrvDay: '2026-12-23', ageMin: 30 })
    expect(t.missing).toEqual(['Schlaf', 'HRV', 'Ruhepuls'])
    expect(dataStatus(w, [], '2026-12-24', 1000, 2000, false).state).toBe('lückenhaft')
    expect(dataStatus(w, [], '2026-12-23', 1000, 2000, false).state).toBe('aktuell')
  })
})
