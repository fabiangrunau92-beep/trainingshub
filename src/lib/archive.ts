/**
 * Dauerhafter Speicher auf dem Gerät (IndexedDB), nichts davon läuft ab oder wird ausgedünnt:
 *  - days: je Tag Schlaf, Tageswerte und Stundenwerte aus Health Connect (im Arbeitsspeicher liegen Stunden nur 60 Tage)
 *  - acts: je Einheit Sekundenwerte und Einzelheiten, so wie Intervals sie liefert, gepackt (gzip)
 */
import type { HcDay } from '../native/health'
import type { SleepSession } from '../store/healthStore'
import { mergeHours, type DayHours } from '../utils/dayHours'

export interface DayRec {
  d: string
  sleep?: SleepSession
  daily?: HcDay
  hours?: DayHours
}
export interface ActRec {
  id: string
  /** Tag der Einheit und Zeitpunkt des Abrufs */
  date: string
  at: number
  /** Sekundenwerte; null = es gibt keine Aufzeichnung */
  s?: ArrayBuffer | null
  /** Einzelheiten */
  x?: ArrayBuffer
}

/** neuer Stand über dem alten: fehlt diesmal etwas, bleibt der alte Wert */
export function mergeRec(old: DayRec | undefined, neu: DayRec): DayRec {
  if (!old) return neu
  const hours = neu.hours ? mergeHours(old.hours ? { [neu.d]: old.hours } : {}, { [neu.d]: neu.hours })[neu.d] : old.hours
  const sleep = neu.sleep ?? old.sleep
  const daily = neu.daily || old.daily ? { ...old.daily, ...neu.daily } : undefined
  return { d: neu.d, ...(sleep ? { sleep } : {}), ...(daily ? { daily } : {}), ...(hours ? { hours } : {}) }
}

let db: Promise<IDBDatabase> | null = null
const open = () =>
  (db ??= new Promise<IDBDatabase>((ok, no) => {
    const r = indexedDB.open('fh-archive', 1)
    r.onupgradeneeded = () => {
      r.result.createObjectStore('days', { keyPath: 'd' })
      r.result.createObjectStore('acts', { keyPath: 'id' })
      r.result.createObjectStore('idx')
    }
    r.onsuccess = () => {
      r.result.onversionchange = r.result.onclose = () => {
        r.result.close()
        db = null
      }
      ok(r.result)
    }
    r.onerror = () => no(r.error)
  }).catch((e) => {
    db = null
    throw e
  }))
const done = (tx: IDBTransaction) => new Promise<void>((ok, no) => {
  tx.oncomplete = () => ok()
  tx.onerror = tx.onabort = () => no(tx.error)
})
async function read<T>(store: 'days' | 'acts', f: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const r = f((await open()).transaction(store).objectStore(store))
  return new Promise((ok, no) => {
    r.onsuccess = () => ok(r.result)
    r.onerror = () => no(r.error)
  })
}

export async function putDays(l: DayRec[]): Promise<void> {
  if (!l.length) return
  const tx = (await open()).transaction('days', 'readwrite')
  const s = tx.objectStore('days')
  for (const n of l) {
    const r = s.get(n.d) as IDBRequest<DayRec | undefined>
    r.onsuccess = () => void s.put(mergeRec(r.result, n))
  }
  return done(tx)
}
/** Tage vor `before`, ohne Angabe alle; aufsteigend */
export const readDays = (before?: string) => read('days', (s) => s.getAll(before ? IDBKeyRange.upperBound(before, true) : null) as IDBRequest<DayRec[]>)
export const dayKeys = () => read('days', (s) => s.getAllKeys()) as Promise<string[]>

export const getAct = (id: string) => read('acts', (s) => s.get(id) as IDBRequest<ActRec | undefined>)
export async function putAct(n: ActRec): Promise<void> {
  const tx = (await open()).transaction(['acts', 'idx'], 'readwrite')
  const s = tx.objectStore('acts')
  const r = s.get(n.id) as IDBRequest<ActRec | undefined>
  r.onsuccess = () => {
    const o = r.result
    // Sekundenwerte und Einzelheiten kommen getrennt: Kommt nur ein Teil neu, gilt das Alter des älteren
    const part = (n.s === undefined && o?.s !== undefined) || (!n.x && !!o?.x)
    const v = { ...o, ...n, at: part ? Math.min(o!.at, n.at) : n.at }
    s.put(v)
    if (v.s !== undefined && v.x) tx.objectStore('idx').put(v.at, v.id)
  }
  return done(tx)
}
/** Kennung → Abrufzeit der vollständig gespeicherten Einheiten (eigene kleine Liste, damit die großen Daten liegen bleiben) */
export async function actIndex(): Promise<Map<string, number>> {
  const tx = (await open()).transaction('idx')
  const k = tx.objectStore('idx').getAllKeys(), v = tx.objectStore('idx').getAll()
  await done(tx)
  return new Map(k.result.map((id, i) => [String(id), v.result[i] as number]))
}

const through = (b: BodyInit, t: GenericTransformStream) => new Response(new Response(b).body!.pipeThrough(t as ReadableWritablePair<Uint8Array<ArrayBuffer>, Uint8Array<ArrayBuffer>>))
export const pack = (text: string): Promise<ArrayBuffer> => through(text, new CompressionStream('gzip')).arrayBuffer()
export const unpack = async <T>(b: ArrayBuffer): Promise<T> => JSON.parse(await through(b, new DecompressionStream('gzip')).text()) as T

/** Android darf den Speicher sonst bei Platzmangel leeren */
export const keepForever = () => void navigator.storage?.persist?.().catch(() => undefined)

/* ---------- Backup: Die Tageswerte gehören dazu, Einheiten lassen sich aus Intervals neu laden ---------- */

export const ARCHIVE_KEY = 'fh-archive'
/** alle gespeicherten Tage als Text; leer = nichts da oder nicht lesbar */
export const exportDays = async (): Promise<Record<string, string>> => {
  const l = await readDays().catch(() => [] as DayRec[])
  return l.length ? { [ARCHIVE_KEY]: JSON.stringify(l) } : {}
}
export function parseDays(text: string): DayRec[] {
  const l: unknown = JSON.parse(text)
  const obj = (x: unknown) => x === undefined || (!!x && typeof x === 'object')
  if (!Array.isArray(l) || !l.every((x) => x && /^\d{4}-\d{2}-\d{2}$/.test(x.d) && obj(x.sleep) && obj(x.daily) && (x.hours === undefined || (Array.isArray(x.hours?.hr) && Array.isArray(x.hours?.steps))))) throw new Error(`${ARCHIVE_KEY} beschädigt`)
  return l as DayRec[]
}
