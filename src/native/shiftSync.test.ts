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
    useShifts.setState({ shifts: [], at: 0, granted: null, asked: true, hist: false })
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
})
