import { describe, expect, it } from 'vitest'
import { toWellness } from '../api/intervals'
import { daySteps, decodeSteps } from './stepCode'

const field = (o: Record<number, number>) => Array.from({ length: 24 }, (_, h) => (o[h] ? o[h].toString(16).padStart(4, '0') : '----')).join('')

describe('Schritte vom anderen Handy', () => {
  it('liest das Format der Zepp-Brücke', () => {
    // gleicher Text wie in RulesTest.java
    expect(decodeSteps('----'.repeat(8) + '04d2' + '----'.repeat(15))?.[8]).toBe(1234)
    expect(decodeSteps('----'.repeat(24))).toBeNull()
    expect(decodeSteps('Unsinn')).toBeNull()
  })
  it('ersetzt den veralteten Stand vom Morgen, aber nie einen höheren Wert', () => {
    expect(toWellness({ id: '2027-01-01', steps: 200, FhSchritte: field({ 9: 3000, 14: 5000 }) })?.steps).toBe(8000)
    expect(daySteps(9000, field({ 9: 3000 }))).toBe(9000)
    expect(daySteps(null, field({ 9: 3000 }))).toBe(3000)
  })
  it('ohne das Feld bleibt alles wie bisher', () => {
    expect(daySteps(200, undefined)).toBe(200)
    expect(daySteps(null, undefined)).toBeNull()
  })
})
