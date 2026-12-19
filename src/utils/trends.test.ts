import { describe, expect, it } from 'vitest'
import { emptyEntry } from '../store/journalStore'
import { computeDay } from './biometricsEngine'
import { habitImpact } from './trends'

const day = (date: string, recovery: number) => ({ ...computeDay([], [], date), recovery })

describe('habitImpact', () => {
  it('Differenz erst ab 3 Tagen je Gruppe', () => {
    const days = ['01', '02', '03', '04', '05', '06'].map((d, i) => day(`2026-12-${d}`, i < 3 ? 40 : 70))
    const entries = Object.fromEntries(days.map((d, i) => [d.date, { ...emptyEntry, alcohol: i < 3 }]))
    const a = habitImpact(days, entries).find((h) => h.key === 'alcohol')!
    expect(a).toMatchObject({ withN: 3, withoutN: 3, delta: -30 })
    expect(habitImpact(days.slice(0, 4), entries).find((h) => h.key === 'alcohol')!.delta).toBeNull()
  })
})
