import { expect, it, vi } from 'vitest'
// persist legt seine Schnittstelle nur mit Speicher an
vi.hoisted(() => vi.stubGlobal('window', { localStorage: { getItem: () => null, setItem: () => {}, removeItem: () => {} } }))
import { DEFAULT_WIDGETS, isWidget, useHome } from './homeStore'

const migrate = useHome.persist.getOptions().migrate as unknown as (p: unknown, v: number) => { widgets: { id: string; size: string }[] }
const NEW = DEFAULT_WIDGETS.map((w) => w.id as string)

it('Startseite als Übersicht: neue Grundbelegung, selbst gewählte Kacheln bleiben dahinter', () => {
  const run = (v: number, ...ids: string[]) => migrate({ widgets: ids.map((id) => ({ id, size: 'full' })) }, v).widgets.map((w) => w.id)
  // alte Grundkacheln weichen den kleinen Werten, eigene bleiben, nichts doppelt
  expect(run(22, 'hero', 'now', 'values', 'yearago', 'weight', 'gear', 'verse')).toEqual([...NEW, 'gear', 'verse'])
  expect(run(20, 'hero', 'limits', 'league')).toEqual([...NEW, 'leagues'])
  // auch ein sehr altes Backup enthält danach nur Kacheln, die es gibt
  expect(migrate({ widgets: [{ id: 'hero', size: 'full' }] }, 0).widgets.every((w) => isWidget(w.id))).toBe(true)
})

it('wer schon auf der neuen Startseite ist, behält seine Ordnung', () => {
  const w = [{ id: 'steps', size: 'half' }, { id: 'hero', size: 'full' }]
  expect(migrate({ widgets: w }, 23).widgets).toEqual(w)
})
