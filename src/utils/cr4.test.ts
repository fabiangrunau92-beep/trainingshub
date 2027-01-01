import { beforeEach, describe, expect, it, vi } from 'vitest'
import { dropInChapters } from './chapters'
import { ctlAtStart, planGoal } from './goal'
import { addYears } from './labs'
import { nextBed, wakeAt } from './sleepPlan'
import { isCommute } from '../components/extras/smartHooks'
import { morningOf } from '../store/feelStore'
import type { Activity } from './biometricsEngine'

// Tests laufen mit TZ=Europe/Berlin
describe('Bettzeit als Zeitpunkt', () => {
  const at = (s: string) => new Date(s).getTime()
  const hm = (ms: number) => { const d = new Date(ms); return `${d.getDate()}. ${d.getHours()}:${String(d.getMinutes()).padStart(2, '0')}` }
  it('negative Minuten zählen vom Aufstehtag zurück: am Nachmittag liegt sie noch vor dir', () => {
    expect(hm(nextBed(at('2027-01-12T17:00:00'), -135))).toBe('12. 21:45')
    expect(hm(nextBed(at('2027-01-12T17:00:00'), 30))).toBe('13. 0:30')
  })
  it('kurz nach der Bettzeit gilt noch dieselbe Nacht', () => {
    expect(hm(nextBed(at('2027-01-13T00:30:00'), -135))).toBe('12. 21:45')
  })
  it('bleibt bei der Zeitumstellung auf der Uhrzeit', () => {
    expect(hm(nextBed(at('2027-03-27T17:00:00'), -135))).toBe('27. 21:45')
    expect(hm(nextBed(at('2027-10-31T17:00:00'), -135))).toBe('31. 21:45')
  })
  it('nimmt die Weckzeit des Wochentags', () => {
    const w = ['09:00', '06:00', '06:00', '06:00', '06:00', '06:00', '']
    expect(wakeAt(w, '2027-01-03')).toBe(540)
    expect(wakeAt(w, '2027-01-02')).toBe(360)
  })
})

describe('Ziele', () => {
  it('„Fitness +10“ bleibt fest, auch wenn am Starttag kein Wert liegt', () => {
    const days = [{ date: '2027-01-01', ctl: 40 }, { date: '2027-01-02', ctl: null }, { date: '2027-01-20', ctl: 45 }]
    const c = ctlAtStart(days, '2027-01-02')
    expect(c).toBe(40)
    expect(ctlAtStart(days, '2026-12-01')).toBe(40)
    expect(ctlAtStart([], '2026-12-01')).toBeNull()
    expect(planGoal('fitness', '2027-03-01', '2027-01-20', 45, 40, undefined, c).target).toBe(50)
  })
})

describe('Kleinigkeiten', () => {
  it('Schalttag wird in Jahren ohne 29.2. zum 28.2.', () => {
    expect(addYears('2024-02-29', 10)).toBe('2034-02-28')
    expect(addYears('2024-02-29', 4)).toBe('2028-02-29')
    expect(addYears('2026-05-03', 10)).toBe('2036-05-03')
  })
  it('zieht innerhalb des Themas die Kachel, sonst das ganze Thema', () => {
    const of = (id: string) => id[0]
    const ids = ['a1', 'a2', 'b1', 'b2', 'c1']
    expect(dropInChapters(ids, 'a1', 'a2', of)).toEqual(['a2', 'a1', 'b1', 'b2', 'c1'])
    expect(dropInChapters(ids, 'a1', 'b2', of)).toEqual(['b1', 'b2', 'a1', 'a2', 'c1'])
    expect(dropInChapters(ids, 'c1', 'a2', of)).toEqual(['c1', 'a1', 'a2', 'b1', 'b2'])
  })
  it('Laufband ist kein Arbeitsweg', () => {
    const a = { id: '1', name: 'Lauf', type: 'Run', date: '2027-01-04', distanceM: 5000 } as Activity
    expect(isCommute(a, 5)).toBe(true)
    expect(isCommute({ ...a, indoor: true }, 5)).toBe(false)
  })
  it('die Morgenfrage zählt nach einem Tagschlaf auch am Nachmittag', () => {
    const t = new Date('2027-01-12T15:00:00').getTime()
    expect(morningOf('2027-01-12', [{ t, k: 'tired' }])).toBeNull()
    expect(morningOf('2027-01-12', [{ t, k: 'tired', b: 1 }])).not.toBeNull()
  })
})

describe('Puls-Freigabe im Hintergrund', () => {
  beforeEach(() => vi.resetModules())
  it('ein wartendes Einschalten überholt das Ausschalten nicht', async () => {
    const calls: boolean[] = []
    vi.doMock('../native/native', () => ({ isNative: () => true, nativeVersion: async () => 99, FhNative: { pulseWorker: async ({ on }: { on: boolean }) => { await new Promise((r) => setTimeout(r, on ? 20 : 1)); calls.push(on); return { granted: true } } } }))
    const { setPulseWorker } = await import('../native/pulseShare')
    const { useHealth } = await import('../store/healthStore')
    const { useSettings } = await import('../store/settingsStore')
    useSettings.setState({ apiKey: 'test' })
    useHealth.setState({ pulseOut: true })
    const a = setPulseWorker(true)
    const b = setPulseWorker(true)
    await Promise.resolve()
    useHealth.setState({ pulseOut: false })
    const c = setPulseWorker(false)
    await Promise.all([a, b, c])
    expect(calls.at(-1)).toBe(false)
    expect(calls[1]).toBe(false)
  })
})
