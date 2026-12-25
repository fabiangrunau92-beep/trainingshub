import { describe, expect, it } from 'vitest'
import { groupSleeps } from './sleep24'

const t = (d: string, hm: string) => new Date(`${d}T${hm}:00`).getTime()

describe('Schlaf in 24 Stunden', () => {
  it('Nacht in Abschnitten = ein Block, Nickerchen getrennt', () => {
    const l = groupSleeps([
      { start: t('2026-12-23', '23:00'), end: t('2026-12-24', '02:00') },
      { start: t('2026-12-24', '02:20'), end: t('2026-12-24', '06:30') },
      { start: t('2026-12-24', '14:00'), end: t('2026-12-24', '14:40') },
      { start: t('2026-12-24', '16:00'), end: t('2026-12-24', '16:05') },
    ])
    expect(l).toHaveLength(1)
    expect(l[0].min).toBe(430)
    expect(l[0].endMin).toBe(390)
    expect(l[0].napMin).toBe(40)
    expect(l[0].napCount).toBe(1)
  })
  it('dieselbe Nacht aus zwei Apps zählt einmal', () => {
    const l = groupSleeps([
      { start: t('2026-12-23', '23:00'), end: t('2026-12-24', '06:00') },
      { start: t('2026-12-23', '23:10'), end: t('2026-12-24', '06:30') },
      { start: t('2026-12-24', '01:00'), end: t('2026-12-24', '02:00') },
    ])
    expect(l[0].min).toBe(450)
  })
  it('nach Nachtdienst: Tagschlaf ist Hauptschlaf', () => {
    const l = groupSleeps([
      { start: t('2026-12-24', '08:00'), end: t('2026-12-24', '13:00') },
      { start: t('2026-12-24', '18:00'), end: t('2026-12-24', '19:00') },
    ])
    expect(l[0].startMin).toBe(480)
    expect(l[0].napMin).toBe(60)
  })
})
