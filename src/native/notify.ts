/**
 * Lokale Benachrichtigungen: werden bei jedem App-Start für die nächsten 7 Tage neu geplant
 * (persönliche Texte mit Bettzeit, Schuld, Zielen). Der Hintergrund-Läufer ergänzt den Morgen-Hinweis,
 * wenn die App länger nicht geöffnet wurde.
 */
import { isNative, route } from './native'

export const CH = { morning: 'fh-morning', sleep: 'fh-sleep', train: 'fh-train', info: 'fh-info' } as const

/**
 * Die App stellt keine Wecker (Fabian 26.12.). MUSS in jedem schedule() stehen: ohne die Angabe gilt true,
 * und dann öffnet das Plugin von selbst die Android-Seite „Wecker und Erinnerungen“.
 */
const INEXACT = { isExactNotification: false } as const

export interface Planned {
  id: number
  at: Date
  title: string
  body: string
  channel: (typeof CH)[keyof typeof CH]
  url?: string
  action?: 'snooze'
}

/**
 * Gezeigte Hinweise wegräumen, sobald die App offen ist. Android zählt am App-Symbol, was noch in der Leiste liegt:
 * Wer die App über das Symbol öffnet statt über den Hinweis, behielt sonst eine „1“. Geplante Hinweise bleiben bestehen.
 */
export async function clearShown() {
  if (!isNative() || document.visibilityState !== 'visible') return
  try {
    const { LocalNotifications } = await import('@capacitor/local-notifications')
    await LocalNotifications.removeAllDeliveredNotifications()
  } catch {
    /* alte APK */
  }
}

let ready = false
export async function initNotifications() {
  if (!isNative() || ready) return
  ready = true
  const { LocalNotifications } = await import('@capacitor/local-notifications')
  try {
    await LocalNotifications.createChannel({ id: CH.morning, name: 'Morgen-Check', importance: 3, description: 'Bereitschaft und Vorschlag am Morgen' })
    await LocalNotifications.createChannel({ id: CH.sleep, name: 'Schlaf', importance: 4, description: 'Erinnerung an die Bettzeit' })
    await LocalNotifications.createChannel({ id: CH.train, name: 'Training & Ziele', importance: 3 })
    await LocalNotifications.createChannel({ id: CH.info, name: 'Rückblicke & Hinweise', importance: 2 })
    await LocalNotifications.registerActionTypes({
      types: [{ id: 'snooze', actions: [{ id: 'snooze', title: 'In 15 min erinnern' }, { id: 'open', title: 'Öffnen' }] }],
    })
    LocalNotifications.addListener('localNotificationActionPerformed', async (e) => {
      const n = e.notification
      if (e.actionId === 'snooze') {
        await LocalNotifications.schedule({ notifications: [{ id: n.id + SNOOZE, title: n.title, body: n.body ?? '', channelId: CH.sleep, schedule: { at: new Date(Date.now() + 15 * 60000), allowWhileIdle: true }, ...INEXACT, smallIcon: 'ic_stat_fh', extra: n.extra }] })
        return
      }
      const url = (n.extra as { url?: string } | undefined)?.url
      if (url) route(url)
    })
    // erst nach dem Zuhörer: ein angetippter Hinweis soll noch zu seiner Seite führen
    document.addEventListener('visibilitychange', () => void clearShown())
    void clearShown()
  } catch {
    /* Web oder alte APK */
  }
}

export async function permission(ask: boolean): Promise<boolean> {
  if (!isNative()) {
    if (!('Notification' in window)) return false
    if (Notification.permission === 'granted') return true
    return ask ? (await Notification.requestPermission()) === 'granted' : false
  }
  const { LocalNotifications } = await import('@capacitor/local-notifications')
  const p = await LocalNotifications.checkPermissions()
  if (p.display === 'granted') return true
  if (!ask) return false
  return (await LocalNotifications.requestPermissions()).display === 'granted'
}

/** „In 15 min erinnern“ bekommt eine eigene Kennung */
const SNOOZE = 50000
let queue: Promise<void> = Promise.resolve()
/** Alle geplanten Hinweise ersetzen (IDs 100–999 gehören der App), nacheinander: sonst plant ein älterer Aufruf nach dem Abschalten noch einmal */
export function replaceAll(list: Planned[]): Promise<void> {
  const run = queue.then(() => replaceNow(list))
  queue = run.catch(() => {})
  return run
}
async function replaceNow(list: Planned[]) {
  if (!isNative()) return
  const { LocalNotifications } = await import('@capacitor/local-notifications')
  const pend = await LocalNotifications.getPending()
  // die verschobene Erinnerung bleibt, solange es Bettzeit-Hinweise gibt
  const keep = list.some((n) => n.action === 'snooze')
  const mine = (id: number) => id >= 100 && id < 1000
  const ours = pend.notifications.filter((n) => mine(n.id) || (!keep && mine(n.id - SNOOZE)))
  if (ours.length) await LocalNotifications.cancel({ notifications: ours.map((n) => ({ id: n.id })) })
  const now = Date.now()
  const future = list.filter((n) => n.at.getTime() > now + 60000)
  if (!future.length) return
  await LocalNotifications.schedule({
    notifications: future.map((n) => ({
      id: n.id,
      title: n.title,
      body: n.body,
      largeBody: n.body,
      channelId: n.channel,
      smallIcon: 'ic_stat_fh',
      iconColor: '#4CC38A',
      schedule: { at: n.at, allowWhileIdle: true },
      ...INEXACT,
      actionTypeId: n.action,
      autoCancel: true,
      extra: { url: n.url },
    })),
  })
}

export async function testNotification() {
  if (!isNative()) {
    if (await permission(true)) new Notification('Fitness Hub', { body: 'So sehen Hinweise aus.' })
    return
  }
  const { LocalNotifications } = await import('@capacitor/local-notifications')
  await LocalNotifications.schedule({ notifications: [{ id: 999, title: 'Fitness Hub', body: 'So sehen deine Hinweise aus.', channelId: CH.info, smallIcon: 'ic_stat_fh', schedule: { at: new Date(Date.now() + 2000) }, ...INEXACT }] })
}

/** Hintergrund-Abruf (nativer WorkManager) mit Regeln versorgen – Regeln sind live änderbar */
/** `days` = Minute je Datum nach Dienstplan, sonst morningMin; ältere App-Dateien kennen nur morningMin */
/** einmal am Tag morgens (Minute des Tages), Fabian 23.12.: kein Abruf rund um die Uhr */
export async function configureBackground(on: boolean, key: string, athlete: string, rules: object[], morningMin = 7 * 60, days: Record<string, number> = {}) {
  if (!isNative()) return
  const { FhNative } = await import('./native')
  try {
    await FhNative.setBackground({ on, cfg: on ? JSON.stringify({ auth: btoa('API_KEY:' + key), athlete: athlete || '0', snap: true, morningMin, days, rules }) : undefined })
  } catch {
    /* alte APK */
  }
}
