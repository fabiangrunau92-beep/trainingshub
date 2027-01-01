import { describe, expect, it } from 'vitest'
import { prepSeries } from './TrendChart'

const row = (l: (number | null)[]) => l.map((value, i) => ({ d: `2026-01-${String(i + 1).padStart(2, '0')}`, value })) as unknown as Parameters<typeof prepSeries>[0]
const line = (l: (number | null)[], bridge?: number) => prepSeries(row(l), bridge).map((x) => x.line)

describe('prepSeries', () => {
  it('verbindet kurze Lücken, lange nicht', () => {
    expect(line([null, 1, null, 3])).toEqual([1, 2, 3])
    expect(line([1, null, null, null, null, 6])).toEqual([1, null, null, null, null, 6])
  })
  it('verbindet Wochenwerte gar nicht', () => expect(line([1, null, 3], 0)).toEqual([1, null, 3]))
})
