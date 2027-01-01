import { describe, expect, it } from 'vitest'
import { bedtime, deltaIfBed } from './sleepPlan'
import { caffeineAt, CAF_SLEEP_MG, lastCoffeeBefore } from './science'

describe('Bettzeit', () => {
  const wake = ['', '07:00', '07:00', '07:00', '07:00', '07:00', '']
  it('freier Tag mit Schlafschuld: der Zusatzschlaf steckt wirklich im Plan', () => {
    const b = bedtime(wake, 0, 8, 3)
    expect(b).toMatchObject({ wakeMin: 480, sleepInMin: 60, paybackMin: 60 })
    expect(deltaIfBed(b, b.bedMin)).toBe(1)
  })
  it('ohne Schuld genau der Bedarf', () => { const b = bedtime(wake, 0, 8, 0); expect(deltaIfBed(b, b.bedMin)).toBe(0) })
  it('letzter Kaffee hält die eigene Grenze ein', () => {
    const bed = 1e12
    expect(caffeineAt([{ t: lastCoffeeBefore(bed), mg: 80 }], bed)).toBeLessThanOrEqual(CAF_SLEEP_MG + 1e-6)
  })
})
