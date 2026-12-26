/**
 * Strecken aller Einheiten für die Landkarte. Jede wird einmal aus Intervals geholt, vereinfacht
 * und auf dem Gerät behalten (IndexedDB). Geladen wird nur, solange die Karte offen ist.
 */
import { useEffect } from 'react'
import { create } from 'zustand'
import { useSettings } from '../store/settingsStore'
import type { Activity } from '../utils/biometricsEngine'
import { missing, toTrack, type Track } from '../utils/tracks'
import type { Removed } from '../utils/unique'
import { errorText, fetchLatlng, IntervalsError } from './intervals'

const DB = 'fh-tracks'
const STORE = 'tracks'
/** gleichzeitige Abrufe: schnell genug und schonend für Intervals */
const PARALLEL = 3
/** so viele Strecken sammeln, bevor die Karte neu zeichnet */
const BATCH = 10

const open = () =>
  new Promise<IDBDatabase>((ok, no) => {
    const r = indexedDB.open(DB, 1)
    r.onupgradeneeded = () => r.result.createObjectStore(STORE, { keyPath: 'id' })
    r.onsuccess = () => ok(r.result)
    r.onerror = () => no(r.error)
  })

async function readAll(): Promise<Track[]> {
  const db = await open()
  return new Promise((ok, no) => {
    const r = db.transaction(STORE).objectStore(STORE).getAll()
    r.onsuccess = () => (db.close(), ok(r.result as Track[]))
    r.onerror = () => (db.close(), no(r.error))
  })
}

async function write(list: Track[]): Promise<void> {
  const db = await open()
  return new Promise((ok, no) => {
    const tx = db.transaction(STORE, 'readwrite')
    for (const t of list) tx.objectStore(STORE).put(t)
    tx.oncomplete = () => (db.close(), ok())
    tx.onerror = () => (db.close(), no(tx.error))
  })
}

interface TrackState {
  /** null = noch nicht vom Gerät gelesen */
  have: Record<string, Track> | null
  /** noch zu ladende Strecken */
  left: number
  error: string | null
}
export const useTracks = create<TrackState>(() => ({ have: null, left: 0, error: null }))

async function sync(key: string, acts: Activity[], removed: Removed[], signal: AbortSignal): Promise<void> {
  if (!useTracks.getState().have) {
    const all = await readAll().catch(() => [] as Track[])
    useTracks.setState((s) => ({ have: { ...Object.fromEntries(all.map((t) => [t.id, t])), ...s.have } }))
  }
  const have = () => useTracks.getState().have ?? {}
  // zweiter Durchgang: doppelte Aufnahmen für Einheiten, deren gezählte Aufnahme kein GPS hat
  for (let round = 0; round < 2 && !signal.aborted; round++) {
    const todo = missing(acts, removed, have())
    let buf: Track[] = []
    let failed: unknown = null
    let open = todo.length
    useTracks.setState({ left: open, error: null })
    const flush = () => {
      const list = buf
      buf = []
      if (list.length) void write(list).catch(() => {})
      useTracks.setState((s) => ({ left: open, have: { ...s.have, ...Object.fromEntries(list.map((t) => [t.id, t])) } }))
    }
    const work = async () => {
      for (let id = todo.shift(); id && !failed && !signal.aborted; id = todo.shift()) {
        try {
          buf.push(toTrack(id, await fetchLatlng(key, id, signal)))
        } catch (e) {
          if (signal.aborted) return
          // 404 = keine Aufzeichnung zu dieser Einheit, alles andere beim nächsten Öffnen erneut
          if (!(e instanceof IntervalsError && e.message === 'HTTP 404')) return void (failed = e)
          buf.push({ id, segs: [] })
        }
        open--
        if (buf.length >= BATCH) flush()
      }
    }
    await Promise.all(Array.from({ length: PARALLEL }, work))
    flush()
    if (failed) return useTracks.setState({ left: 0, error: failed instanceof IntervalsError ? errorText[failed.code] : 'Strecken konnten nicht geladen werden' })
  }
  if (!signal.aborted) useTracks.setState({ left: 0 })
}

/** fehlende Strecken laden, solange die Komponente sichtbar ist */
export function useTrackSync(acts: Activity[] | undefined, removed: Removed[] | undefined) {
  const key = useSettings((s) => s.apiKey)
  useEffect(() => {
    if (!key || !acts) return
    const c = new AbortController()
    void sync(key, acts, removed ?? [], c.signal)
    return () => c.abort()
  }, [key, acts, removed])
}
