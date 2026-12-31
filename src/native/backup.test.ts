import { describe, expect, it } from 'vitest'
import { buildExport, readExport, readBackup } from './backup'

const stores = {
  'fh-settings': JSON.stringify({ state: { apiKey: 'geheim123', theme: 'dark' }, version: 2 }),
  'fh-smart': JSON.stringify({ state: { labs: [{ id: '1', name: 'Ferritin', value: 80 }], vaccines: [{ id: '2', name: 'Tetanus' }] }, version: 1 }),
}

describe('Backup-Export', () => {
  it('enthält Labor und Impfungen, aber nie den API-Key', () => {
    const txt = JSON.stringify(buildExport(stores))
    expect(txt).toContain('Ferritin')
    expect(txt).toContain('Tetanus')
    expect(txt).not.toContain('geheim123')
  })
  it('Import behält den aktuellen API-Key und stellt den Rest her', () => {
    const r = readExport(JSON.parse(JSON.stringify(buildExport(stores))), 'neuerKey')
    expect(JSON.parse(r['fh-settings']).state).toEqual({ apiKey: 'neuerKey', theme: 'dark' })
    expect(r['fh-smart']).toBe(stores['fh-smart'])
  })
  it('lehnt fremde Dateien und fremde Schlüssel ab', () => {
    expect(() => readExport({}, 'k')).toThrow()
    expect(() => readExport({ stores: { andere: 'x', 'fh-query-cache': 'x' } }, 'k')).toThrow()
  })
})

it('verschlüsseltes Backup ohne gespeicherten API-Key: der aktuelle bleibt', () => {
  const out = readBackup({ 'fh-settings': JSON.stringify({ state: { apiKey: '', textScale: 1.16 }, version: 2 }), 'fh-journal': 'x' }, 'jetzt')
  expect(JSON.parse(out['fh-settings'])).toEqual({ state: { apiKey: 'jetzt', textScale: 1.16 }, version: 2 })
  expect(out['fh-journal']).toBe('x')
})
