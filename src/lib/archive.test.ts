import { beforeEach, describe, expect, it, vi } from 'vitest'
import { needsFetch, streamsOf } from '../api/actArchive'
import { slim, useHealth } from '../store/healthStore'
import { useExtras } from '../store/extrasStore'
import { addDaysIso } from '../utils/biometricsEngine'
import { emptyHours } from '../utils/dayHours'
import { mergeRec, pack, parseDays, unpack, type ActRec, type DayRec } from './archive'
import { changedDays } from './healthArchive'
import { importHistory, nextStep } from '../native/healthHistory'

const day = (n: number) => addDaysIso(new Date().toLocaleDateString('sv'), -n)
const ms = (n: number) => new Date(`${day(n)}T12:00:00`).getTime()
const saved = vi.hoisted(() => new Map<string, unknown>())
const acts = vi.hoisted(() => new Map<string, ActRec>())
const hc = vi.hoisted(() => ({ access: true, fail: 0, reads: [] as [string, string, string][] }))
vi.mock('./archive', async (orig) => {
  const m = (await orig()) as typeof import('./archive')
  return { ...m, getAct: async (id: string) => acts.get(id), putAct: async (r: ActRec) => void acts.set(r.id, { ...acts.get(r.id), ...r }), putDays: async (l: DayRec[]) => l.forEach((r) => saved.set(r.d, m.mergeRec(saved.get(r.d) as DayRec | undefined, r))) }
})
vi.mock('../native/native', async (orig) => ({ ...((await orig()) as object), isNative: () => true }))
vi.mock('@capgo/capacitor-health', () => {
  // Ruhepuls an jedem Mittag seit 100 Tagen, Schlaf jede Nacht seit 70 Tagen
  const all = {
    restingHeartRate: Array.from({ length: 100 }, (_, i) => ({ startDate: new Date(ms(100 - i)).toISOString(), endDate: new Date(ms(100 - i)).toISOString(), value: 50, sourceId: 'z' })),
    sleep: Array.from({ length: 70 }, (_, i) => ({ startDate: new Date(ms(70 - i) - 13 * 3600e3).toISOString(), endDate: new Date(ms(70 - i) - 5 * 3600e3).toISOString(), value: 480, sourceId: 'z' })),
  } as Record<string, { startDate: string; endDate: string; value: number }[]>
  return {
    Health: {
      checkAuthorization: async () => ({ readAuthorized: ['restingHeartRate', 'sleep'], historyAccessAvailable: true, historyAccessAuthorized: hc.access }),
      readSamples: async (o: { dataType: string; startDate: string; endDate: string; limit: number }) => {
        if (o.limit !== 1 && hc.fail-- === 1) throw new Error('Rate limited')
        hc.reads.push([o.dataType, o.startDate, o.endDate])
        const l = (all[o.dataType] ?? []).filter((s) => s.startDate >= o.startDate && s.startDate < o.endDate)
        return { samples: o.limit ? l.slice(0, o.limit) : l }
      },
      queryAggregated: async () => { throw new Error('nicht freigegeben') },
    },
  }
})

describe('dauerhafter Speicher', () => {
  it('fehlende Werte löschen nichts, neue gelten', () => {
    const h = emptyHours(), g = emptyHours()
    h.hr[3] = 50; g.hr[4] = 60
    const r = mergeRec({ d: 'x', daily: { steps: 5, rhr: 50 }, hours: h }, { d: 'x', daily: { steps: 9 }, hours: g })
    expect(r.daily).toEqual({ steps: 9, rhr: 50 })
    expect(r.hours!.hr.slice(3, 5)).toEqual([50, 60])
  })
  it('schreibt nur geänderte Tage', () => {
    const a = { sleeps: [], daily: { a: { steps: 1 }, b: { steps: 2 } }, hours: {} }
    expect(changedDays({ ...a, daily: { ...a.daily, b: { steps: 3 } } }, a)).toEqual([{ d: 'b', daily: { steps: 3 } }])
    expect(changedDays(a)).toHaveLength(2)
  })
  it('packt verlustfrei', async () => {
    const t = JSON.stringify([{ type: 'time', data: [0, 1.25, null] }])
    expect(await unpack(await pack(t))).toEqual(JSON.parse(t))
  })
  it('weist beschädigte Backups ab', () => {
    expect(parseDays('[{"d":"2020-01-01","daily":{"steps":1}}]')).toHaveLength(1)
    for (const x of ['{}', '[{"d":"x"}]', '[{"d":"2020-01-01","hours":{}}]']) expect(() => parseDays(x)).toThrow()
  })
  it('Einheit: einmal laden, nach zwei Wochen noch einmal, dann nie wieder', () => {
    const at = (d: string) => Date.parse(d)
    expect(needsFetch('2026-01-01', undefined, at('2026-01-02'))).toBe(true)
    expect(needsFetch('2026-01-01', at('2026-01-02'), at('2026-01-10'))).toBe(false)
    expect(needsFetch('2026-01-01', at('2026-01-02'), at('2026-01-20'))).toBe(true)
    expect(needsFetch('2026-01-01', at('2026-01-20'), at('2036-01-20'))).toBe(false)
  })
})

describe('ältere Werte aus Health Connect', () => {
  beforeEach(() => {
    vi.stubGlobal('document', { visibilityState: 'visible' })
    saved.clear()
    Object.assign(hc, { access: true, fail: 0, reads: [] })
    useHealth.setState({ enabled: true, hist: null, sleeps: [], daily: {} })
  })
  const now = async () => undefined
  it('holt alles bis zum ersten Wert, ohne Lücke, und danach nicht noch einmal', async () => {
    await importHistory(now)
    expect(useHealth.getState().hist).toMatchObject({ done: true, access: 'ok', error: null })
    for (let n = 29; n <= 100; n++) expect((saved.get(day(n)) as DayRec)?.daily?.rhr, day(n)).toBe(50)
    for (let n = 29; n <= 70; n++) expect((saved.get(day(n)) as DayRec)?.sleep?.min, day(n)).toBe(480)
    expect(Object.keys(useHealth.getState().daily)).toHaveLength(72)
    hc.reads = []
    await importHistory(now)
    expect(hc.reads).toHaveLength(0)
  })
  it('Lesefehler: hält an und macht dort weiter, statt eine Lücke zu lassen', async () => {
    hc.fail = 3
    await importHistory(now)
    expect(useHealth.getState().hist).toMatchObject({ done: false, error: 'Rate limited' })
    await importHistory(now)
    expect(useHealth.getState().hist!.done).toBe(true)
    for (let n = 29; n <= 100; n++) expect((saved.get(day(n)) as DayRec)?.daily?.rhr, day(n)).toBe(50)
  })
  it('ohne Freigabe für ältere Werte gilt nichts als erledigt', async () => {
    hc.access = false
    await importHistory(now)
    expect(useHealth.getState().hist).toMatchObject({ done: false, access: 'denied' })
    expect(hc.reads).toHaveLength(0)
  })
  it('Typen ohne ältere Werte werden nicht mehr abgefragt', () => {
    expect(nextStep('2026-01-01', { sleep: Date.parse('2025-06-01'), weight: Date.parse('2026-02-01') })).toMatchObject({ types: new Set(['sleep']) })
    expect(nextStep('2026-01-01', { weight: Date.parse('2026-02-01') })).toBeNull()
  })
})

it('zehn Jahre bleiben im Arbeitsspeicher, der schnelle Speicher bleibt klein', () => {
  const l = Array.from({ length: 4000 }, (_, i) => day(3999 - i))
  useHealth.setState({ sleeps: [], daily: {} })
  useHealth.getState().setDaily(Object.fromEntries(l.slice(-10).map((d) => [d, { steps: 1 }])), '')
  useHealth.getState().addOld(l.map((d) => ({ d, daily: { steps: 2 }, sleep: { date: d, startMin: 0, endMin: 1, min: 1 } })))
  const s = useHealth.getState()
  expect([s.sleeps.length, Object.keys(s.daily).length, Object.keys(s.daily)[0], s.daily[day(0)].steps]).toEqual([4000, 4000, day(3999), 1])
  const p = slim(s)
  expect(Object.keys(p.daily).length).toBeLessThanOrEqual(1102)
})
it('beendete Phasen bleiben gespeichert', () => {
  useExtras.setState({ phase: { kind: 'injured', since: day(9) }, phases: [] })
  useExtras.getState().setPhase(null)
  expect(useExtras.getState().phases).toEqual([{ kind: 'injured', since: day(9), end: day(0) }])
})

it('gespeicherte Einheit öffnet ohne Netz; ältere ohne neuen Abruf', async () => {
  vi.stubGlobal('localStorage', { getItem: () => null })
  const net = vi.fn(async () => new Response('[{"type":"time","data":[0,1]},{"type":"temp","data":[20,21]}]'))
  vi.stubGlobal('fetch', net)
  for (const d of [day(100), day(3)]) {
    expect((await streamsOf('k', d, d))?.time).toEqual([0, 1])
    await vi.waitFor(() => expect(acts.has(d)).toBe(true))
    expect(await unpack(acts.get(d)!.s!)).toHaveLength(2)
  }
  net.mockClear()
  await streamsOf('k', day(100), day(100))
  expect(net).not.toHaveBeenCalled()
  net.mockRejectedValue(new TypeError('offline'))
  expect((await streamsOf('k', day(3), day(3)))?.time).toEqual([0, 1])
  vi.unstubAllGlobals()
})
