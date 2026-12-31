/**
 * Automatisches, verschlüsseltes Backup aller lokalen Daten (ohne Intervals-Cache).
 * AES-GCM, Schlüssel per PBKDF2 aus deinem Intervals-API-Key → nur du kannst es öffnen.
 * Ablage: Dokumente/FitnessHub (bleibt bei Neuinstallation erhalten), die letzten 7 Tage.
 */
import { isoDay } from '../api/intervals'
import { isNative } from './native'

const SKIP = new Set(['fh-query-cache'])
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
export async function autoBackup(secret: string, last: number, done: (t: number) => void) {
  if (!isNative() || !secret || Date.now() - last < 20 * 3600000) return
  try {
    const { Filesystem, Directory, Encoding } = await import('@capacitor/filesystem')
    const day = isoDay(new Date())
    const data = await encrypt(snapshot(), secret)
    await Filesystem.writeFile({ path: `FitnessHub/backup-${day}.fhb`, data, directory: Directory.Documents, encoding: Encoding.UTF8, recursive: true })
    const list = await Filesystem.readdir({ path: 'FitnessHub', directory: Directory.Documents })
    const old = list.files.map((f) => f.name).filter((n) => n.startsWith('backup-')).sort().slice(0, -7)
    done(Date.now())
    // Dateien einer früheren Installation darf die App nicht immer löschen; das Backup selbst ist dann trotzdem fertig
    for (const n of old) await Filesystem.deleteFile({ path: `FitnessHub/${n}`, directory: Directory.Documents }).catch(() => {})
  } catch {
    /* nächster Start versucht es erneut */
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
  for (const [k, v] of Object.entries(d.stores)) if (k.startsWith('fh-') && !SKIP.has(k) && typeof v === 'string') out[k] = v
  if (!Object.keys(out).length) throw new Error('leerer Export')
  if (out['fh-settings']) out['fh-settings'] = withKey(out['fh-settings'], apiKey)
  return out
}

/** Android: Teilen-Menü (z. B. Google Drive); Browser: Download */
export async function saveExport(): Promise<void> {
  const text = JSON.stringify(buildExport(snapshot()), null, 2)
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
