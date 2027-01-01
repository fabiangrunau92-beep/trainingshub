import { describe, expect, it } from 'vitest'
import { mergeSnap, type IntervalsData } from '../api/intervals'
import { single } from './autoRefresh'

const base: IntervalsData = { wellness: [{ date: '2026-12-20', sleepSecs: 3600 } as never, { date: '2026-12-21', sleepSecs: null } as never], activities: [], fetchedAt: 1 }

describe('Hintergrund-Daten', () => {
  it('neue Tage ersetzen den Cache, ältere bleiben', () => {
    const d = mergeSnap(base, [{ id: '2026-12-21', sleepSecs: 7000 }, { id: '2026-12-22', sleepSecs: 26100 }], [], 99)
    expect(d.wellness.map((w) => [w.date, w.sleepSecs])).toEqual([['2026-12-20', 3600], ['2026-12-21', 7000], ['2026-12-22', 26100]])
    expect(d.fetchedAt).toBe(99)
  })
})

it('doppeltes Signal bei der Rückkehr startet nur einen Abruf', async () => {
  let n = 0
  const f = single(async () => { n++; await new Promise((r) => setTimeout(r, 5)) })
  await Promise.all([f(), f(), f()])
  expect(n).toBe(1)
  await f()
  expect(n).toBe(2)
})
