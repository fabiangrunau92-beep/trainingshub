import { expect, it, vi } from 'vitest'

type Call = { notifications: { isExactNotification?: boolean }[] }
type Tap = (e: { actionId: string; notification: { id: number; title: string } }) => Promise<void>
const L = vi.hoisted(() => ({
  createChannel: vi.fn(),
  registerActionTypes: vi.fn(),
  addListener: vi.fn((_: string, _cb: Tap) => {}),
  getPending: vi.fn(async (): Promise<{ notifications: { id: number }[] }> => ({ notifications: [] })),
  cancel: vi.fn(async (_: unknown) => {}),
  removeAllDeliveredNotifications: vi.fn(async () => {}),
  schedule: vi.fn(async (_: Call) => ({})),
}))
vi.mock('@capacitor/local-notifications', () => ({ LocalNotifications: L }))
vi.mock('./native', () => ({ isNative: () => true, route: vi.fn() }))
// Testumgebung ohne Browser: nur das Nötigste vom Dokument
const doc = vi.hoisted(() => {
  const d = { visibilityState: 'visible', back: [] as (() => void)[], addEventListener: (_: string, f: () => void) => void d.back.push(f) }
  vi.stubGlobal('document', d)
  return d
})
import { CH, initNotifications, replaceAll, testNotification } from './notify'

// true oder fehlend → Android-Seite „Wecker und Erinnerungen“ springt auf
it('kein Hinweis verlangt das Wecker-Recht: Plan, Test, „In 15 min erinnern“', async () => {
  await initNotifications()
  await vi.waitFor(() => expect(L.removeAllDeliveredNotifications).toHaveBeenCalledTimes(1))
  await L.addListener.mock.calls[0][1]({ actionId: 'snooze', notification: { id: 100, title: 'x' } })
  await replaceAll([{ id: 100, at: new Date(Date.now() + 36e5), title: 'x', body: 'y', channel: CH.sleep }])
  await testNotification()
  expect(L.schedule).toHaveBeenCalledTimes(3)
  for (const [c] of L.schedule.mock.calls) for (const n of c.notifications) expect(n.isExactNotification).toBe(false)
})

it('Öffnen und Zurückkommen räumt gezeigte Hinweise weg (Zahl am App-Symbol), im Hintergrund bleiben sie', async () => {
  doc.back.forEach((f) => f())
  await vi.waitFor(() => expect(L.removeAllDeliveredNotifications).toHaveBeenCalled())
  L.removeAllDeliveredNotifications.mockClear()
  doc.visibilityState = 'hidden'
  doc.back.forEach((f) => f())
  await new Promise((r) => setTimeout(r, 20))
  expect(L.removeAllDeliveredNotifications).not.toHaveBeenCalled()
  doc.visibilityState = 'visible'
  doc.back.forEach((f) => f())
  await vi.waitFor(() => expect(L.removeAllDeliveredNotifications).toHaveBeenCalledTimes(1))
})

it('Abschalten löscht auch „In 15 min erinnern“, und ein älterer Aufruf plant danach nichts mehr', async () => {
  L.schedule.mockClear()
  const order: string[] = []
  L.getPending.mockImplementation(async () => { order.push('lesen'); await new Promise((r) => setTimeout(r, 5)); return { notifications: [{ id: 200 }, { id: 50200 }, { id: 5 }] } })
  L.schedule.mockImplementation(async () => { order.push('planen'); return {} })
  const bed = { id: 200, at: new Date(Date.now() + 36e5), title: 'x', body: 'y', channel: CH.sleep, action: 'snooze' as const }
  await Promise.all([replaceAll([bed]), replaceAll([])])
  expect(order).toEqual(['lesen', 'planen', 'lesen'])
  expect(L.cancel.mock.calls.map(([c]) => c)).toEqual([{ notifications: [{ id: 200 }] }, { notifications: [{ id: 200 }, { id: 50200 }] }])
})
