import { describe, expect, it } from 'vitest'
import { weightClass } from './weightClass'

describe('Gewicht einordnen', () => {
  it('84 kg bei 176 cm: Übergewicht, 6,6 kg bis zum Normalbereich', () => {
    expect(weightClass(84, 176, 34)).toEqual({ bmi: 27.1, zone: 'over', min: 57.4, max: 77.4, off: 6.6, step: 4.2, perWeek: 0.6, weeks: 12, waistMax: 88 })
  })
  it('im Normalbereich muss nichts runter', () => {
    expect(weightClass(77.4, 176, 34)).toMatchObject({ bmi: 24.9, zone: 'normal', off: 0, step: null, perWeek: null, weeks: null })
    expect(weightClass(57.4, 176, 34)!.zone).toBe('normal')
  })
  it('Grenzen passen für alle Größen zusammen', () => {
    for (let h = 140; h <= 210; h++) {
      const w = weightClass(100, h, 34)!
      expect(weightClass(w.max, h, 34)!.zone).toBe('normal')
      expect(weightClass(w.max + 0.1, h, 34)!.zone).toBe('over')
      expect(weightClass(w.min, h, 34)!.zone).toBe('normal')
      expect(weightClass(w.min - 0.1, h, 34)!.zone).toBe('under')
    }
  })
  it('kurzer Weg braucht keine Etappe, Untergewicht zählt nach unten', () => {
    expect(weightClass(78, 176, 34)).toMatchObject({ zone: 'over', off: 0.6, step: null, weeks: 2 })
    expect(weightClass(55, 176, 34)).toMatchObject({ zone: 'under', off: -2.4, step: null, weeks: null })
    expect(weightClass(100, 176, 34)!.zone).toBe('obese1')
    expect(weightClass(110, 176, 34)!.zone).toBe('obese2')
    expect(weightClass(125, 176, 34)!.zone).toBe('obese3')
  })
  it('ohne Größe oder unter 18 keine Einordnung', () => {
    expect(weightClass(84, null, 34)).toBeNull()
    expect(weightClass(84, 1.76, 34)).toBeNull()
    expect(weightClass(84, 176, 16)).toBeNull()
    expect(weightClass(null, 176, 34)).toBeNull()
  })
})
