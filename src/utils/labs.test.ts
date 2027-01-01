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
    expect(parseDate(t, '2026-12-29')).toBe('2026-11-12')
    expect(labFlag('Ferritin', 24)).toBe('low')
    expect(r.find((x) => x.key === 'chol')).toBeUndefined()
  })
  it('hält Gesamtcholesterin, LDL, HDL und Quotienten auseinander', () => {
    const r = parseLabs('LDL/HDL-Quotient 2,1\nHDL-Cholesterin 55 mg/dl\nLDL-Cholesterin 128 mg/dl\nCholesterin gesamt 190 mg/dl\nCK-MB 12 U/l')
    expect(Object.fromEntries(r.map((x) => [x.key, x.value]))).toEqual({ hdl: 55, ldl: 128, chol: 190 })
  })
  it('rechnet andere Einheiten um', () => {
    const r = parseLabs('Vitamin D 75 nmol/l\nHämoglobin 9,3 mmol/l\nCholesterin 5,0 mmol/l\nKreatinin 88 µmol/l')
    expect(Object.fromEntries(r.map((x) => [x.key, x.value]))).toEqual({ vitd: 30.05, hb: 14.98, chol: 193.35, crea: 1 })
  })
  it('nimmt nie Referenz, Grenze oder fremde Einheit als Messwert', () => {
    const v = (t: string) => parseLabs(t)[0]?.value ?? null
    expect(v('Ferritin (Referenz 30 bis 300) 80 ng/ml')).toBe(80)
    expect(v('Ferritin 30 - 300 80 ng/ml')).toBe(80)
    expect(v('Ferritin 80 µg/l (30 - 300)')).toBe(80)
    expect(v('CRP >5 mg/l')).toBeNull()
    expect(v('CRP 0,8 mg / dl')).toBe(8)
    expect(v('Magnesium 2 mg/dl')).toBe(0.82)
    expect(v('Harnsäure 5 mmol/mol')).toBe(5)
    expect(v('LDL 3 µg/l')).toBeLessThan(0.01)
    expect(v('Ferritin 80 nmol/l')).toBeNull()
  })
  it('kein Datum, das es nicht gibt', () => expect(parseDate('31.02.2026', '2026-12-29')).toBeNull())
  it('nimmt das Befunddatum, nicht das Geburtsdatum oder die Zukunft', () => {
    expect(parseDate('geb. 03.05.1990\nEingang 11.11.2026\nBefund 12.11.2026\nKontrolle 01.03.2027', '2026-12-29')).toBe('2026-11-12')
    expect(parseDate('ohne Datum', '2026-12-29')).toBeNull()
  })
})
