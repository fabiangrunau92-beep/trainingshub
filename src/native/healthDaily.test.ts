import { afterEach, expect, it, vi } from 'vitest'
import { daySpans, readDaily } from './health'

const H = 3600e3
/** wahre Schritte je Kalendertag, gleichmäßig von 8 bis 22 Uhr */
const truth = (d: Date) => (d.getDate() % 2 ? 2800 : 14000)
/** Nachbau von Health Connect: Stücke ab der Startzeit, je genau 24 Stunden */
vi.mock('@capgo/capacitor-health', () => ({
  Health: {
    readSamples: async () => ({ samples: [] }),
    queryAggregated: async (o: { startDate: string; endDate: string; aggregation: string }) => {
      const [s, e] = [Date.parse(o.startDate), Date.parse(o.endDate)]
      const samples = []
      for (let a = s; a < e; a += 24 * H) {
        const v: number[] = []
        for (let t = a; t < Math.min(e, a + 24 * H); t += H / 2) {
          const d = new Date(t)
          if (d.getHours() >= 8 && d.getHours() < 22) v.push(truth(d) / 28)
        }
        if (v.length) samples.push({ startDate: new Date(a).toISOString(), value: 0, values: { sum: v.reduce((x, y) => x + y, 0), min: Math.min(...v) } })
      }
      return { samples }
    },
  },
}))
afterEach(() => vi.useRealTimers())
const key = (d: Date) => d.toLocaleDateString('sv')

it('Tageswerte hängen nicht von der Uhrzeit des Abgleichs ab, auch bei Zeitumstellung', async () => {
  // 30 Tage vor dem 10.11. liegt das Ende der Sommerzeit, vor dem 10.4. ihr Beginn (wirkt nur in Zeitzonen mit Umstellung)
  for (const [m, day] of [[10, 10], [3, 10]]) {
    for (const h of [0, 9, 14, 21]) {
      vi.useFakeTimers({ now: new Date(2026, m, day, h, 37), toFake: ['Date'] })
      const d = await readDaily(30)
      for (let i = 1; i <= 30; i++) {
        const x = new Date(2026, m, day - i, 12)
        expect(d[key(x)]?.steps, `${key(x)} um ${h} Uhr`).toBe(truth(x))
      }
      // der laufende Tag bis jetzt
      if (h > 8) expect(d[key(new Date())].steps).toBeGreaterThan(0)
    }
  }
})
it('Abschnitte lückenlos, höchstens 30 Tage, neueste zuerst', () => {
  const end = new Date(2026, 10, 10, 14, 37)
  const l = daySpans(end, 60)
  expect(l[0][1]).toEqual(end)
  for (let i = 1; i < l.length; i++) expect(l[i][1]).toEqual(l[i - 1][0])
  expect(l.at(-1)![0]).toEqual(new Date(2026, 8, 11))
  expect(l.every(([a, z]) => a.getHours() === 0 && z.getTime() - a.getTime() <= 30 * 24 * H + H)).toBe(true)
})
