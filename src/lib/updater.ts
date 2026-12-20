import { Capacitor } from '@capacitor/core'

/** Build-Infos (vite define) */
export const BUILD = __BUILD__
export const CHANNEL = __CHANNEL__

const REPO = 'fabiangrunau92-beep/trainingshub'

export interface RemoteBundle {
  version: string
  url: string
  /** SHA-256 (hex) des Zips, Pflicht für den Updater */
  checksum: string
}

/** Neuestes Web-Bundle aus dem Release apk-<Kanal> (Asset web-<sha>.zip) */
export async function latestBundle(): Promise<RemoteBundle | null> {
  const r = await fetch(`https://api.github.com/repos/${REPO}/releases/tags/apk-${CHANNEL}`, { headers: { Accept: 'application/vnd.github+json' } })
  if (!r.ok) return null
  const rel = (await r.json()) as { assets?: { name: string; browser_download_url: string; digest?: string | null }[] }
  const a = rel.assets?.find((x) => /^web-[0-9a-f]{7,40}\.zip$/.test(x.name))
  const checksum = a?.digest?.replace(/^sha256:/, '') ?? ''
  return a && checksum ? { version: a.name.slice(4, -4), url: a.browser_download_url, checksum } : null
}

/**
 * Live-Update ohne Neuinstallation (nur in der Android-App):
 * meldet das laufende Bundle als ok, lädt ein neueres Bundle und aktiviert es.
 * Offline oder bei Fehlern bleibt das eingebaute bzw. zuletzt geladene Bundle aktiv.
 */
export async function initUpdater(notify: (m: string) => void, manual = false): Promise<void> {
  if (!Capacitor.isNativePlatform()) {
    if (manual) notify('Im Browser lädt die Seite immer die neueste Version')
    return
  }
  const { CapacitorUpdater } = await import('@capgo/capacitor-updater')
  await CapacitorUpdater.notifyAppReady()
  try {
    const remote = await latestBundle()
    if (!remote || BUILD.startsWith(remote.version) || remote.version.startsWith(BUILD)) {
      if (manual) notify('App ist aktuell')
      return
    }
    notify('Update wird geladen …')
    const started = Date.now()
    const bundle = await CapacitorUpdater.download({ url: remote.url, version: remote.version, checksum: remote.checksum })
    // direkt nach dem Start sofort umschalten, sonst beim nächsten Öffnen
    if (manual || Date.now() - started < 15000) await CapacitorUpdater.set({ id: bundle.id })
    else {
      await CapacitorUpdater.next({ id: bundle.id })
      notify('Update bereit, wird beim nächsten Öffnen aktiv')
    }
  } catch (e) {
    if (manual) notify(`Update fehlgeschlagen: ${e instanceof Error ? e.message : String(e)}`.slice(0, 140))
  }
}
