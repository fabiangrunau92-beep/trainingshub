import { expect, it, vi } from 'vitest'
// persist legt seine Schnittstelle nur mit Speicher an
vi.hoisted(() => vi.stubGlobal('window', { localStorage: { getItem: () => null, setItem: () => {}, removeItem: () => {} } }))
import { homeChapter, useHome } from './homeStore'

it('Startseite: gestrichene Kacheln verschwinden, der Wert bleibt über die passende Kachel sichtbar', () => {
  const migrate = useHome.persist.getOptions().migrate as unknown as (p: unknown, v: number) => { widgets: { id: string }[] }
  const run = (...ids: string[]) => migrate({ widgets: ids.map((id) => ({ id, size: 'full' })) }, 20).widgets.map((w) => w.id)
  expect(run('hero', 'now', 'limits', 'values', 'hrv', 'rhr', 'steps')).toEqual(['hero', 'now', 'values', 'steps'])
  expect(run('hrv', 'rhr', 'league', 'steps', 'journal')).toEqual(['values', 'leagues', 'steps', 'felt'])
  // auch ein sehr altes Backup enthält danach nur Kacheln, die es gibt
  expect(migrate({ widgets: [{ id: 'hero', size: 'full' }] }, 0).widgets.every((w) => homeChapter(w.id))).toBe(true)
})
