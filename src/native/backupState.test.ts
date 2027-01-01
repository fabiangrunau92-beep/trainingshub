import { expect, it, vi } from 'vitest'

const fs = { ok: true }
vi.mock('./native', () => ({ isNative: () => true }))
vi.mock('@capacitor/filesystem', () => ({
  Directory: { Documents: 'D' },
  Encoding: { UTF8: 'u' },
  Filesystem: {
    writeFile: async () => { if (!fs.ok) throw new Error('kein Platz') },
    readdir: async () => { throw new Error('Ordner nicht lesbar') },
  },
}))
vi.stubGlobal('localStorage', { length: 0, key: () => null, getItem: () => null, setItem: () => {}, removeItem: () => {} })

it('meldet Erfolg und Fehlschlag getrennt', async () => {
  const { autoBackup } = await import('./backup')
  const done = vi.fn(), fail = vi.fn()
  // geschrieben ist geschrieben, auch wenn das Aufräumen danach scheitert
  await autoBackup('k', 0, done, fail)
  expect([done.mock.calls.length, fail.mock.calls.length]).toEqual([1, 0])
  fs.ok = false
  await autoBackup('k', 0, done, fail)
  expect([done.mock.calls.length, fail.mock.calls.length]).toEqual([1, 1])
})
it('warnt erst nach drei Tagen ohne Erfolg', async () => {
  const { backupStale } = await import('../store/securityStore')
  const D = 864e5, now = 100 * D
  expect(backupStale({ on: true, last: now - 2 * D, failed: now }, now)).toBeNull()
  expect(backupStale({ on: true, last: now - 4 * D, failed: now - D }, now)).toBe(4)
  expect(backupStale({ on: true, last: 0, failed: now - 3 * D }, now)).toBe(3)
  // lange nicht geöffnet ist kein Fehlschlag
  expect(backupStale({ on: true, last: now - 30 * D, failed: 0 }, now)).toBeNull()
  expect(backupStale({ on: false, last: 0, failed: 1 }, now)).toBeNull()
})
