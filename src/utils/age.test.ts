import { expect, it } from 'vitest'
import { ageOn } from './age'

it('Alter: volle Jahre am Tag, eigenes Jahr hat Vorrang', () => {
  const p = { birthYear: 1990, birthDate: '1990-06-15' }
  expect(ageOn('2026-06-14', null, p)).toBe(35)
  expect(ageOn('2026-06-15', undefined, p)).toBe(36)
  expect(ageOn('2026-06-14', 1990, p)).toBe(35)
  expect(ageOn('2026-06-14', 1985, p)).toBe(41)
  // älterer Zwischenspeicher ohne Datum
  expect(ageOn('2026-06-14', null, { birthYear: 1990 })).toBe(36)
  expect(ageOn('2026-06-14', null, null)).toBeNull()
})
