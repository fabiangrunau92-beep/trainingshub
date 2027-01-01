import { describe, expect, it, vi } from 'vitest'
import { fetchIntervals, IntervalsError, toActivity, toWellness } from './intervals'

describe('Mapping null-tolerant', () => {
  it('Wellness mit fehlenden Feldern', () => {
    expect(toWellness({ id: '2026-12-18', hrv: 61, restingHR: null, sleepSecs: 'x' })).toMatchObject({ date: '2026-12-18', hrv: 61, restingHR: null, sleepSecs: null })
    expect(toWellness({})).toBeNull()
  })
  it('Aktivität ohne Load/Zonen (z. B. Strava-gesperrt)', () => {
    const a = toActivity({ id: 7, start_date_local: '2026-12-18T07:30:00', icu_hr_zone_times: [60, null] })!
    expect(a).toMatchObject({ id: '7', date: '2026-12-18', load: null, durationSec: null, hrZoneSecs: [60, 0] })
  })
})

describe('fetchIntervals', () => {
  it('ohne Key → nokey', async () => {
    await expect(fetchIntervals('', '0')).rejects.toMatchObject({ code: 'nokey' })
  })
  it('401 → badkey, Daten sortiert', async () => {
    const f = vi.fn(async (url: string) =>
      url.includes('wellness')
        ? new Response(JSON.stringify([{ id: '2026-12-18' }, { id: '2026-12-17' }]))
        : new Response(JSON.stringify([{ id: 1, start_date_local: '2026-12-18T08:00:00', icu_training_load: 40, type: 'Ride', moving_time: 3600 }])),
    )
    vi.stubGlobal('fetch', f)
    const d = await fetchIntervals('k', '0')
    expect(d.wellness.map((w) => w.date)).toEqual(['2026-12-17', '2026-12-18'])
    expect(d.activities[0].load).toBe(40)
    expect(String(f.mock.calls[0][0])).toMatch(/athlete\/0\/wellness\?oldest=\d{4}-\d{2}-\d{2}&newest=/)
    vi.stubGlobal('fetch', vi.fn(async () => new Response('', { status: 401 })))
    await expect(fetchIntervals('k', '0')).rejects.toBeInstanceOf(IntervalsError)
    vi.unstubAllGlobals()
  })
})

describe('Historie inkrementell', () => {
  it('erst komplett ab HISTORY_START, dann nur letzte Tage + Cache behalten', async () => {
    const f = vi.fn(async (url: string) =>
      url.includes('wellness')
        ? new Response(JSON.stringify([{ id: '2026-12-18', ctl: 40 }]))
        : new Response(JSON.stringify([{ id: 2, start_date_local: '2026-12-18T08:00:00', type: 'Ride', moving_time: 3600, icu_training_load: 30 }])),
    )
    vi.stubGlobal('fetch', f)
    const prev = {
      wellness: [{ date: '2024-03-01', hrv: 50 } as never, { date: '2026-12-18', ctl: 1 } as never],
      activities: [{ id: '1', date: '2024-03-01', start: '2024-03-01T08:00:00', type: 'Run', durationSec: 1800, load: 20 } as never],
      removed: [],
      fetchedAt: 0,
      fullAt: Date.now(),
    }
    const d = await fetchIntervals('k', '0', undefined, prev)
    expect(String(f.mock.calls[0][0])).not.toMatch(/oldest=2010/)
    expect(d.wellness.map((w) => w.date)).toEqual(['2024-03-01', '2026-12-18'])
    expect(d.wellness[1].ctl).toBe(40)
    expect(d.activities.map((a) => a.id)).toEqual(['1', '2'])
    f.mockClear()
    await fetchIntervals('k', '0', undefined, { ...prev, fullAt: undefined })
    expect(String(f.mock.calls[0][0])).toMatch(/oldest=2010-01-01/)
    // Stand aus der Zeit vor der Doppel-Sperre: einmal alles neu holen
    f.mockClear()
    await fetchIntervals('k', '0', undefined, { ...prev, removed: undefined } as never)
    expect(String(f.mock.calls[0][0])).toMatch(/oldest=2010-01-01/)
  })
})

describe('gespeicherte Historie', () => {
  const prev = { wellness: [{ date: '2016-05-01', hrv: 44 }], activities: Array.from({ length: 30 }, (_, i) => ({ id: `${i}`, date: '2016-05-01', start: `2016-05-01T08:00:${10 + i}`, type: 'Run' })), fetchedAt: 1 } as never
  const answer = (a: unknown[]) => vi.stubGlobal('fetch', async (u: string) => new Response(JSON.stringify(u.includes('wellness') ? [{ id: '2026-05-01', hrv: 50 }] : a)))
  it('fehlende Tage bleiben, eine leere Antwort löscht keine Einheiten', async () => {
    answer([{ id: 'n', start_date_local: '2026-05-01T08:00:00', type: 'Run' }])
    expect((await fetchIntervals('k', '0', undefined, prev)).wellness.map((w) => w.date)).toEqual(['2016-05-01', '2026-05-01'])
    answer([])
    await expect(fetchIntervals('k', '0', undefined, prev)).rejects.toThrow('Historie fehlt')
    vi.unstubAllGlobals()
  })
})
