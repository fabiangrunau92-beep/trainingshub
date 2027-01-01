import { describe, expect, it } from 'vitest'
import { lastYear, yearBack } from './lastYear'

describe('Vorjahr', () => {
  it('Schalttag fällt auf den 28.', () => {
    expect(yearBack('2028-02-29')).toBe('2027-02-28')
    expect(yearBack('2027-01-01')).toBe('2026-01-01')
  })
  it('Tage treffen denselben Wochentag', () => {
    expect(lastYear([{ from: '2027-01-01', to: '2027-01-01' }], [{ date: '2026-01-01', v: 1 }, { date: '2026-01-02', v: 7 }], 'day', 'avg')).toEqual([7])
  })
  it('angefangener Monat zählt nur bis zum selben Tag', () => {
    const days = Array.from({ length: 31 }, (_, i) => ({ date: `2026-01-${String(i + 1).padStart(2, '0')}`, v: 10 }))
    expect(lastYear([{ from: '2027-01-01', to: '2027-01-05' }], days, 'month', 'sum')).toEqual([50])
  })
  it('ohne echte Werte kein Vergleich', () => {
    expect(lastYear([{ from: '2027-01-01', to: '2027-01-01' }], [{ date: '2026-01-02', v: 0 }], 'day', 'sum')).toBeNull()
  })
})
