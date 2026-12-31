import { describe, expect, it } from 'vitest'
import { judge } from './judge'
import { METRICS, WEEKLY } from './metrics'

const hist = Array.from({ length: 200 }, (_, i) => 50 + (i % 21) - 10) // 40…60
describe('Datentrainer-Einordnung', () => {
  it('HRV weit über dem eigenen Verlauf = Spitzenwert mit Begründung', () => {
    const j = judge(METRICS.hrv, 70, hist)!
    expect(j.level).toBe('top')
    expect(j.text).toMatch(/besser als an \d+ % der letzten 200 Tage/)
    expect(j.text.split('. ').length).toBeGreaterThanOrEqual(2)
  })
  it('Ruhepuls hoch = auffällig (niedriger ist besser)', () => {
    expect(judge(METRICS.rhr, 70, hist)!.level).toBe('bad')
  })
  it('Form (mittig gut) im üblichen Bereich = normal', () => {
    expect(judge(METRICS.tsb, 50, hist)!.level).toBe('normal')
  })
  it('nennt Wochen auch Wochen und den Abstand als eigene Zahl', () => {
    const j = judge(WEEKLY.wkN, 5, [1, 2, 2, 3, 2, 3, 2, 3], 'Wochen')!
    expect(j.text).toContain('% der letzten 8 Wochen')
    expect(j.text).not.toContain('Schnitt')
    expect(j.vs).toMatch(/zum Schnitt$/)
  })
  it('zu wenig Verlauf = im Aufbau', () => {
    expect(judge(METRICS.hrv, 50, [50, 51])!.level).toBe('new')
  })
  it('kein Wert = keine Einordnung', () => {
    expect(judge(METRICS.hrv, null, hist)).toBeNull()
  })
})
