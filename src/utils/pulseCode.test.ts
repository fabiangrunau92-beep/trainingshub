import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { toWellness } from '../api/intervals'
import { sendPulse } from '../native/pulseShare'
import { useHealth } from '../store/healthStore'
import { useSettings } from '../store/settingsStore'
import { emptyHours } from './dayHours'
import { decodePulse, encodePulse, overlayPulse, pulseToSend } from './pulseCode'
import { localDay } from './shifts'

const day = (o: Record<number, number>) => ({ ...emptyHours(), hr: Array.from({ length: 24 }, (_, h) => o[h] ?? null) })

describe('Puls je Stunde als Text', () => {
  it('hin und zurück gleich, 48 Zeichen', () => {
    const hr = day({ 0: 48, 9: 72, 23: 181 }).hr
    expect(encodePulse(hr)).toHaveLength(48)
    expect(decodePulse(encodePulse(hr))).toEqual(hr)
  })
  it('Unsinn wird verworfen', () => {
    for (const x of [null, 5, '', 'abc', 'zz'.repeat(24), '--'.repeat(24), '00'.repeat(24)]) expect(decodePulse(x)).toBeNull()
  })
  it('nur geänderte Tage mit Puls senden', () => {
    const hours = { '2026-12-01': day({ 8: 60 }), '2026-12-29': day({ 8: 60 }), '2026-12-30': day({ 8: 61 }), '2026-12-31': emptyHours() }
    expect(Object.keys(pulseToSend(hours, { '2026-12-29': encodePulse(day({ 8: 60 }).hr) }, '2026-12-10'))).toEqual(['2026-12-30'])
  })
  it('Puls vom anderen Handy gilt, eigene Schritte und Lücken bleiben', () => {
    const own = { a: { hr: day({ 8: 60, 9: 70 }).hr, steps: Array(24).fill(5) } }
    const r = overlayPulse(own, { a: encodePulse(day({ 9: 80, 10: 90 }).hr), b: encodePulse(day({ 1: 50 }).hr) })
    expect(r.a.hr.slice(8, 11)).toEqual([60, 80, 90])
    expect(r.a.steps[3]).toBe(5)
    expect(r.b.hr[1]).toBe(50)
    expect(overlayPulse(r, { b: encodePulse(day({ 1: 50 }).hr) })).toBe(r)
  })
})

describe('Senden über Intervals', () => {
  const today = localDay(Date.now())
  let items: unknown[]
  let days: Record<string, Record<string, unknown>>
  let calls: string[]
  let keep: boolean
  beforeEach(() => {
    items = []
    days = {}
    calls = []
    keep = true
    useSettings.setState({ apiKey: 'k', athleteId: '0' })
    useHealth.setState({ pulseOut: true, pulseSent: {}, pulseFor: '', pulseAt: 0, pulseError: null, pulseIn: {}, hours: { [today]: day({ 7: 58 }) } })
    vi.stubGlobal('fetch', async (u: string, o: RequestInit) => {
      const m = o.method ?? 'GET'
      calls.push(`${m} ${u.split('/athlete/0/')[1].split('?')[0]}`)
      if (m === 'POST') items.push(JSON.parse(o.body as string))
      if (m === 'PUT' && keep) for (const r of JSON.parse(o.body as string)) days[r.id] = { ...days[r.id], ...r }
      return new Response(JSON.stringify(u.includes('custom-item') ? items : Object.values(days)))
    })
  })
  afterEach(() => vi.unstubAllGlobals())

  it('legt das Feld einmal an, prüft das Ergebnis und sendet nur Neues', async () => {
    await sendPulse()
    expect(calls).toEqual(['GET custom-item', 'POST custom-item', 'PUT wellness-bulk', 'GET wellness'])
    expect(toWellness(days[today])?.pulse).toBe(encodePulse(day({ 7: 58 }).hr))
    await sendPulse()
    expect(calls).toHaveLength(4)
    useHealth.setState({ hours: { [today]: day({ 7: 58, 8: 66 }) } })
    await sendPulse()
    expect(calls.slice(4)).toEqual(['PUT wellness-bulk', 'GET wellness'])
    expect(useHealth.getState().pulseError).toBeNull()
  })
  it('nimmt Intervals den Wert nicht an, gilt er nicht als gesendet', async () => {
    keep = false
    await sendPulse()
    expect(useHealth.getState()).toMatchObject({ pulseSent: {}, pulseAt: 0 })
    expect(useHealth.getState().pulseError).toContain('nicht angenommen')
  })
  it('neues Konto bekommt alle Tage, Abschalten während der Vorbereitung stoppt das Senden', async () => {
    await sendPulse()
    useSettings.setState({ apiKey: 'k2' })
    await sendPulse()
    expect(calls.filter((c) => c.startsWith('PUT'))).toHaveLength(2)
    useSettings.setState({ apiKey: 'k3' })
    const p = sendPulse()
    useHealth.getState().setPulseOut(false)
    await p
    expect(calls.filter((c) => c.startsWith('PUT'))).toHaveLength(2)
  })
  it('ohne Schalter wird nichts gesendet, der Empfänger übernimmt', async () => {
    useHealth.setState({ pulseOut: false })
    await sendPulse()
    expect(calls).toEqual([])
    useHealth.getState().setPulseIn({ [today]: encodePulse(day({ 7: 70, 8: 71 }).hr) })
    expect(useHealth.getState().hours[today].hr.slice(7, 9)).toEqual([70, 71])
  })
})
