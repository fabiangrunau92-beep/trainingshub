import { describe, expect, it } from 'vitest'
import type { Activity } from './biometricsEngine'
import { hrFault, hrWarning } from './hrWarning'

const act = (d: number, p: Partial<Activity> = {}) => ({ id: `a${d}`, date: `2026-06-${String(d).padStart(2, '0')}`, start: `2026-06-${String(d).padStart(2, '0')}T10:00:00`, type: 'Ride', durationSec: 1800, avgHr: 140, ...p }) as Activity

describe('Warnung bei Pulsausfall', () => {
  const l = [1, 3, 5, 8, 10].map((d) => act(d))
  it('sauberer, kurz gestörter oder ungeprüfter Puls: keine Warnung', () => {
    expect(hrWarning(l[4], {}, l, '2026-06-10')).toBeNull()
    expect(hrWarning(l[4], { a10: [40, 1800] }, l, '2026-06-10')).toBeNull()
  })
  it('nennt die Minuten und zählt die Häufung', () => {
    const w = hrWarning(l[4], { a10: [480, 1800], a8: [300, 1800] }, l, '2026-06-10')!
    expect(w.title).toBe('Puls ausgefallen')
    expect(w.text).toContain('In 8 von 30 Minuten')
    expect(w.text).toContain('2 von 5 Einheiten')
    expect(hrWarning(l[4], { a10: [480, 1800] }, l, '2026-06-10')!.text).not.toContain('Betroffen')
  })
  it('endet nach einer Woche', () => expect(hrWarning(l[4], { a10: [480, 1800] }, l, '2026-06-17')).toBeNull())
  it('unplausibler Puls zählt, Kraft und kurze Einheiten nicht', () => {
    expect(hrFault(act(12, { avgHr: null, hrIssue: 'x' }), {}, l)?.kind).toBe('low')
    expect(hrFault(act(12, { type: 'WeightTraining', avgHr: null }), {}, l)).toBeNull()
    expect(hrFault(act(12, { avgHr: null, durationSec: 400 }), {}, l)).toBeNull()
  })
  it('fehlender Puls nur, wenn sonst mit Puls aufgezeichnet wird', () => {
    const x = act(12, { avgHr: null })
    expect(hrFault(x, {}, l)?.kind).toBe('none')
    expect(hrFault(x, {}, l.map((a) => ({ ...a, avgHr: null })))).toBeNull()
  })
})
