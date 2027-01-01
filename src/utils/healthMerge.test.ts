import { describe, expect, it, vi } from 'vitest'
import { mainSource, readDaily } from '../native/health'
import { mergeDaily, mergeSleeps, type SleepSession } from '../store/healthStore'
import { dayTicks, dayWindow } from './dayChart'
import { groupSleeps, oneSource } from './sleep24'

const iso = (back: number) => new Date(Date.now() - back * 86400000).toISOString().slice(0, 10)
const s = (back: number, min: number) => ({ date: iso(back), startMin: 0, endMin: min, min }) as SleepSession
const T = (d: number, h: number) => new Date(2026, 11, d, h).getTime()

describe('Health Connect: sammeln ohne Doppelte', () => {
  it('Nächte: je Datum eine, alte bleiben, angeschnittener erster Tag überschreibt nicht', () => {
    const r = mergeSleeps([s(40, 400), s(5, 420), s(4, 410)], [s(5, 90), s(4, 430), s(3, 440)], iso(5))
    expect(r.map((x) => x.min)).toEqual([400, 420, 430, 440])
  })
  it('Tageswerte ebenso', () => {
    const r = mergeDaily({ [iso(9)]: { resp: 14 }, [iso(3)]: { resp: 15 } } as never, { [iso(3)]: { resp: 9 }, [iso(2)]: { resp: 16 } } as never, iso(3))
    expect(Object.values(r).map((x) => x.resp)).toEqual([14, 15, 16])
  })
  it('erste Tage nach der Freigabe: nur der Randtag des Abrufs ist geschützt', () => {
    expect(mergeSleeps([s(0, 180)], [s(0, 480)], iso(30))[0].min).toBe(480)
    expect(mergeDaily({ [iso(0)]: { steps: 1000 } } as never, { [iso(0)]: { steps: 5000 } } as never, iso(30))[iso(0)].steps).toBe(5000)
  })
  it('zwei Apps schreiben dieselbe Nacht: eine zählt, andere Nächte bleiben', () => {
    const l = [{ start: T(1, 0), end: T(1, 7), src: 'a' }, { start: T(2, 0), end: T(2, 7), src: 'a' }, { start: T(2, 1), end: T(2, 8), src: 'b' }, { start: T(3, 0), end: T(3, 6), src: 'b' }]
    expect(groupSleeps(oneSource(l)).map((x) => x.min)).toEqual([420, 420, 360])
  })
  it('Wachzeit zählt nicht als Schlaf', () => {
    expect(groupSleeps([{ start: T(1, 0), end: T(1, 8), stages: [{ stage: 'awake', min: 30 }, { stage: 'deep', min: 90 }] }])[0]).toMatchObject({ min: 450, deep: 90, awake: 30 })
  })
  it('Messungen nur aus der Hauptquelle', () => {
    expect(mainSource([{ startDate: '1', sourceId: 'a' }, { startDate: '2', sourceId: 'a' }, { startDate: '2', sourceId: 'a' }, { startDate: '1', sourceId: 'b' }])).toHaveLength(2)
  })
})

describe('Tageskurve', () => {
  it('kleine Schwankung füllt nicht die ganze Höhe, Achse rund', () => {
    const { lo, hi, ticks } = dayTicks([51, 52, 53], 8)
    expect(hi - lo).toBe(8)
    expect(ticks).toEqual([50, 55])
  })
  it('Zeitraum beginnt beim ersten Wert, mindestens 14 Tage', () => {
    const p = (n: number, from: number) => Array.from({ length: n }, (_, i) => ({ date: String(i), v: i < from ? null : 1 }))
    expect(dayWindow(p(30, 5))).toHaveLength(25)
    expect(dayWindow(p(30, 25))).toHaveLength(14)
  })
  it('Etagen: Tagessumme aus einer Quelle, Tage ohne Etagen bleiben leer', async () => {
    const at = (h: number) => new Date(2026, 11, 20, h).toISOString()
    const rec = (h: number, value: number, sourceId: string) => ({ startDate: at(h), endDate: at(h), value, sourceId })
    vi.doMock('@capgo/capacitor-health', () => ({
      Health: {
        readSamples: async ({ dataType }: { dataType: string }) => {
          if (dataType !== 'flightsClimbed') throw new Error('nicht freigegeben')
          return { samples: [rec(8, 3, 'zepp'), rec(12, 4, 'zepp'), rec(18, 5, 'zepp'), rec(12, 9, 'handy')] }
        },
        queryAggregated: async () => ({ samples: [] }),
      },
    }))
    expect(await readDaily()).toEqual({ '2026-12-20': { floors: 12 } })
    vi.doUnmock('@capgo/capacitor-health')
  })
})
