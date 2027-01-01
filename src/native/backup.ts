/**
 * Automatisches, verschlüsseltes Backup aller lokalen Daten (ohne Intervals-Cache).
 * AES-GCM, Schlüssel per PBKDF2 aus deinem Intervals-API-Key → nur du kannst es öffnen.
 * Ablage: Dokumente/FitnessHub (bleibt bei Neuinstallation erhalten), die letzten 7 Tage.
 */
import { isoDay } from '../api/intervals'
import { DEFAULT_PREFS, isWidget, type HomePrefs, type WidgetItem } from '../store/homeStore'
import type { JournalEntry } from '../store/journalStore'
import { ARCHIVE_KEY, exportDays, parseDays, putDays } from '../lib/archive'
import { isNative } from './native'

const SKIP = new Set(['fh-query-cache'])
/** Speicher im Format { state, version }; die übrigen fh-Einträge sind kurze Merker */
const STORES = new Set(['backup', 'calib', 'coach', 'extras', 'facts', 'faith', 'feel', 'gear', 'health', 'home', 'journal', 'look', 'lumo-body', 'notify', 'pages', 'security', 'settings', 'shifts', 'smart', 'stabi', 'update', 'vo2'].map((x) => `fh-${x}`))
const isObj = (x: unknown): x is Record<string, unknown> => !!x && typeof x === 'object' && !Array.isArray(x)
const enc = new TextEncoder()

async function key(secret: string, salt: Uint8Array) {
  const base = await crypto.subtle.importKey('raw', enc.encode(secret), 'PBKDF2', false, ['deriveKey'])
  return crypto.subtle.deriveKey({ name: 'PBKDF2', salt: salt as BufferSource, iterations: 150000, hash: 'SHA-256' }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt'])
}
/** in Stücken: ab etwa 125.000 Zeichen bricht fromCharCode(...alles) ab, und das Backup fiele stillschweigend aus */
const b64 = (u: Uint8Array) => {
  let s = ''
  for (let i = 0; i < u.length; i += 8192) s += String.fromCharCode(...u.subarray(i, i + 8192))
  return btoa(s)
}
const unb64 = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0))

export function snapshot(): Record<string, string> {
  const out: Record<string, string> = {}
  for (let i = 0; i < localStorage.length; i++) {
    const k = localStorage.key(i)!
    if (k.startsWith('fh-') && !SKIP.has(k)) out[k] = localStorage.getItem(k) ?? ''
  }
  return out
}

export async function encrypt(data: object, secret: string): Promise<string> {
  const salt = crypto.getRandomValues(new Uint8Array(16))
  const iv = crypto.getRandomValues(new Uint8Array(12))
  const k = await key(secret, salt)
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, k, enc.encode(JSON.stringify(data))))
  return JSON.stringify({ v: 1, app: 'fitness-hub', at: new Date().toISOString(), salt: b64(salt), iv: b64(iv), ct: b64(ct) })
}

export async function decrypt(file: string, secret: string): Promise<Record<string, string>> {
  const j = JSON.parse(file) as { salt: string; iv: string; ct: string }
  const k = await key(secret, unb64(j.salt))
  const pt = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64(j.iv) }, k, unb64(j.ct))
  return JSON.parse(new TextDecoder().decode(pt))
}

/** einmal am Tag beim Start */
export async function autoBackup(secret: string, last: number, done: (t: number) => void, fail: (t: number) => void = () => {}) {
  if (!isNative() || !secret || Date.now() - last < 20 * 3600000) return
  let ok = false
  try {
    const { Filesystem, Directory, Encoding } = await import('@capacitor/filesystem')
    const day = isoDay(new Date())
    const data = await encrypt({ ...snapshot(), ...(await exportDays()) }, secret)
    await Filesystem.writeFile({ path: `FitnessHub/backup-${day}.fhb`, data, directory: Directory.Documents, encoding: Encoding.UTF8, recursive: true })
    ok = true
    done(Date.now())
    const list = await Filesystem.readdir({ path: 'FitnessHub', directory: Directory.Documents })
    const old = list.files.map((f) => f.name).filter((n) => n.startsWith('backup-')).sort().slice(0, -7)
    // Dateien einer früheren Installation darf die App nicht immer löschen; das Backup selbst ist dann trotzdem fertig
    for (const n of old) await Filesystem.deleteFile({ path: `FitnessHub/${n}`, directory: Directory.Documents }).catch(() => {})
  } catch {
    // nächster Start versucht es erneut; gelingt es tagelang nicht, sagt die App es (backupStale)
    if (!ok) fail(Date.now())
  }
}

/* ---------- Export zum Mitnehmen (unabhängig vom API-Key, ohne ihn) ---------- */

export interface ExportFile {
  app: 'fitness-hub'
  version: 3
  exportedAt: string
  stores: Record<string, string>
}

/** API-Key aus den gespeicherten Einstellungen nehmen bzw. einsetzen */
function withKey(settings: string, apiKey: string): string {
  const j = JSON.parse(settings) as { state?: Record<string, unknown> }
  return JSON.stringify({ ...j, state: { ...j.state, apiKey } })
}

export function buildExport(stores: Record<string, string>, at = new Date()): ExportFile {
  const out = { ...stores }
  if (out['fh-settings']) out['fh-settings'] = withKey(out['fh-settings'], '')
  return { app: 'fitness-hub', version: 3, exportedAt: at.toISOString(), stores: out }
}

/** Verschlüsseltes Backup einspielen: Der aktuelle API-Key bleibt, im Backup fehlt er, sobald er im Gerät verschlüsselt liegt */
export function readBackup(stores: Record<string, string>, apiKey: string): Record<string, string> {
  return stores['fh-settings'] ? { ...stores, 'fh-settings': withKey(stores['fh-settings'], apiKey) } : stores
}

/** Prüft die ganze Datei, bevor etwas geschrieben wird; der aktuelle API-Key bleibt erhalten */
export function readExport(d: { stores?: unknown }, apiKey: string): Record<string, string> {
  if (!d.stores || typeof d.stores !== 'object') throw new Error('kein Export')
  const out: Record<string, string> = {}
  for (const [k, v] of Object.entries(d.stores)) {
    if (!k.startsWith('fh-') || SKIP.has(k) || typeof v !== 'string') continue
    // ein beschädigter Speicher würde die vorhandenen Eingaben ersetzen: dann lieber gar nichts übernehmen
    if (STORES.has(k)) {
      const j: unknown = JSON.parse(v)
      if (!isObj(j) || !isObj(j.state)) throw new Error(`${k} beschädigt`)
    }
    if (k === ARCHIVE_KEY) parseDays(v)
    out[k] = v
  }
  if (!Object.keys(out).length) throw new Error('leerer Export')
  if (out['fh-settings']) out['fh-settings'] = withKey(out['fh-settings'], apiKey)
  return out
}

/** Angaben im Profil, die Text sind; alle anderen sind Zahlen */
const TEXTS = ['name', 'thresholdPace', 'caffeineCut', 'injuries']

/** Altes Export-Format (Journal, Profil, Startseite einzeln): prüft und säubert alles, bevor etwas übernommen wird */
export function readLegacy(d: unknown) {
  if (!isObj(d) || d.app !== 'fitness-hub' || !isObj(d.journal)) throw new Error('kein Export')
  const journal: Record<string, JournalEntry> = {}
  for (const [day, e] of Object.entries(d.journal)) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(day) || !isObj(e)) throw new Error('Journal beschädigt')
    const scale = (v: unknown) => (typeof v === 'number' && v >= 1 && v <= 5 ? v : null)
    journal[day] = {
      feeling: scale(e.feeling),
      stress: scale(e.stress),
      alcohol: e.alcohol === true,
      lateCaffeine: e.lateCaffeine === true,
      lateMeal: e.lateMeal === true,
      screenLate: e.screenLate === true,
      note: typeof e.note === 'string' ? e.note : '',
    }
  }
  const pick = (x: unknown, ok: (k: string, v: unknown) => boolean) => (isObj(x) ? Object.fromEntries(Object.entries(x).filter(([k, v]) => ok(k, v))) : {})
  const home = isObj(d.home) ? d.home : {}
  const ids = new Set<string>()
  const widgets = (Array.isArray(home.widgets) ? home.widgets : []).flatMap((w: unknown): WidgetItem[] => {
    if (!isObj(w) || typeof w.id !== 'string' || !isWidget(w.id) || ids.has(w.id)) return []
    ids.add(w.id)
    return [{ id: w.id, size: w.size === 'half' ? 'half' : 'full' }]
  })
  return {
    journal,
    profile: pick(d.profile, (k, v) => (k === 'sex' ? v === 'M' || v === 'F' : TEXTS.includes(k) ? typeof v === 'string' : typeof v === 'number' && Number.isFinite(v))),
    widgets: widgets.length ? widgets : null,
    prefs: pick(home.prefs, (k, v) => k in DEFAULT_PREFS && typeof v === typeof DEFAULT_PREFS[k as keyof HomePrefs]) as Partial<HomePrefs>,
  }
}

/** Tageswerte aus dem Backup in den dauerhaften Speicher legen; gibt die übrigen Speicher zurück */
export async function restoreDays({ [ARCHIVE_KEY]: days, ...rest }: Record<string, string>): Promise<Record<string, string>> {
  if (days) await putDays(parseDays(days))
  return rest
}

/** Schreibt alle Speicher oder keinen: Reicht der Platz nicht, steht danach wieder der alte Stand da */
export function writeStores(stores: Record<string, string>, to: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'> = localStorage) {
  const list = Object.entries(stores).filter(([k, v]) => k.startsWith('fh-') && typeof v === 'string')
  const before = list.map(([k]) => [k, to.getItem(k)] as const)
  try {
    for (const [k, v] of list) to.setItem(k, v)
  } catch (e) {
    for (const [k] of before) to.removeItem(k)
    for (const [k, v] of before) if (v != null) to.setItem(k, v)
    throw e
  }
}

/** Android: Teilen-Menü (z. B. Google Drive); Browser: Download */
export async function saveExport(): Promise<void> {
  const text = JSON.stringify(buildExport({ ...snapshot(), ...(await exportDays()) }), null, 2)
  const name = `fitness-hub-backup-${new Date().toLocaleDateString('sv')}.json`
  if (isNative()) {
    const [{ Filesystem, Directory, Encoding }, { Share }] = await Promise.all([import('@capacitor/filesystem'), import('@capacitor/share')])
    const { uri } = await Filesystem.writeFile({ path: name, data: text, directory: Directory.Cache, encoding: Encoding.UTF8 })
    await Share.share({ files: [uri], title: 'Fitness Hub Backup' })
    return
  }
  const a = document.createElement('a')
  a.href = URL.createObjectURL(new Blob([text], { type: 'application/json' }))
  a.download = name
  a.click()
  URL.revokeObjectURL(a.href)
}
