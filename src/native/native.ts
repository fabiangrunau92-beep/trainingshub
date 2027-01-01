/**
 * Native Anbindung (nur in der Android-App aktiv). Alle Entscheidungen, was bei einem
 * Deep Link, Widget-Tipp, Kachel oder geteiltem Inhalt passiert, fallen hier – per Live-Update änderbar.
 */
import { Capacitor, registerPlugin, type PluginListenerHandle } from '@capacitor/core'
import { useSettings } from '../store/settingsStore'
import { useUi, type TabId } from '../store/uiStore'
import { DEFAULT_KINDS, kindById } from '../widgets/catalog'
import { goBack } from '../lib/back'
import { openUi, type OpenTarget } from './bus'

export const isNative = () => Capacitor.isNativePlatform()

export interface SharePayload {
  type?: string
  text?: string | null
  subject?: string | null
  uris?: string[]
}
interface FhNativePlugin {
  getShared(): Promise<{ share: SharePayload | null }>
  readUri(o: { uri: string }): Promise<{ data: string; mime?: string }>
  setTile(o: { label: string; subtitle?: string }): Promise<void>
  batteryStatus(): Promise<{ ignoring: boolean }>
  openSettings(o: { what: 'battery' | 'notifications' | 'app' }): Promise<void>
  setBackground(o: { on: boolean; cfg?: string }): Promise<void>
  /** Puls je Stunde auch bei geschlossener App senden (ab nativeVersion 4) */
  pulseWorker(o: { on: boolean; ask?: boolean; cfg?: string }): Promise<{ granted: boolean }>
  /** API-Key im Android Keystore verschlüsselt (ab nativeVersion 5) */
  secretSet(o: { value: string }): Promise<void>
  secretGet(): Promise<{ value: string }>
  bgSnap(): Promise<{ snap: string | null }>
  calendarEvents(o: { back?: number; ahead?: number; ask?: boolean }): Promise<{ granted: boolean; events: { title: string; begin: number; end: number; allDay?: boolean; cal?: string }[] }>
  notifyNow(o: { id?: number; channel?: string; title: string; body: string; url?: string }): Promise<void>
  info(): Promise<{ sdk: number; model: string; maker: string; nativeVersion: number }>
  addListener(e: 'shareReceived', fn: (s: SharePayload) => void): Promise<PluginListenerHandle>
}
export const FhNative = registerPlugin<FhNativePlugin>('FhNative')

/** Ist das native Gerüst (APK ab Runde 8) vorhanden? */
export async function nativeVersion(): Promise<number> {
  if (!isNative()) return 0
  try {
    return (await FhNative.info()).nativeVersion
  } catch {
    return 1
  }
}

const TAB: Record<string, TabId> = { home: 'overview', overview: 'overview', sleep: 'sleep', recovery: 'recovery', training: 'strain', strain: 'strain', fitness: 'age', age: 'age', report: 'report', year: 'report', plan: 'coach' }
const OPEN: Record<string, OpenTarget> = { morning: 'morning', add: 'add', journal: 'journal', goals: 'goals', review: 'review', settings: 'settings', coach: 'coach' }

/** Widget-Platz → Ziel: aus dem gewählten Inhalt ableiten */
function widgetTarget(slot: string): string {
  const kind = kindById(useSettings.getState().widgetKinds[slot] ?? DEFAULT_KINDS[slot]).id
  if (kind === 'feel') return 'feel'
  if (/sleep|bed|bank/i.test(kind)) return 'sleep'
  if (/recovery|hrv|rhr|energy/i.test(kind)) return 'recovery'
  if (/strain|readiness|suggest|gear|run|ride|training/i.test(kind)) return 'training'
  if (/league|rank|points|fitAge|peak|goal|challenge/i.test(kind)) return 'fitness'
  return 'home'
}

/** fitnesshub://open/<ziel> · fitnesshub://tab/<reiter> · fitnesshub://widget/<slot> · fitnesshub://tile */
export function route(url: string) {
  const m = url.match(/^fitnesshub:\/\/([^/?#]+)\/?([^/?#]*)/)
  if (!m) return
  const [, host, arg] = m
  const ui = useUi.getState()
  const go = (t: string) => {
    if (t === 'feel') ui.openFeel()
    else if (TAB[t]) ui.setTab(TAB[t])
    else if (OPEN[t]) setTimeout(() => openUi(OPEN[t]), 300)
  }
  if (host === 'widget') go(widgetTarget(arg))
  else if (host === 'tile') go(new Date().getHours() < 14 ? 'morning' : 'sleep')
  else if (host === 'tab' || host === 'open') go(arg)
  // nur für den automatischen Starttest: Schlüssel setzen, solange noch keiner hinterlegt ist
  // (nur dieser eine, sonst könnte ein fremder Link ein fremdes Konto einrichten)
  else if (host === 'setup' && arg === 'smoketest-key' && !useSettings.getState().apiKey) useSettings.getState().setApiKey(arg)
}

/** Geteilter Inhalt: Text → Journal-Notiz vorschlagen; Dateien → Hinweis, wo ein Backup eingelesen wird */
function onShare(s: SharePayload | null) {
  if (!s) return
  const ui = useUi.getState()
  if (s.text) {
    try {
      sessionStorage.setItem('fh-shared-text', s.text.slice(0, 2000))
    } catch {
      /* ignorieren */
    }
    // ist das Journal schon offen, hängt es den Text an, ohne Getipptes zu verlieren
    window.dispatchEvent(new Event('fh-shared'))
    ui.setJournalOpen(true)
    ui.notify('Geteilten Text übernommen')
  } else if (s.uris?.length) {
    ui.notify('Dateien lassen sich so nicht übernehmen. Ein Backup öffnest du in den Einstellungen unter Daten.')
  }
}

let started = false
export async function initNative() {
  if (started || !isNative()) return
  started = true
  try {
    const { App } = await import('@capacitor/app')
    App.addListener('appUrlOpen', (e) => route(e.url))
    App.addListener('backButton', () => void (goBack() || App.minimizeApp()))
    const launch = await App.getLaunchUrl()
    if (launch?.url) route(launch.url)
  } catch {
    /* ältere APK */
  }
  try {
    FhNative.addListener('shareReceived', onShare)
    onShare((await FhNative.getShared()).share)
  } catch {
    /* ältere APK ohne FhNative */
  }
  try {
    const { SplashScreen } = await import('@capacitor/splash-screen')
    await SplashScreen.hide()
  } catch {
    /* egal */
  }
  try {
    const { AppShortcuts } = await import('@capawesome/capacitor-app-shortcuts')
    // feste Shortcuts kommen aus der APK (shortcuts.xml); dynamische lassen sich später per Update setzen
    AppShortcuts.addListener('click', (e) => route(`fitnesshub://open/${e.shortcutId}`))
  } catch {
    /* ältere APK */
  }
  const { initNotifications } = await import('./notify')
  void initNotifications()
}
