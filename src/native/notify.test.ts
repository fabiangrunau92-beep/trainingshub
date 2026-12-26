import { expect, it, vi } from 'vitest'

type Call = { notifications: { isExactNotification?: boolean }[] }
type Tap = (e: { actionId: string; notification: { id: number; title: string } }) => Promise<void>
const L = vi.hoisted(() => ({
  createChannel: vi.fn(),
  registerActionTypes: vi.fn(),
  addListener: vi.fn((_: string, _cb: Tap) => {}),
  getPending: vi.fn(async () => ({ notifications: [] })),
  schedule: vi.fn(async (_: Call) => ({})),
}))
vi.mock('@capacitor/local-notifications', () => ({ LocalNotifications: L }))
vi.mock('./native', () => ({ isNative: () => true, route: vi.fn() }))
import { CH, initNotifications, replaceAll, testNotification } from './notify'

// true oder fehlend → Android-Seite „Wecker und Erinnerungen“ springt auf
it('kein Hinweis verlangt das Wecker-Recht: Plan, Test, „In 15 min erinnern“', async () => {
  await initNotifications()
  await L.addListener.mock.calls[0][1]({ actionId: 'snooze', notification: { id: 100, title: 'x' } })
  await replaceAll([{ id: 100, at: new Date(Date.now() + 36e5), title: 'x', body: 'y', channel: CH.sleep }])
  await testNotification()
  expect(L.schedule).toHaveBeenCalledTimes(3)
  for (const [c] of L.schedule.mock.calls) for (const n of c.notifications) expect(n.isExactNotification).toBe(false)
})
