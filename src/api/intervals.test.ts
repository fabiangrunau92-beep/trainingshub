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
