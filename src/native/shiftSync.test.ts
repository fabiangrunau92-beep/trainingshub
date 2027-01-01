import { beforeEach, describe, expect, it, vi } from 'vitest'

const cal = vi.fn()
let version = 3
vi.mock('./native', () => ({ FhNative: { calendarEvents: (o: unknown) => cal(o) }, isNative: () => true, nativeVersion: async () => version }))
const { syncShifts } = await import('./shiftSync')
const { useShifts } = await import('../store/shiftStore')

describe('Kalender-Freigabe', () => {
  beforeEach(() => {
    version = 3
    cal.mockReset()
    useShifts.setState({ shifts: [], at: 0, granted: null, asked: true, hist: false, from: null, to: null })
  })
  it('fragt beim Tippen immer, auch wenn schon einmal gefragt wurde', async () => {
    cal.mockResolvedValue({ granted: false, events: [] })
    expect(await syncShifts(true)).toBe('blocked')
    expect(cal.mock.calls[0][0]).toMatchObject({ ask: true })
  })
  it('unterscheidet Ablehnen im Fenster von gesperrter Abfrage', async () => {
    cal.mockImplementation(() => new Promise((r) => setTimeout(() => r({ granted: false, events: [] }), 800)))
    expect(await syncShifts(true)).toBe('denied')
  })
  it('fragt im Hintergrund nicht erneut', async () => {
    cal.mockResolvedValue({ granted: false, events: [] })
    expect(await syncShifts()).toBe('denied')
    expect(cal.mock.calls[0][0]).toMatchObject({ ask: false })
  })
  it('meldet eine zu alte App und Fehler', async () => {
    version = 2
    expect(await syncShifts(true)).toBe('old')
    expect(cal).not.toHaveBeenCalled()
    version = 3
    cal.mockRejectedValue(new Error('x'))
    expect(await syncShifts(true)).toBe('error')
  })
  it('liest nach der Freigabe die Dienste', async () => {
    const b = new Date()
    b.setHours(8, 0, 0, 0)
    cal.mockResolvedValue({ granted: true, events: [{ title: 'Frühdienst', begin: +b, end: +b + 7.5 * 3600000 }] })
    expect(await syncShifts(true)).toBe('ok')
    expect(useShifts.getState().shifts).toHaveLength(1)
  })
  it('volle Antworten werden geteilt, kein Dienst fällt weg', async () => {
    const DAY = 86400000
    const noon = new Date().setHours(12, 0, 0, 0)
    // 30 Termine am Tag: 49 Tage passen nicht in eine Antwort
    const all = Array.from({ length: 50 * 30 }, (_, i) => ({ title: 'Termin', begin: noon + (Math.floor(i / 30) - 21) * DAY + i, end: noon + (Math.floor(i / 30) - 21) * DAY + i + 1 }))
    all.push({ title: 'Frühdienst', begin: noon + 20 * DAY - 4 * 3600000, end: noon + 20 * DAY + 3 * 3600000 })
    all.sort((a, b) => a.begin - b.begin)
    cal.mockImplementation(async ({ back, ahead }: { back: number; ahead: number }) => ({ granted: true, events: all.filter((e) => e.end >= Date.now() - back * DAY && e.begin <= Date.now() + ahead * DAY).slice(0, 800) }))
    expect(await syncShifts(true)).toBe('ok')
    expect(useShifts.getState().shifts).toHaveLength(1)
  })
  it('lange nicht geöffnet: die Lücke wird nachgelesen', async () => {
    useShifts.setState({ hist: true, from: '2020-01-01', to: '2020-02-01' })
    cal.mockResolvedValue({ granted: true, events: [] })
    await syncShifts(true)
    expect(cal.mock.calls.some(([o]) => o.back === 180)).toBe(true)
    expect(useShifts.getState().from! > '2020-02-01').toBe(true)
  })
})
