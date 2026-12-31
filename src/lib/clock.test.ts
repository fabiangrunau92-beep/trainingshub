import { beforeEach, describe, expect, it } from 'vitest'
import { useUi } from '../store/uiStore'
import type { Shift } from '../utils/shifts'
import { morningOpen } from '../utils/nightAhead'
import { setClock, useClock } from './clock'
import { CACHE_KEY, guardStorage } from './storageGuard'

const old = new Date(2026, 11, 31, 23, 10)
const day = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate())
beforeEach(() => {
  useClock.setState({ now: old, day: day(old) })
  useUi.setState({ date: day(old) })
})

describe('Uhr der App', () => {
  it('stellt nach Mitternacht Tag und gewählten Tag um', () => {
    setClock(false, new Date())
    expect(useClock.getState().day).toEqual(day(new Date()))
    expect(useUi.getState().date).toEqual(day(new Date()))
  })
  it('lässt einen anderen gewählten Tag um Mitternacht stehen, nach der Rückkehr nicht', () => {
    const other = new Date(2026, 11, 20)
    useUi.setState({ date: other })
    setClock(false, new Date(2027, 0, 1, 0, 0, 5))
    expect(useUi.getState().date).toEqual(other)
    setClock(true, new Date(2027, 0, 2, 7))
    expect(useUi.getState().date).toEqual(day(new Date()))
  })
  it('ändert innerhalb derselben Stunde nichts', () => {
    const s = useClock.getState()
    setClock(true, new Date(2026, 11, 31, 23, 50))
    expect(useClock.getState()).toBe(s)
  })
})

describe('Morgen-Check', () => {
  const night: Shift = { day: '2027-01-11', kind: 'nacht', title: 'N', start: +new Date(2027, 0, 11, 20), end: +new Date(2027, 0, 12, 6) }
  const open = (min: number, slept = false, s: Shift[] = []) => morningOpen(s, '2027-01-12', min, 420, 8, slept)
  it('nicht kurz nach Mitternacht, aber am Morgen', () => {
    expect([open(20), open(420), open(13 * 60), open(15 * 60)]).toEqual([false, true, true, false])
  })
  it('nach dem Nachtdienst erst nach dem Tagschlaf', () => {
    expect([open(390, false, [night]), open(15 * 60 + 5, false, [night]), open(14 * 60, true, [night])]).toEqual([false, true, true])
  })
})

describe('voller Speicher', () => {
  it('opfert den Zwischenspeicher, nicht die Eingabe', () => {
    const m = new Map<string, string>()
    const size = () => [...m.values()].reduce((s, v) => s + v.length, 0)
    const p = {
      setItem(k: string, v: string) {
        if (size() - (m.get(k)?.length ?? 0) + v.length > 10) throw new Error('Quota')
        m.set(k, v)
      },
      removeItem: (k: string) => void m.delete(k),
    }
    guardStorage(p)
    p.setItem(CACHE_KEY, 'xxxxxxxxx')
    p.setItem('fh-feel', 'gut')
    expect([...m]).toEqual([['fh-feel', 'gut']])
    expect(() => p.setItem(CACHE_KEY, 'xxxxxxxxx')).toThrow()
  })
})
