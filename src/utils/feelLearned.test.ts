import { describe, expect, it } from 'vitest'
import type { DailyRow } from '../api/queries'
import { adviceCheck } from './adviceCheck'
import { addDaysIso } from './biometricsEngine'
import { learn, type FeelCtx, type Situation, type Tap } from './feelModel'
import { similarDays } from './similar'

const T = '2026-06-30', N = 120
const rows = (f: (i: number) => Partial<DailyRow>) => Array.from({ length: N }, (_, i) => ({ date: addDaysIso(T, i - N + 1), era: 0, hrv: 50, rhr: 52, sleepH: 7, load: 0, ...f(i) }) as DailyRow)

describe('Ähnliche Tage', () => {
  // alle 10 Tage ein Einbruch, am Morgen danach wieder normal; heute ist wieder ein Einbruch
  const dip = rows((i) => ({ hrv: (i % 10 === (N - 1) % 10 ? 38 : 50) + (i % 3), rhr: 52 + (i % 2) }))
  it('findet frühere Einbrüche und was danach kam', () => {
    const x = similarDays(dip, T, () => null, new Map())!
    expect(x.list.length).toBeGreaterThanOrEqual(3)
    expect(x.list.every((d) => d.next === 1)).toBe(true)
    expect(x.list.every((d) => (N - 1 - dip.findIndex((r) => r.date === d.day)) % 10 === 0)).toBe(true)
  })
  it('gleicher Dienst zuerst; gibt es zu wenige, zählt der Dienst nicht und wird nicht genannt', () => {
    expect(similarDays(dip, T, () => 'nacht', new Map())!.by).toContain('Dienst')
    const x = similarDays(dip, T, (d) => (d === T ? 'nacht' : 'frueh'), new Map())!
    expect(x.by).not.toContain('Dienst')
    expect(x.list.length).toBeGreaterThanOrEqual(3)
  })
  it('ohne Messwert von heute keine Aussage', () => expect(similarDays(rows((i) => (i === N - 1 ? { hrv: null, rhr: null, sleepH: null } : {})), T, () => null, new Map())).toBeNull())
})

describe('Wirkung der Ratschläge', () => {
  const at = (d: string, h: number) => new Date(`${d}T${String(h).padStart(2, '0')}:00:00`).getTime()
  const sit = (day: string, t: number) => ({ t, day, awakeH: 5, measured: true, sleepH: 5, sleepPct: 60, debtH: 0, hrvZ: 0, rhrZ: 0, loadToday: 0, loadBefore: 0, load7: 0, tsb: 0, duty: null, steps: null, x: {} }) as unknown as Situation
  const days = Array.from({ length: 24 }, (_, k) => addDaysIso(T, -k * 3 - 2)).reverse()
  const taps = days.map((d) => { const t = at(d, 11); return { tap: { t, k: 'tired' } as Tap, s: sit(d, t) } })
  // jeder zweite Rat befolgt; danach Stufe 4 statt 2 bzw. 3
  const run = (gut: number) => adviceCheck({
    taps, answers: [], model: learn(taps), did: {}, now: at(T, 12),
    feel: new Map(days.flatMap((d, k) => [[d, 2], [addDaysIso(d, 1), (k % 2 ? gut : 2.5) + (k % 3) * 0.2]])),
    ctx: { acts: new Map(), metrics: (d: string) => ({ sleepPct: days.indexOf(addDaysIso(d, -1)) % 2 ? 100 : 70 }) } as unknown as FeelCtx,
  }).stats.find((x) => x.key === 'sleep')!
  it('trennt befolgt und nicht befolgt', () => { const s = run(4); expect([s.did.length, s.not.length, s.clear]).toEqual([12, 12, 1]) })
  it('Besserung in beiden Gruppen ist kein Erfolg', () => expect(run(2.5).clear).toBe(0))
  it('fragt bei Essen einmal nach, frühestens nach 3 Stunden', () => {
    const t = at(T, 9), p = (now: number, did = {}) => adviceCheck({ taps: [{ tap: { t, k: 'tired' }, s: sit(T, t) }], answers: [{ t: t + 60000, q: 'food', v: 2 }], model: learn([]), feel: new Map(), did, now, ctx: { acts: new Map(), metrics: () => null } as unknown as FeelCtx }).pending?.key
    expect([p(t + 36e5), p(t + 4 * 36e5), p(t + 4 * 36e5, { [`${T}|food`]: 1 })]).toEqual([undefined, 'food', undefined])
  })
})
