import { Capacitor, CapacitorHttp } from '@capacitor/core'
import { useUpdate, type RemoteBundle } from '../store/updateStore'
import { notesSince, sameVersion, type UpdateCommit } from '../utils/updateNotes'

/** Build-Infos (vite define) */
export const BUILD = __BUILD__
export const CHANNEL = __CHANNEL__

const REPO = 'fabiangrunau92-beep/trainingshub'
const FILES = `https://github.com/${REPO}/releases/download/apk-${CHANNEL}`
const RECHECK = 3 * 3600_000
/** nach einem Fehler nicht bei jeder Rückkehr sofort wieder fragen */
const RETRY = 15 * 60_000

class UpdateError extends Error {}

/** nativ ohne CORS und ohne den GitHub-Zwischenspeicher des WebViews */
async function getJson<T>(url: string): Promise<{ status: number; data: T | null }> {
  const headers = { Accept: 'application/json', 'Cache-Control': 'no-cache' }
  if (Capacitor.isNativePlatform()) {
    const r = await CapacitorHttp.get({ url, headers, responseType: 'json', connectTimeout: 15000, readTimeout: 20000 })
    return { status: r.status, data: r.status === 200 ? ((typeof r.data === 'string' ? JSON.parse(r.data) : r.data) as T) : null }
  }
  const r = await fetch(url, { headers: { Accept: headers.Accept }, cache: 'no-store', signal: AbortSignal.timeout(20000) })
  return { status: r.status, data: r.ok ? ((await r.json()) as T) : null }
}

/** update.json aus dem Release: Version, Prüfsumme und Änderungen in einer Datei (kein Abruflimit) */
async function fromManifest(): Promise<RemoteBundle | null> {
  const { data: m } = await getJson<{ version: string; date: string; checksum: string; size: number; commits: UpdateCommit[] }>(`${FILES}/update.json`)
  if (!m?.version || !m.checksum) return null
  return { version: m.version, url: `${FILES}/web-${m.version}.zip`, checksum: m.checksum, date: m.date, size: m.size, notes: notesSince(m.commits, BUILD) }
}

/** Ersatzweg über die GitHub-API (höchstens 60 Abrufe je Stunde und Internetanschluss), ohne Änderungsliste */
async function fromApi(): Promise<RemoteBundle> {
  const { status, data } = await getJson<{ published_at?: string; assets?: { name: string; browser_download_url: string; digest?: string | null; size?: number }[] }>(
    `https://api.github.com/repos/${REPO}/releases/tags/apk-${CHANNEL}`,
  )
  if (status === 404) throw new UpdateError('Eine neue Version wird gerade bereitgestellt. Versuche es in einer Minute noch einmal.')
  if (status === 403 || status === 429) throw new UpdateError('GitHub nimmt gerade keine weiteren Abfragen an. Versuche es später noch einmal.')
  if (!data) throw new UpdateError(`GitHub antwortet nicht wie erwartet (Fehler ${status}).`)
  const a = data.assets?.find((x) => /^web-[0-9a-f]{7,40}\.zip$/.test(x.name))
  const checksum = a?.digest?.replace(/^sha256:/, '')
  if (!a || !checksum) throw new UpdateError('Eine neue Version wird gerade bereitgestellt. Versuche es in einer Minute noch einmal.')
  return { version: a.name.slice(4, -4), url: a.browser_download_url, checksum, date: data.published_at, size: a.size, notes: null }
}

const reason = (e: unknown) => (e instanceof UpdateError ? e.message : 'Keine Verbindung zum Update-Server. Prüfe dein Internet und versuche es noch einmal.')

let running: Promise<void> | null = null
let nextCheck = 0

async function check(): Promise<void> {
  const { set } = useUpdate.getState()
  set({ status: 'checking', error: '' })
  try {
    const remote = (await fromManifest().catch(() => null)) ?? (await fromApi())
    nextCheck = Date.now() + RECHECK
    set({ remote, status: sameVersion(remote.version, BUILD) ? 'current' : 'available' })
  } catch (e) {
    nextCheck = Date.now() + RETRY
    set({ status: 'error', error: reason(e) })
  }
}

/**
 * Nach einer neuen Version suchen. Von Hand (manual) öffnet sich sofort das Update-Blatt und zeigt jedes Ergebnis;
 * automatisch erscheint es nur, wenn es etwas Neues gibt, das nicht schon auf „Später“ gestellt wurde.
 */
export async function checkForUpdate(manual = false): Promise<void> {
  const s = useUpdate.getState()
  if (manual) s.set({ open: true })
  if (s.status === 'loading' || s.status === 'installing') return
  running ??= check().finally(() => (running = null))
  await running
  const n = useUpdate.getState()
  if (!manual && n.status === 'available' && n.remote?.version !== n.later) n.set({ open: true })
}

/** „Später“: Blatt schließen und beim Start nicht erneut nach dieser Version fragen */
export function postponeUpdate(): void {
  const { set, remote } = useUpdate.getState()
  set({ open: false, later: remote?.version ?? '' })
}

/** Gefundene Version laden und sofort aktivieren (die App startet dabei neu) */
export async function installUpdate(): Promise<void> {
  const { set, remote, status } = useUpdate.getState()
  if (!remote || status === 'loading' || status === 'installing') return
  if (!Capacitor.isNativePlatform()) {
    location.reload()
    return
  }
  set({ status: 'loading', percent: 0, error: '' })
  let off: (() => Promise<void>) | undefined
  try {
    const { CapacitorUpdater } = await import('@capgo/capacitor-updater')
    const progress = await CapacitorUpdater.addListener('updaterEvent', (e) => {
      if (e.type === 'download') set({ percent: Math.round(e.data.percent) })
    })
    off = () => progress.remove()
    // Vorsilbe nötig: Der Updater liest Kürzel wie „0f0b2cb“ als Versionsnummer 0 und lehnt sie als zu alt ab
    const version = `web-${remote.version}`
    const { bundles } = await CapacitorUpdater.list()
    const bundle = bundles.find((b) => b.version === version && (b.status === 'success' || b.status === 'pending')) ?? (await CapacitorUpdater.download({ url: remote.url, version, checksum: remote.checksum }))
    set({ status: 'installing', pending: remote.version })
    await CapacitorUpdater.set({ id: bundle.id })
  } catch (e) {
    const m = e instanceof Error ? e.message : String(e)
    set({ status: 'error', pending: '', error: `Das Update konnte nicht installiert werden. Deine bisherige Version läuft weiter. (${m.slice(0, 120)})` })
  } finally {
    void off?.()
  }
}

/**
 * Beim Start (nur Android-App): laufende Version als ok melden, Ergebnis des letzten Updates anzeigen,
 * dann still nach einer neuen Version suchen; bei Rückkehr in die App höchstens alle 3 Stunden erneut.
 */
export async function initUpdater(notify: (m: string) => void): Promise<void> {
  if (!Capacitor.isNativePlatform()) return
  const { CapacitorUpdater } = await import('@capgo/capacitor-updater')
  await CapacitorUpdater.notifyAppReady()
  const { App } = await import('@capacitor/app')
  await App.addListener('resume', () => {
    if (Date.now() > nextCheck) void checkForUpdate()
  })
  const { pending, set } = useUpdate.getState()
  if (pending) {
    set({ pending: '' })
    if (sameVersion(pending, BUILD)) notify('Update installiert')
    else {
      // neue Version startete nicht, Android-Teil ist zur vorherigen zurückgekehrt
      set({ open: true, status: 'error', later: pending, error: 'Das Update ließ sich nicht starten. Deine bisherige Version läuft weiter.' })
      nextCheck = Date.now() + RECHECK
      return
    }
  }
  void checkForUpdate()
}
