/**
 * Sekundenwerte und Einzelheiten aller Einheiten dauerhaft auf dem Gerät: Beim Öffnen sofort da, auch ohne Netz.
 * Fehlende werden im Hintergrund nachgeladen, neueste zuerst, langsam und am Handy nur im WLAN.
 */
import { useEffect } from 'react'
import { create } from 'zustand'
import { actIndex, getAct, pack, putAct, unpack } from '../lib/archive'
import { useSettings } from '../store/settingsStore'
import { isNative } from '../native/native'
import { isOwn } from '../utils/ownSessions'
import type { Activity } from '../utils/biometricsEngine'
import { fetchText, IntervalsError, streamsFrom, STREAM_TYPES, toDetail, type ActivityDetail, type RawStreams } from './intervals'

const DAY = 86400000
/** so lange kann sich eine Einheit noch ändern (Nachbearbeitung, spätes Hochladen) */
const SETTLE = 14 * DAY
const START_MS = 25000
const PAUSE_MS = 1500
/** nach „Daten neu laden“ gilt älter Gespeichertes beim Öffnen nur noch als Ersatz ohne Netz */
const REDO = 'fh-acts-redo'
export const redoActs = () => localStorage.setItem(REDO, String(Date.now()))

const due = (date: string) => Date.parse(date) + SETTLE
/** endgültig gespeichert, oder ist seit dem Abruf die Zeit für einen zweiten gekommen? */
export const needsFetch = (date: string, at: number | undefined, now: number) => at == null || (at < due(date) && now >= due(date))
const settled = (r: { date: string; at: number }) => r.at >= due(r.date) && r.at > Number(localStorage.getItem(REDO) ?? 0)

async function loadStreams(key: string, id: string, signal?: AbortSignal): Promise<string | null> {
  const path = `activity/${id}/streams.json`
  // ohne Auswahl liefert Intervals alle Aufzeichnungen (auch Temperatur, Atmung …)
  const all = await fetchText(key, path, signal)
  if (all.includes('"time"')) return all
  const some = await fetchText(key, `${path}?types=${STREAM_TYPES.join(',')}`, signal)
  return some.includes('"time"') ? some : null
}

async function cached<T>(id: string, part: 's' | 'x', load: () => Promise<T>): Promise<T> {
  const r = await getAct(id).catch(() => undefined)
  const buf = r?.[part]
  const own = async () => (buf ? await unpack<T>(buf) : (null as T))
  if (r && buf !== undefined && settled(r)) return own()
  try {
    return await load()
  } catch (e) {
    if (buf && e instanceof IntervalsError) return own()
    throw e
  }
}
const packed = async (t: string | null) => (t ? await pack(t) : null)
/** neben dem Öffnen speichern; scheitert es, holt es der Hintergrund nach */
const keep = (p: Promise<void>) => void p.catch((e) => console.warn('FH-ARCHIV', e))

/** Sekundenwerte; null = keine Aufzeichnung */
export async function streamsOf(key: string, id: string, date: string | undefined, signal?: AbortSignal): Promise<RawStreams | null> {
  const raw = await cached<unknown>(id, 's', async () => {
    const t = await loadStreams(key, id, signal)
    if (date && (t || Date.now() - Date.parse(date) > 2 * DAY)) keep(packed(t).then((s) => putAct({ id, date, at: Date.now(), s })))
    return t && JSON.parse(t)
  })
  return streamsFrom(raw)
}

export async function detailOf(key: string, id: string, date: string | undefined, signal?: AbortSignal): Promise<ActivityDetail> {
  return toDetail(await cached<Record<string, unknown>>(id, 'x', async () => {
    const t = await fetchText(key, `activity/${id}?intervals=true`, signal)
    const j = JSON.parse(t)
    if (date) keep(pack(t).then((x) => putAct({ id, date, at: Date.now(), x })))
    return j
  }))
}

/** wie viele Einheiten vollständig gespeichert sind; null = noch nicht gezählt */
export const useActArchive = create<{ have: number | null; total: number }>(() => ({ have: null, total: 0 }))

async function wifi(): Promise<boolean> {
  if (!isNative()) return true
  const { Network } = await import('@capacitor/network')
  const s = await Network.getStatus()
  return s.connected && s.connectionType === 'wifi'
}
const pause = (ms: number) => new Promise((ok) => setTimeout(ok, ms))
const visible = () => document.visibilityState === 'visible'

async function fill(key: string, all: Activity[], signal: AbortSignal) {
  // in der App geübte Routinen gibt es bei Intervals nicht
  const acts = all.filter((a) => !isOwn(a))
  const have = await actIndex()
  const count = () => useActArchive.setState({ have: acts.reduce((n, a) => n + +have.has(a.id), 0), total: acts.length })
  count()
  const now = Date.now()
  const todo = acts.filter((a) => needsFetch(a.date, have.get(a.id), now)).sort((a, b) => b.date.localeCompare(a.date))
  for (const a of todo) {
    if (signal.aborted || !visible() || !(await wifi())) return
    try {
      const s = await loadStreams(key, a.id, signal).catch((e) => {
        if (e instanceof IntervalsError && e.message === 'HTTP 404') return null
        throw e
      })
      const x = await fetchText(key, `activity/${a.id}?intervals=true`, signal)
      const at = Date.now()
      // ganz neue ohne Aufzeichnung: kann noch nachkommen, deshalb nicht als erledigt merken
      if (s || at - Date.parse(a.date) > 2 * DAY) {
        await putAct({ id: a.id, date: a.date, at, s: await packed(s), x: await pack(x) })
        have.set(a.id, at)
        count()
      }
    } catch (e) {
      // einzelne nicht abrufbar: weiter; kein Netz, zu viele Anfragen oder Speicher voll: beim nächsten Mal
      if (!(e instanceof IntervalsError && e.code === 'http')) return
    }
    await pause(PAUSE_MS)
  }
}

export function useActSync(acts: Activity[] | undefined) {
  const key = useSettings((s) => s.apiKey)
  useEffect(() => {
    if (!key || !acts) return
    const c = new AbortController()
    let busy = false
    const go = () => {
      if (busy || !visible()) return
      busy = true
      void fill(key, acts, c.signal).catch((e) => console.warn('FH-ARCHIV', e)).finally(() => (busy = false))
    }
    const t = setTimeout(go, START_MS)
    document.addEventListener('visibilitychange', go)
    return () => {
      clearTimeout(t)
      document.removeEventListener('visibilitychange', go)
      c.abort()
    }
  }, [key, acts])
}
