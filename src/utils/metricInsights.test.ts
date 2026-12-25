import { describe, expect, it } from 'vitest'
import type { DailyRow } from '../api/queries'
import { monthRecovery, monthSleep, monthTraining } from './metricInsights'

const rows = (n: number, f: (i: number) => Partial<DailyRow>): DailyRow[] =>
  Array.from({ length: n }, (_, i) => ({ date: new Date(Date.UTC(2026, 8, 27 + i)).toISOString().slice(0, 10), recovery: null, hrv: null, rhr: null, sleepH: null, sleepPct: null, sleepScore: null, strain: 0, load: 0, steps: null, weight: null, ctl: null, atl: null, tsb: null, ...f(i) }))

describe('Auswertung der letzten 4 Wochen', () => {
  it('nennt eine Nachwirkung des Trainings nur, wenn sie größer als die Streuung ist', () => {
    const even = monthRecovery(rows(90, (i) => ({ load: i % 2 ? 40 : 0, hrv: (i % 2 ? 50 : 40) + (i % 3) })))
    expect(even.find((p) => p.id === 'react')!.text).toMatch(/deutlich nach/)
    const noisy = monthRecovery(rows(12, (i) => ({ load: i % 3 === 0 ? 40 : 0, hrv: [30, 38, 50, 42, 31, 47, 36, 45, 33, 49, 32, 44][i] })))
    expect(noisy.find((p) => p.id === 'react')!.text).toMatch(/noch mehr Tage/)
    const flat = monthRecovery(rows(60, (i) => ({ load: i % 3 === 0 ? 40 : 0, hrv: [30, 38, 50, 42, 31, 47, 36][i % 7] })))
    expect(flat.find((p) => p.id === 'react')!.text).toMatch(/normalen Schwankung/)
  })
  it('Schlaf: fehlende Minuten zum Ziel, unter 7 Nächten nichts', () => {
    expect(monthSleep(rows(60, () => ({ sleepH: 7 })), 8)[0].text).toMatch(/60 Minuten/)
    expect(monthSleep(rows(60, (i) => ({ sleepH: i > 55 ? 7 : null })), 8)).toEqual([])
  })
  it('Training: leere Historie ergibt nichts', () => expect(monthTraining(rows(90, () => ({})), [], '2026-12-25')).toEqual([]))
})
