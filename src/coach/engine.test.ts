import { describe, expect, it } from 'vitest'
import { addDaysIso } from '../utils/biometricsEngine'
import { has } from './coachEngine'
import { isHardKind } from './sessions'
import { act, back, DAY, regular, shift, world } from './testData'
import type { Planned } from './weekPlan'

const w1 = (k: number) => 50 + 4 * Math.sin(k * 1.7), w2 = (k: number) => 52 + 1.5 * Math.sin(k * 1.7)
const bad = { hrv: (k: number) => (k < 3 ? 39 : w1(k)), rhr: (k: number) => (k < 3 ? 58 : w2(k)) }
const between = (a: string, b: string) => Math.abs(Date.parse(a) - Date.parse(b)) / 864e5

describe('Analyse', () => {
  it('erkennt HRV runter und Ruhepuls rauf erst nach drei Tagen als Muster', () => {
    expect(world(bad).ids).toContain('signs3')
    const one = world({ hrv: (k) => (k < 1 ? 38 : w1(k)), rhr: (k) => (k < 1 ? 59 : w2(k)) })
    expect(one.ids).toContain('signs1')
    expect(one.ids).not.toContain('signs3')
  })
  it('bewertet Nachtdienst vorsichtiger', () => {
    const x = world({ hrv: (k) => (k < 1 ? 38 : w1(k)), rhr: (k) => (k < 1 ? 59 : w2(k)), shifts: [shift(back(1), 'nacht')] })
    expect(has(x.p, 'signs1')!.v.night).toBe(true)
    expect(x.ids).toContain('afternight')
  })
  it('sieht gute Erholung bei hoher Last', () => {
    const x = world({ train: (k) => (k > 0 && k <= 5 ? [act(back(k), 'Ride', 110)] : regular(k)), hrv: (k) => (k < 1 ? 58 : w1(k)) })
    expect(x.ids).toContain('loadhigh')
    expect(x.ids).toContain('recovered')
    expect(x.plan.days[0].kind).toBe('rest')
  })
  it.each([['HRV', { hrv: (k: number) => (k < 2 ? null : w1(k)) }], ['Ruhepuls', { rhr: (k: number) => (k < 2 ? null : w2(k)) }], ['Schlaf', { sleep: (k: number) => (k < 2 ? null : 8) }]])('kommt ohne %s aus und behauptet darüber nichts', (what, o) => {
    const x = world(o)
    expect(has(x.p, 'late')!.v.what).toContain(what)
    if (what === 'HRV') expect(x.ids.some((i) => ['signs1', 'signs3', 'hrvlow'].includes(i))).toBe(false)
    if (what === 'Schlaf') expect(x.ids).not.toContain('night1')
    expect(x.plan.days).toHaveLength(7)
  })
  it('ignoriert unmögliche Messwerte', () => {
    const x = world({ hrv: (k) => (k === 0 ? 400 : w1(k)), rhr: (k) => (k === 1 ? 0 : w2(k)) })
    expect(x.ids).toContain('faulty')
    expect(x.ids).not.toContain('recovered')
  })
  it('urteilt bei kurzer Vorgeschichte nicht', () => {
    expect(world({ n: 3, train: () => [] }).ids).toContain('nodata')
    expect(world({ n: 12 }).ids).toContain('short')
  })
  it('bleibt nach einem Uhrenwechsel vorsichtig', () => {
    // drei Wochen ohne Werte, seit acht Tagen eine neue Uhr mit anderem Niveau
    const x = world({ hrv: (k) => (k < 8 ? 35 : k < 30 ? null : w1(k)), rhr: (k) => (k < 8 ? 60 : k < 30 ? null : w2(k)), sleep: (k) => (k < 8 || k >= 30 ? 7.9 : null) })
    expect(x.ids).toContain('device')
    expect(x.ids).not.toContain('signs3')
    expect(x.ids).not.toContain('sleepperf')
  })
  it('beurteilt unregelmäßigen Schlaf im Schichtdienst als das, was er ist', () => {
    const shifts = Array.from({ length: 10 }, (_, k) => shift(back(k * 3), k % 2 ? 'nacht' : 'frueh'))
    const x = world({ sleep: (k) => (k % 3 === 0 ? 5.2 : k % 3 === 1 ? 9.4 : 7), shifts })
    if (x.ids.includes('irregular')) expect(has(x.p, 'irregular')!.v.duty).toBe(true)
    expect(x.plan.days).toHaveLength(7)
  })
  it('erkennt Fortschritt und Stillstand nur aus vergleichbaren Einheiten', () => {
    const up = world({ train: (k) => regular(k).map((a) => (a.type === 'Ride' ? act(a.date, 'Ride', a.durationSec! / 60, { hard: a.avgHr! > 150, w: k < 42 ? 185 : 170 }) : a)) })
    expect(up.ids).toContain('up')
    expect(world().ids).not.toContain('up')
    const few = world({ train: (k) => (k > 0 && k % 30 === 0 ? [act(back(k), 'Ride', 60)] : []) })
    expect(few.p.perf.every((x) => x.verdict === 'open')).toBe(true)
  })
  it('meldet lange Pause, aber keinen Stillstand als Problem des Trainings', () => {
    const x = world({ train: (k) => (k < 25 ? [] : regular(k)) })
    expect(x.ids).toContain('gap')
    expect(x.plan.period).toBe('restart')
    expect(x.plan.hard).toBe(0)
  })
})

describe('Wochenplan', () => {
  it('hält Abstand zwischen harten Einheiten, auch zu den letzten Tagen', () => {
    for (const o of [{}, { shifts: [shift(DAY, 'frueh'), shift(addDaysIso(DAY, 2), 'spaet')] }, { train: (k: number) => (k === 1 ? [act(back(1), 'Ride', 70, { hard: true })] : regular(k)) }]) {
      const x = world(o)
      const hard = [...x.acts.filter((a) => a.avgHr! > 150 && a.date > back(4)).map((a) => a.date), ...x.plan.days.filter((d) => isHardKind(d.kind)).map((d) => d.date)]
      for (const a of hard) for (const b of hard) if (a !== b) expect(between(a, b)).toBeGreaterThanOrEqual(2)
    }
  })
  it('plant vor und nach dem Nachtdienst nichts Hartes', () => {
    const n = addDaysIso(DAY, 2)
    const x = world({ shifts: [shift(n, 'nacht')] })
    expect(isHardKind(x.plan.days[2].kind)).toBe(false)
    expect(x.plan.days[3].kind).toBe('rest')
  })
  it('plant bei Krankheit nichts und lässt bei Verletzung das Laufen weg', () => {
    expect(world({ phase: 'sick' }).plan.days.every((d) => d.kind === 'rest')).toBe(true)
    expect(world({ phase: 'injured' }).plan.days.some((d) => d.sport === 'run' || isHardKind(d.kind))).toBe(false)
  })
  it('hängt eine ausgefallene harte Einheit nicht einfach an', () => {
    const planned: Record<string, Planned> = { [back(1)]: { kind: 'intervals', sport: 'ride', minutes: 65, title: 'Intervalle', load: 80 } }
    const x = world({ train: (k) => (k === 1 ? [] : regular(k)), planned })
    expect(x.plan.review[0]).toMatchObject({ date: back(1), state: 'missed' })
    expect(x.plan.hard).toBeLessThanOrEqual(2)
  })
  it('wird nach unerwartet viel Last ruhiger', () => {
    const planned: Record<string, Planned> = { [back(1)]: { kind: 'easy', sport: 'ride', minutes: 45, title: 'Locker', load: 30 } }
    const x = world({ train: (k) => (k === 1 ? [act(back(1), 'Ride', 150)] : regular(k)), planned })
    expect(x.plan.review[0].state).toBe('more')
    expect(isHardKind(x.plan.days[0].kind)).toBe(false)
  })
  it('folgt Wünschen: frei, kürzer, lockerer, verschieben', () => {
    const base = world().plan, h = base.days.findIndex((d) => isHardKind(d.kind)), d = base.days[h]
    const e = (a: 'skip' | 'short' | 'easy' | 'move' | 'accept', to?: string) => world({ edits: [{ day: d.date, a, at: 1, to, ...(a === 'move' || a === 'accept' ? { kind: d.kind, sport: d.sport! } : {}) }] }).plan
    expect(e('skip').days[h].kind).toBe('rest')
    expect(isHardKind(e('easy').days[h].kind)).toBe(false)
    expect(e('short').days[h].minutes).toBeLessThan(Math.max(d.minutes, 36))
    expect(e('accept').days[h]).toMatchObject({ kind: d.kind, sport: d.sport, edit: 'accept' })
    const to = addDaysIso(d.date, 1), m = e('move', to)
    expect(m.days[h].kind).toBe('rest')
    expect(m.days[h + 1].kind).toBe(d.kind)
  })
  it('bleibt unter den Tageslimits und ändert sich mit der Phase', () => {
    const x = world()
    const run = x.limits.find((l) => l.sport === 'run')
    if (x.plan.days[0].sport === 'run') expect(x.plan.days[0].minutes).toBeLessThanOrEqual(run!.maxMin)
    const sad = world(bad).plan
    expect(sad.period).toBe('regen')
    expect(sad.minutes).toBeLessThan(x.plan.minutes)
    const taper = world({ goals: [{ name: 'Lauf', kind: '10k', date: addDaysIso(DAY, 5) }] }).plan
    expect(taper.period).toBe('taper')
    expect(taper.days[4].why).toBe('pre')
    expect(taper.days[5].why).toBe('event')
  })
  it('nennt ohne Zonen und Schwelle keine erfundenen Bereiche', () => {
    const x = world({ train: (k) => regular(k).map((a) => ({ ...a, hrZones: null, avgWatts: null, powerZoneSecs: null })) })
    for (const d of x.plan.days) { const t = x.dialog.targets(d); expect(t.hr).toBeNull(); expect(t.watt).toBeNull() }
  })
})
