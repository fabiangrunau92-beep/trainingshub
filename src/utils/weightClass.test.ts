import { describe, expect, it } from 'vitest'
import { weightClass } from './weightClass'

describe('Gewicht einordnen', () => {
  it('80 kg bei 170 cm: Übergewicht, 7,8 kg bis zum Normalbereich', () => {
    expect(weightClass(80, 170, 40)).toEqual({ bmi: 27.6, zone: 'over', min: 53.5, max: 72.2, off: 7.8, step: 4, perWeek: 0.6, weeks: 14, waistMax: 85 })
  })
  it('im Normalbereich muss nichts runter', () => {
    expect(weightClass(72.2, 170, 40)).toMatchObject({ bmi: 24.9, zone: 'normal', off: 0, step: null, perWeek: null, weeks: null })
    expect(weightClass(53.5, 170, 40)!.zone).toBe('normal')
  })
  it('Grenzen passen für alle Größen zusammen', () => {
    for (let h = 140; h <= 210; h++) {
      const w = weightClass(100, h, 40)!
      expect(weightClass(w.max, h, 40)!.zone).toBe('normal')
      expect(weightClass(w.max + 0.1, h, 40)!.zone).toBe('over')
      expect(weightClass(w.min, h, 40)!.zone).toBe('normal')
      expect(weightClass(w.min - 0.1, h, 40)!.zone).toBe('under')
    }
  })
  it('kurzer Weg braucht keine Etappe, Untergewicht zählt nach unten', () => {
    expect(weightClass(72.8, 170, 40)).toMatchObject({ zone: 'over', off: 0.6, step: null, weeks: 2 })
    expect(weightClass(51, 170, 40)).toMatchObject({ zone: 'under', off: -2.5, step: null, weeks: null })
    expect(weightClass(90, 170, 40)!.zone).toBe('obese1')
    expect(weightClass(105, 170, 40)!.zone).toBe('obese2')
    expect(weightClass(118, 170, 40)!.zone).toBe('obese3')
  })
  it('ohne Größe oder unter 18 keine Einordnung', () => {
    expect(weightClass(80, null, 40)).toBeNull()
    expect(weightClass(80, 1.7, 40)).toBeNull()
    expect(weightClass(80, 170, 16)).toBeNull()
    expect(weightClass(null, 170, 40)).toBeNull()
  })
})
