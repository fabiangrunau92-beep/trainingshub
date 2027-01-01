import { describe, expect, it } from 'vitest'
import { addDaysIso, type Activity } from '../utils/biometricsEngine'
import { has } from './coachEngine'
import { effort, rested, withoutGaps } from './performance'
import { rideGoal, rideText } from './rideGoal'
import { isHardKind, variants } from './sessions'
import { act, back, DAY, regular, shift, world } from './testData'
import { reviewText } from './voice'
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
  it('erkennt selbst, dass eine lockere Einheit hart war, und stellt die nächsten Tage um', () => {
    const planned: Record<string, Planned> = { [back(1)]: { kind: 'easy', sport: 'ride', minutes: 45, title: 'Locker', load: 45 } }
    const as = (hard: boolean) => world({ train: (k) => (k === 1 ? [act(back(1), 'Ride', 50, { hard })] : regular(k)), planned }).plan
    const easy = as(false), x = as(true)
    expect(easy.review[0].state).toBe('done')
    expect(x.review[0].state).toBe('harder')
    // mindestens 48 Stunden Abstand und nicht mehr harte Tage als sonst
    for (const d of x.days.filter((d) => isHardKind(d.kind))) expect(between(back(1), d.date)).toBeGreaterThanOrEqual(2)
    expect(x.hard).toBeLessThan(easy.hard)
    expect(reviewText(x)).toContain('nach den Zonenzeiten war die Einheit aber härter')
  })
  it('auch die Einheit von heute zählt sofort', () => {
    const planned: Record<string, Planned> = { [DAY]: { kind: 'easy', sport: 'ride', minutes: 45, title: 'Locker', load: 45 } }
    const x = world({ train: (k) => (k === 0 ? [act(DAY, 'Ride', 50, { hard: true })] : regular(k)), planned }).plan
    expect(x.days[0]).toMatchObject({ done: true, kind: 'intervals' })
    expect(x.review.at(-1)).toMatchObject({ date: DAY, state: 'harder' })
    expect(isHardKind(x.days[1].kind)).toBe(false)
  })
  it('misst locker, zügig, hart und lässt offen, was nicht messbar ist', () => {
    const z = (l: number[]) => effort(act(DAY, 'Ride', 60, { powerZoneSecs: l.map((m) => m * 60) }))?.level
    expect([z([30, 28, 2, 0, 0, 0, 0]), z([20, 18, 22, 0, 0, 0, 0]), z([30, 5, 5, 20, 0, 0, 0]), z([40, 12, 0, 0, 8, 0, 0])]).toEqual(['easy', 'mid', 'hard', 'hard'])
    expect(effort(act(DAY, 'WeightTraining', 60))).toBeNull()
    // Pulsausfall: nach Puls offen, nach Leistung weiter messbar
    const run = act(DAY, 'Run', 60), ride = act(DAY, 'Ride', 60), gaps = { [run.id]: [600, 3600] as [number, number], [ride.id]: [600, 3600] as [number, number] }
    expect(withoutGaps([run, ride], gaps).map((a) => effort(a)?.level ?? null)).toEqual([null, 'easy'])
    expect(withoutGaps([run], { [run.id]: [20, 3600] }).map((a) => effort(a)?.level)).toEqual(['easy'])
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

describe('Plan legt die Härte fest und richtet sich nach Gemachtem', () => {
  const zones = (a: Activity, sec: number[]) => ({ ...a, hrZoneSecs: sec, powerZoneSecs: null })
  it('„lieber locker“ gilt, auch zusammen mit „Kürzer“', () => {
    const d = world().plan.days.find((x) => !x.done && isHardKind(x.kind))!
    const e = { day: d.date, a: 'easy' as const, at: 1, kind: d.base, sport: d.sport! }
    expect(world({ edits: [e] }).plan.days.find((y) => y.date === d.date)).toMatchObject({ kind: 'easy', sport: d.sport, why: 'wish' })
    const s = world({ edits: [e, { day: d.date, a: 'short', at: 2 }] }).plan.days.find((y) => y.date === d.date)!
    expect(s.kind).toBe('easy')
    expect(s.minutes).toBeLessThan(d.minutes)
  })
  it('heute härter als geplant: der nächste Tag wird sofort frei von Hartem', () => {
    const plan = { kind: 'easy' as const, sport: 'ride' as const, minutes: 40, title: 'Locker', load: 25 }
    const x = world({ train: (k) => (k === 0 ? [zones(act(DAY, 'Ride', 60), [300, 600, 600, 900, 900])] : regular(k)), planned: { [DAY]: plan } })
    expect(x.plan.days[0]).toMatchObject({ done: true, kind: 'intervals' })
    expect(x.plan.review.at(-1)).toMatchObject({ date: DAY })
    expect(isHardKind(x.plan.days[1].kind)).toBe(false)
  })
  it('heute viel mehr Last als geplant, ohne Zonenzeiten: zählt auch', () => {
    const plan = { kind: 'easy' as const, sport: 'ride' as const, minutes: 30, title: 'Locker', load: 20 }
    const a = { ...act(DAY, 'Ride', 40), load: 90, hrZoneSecs: null, powerZoneSecs: null }
    const x = world({ train: (k) => (k === 0 ? [a] : regular(k)), planned: { [DAY]: plan } })
    expect(x.plan.review.at(-1)).toMatchObject({ date: DAY, state: 'more' })
    expect(isHardKind(x.plan.days[1].kind)).toBe(false)
  })
  it('geplante Läufe schrauben die Obergrenze nicht hoch', () => {
    const w = world({ train: (k) => (k > 0 && k % 2 === 0 ? [act(back(k), 'Run', 30)] : []) })
    const longest = Math.max(...w.acts.filter((a) => a.type === 'Run').map((a) => a.distanceM! / 1000))
    const caps = w.plan.days.flatMap((d) => (d.maxKm != null ? [d.maxKm] : []))
    expect(caps.length).toBeGreaterThan(1)
    expect(Math.max(...caps)).toBeLessThanOrEqual(longest * 1.1 + 0.01)
  })
  it('nach Monaten ohne Lauf: höchstens 2 km und keine zwei Lauftage hintereinander', () => {
    const w = world({ train: (k) => (k > 120 && k % 2 === 0 ? [act(back(k), 'Run', 50)] : []) }).plan
    const runs = w.days.map((d, k) => (d.sport === 'run' ? k : -1)).filter((k) => k >= 0)
    expect(runs.length).toBeGreaterThan(0)
    for (const k of runs) expect(w.days[k].maxKm!).toBeLessThanOrEqual(2)
    expect(runs.some((k, j) => j > 0 && k - runs[j - 1] === 1)).toBe(false)
  })
})

describe('Am Rad besser werden', () => {
  // viermal Laufen, einmal Rad die Woche
  const mostlyRun = (k: number) => { if (k <= 0) return []; const d = back(k), wd = new Date(d + 'T12:00:00Z').getUTCDay(); return wd === 2 ? [act(d, 'Ride', 80)] : [1, 3, 5, 0].includes(wd) ? [act(d, 'Run', 45)] : [] }
  it('plant auch bei viel Laufen genug Fahrten, harte und lange zuerst am Rad', () => {
    const days = world({ train: mostlyRun }).plan.days.filter((d) => d.sport === 'run' || d.sport === 'ride')
    const rides = days.filter((d) => d.sport === 'ride')
    expect(rides.length / days.length).toBeGreaterThanOrEqual(0.4)
    expect(days.filter((d) => isHardKind(d.kind) || d.kind === 'long').every((d) => d.sport === 'ride')).toBe(true)
  })
  it('ein Laufziel geht vor', () => {
    const days = world({ train: mostlyRun, goals: [{ id: 'g', kind: 'marathon', name: 'Marathon', date: addDaysIso(DAY, 60) }] as never }).plan.days
    expect(days.filter((d) => d.sport === 'run').length).toBeGreaterThan(days.filter((d) => d.sport === 'ride').length)
  })
  it('Schwelle heute gegen vor sechs Wochen', () => {
    const w = world(), well = w.data.wellness.map((x, i, l) => ({ ...x, eftp: i > l.length - 20 ? 231 : 225 }))
    const g = rideGoal(w.acts, well, w.plan, DAY)!
    expect(g).toMatchObject({ ftp: 231, delta: 6 })
    expect(rideText(g)[0]).toBe('Deine geschätzte Schwelle ist in sechs Wochen um 6 Watt gestiegen.')
  })
})

describe('Vorschläge aus der zweiten KI-Runde', () => {
  const at = (h: number) => new Date(`${DAY}T09:00:00`).getTime() - h * 36e5
  it('Krankheitsanzeichen: heute nichts Hartes; nach Fieber 48 Stunden frei', () => {
    const base = world({ train: (k) => (k === 1 ? [] : regular(k)) })
    const cold = world({ train: (k) => (k === 1 ? [] : regular(k)), answers: [{ t: at(1), q: 'ill', v: 1 }] })
    expect(isHardKind(base.plan.days[0].kind) || !isHardKind(cold.plan.days[0].kind)).toBe(true)
    expect(isHardKind(cold.plan.days[0].kind)).toBe(false)
    const fever = world({ answers: [{ t: at(1), q: 'ill', v: 3 }] })
    expect(fever.plan.days.slice(0, 3).every((d) => d.kind === 'rest' && d.why !== 'filler')).toBe(true)
  })
  it('nach einer Krankheitsphase so lange locker, wie sie dauerte', () => {
    const x = world({ sick: { end: back(1), days: 5 } })
    expect(x.plan).toMatchObject({ period: 'restart', reason: 'sick', hard: 0 })
    expect(world({ sick: { end: back(6), days: 5 } }).plan.reason).not.toBe('sick')
  })
  it('nach drei Dienstnächten bleibt auch der erste freie Tag ohne harte Einheit', () => {
    const x = world({ shifts: [3, 2, 1].map((k) => shift(back(k), 'nacht')) })
    expect(x.plan.days[0].kind).toBe('rest')
    expect(isHardKind(x.plan.days[1].kind)).toBe(false)
  })
  it('drei kurze Nächte: heute nichts Hartes', () => {
    const x = world({ sleep: (k) => (k < 3 ? 6 : 8) })
    expect(x.ids).toContain('nights')
    expect(isHardKind(x.plan.days[0].kind)).toBe(false)
  })
  it('sieht eine niedrige HRV auch ohne Ruhepuls', () => {
    const x = world({ hrv: (k) => (k < 1 ? 38 : w1(k)), rhr: (k) => (k < 1 ? null : w2(k)) })
    expect(x.ids).toContain('hrvlow')
  })
  it('Kraft geplant, gelaufen: nicht als erledigt werten', () => {
    const planned: Record<string, Planned> = { [back(1)]: { kind: 'strength', sport: 'strength', minutes: 30, title: 'Krafttraining', load: 15 } }
    const x = world({ train: (k) => (k === 1 ? [act(back(1), 'Run', 25)] : regular(k)), planned })
    expect(x.plan.review[0].state).toBe('swapped')
    expect(reviewText(x.plan)).toContain('Kraft geplant')
  })
  it('Leistungsvergleich ohne Einheiten nach der Dienstnacht', () => {
    const a = [act(back(1), 'Run', 30), act(back(2), 'Run', 30)]
    expect(rested(a, [shift(back(2), 'nacht')]).map((x) => x.date)).toEqual([back(2)])
  })
})

describe('Workouts zur Wahl', () => {
  it('gleiche Härte und Dauer, nie kürzer oder länger als geplant', () => {
    for (const sp of ['run', 'ride'] as const) for (const k of ['easy', 'endurance', 'long', 'tempo', 'intervals'] as const) for (const m of [15, 25, 30, 45, 65, 90, 150]) {
      for (const { w } of variants(k, sp, m)) {
        expect(w.blocks.reduce((s, [x]) => s + x, 0), w.title + m).toBe(m)
        expect(w.blocks.every(([x]) => x > 0), w.title + m).toBe(true)
        const top = Math.max(...w.blocks.map(([, z]) => z))
        expect(k === 'intervals' ? top === 5 : k === 'tempo' ? top === 3 : top < 3).toBe(true)
        const txt = w.steps.split(/\n\n/).reduce((s, p) => { const n = +(p.match(/(\d+)x/)?.[1] ?? 1), [a, b = ''] = /\dx/.test(p) ? p.split(/\d+x\n/) : [p]; const sum = (t: string) => [...t.matchAll(/(\d+)m /g)].reduce((q, x) => q + +x[1], 0); return s + sum(a) + n * sum(b) }, 0)
        expect(txt, w.steps).toBe(m)
      }
    }
  })
  it('eine Wahl ändert nur den Ablauf dieses Tages', () => {
    const d = world({}).plan.days.find((x) => x.sport === 'ride' && !x.done)!
    const v = variants(d.kind, d.sport, d.minutes).find((x) => x.w.title !== d.title)!
    const n = world({ edits: [{ day: d.date, a: 'form', at: 1, form: v.id }] }).plan.days.find((x) => x.date === d.date)!
    expect(n).toMatchObject({ title: v.w.title, kind: d.kind, sport: d.sport, minutes: d.minutes, load: d.load, edit: d.edit })
  })
  it('bei Schmerzen keine Kraftübungen vorgeben', () => {
    const s = world({ phase: 'injured' }).plan.days.filter((x) => x.sport === 'strength')
    for (const x of s) expect(x.parts).toHaveLength(1)
  })
})
