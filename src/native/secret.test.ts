import { beforeEach, describe, expect, it, vi } from 'vitest'

const dev = { native: true, version: 5, stored: '', broken: false }
vi.mock('./native', () => ({
  isNative: () => dev.native,
  nativeVersion: async () => dev.version,
  FhNative: {
    secretSet: async ({ value }: { value: string }) => { if (dev.broken) throw new Error('kaputt'); dev.stored = value },
    secretGet: async () => ({ value: dev.stored }),
  },
}))

const mem = new Map<string, string>()
const settings = () => JSON.parse(mem.get('fh-settings') ?? '{"state":{}}').state.apiKey
async function start(key: string) {
  vi.resetModules()
  mem.set('fh-settings', JSON.stringify({ state: { apiKey: key, textScale: 1.16 }, version: 2 }))
  const { useSettings } = await import('../store/settingsStore')
  const { loadSecret } = await import('./secret')
  await loadSecret()
  return useSettings
}

beforeEach(() => {
  mem.clear()
  Object.assign(dev, { native: true, version: 5, stored: '', broken: false })
  const ls = { getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => void mem.set(k, v), removeItem: (k: string) => void mem.delete(k) }
  vi.stubGlobal('localStorage', ls)
  vi.stubGlobal('window', { localStorage: ls })
})

describe('API-Key verschlüsselt', () => {
  it('Umstieg: Key wandert ins Gerät, localStorage ist leer, übrige Einstellungen bleiben', async () => {
    const s = await start('alt')
    expect(s.getState().apiKey).toBe('alt')
    expect(dev.stored).toBe('alt')
    expect(settings()).toBe('')
    expect(s.getState().textScale).toBe(1.16)
  })
  it('nächster Start liest ihn aus dem Gerät, ein neuer Key ersetzt ihn', async () => {
    dev.stored = 'geheim'
    const s = await start('')
    expect(s.getState().apiKey).toBe('geheim')
    s.getState().setApiKey('neu')
    await vi.waitFor(() => expect(dev.stored).toBe('neu'))
    expect(settings()).toBe('')
  })
  it('scheitert das Speichern, geht der Key nicht verloren', async () => {
    dev.broken = true
    expect((await start('alt')).getState().apiKey).toBe('alt')
    expect(settings()).toBe('alt')
    dev.broken = false
    const s = await start('')
    dev.broken = true
    s.getState().setApiKey('neu')
    await vi.waitFor(() => expect(settings()).toBe('neu'))
  })
  it('ältere App-Datei: alles wie bisher', async () => {
    dev.version = 4
    await start('alt')
    expect(settings()).toBe('alt')
    expect(dev.stored).toBe('')
  })
})
