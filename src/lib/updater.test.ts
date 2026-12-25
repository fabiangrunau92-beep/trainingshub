import { beforeEach, describe, expect, it, vi } from 'vitest'

const m = vi.hoisted(() => ({ get: vi.fn(), download: vi.fn(), set: vi.fn(), list: vi.fn(), ready: vi.fn() }))
vi.mock('@capacitor/core', () => ({ Capacitor: { isNativePlatform: () => true }, CapacitorHttp: { get: m.get } }))
vi.mock('@capacitor/app', () => ({ App: { addListener: async () => ({}) } }))
vi.mock('@capgo/capacitor-updater', () => ({
  CapacitorUpdater: { download: m.download, set: m.set, list: m.list, notifyAppReady: m.ready, addListener: async () => ({ remove: async () => {} }) },
}))

import { useUpdate } from '../store/updateStore'
import { BUILD, checkForUpdate, initUpdater, installUpdate, postponeUpdate } from './updater'

const manifest = (version: string) => ({ status: 200, data: JSON.stringify({ version, date: '2026-12-25T12:00:00Z', checksum: 'abc', size: 1, commits: [{ h: version, p: [], t: ['Neues'] }] }) })
const st = () => useUpdate.getState()

beforeEach(() => {
  vi.resetAllMocks()
  m.list.mockResolvedValue({ bundles: [] })
  m.download.mockResolvedValue({ id: 'b1' })
  st().set({ open: false, status: 'idle', remote: null, later: '', pending: '', error: '' })
})

describe('App-Update', () => {
  it('findet eine neue Version, fragt und installiert erst danach', async () => {
    m.get.mockResolvedValue(manifest('0f0b2cb'))
    await checkForUpdate()
    expect(st()).toMatchObject({ open: true, status: 'available' })
    expect(st().remote?.notes?.items).toEqual(['Neues'])
    expect(m.download).not.toHaveBeenCalled()
    await installUpdate()
    // Vorsilbe, damit der Updater das Kürzel nicht als Versionsnummer 0 ablehnt
    expect(m.download).toHaveBeenCalledWith(expect.objectContaining({ version: 'web-0f0b2cb', checksum: 'abc' }))
    expect(m.set).toHaveBeenCalledWith({ id: 'b1' })
    expect(st().pending).toBe('0f0b2cb')
  })
  it('„Später“: beim Start keine zweite Nachfrage, von Hand schon', async () => {
    m.get.mockResolvedValue(manifest('abcdef1'))
    await checkForUpdate()
    postponeUpdate()
    await checkForUpdate()
    expect(st().open).toBe(false)
    await checkForUpdate(true)
    expect(st()).toMatchObject({ open: true, status: 'available' })
  })
  it('meldet „neueste Version“ nur, wenn es stimmt', async () => {
    m.get.mockResolvedValue(manifest(BUILD))
    await checkForUpdate(true)
    expect(st().status).toBe('current')
    m.get.mockResolvedValue({ status: 403, data: '' })
    await checkForUpdate(true)
    expect(st()).toMatchObject({ status: 'error', error: expect.stringContaining('GitHub') })
    m.get.mockRejectedValue(new Error('offline'))
    await checkForUpdate(true)
    expect(st().error).toContain('Internet')
  })
  it('automatische Suche bleibt bei Fehlern still', async () => {
    m.get.mockRejectedValue(new Error('offline'))
    await checkForUpdate()
    expect(st().open).toBe(false)
  })
  it('ohne update.json über die GitHub-API', async () => {
    m.get.mockResolvedValueOnce({ status: 404, data: '' }).mockResolvedValueOnce({ status: 200, data: { assets: [{ name: 'web-abcdef1.zip', browser_download_url: 'u', digest: 'sha256:ff' }] } })
    await checkForUpdate()
    expect(st().remote).toMatchObject({ version: 'abcdef1', checksum: 'ff', notes: null })
  })
  it('meldet Downloadfehler und nach dem Neustart das Ergebnis', async () => {
    m.get.mockResolvedValue(manifest('abcdef1'))
    await checkForUpdate()
    m.download.mockRejectedValue(new Error('kaputt'))
    await installUpdate()
    expect(st()).toMatchObject({ status: 'error', pending: '' })
    const say = vi.fn()
    m.get.mockResolvedValue(manifest(BUILD))
    st().set({ pending: BUILD, open: false })
    await initUpdater(say)
    expect(say).toHaveBeenCalledWith('Update installiert')
    st().set({ pending: 'abcdef1', open: false })
    await initUpdater(say)
    expect(st()).toMatchObject({ open: true, status: 'error' })
  })
})
