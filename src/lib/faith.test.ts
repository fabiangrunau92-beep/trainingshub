import { describe, expect, it } from 'vitest'
import { advent1, churchDay, easter, psalmOfWeek, seasonVerse } from './faith'

describe('Kirchenjahr', () => {
  it('Ostern und Advent', () => {
    expect(easter(2026)).toBe('2026-04-05')
    expect(easter(2027)).toBe('2027-03-28')
    expect(advent1(2026)).toBe('2026-11-29')
    expect(advent1(2025)).toBe('2025-11-30')
  })
  it('20.12.2026 = 4. Advent, violett, 4 Kerzen, Wochenspruch Phil 4', () => {
    const c = churchDay('2026-12-20')
    expect(c).toMatchObject({ season: 'Advent', color: 'violett', feast: '4. Advent', candles: 4 })
    expect(seasonVerse(c)?.ref).toMatch(/Philipper 4,4/)
  })
  it('Feste', () => {
    expect(churchDay('2026-04-03').feast).toBe('Karfreitag')
    expect(churchDay('2026-05-24').feast).toBe('Pfingstsonntag')
    expect(churchDay('2026-11-22').feast).toBe('Ewigkeitssonntag')
    expect(churchDay('2026-11-18').feast).toBe('Buß- und Bettag')
    expect(churchDay('2026-10-04').feast).toBe('Erntedank')
    expect(churchDay('2026-12-24').feast).toBe('Heiligabend')
    expect(churchDay('2026-07-15').season).toBe('Trinitatiszeit')
  })
  it('Epiphaniaszeit bis zur Woche um den 2. Februar, Gründonnerstag weiß', () => {
    expect(['2027-01-31', '2027-02-06', '2027-02-07', '2027-02-10'].map((d) => churchDay(d).season)).toEqual(['Epiphaniaszeit', 'Epiphaniaszeit', 'Vorpassionszeit', 'Passionszeit'])
    expect(['2025-02-02', '2025-02-09', '2024-02-04'].map((d) => churchDay(d).season)).toEqual(['Epiphaniaszeit', 'Vorpassionszeit', 'Vorpassionszeit'])
    expect(churchDay('2027-03-25')).toMatchObject({ feast: 'Gründonnerstag', color: 'weiß' })
  })
  it('Psalm der Woche 1..150', () => {
    const p = psalmOfWeek('2026-12-20')
    expect(p).toBeGreaterThanOrEqual(1)
    expect(p).toBeLessThanOrEqual(150)
    expect(psalmOfWeek('2026-12-21')).not.toBe(p)
  })
})
