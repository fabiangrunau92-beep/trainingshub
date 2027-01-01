import { describe, expect, it } from 'vitest'
import { buildExport, readBackup, readExport, readLegacy, writeStores } from './backup'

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

describe('Beschädigter Export', () => {
  it('wird ganz abgelehnt, kurze Merker sind erlaubt', () => {
    for (const v of ['not-json', '', '[]', '{}']) expect(() => readExport({ stores: { 'fh-journal': v } }, 'k')).toThrow()
    expect(readExport({ stores: { ...stores, 'fh-tour-v1': '1', 'fh-rest-show': '2027-01-01' } }, 'k')['fh-rest-show']).toBe('2027-01-01')
  })
})

describe('Import des alten Formats', () => {
  const ok = { app: 'fitness-hub', journal: { '2026-01-02': { feeling: 4, note: 'gut', alcohol: 'ja' } }, profile: { birthYear: 1980, sex: 'F', kaputt: {} }, home: { widgets: [{ id: 'hero', size: 'half' }, { id: 'gibtsnicht' }, null], prefs: { aurora: false, accent: 3 } } }
  it('übernimmt Gültiges und lässt Unbekanntes weg', () => {
    const r = readLegacy(ok)
    expect(r.journal['2026-01-02']).toEqual({ feeling: 4, stress: null, alcohol: false, lateCaffeine: false, lateMeal: false, screenLate: false, note: 'gut' })
    expect(r.profile).toEqual({ birthYear: 1980, sex: 'F' })
    // die Breite der Kachel bleibt erhalten
    expect(r.widgets).toEqual([{ id: 'hero', size: 'half' }])
    expect(r.prefs).toEqual({ aurora: false })
  })
  it('lehnt beschädigte Dateien ganz ab', () => {
    expect(() => readLegacy({ ...ok, journal: [] })).toThrow()
    expect(() => readLegacy({ ...ok, journal: { heute: {} } })).toThrow()
    expect(() => readLegacy({ ...ok, journal: { '2026-01-02': null } })).toThrow()
  })
  it('voller Speicher: der alte Stand bleibt', () => {
    const m = new Map([['fh-a', 'alt']])
    const to = { getItem: (k: string) => m.get(k) ?? null, removeItem: (k: string) => void m.delete(k), setItem: (k: string, v: string) => { if (v === 'riesig') throw new Error('voll'); m.set(k, v) } }
    expect(() => writeStores({ 'fh-a': 'neu', 'fh-b': 'riesig' }, to)).toThrow()
    expect([...m]).toEqual([['fh-a', 'alt']])
  })
})
