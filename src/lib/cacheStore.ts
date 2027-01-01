/**
 * Zwischenspeicher der Intervals-Daten in IndexedDB. Im localStorage passten nur rund 5 Millionen Zeichen hinein: Bei sehr
 * großer Historie wurde dann stillschweigend gar nichts gespeichert, und ohne Netz war die App leer.
 * Eigene Eingaben bleiben im localStorage. Geht IndexedDB nicht, gilt der alte Weg.
 */
import type { PersistedClient, Persister } from '@tanstack/react-query-persist-client'
import { CACHE_KEY } from './storageGuard'

export interface Kv {
  get: (k: string) => Promise<string | undefined>
  set: (k: string, v: string) => Promise<void>
  del: (k: string) => Promise<void>
}

const STORE = 'kv'
const OPEN_MS = 3000
let db: Promise<IDBDatabase> | null = null
const open = () =>
  (db ??= new Promise<IDBDatabase>((ok, no) => {
    // antwortet die Datenbank nicht, startet die App trotzdem
    const t = setTimeout(() => no(new Error('IndexedDB antwortet nicht')), OPEN_MS)
    const r = indexedDB.open('fh-cache', 1)
    r.onupgradeneeded = () => r.result.createObjectStore(STORE)
    r.onsuccess = () => {
      clearTimeout(t)
      r.result.onversionchange = r.result.onclose = () => {
        r.result.close()
        db = null
      }
      ok(r.result)
    }
    r.onerror = () => {
      clearTimeout(t)
      no(r.error)
    }
  }).catch((e) => {
    db = null
    throw e
  }))
async function run<T>(mode: IDBTransactionMode, f: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const tx = (await open()).transaction(STORE, mode)
  const r = f(tx.objectStore(STORE))
  // erst wenn die Transaktion fertig ist, liegt der Wert sicher auf dem Gerät
  return new Promise((ok, no) => {
    tx.oncomplete = () => ok(r.result)
    tx.onerror = tx.onabort = () => no(tx.error)
  })
}
export const idb: Kv = {
  get: (k) => run<string | undefined>('readonly', (s) => s.get(k)),
  set: async (k, v) => void (await run('readwrite', (s) => s.put(v, k))),
  del: async (k) => void (await run('readwrite', (s) => s.delete(k))),
}

/** `old` = bisheriger Ort; sein Inhalt wird einmal übernommen und nach dem ersten Speichern gelöscht */
export function cachePersister(kv: Kv, old: () => Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>, wait = 1000): Persister {
  let next: PersistedClient | null = null
  let timer: ReturnType<typeof setTimeout> | null = null
  let busy = Promise.resolve()
  const save = async () => {
    timer = null
    const c = next
    next = null
    if (!c) return
    const v = JSON.stringify(c)
    try {
      await kv.set(CACHE_KEY, v)
      old().removeItem(CACHE_KEY)
    } catch {
      try {
        old().setItem(CACHE_KEY, v)
      } catch {
        /* passt nirgends hinein: beim nächsten Start neu laden */
      }
    }
  }
  return {
    persistClient: (c) => {
      next = c
      timer ??= setTimeout(() => (busy = busy.then(save)), wait)
    },
    restoreClient: async () => {
      let v: string | null | undefined
      try {
        // liegt noch etwas am alten Ort, ist es neuer (er wird nach jedem Speichern geleert)
        v = old().getItem(CACHE_KEY) ?? (await kv.get(CACHE_KEY))
        return v ? (JSON.parse(v) as PersistedClient) : undefined
      } catch {
        return undefined
      }
    },
    removeClient: async () => {
      if (timer) clearTimeout(timer)
      timer = next = null
      await clearCache(kv, old)
    },
  }
}

export async function clearCache(kv: Kv = idb, old: () => Pick<Storage, 'removeItem'> = () => localStorage) {
  try {
    old().removeItem(CACHE_KEY)
  } catch {
    /* egal */
  }
  await kv.del(CACHE_KEY).catch(() => undefined)
}
