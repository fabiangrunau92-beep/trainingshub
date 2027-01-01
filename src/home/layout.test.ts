import { describe, expect, it } from 'vitest'
import type { WidgetItem } from '../store/homeStore'
import { moveTo, widths } from './layout'

const items = (s: string) => s.split(' ').map((x) => ({ id: x.slice(1), size: x[0] === 'h' ? 'half' : 'full' }) as unknown as WidgetItem)
const run = (s: string, gone: string[] = []) => items(s).filter((w) => !gone.includes(w.id)).map((w) => widths(items(s), new Set(gone)).get(w.id)![0]).join('')

describe('Raster der Startseite', () => {
  it('lässt nie eine halbe Kachel allein', () => {
    expect(run('fa hb hc fd')).toBe('fhhf')
    expect(run('fa hb fc')).toBe('fff')
    expect(run('ha hb hc')).toBe('hhf')
  })
  it('Kacheln ohne Inhalt zählen nicht mit', () => {
    expect(run('ha fb hc', ['b'])).toBe('hh')
    expect(run('ha hb fc', ['b'])).toBe('ff')
  })
  it('verschiebt an den Platz der anderen Kachel', () => {
    expect(moveTo(items('fa fb fc'), 'a', 'c').map((w) => w.id).join('')).toBe('bca')
    expect(moveTo(items('fa fb fc'), 'c', 'a').map((w) => w.id).join('')).toBe('cab')
  })
})
