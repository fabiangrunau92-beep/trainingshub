import { afterEach, describe, expect, it, vi } from 'vitest'
import { fetchIntervals, type IntervalsData } from './intervals'

afterEach(() => (vi.unstubAllGlobals(), vi.useRealTimers()))
const reply = (body: unknown) => ({ ok: true, status: 200, json: async () => body })

describe('Abruf', () => {
  it('bricht nach 90 s ab, statt endlos zu warten', async () => {
    vi.useFakeTimers()
    vi.stubGlobal('fetch', (_u: string, o: { signal: AbortSignal }) => new Promise((_, no) => o.signal.addEventListener('abort', () => no(new DOMException('x', 'AbortError')))))
    const r = expect(fetchIntervals('k', '0')).rejects.toMatchObject({ code: 'net' })
    await vi.advanceTimersByTimeAsync(90001)
    await r
  })
  it('Abbruch von außen bleibt ein Abbruch', async () => {
    vi.stubGlobal('fetch', (_u: string, o: { signal: AbortSignal }) => new Promise((_, no) => o.signal.addEventListener('abort', () => no(new DOMException('x', 'AbortError')))))
    const c = new AbortController()
    const r = expect(fetchIntervals('k', '0', c.signal)).rejects.toMatchObject({ name: 'AbortError' })
    c.abort()
    await r
  })
  it('leert die Historie nicht bei einer unerwarteten Antwort', async () => {
    vi.stubGlobal('fetch', async () => reply({ error: 'x' }))
    const prev = { wellness: [], activities: [], fetchedAt: 1 } as IntervalsData
    await expect(fetchIntervals('k', '0', undefined, prev)).rejects.toMatchObject({ code: 'http' })
  })
})
