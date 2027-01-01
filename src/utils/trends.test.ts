import { beforeEach, describe, expect, it } from 'vitest'
import { emptyEntry, eveningOf, eveningOpen, useJournal } from '../store/journalStore'
import { computeDay } from './biometricsEngine'
import { habitImpact } from './trends'

const day = (date: string, recovery: number) => ({ ...computeDay([], [], date), recovery })
const days = [40, 42, 38, 41, 39, 70, 72, 68, 71, 69].map((r, i) => day(`2026-12-${10 + i}`, r))
const of = (e: Parameters<typeof habitImpact>[1], skip?: (d: string) => boolean) => habitImpact(days, e, skip).find((h) => h.key === 'alcohol')!

describe('habitImpact', () => {
  const entries = Object.fromEntries(days.map((d, i) => [d.date, { ...emptyEntry, alcohol: i < 5, evening: 1 }]))
  it('Urteil erst ab 5 Tagen je Seite', () => {
    expect(of(entries)).toMatchObject({ withN: 5, withoutN: 5, delta: -30, clear: true })
    expect(of(entries, (d) => d === '2026-12-10')).toMatchObject({ withN: 4, delta: null, clear: false })
  })
  it('Tage nur mit Gefühl zählen nicht als „ohne“, alte Einträge mit Angaben schon', () => {
    expect(of({ '2026-12-10': { ...emptyEntry, feeling: 3 }, '2026-12-11': { ...emptyEntry, stress: 2 } })).toMatchObject({ withN: 0, withoutN: 1 })
  })
  it('wonach der Coach nicht fragt, zählt bei seiner Frage nicht mit', () => {
    expect(habitImpact(days, entries).find((h) => h.key === 'screenLate')).toMatchObject({ withN: 0, withoutN: 0 })
  })
})

describe('Frage nach dem Abend', () => {
  const D = '2026-12-10'
  const s = () => useJournal.getState()
  beforeEach(() => useJournal.setState({ entries: {}, skip: null }))
  it('Antwort lässt das Gefühl und alte Angaben stehen und ist zurücknehmbar', () => {
    s().save(D, { ...emptyEntry, feeling: 4, note: 'x' })
    s().answer(D, 3)
    expect(s().entries[D]).toMatchObject({ feeling: 4, note: 'x', alcohol: true, lateMeal: true })
    expect(eveningOf(s().entries[D])).toBe(3)
    expect(eveningOpen(s().entries[D], s().skip, D)).toBe(false)
    s().answer(D, null)
    expect(eveningOf(s().entries[D])).toBeNull()
    expect(s().entries[D]).toMatchObject({ feeling: 4, alcohol: false })
  })
  it('übersprungen: heute nicht mehr, nach drei Mal eine Woche Pause', () => {
    expect(eveningOpen({ ...emptyEntry, feeling: 2 }, null, D)).toBe(true)
    s().skipEvening(D)
    expect([eveningOpen(undefined, s().skip, D), eveningOpen(undefined, s().skip, '2026-12-11')]).toEqual([false, true])
    s().skipEvening('2026-12-11')
    s().skipEvening('2026-12-12')
    expect([eveningOpen(undefined, s().skip, '2026-12-18'), eveningOpen(undefined, s().skip, '2026-12-19')]).toEqual([false, true])
  })
})
