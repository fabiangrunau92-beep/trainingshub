import { describe, expect, it } from 'vitest'
import { labFlag, parseDate, parseLabs } from './labs'

describe('Laborwerte', () => {
  it('erkennt Werte aus OCR-Text', () => {
    const t = 'Befund vom 12.11.2026\nFerritin 24 ng/ml 30-400\nHämoglobin 15,2 g/dl\nVitamin D (25-OH) 41,5 ng/ml\nTSH: 1,8 mU/l\nLDL-Cholesterin 128 mg/dl'
    const r = parseLabs(t)
    expect(r.find((x) => x.key === 'ferritin')?.value).toBe(24)
    expect(r.find((x) => x.key === 'hb')?.value).toBe(15.2)
    expect(r.find((x) => x.key === 'vitd')?.value).toBe(41.5)
    expect(r.find((x) => x.key === 'tsh')?.value).toBe(1.8)
    expect(r.find((x) => x.key === 'ldl')?.value).toBe(128)
    expect(parseDate(t)).toBe('2026-11-12')
    expect(labFlag('Ferritin', 24)).toBe('low')
  })
})
