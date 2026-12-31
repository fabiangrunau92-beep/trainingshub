import { describe, expect, it } from 'vitest'
import { addDaysIso, type WellnessDay } from './biometricsEngine'
import { cleanRhr } from './rhrQuality'

const days = (v: (number | null)[]) => v.map((x, i) => ({ date: addDaysIso('2026-06-01', i), restingHR: x })) as WellnessDay[]
const kept = (v: (number | null)[]) => cleanRhr(days(v)).map((d) => d.restingHR)

describe('cleanRhr', () => {
  it('verwirft Tagesmittel, auch wenn fast die Hälfte der Tage falsch ist', () => {
    const v = Array.from({ length: 24 }, (_, i) => (i % 5 < 2 ? 98 + (i % 7) : 50 + (i % 6)))
    expect(kept(v)).toEqual(v.map((x) => (x > 80 ? null : x)))
  })
  it('behält Fieber und normale Schwankung', () => {
    const v = [52, 54, 51, 53, 68, 74, 72, 60, 53, 52]
    const d = days(v)
    expect(cleanRhr(d)).toBe(d)
  })
  it('ändert nichts bei zu wenig Werten', () => expect(kept([50, 110, null, 52])).toEqual([50, 110, null, 52]))
})
