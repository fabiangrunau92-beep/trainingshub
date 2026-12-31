import { describe, expect, it } from 'vitest'
import { emptyEntry } from '../store/journalStore'
import { addDaysIso } from './biometricsEngine'
import { feelStats, feelSummary, feelVerdict } from './feel'

const M = (recovery: number | null, p = {}) => ({ recovery, hrvZ: 0, rhrZ: 0, sleepPct: 95, ...p })
describe('Gefühl gegen Daten', () => {
  it('Stufen', () => {
    expect(feelVerdict(4, M(80))!.d).toBe(0)
    expect(feelVerdict(1, M(80))!.d).toBe(-2)
    expect(feelVerdict(5, M(50))!.d).toBe(1)
    expect(feelVerdict(3, M(null))).toBeNull()
  })
  it('nennt auffällige Werte', () => expect(feelVerdict(5, M(20, { hrvZ: -1.5, sleepPct: 60 }))!.text).toContain('Grund: die HRV ist niedriger als sonst und die Nacht war kurz.'))
  const day = (i: number) => addDaysIso('2026-12-01', i)
  const rows = Array.from({ length: 20 }, (_, i) => ({ date: day(i), recovery: i % 2 ? 80 : 20, sleepH: i % 2 ? 8 : 6, hrv: 50, rhr: 50, load: 0 }))
  const entries = (f: (i: number) => number, n = 20) => Object.fromEntries(Array.from({ length: n }, (_, i) => [day(i), { ...emptyEntry, feeling: f(i) }]))
  it('Bilanz und Zusammenhang mit Schlaf', () => {
    const s = feelStats(entries((i) => (i % 2 ? 4 : 2)), rows)
    expect(s).toMatchObject({ n: 20, same: 20, better: 0, worse: 0, link: { key: 'sleepH' } })
    expect(feelSummary(s)).toContain('längeren Nächten')
  })
  it('verkehrte Richtung wird nicht behauptet', () => expect(feelStats(entries((i) => (i % 2 ? 2 : 4)), rows).link).toBeNull())
  it('unter 10 Morgen keine Bilanz', () => expect(feelSummary(feelStats(entries(() => 3, 4), rows))).toContain('4 von 10'))
})
