import { expect, it, vi } from 'vitest'
import { cachePersister, type Kv } from './cacheStore'

const client = (n: number) => ({ timestamp: n, buster: '', clientState: { mutations: [], queries: [] } })
const kvOf = (m: Map<string, string>, fail = false): Kv => ({
  get: async (k) => { if (fail) throw new Error('x'); return m.get(k) },
  set: async (k, v) => { if (fail) throw new Error('x'); m.set(k, v) },
  del: async (k) => void m.delete(k),
})
/** wie localStorage, mit Grenze */
const local = (m: Map<string, string>, max = 1e9) => () => ({ getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => { if (v.length > max) throw new Error('Quota'); m.set(k, v) }, removeItem: (k: string) => void m.delete(k) })
const wait = () => new Promise((r) => setTimeout(r, 15))

it('übernimmt den alten Zwischenspeicher einmal und räumt ihn nach dem Speichern weg', async () => {
  const a = new Map<string, string>()
  const b = new Map([['fh-query-cache', JSON.stringify(client(1))]])
  const p = cachePersister(kvOf(a), local(b), 1)
  expect((await p.restoreClient())?.timestamp).toBe(1)
  void p.persistClient(client(2))
  void p.persistClient(client(3))
  await wait()
  expect(b.size).toBe(0)
  expect((await p.restoreClient())?.timestamp).toBe(3)
  await p.removeClient()
  expect(await p.restoreClient()).toBeUndefined()
})
it('ohne IndexedDB bleibt es beim alten Weg, voller Speicher stört nicht', async () => {
  const b = new Map<string, string>()
  const p = cachePersister(kvOf(new Map(), true), local(b), 1)
  void p.persistClient(client(5))
  await wait()
  expect((await p.restoreClient())?.timestamp).toBe(5)
  const q = cachePersister(kvOf(new Map(), true), local(new Map(), 3), 1)
  void q.persistClient(client(6))
  await wait()
  expect(await q.restoreClient()).toBeUndefined()
})
it('speichert gebündelt, nicht bei jeder Änderung', async () => {
  const kv = kvOf(new Map())
  const set = vi.spyOn(kv, 'set')
  const p = cachePersister(kv, local(new Map()), 5)
  for (let i = 0; i < 20; i++) void p.persistClient(client(i))
  await wait()
  expect(set).toHaveBeenCalledTimes(1)
})
