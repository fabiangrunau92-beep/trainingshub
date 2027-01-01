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
  it('30-Tage-Schnitt nur aus den letzten 30 Kalendertagen', () => {
    const gaps = [...Array(24).fill(100), ...Array(60).fill(null), ...Array(6).fill(20)]
    expect(judge(METRICS.hrv, 20, gaps)!.vs).toBe('wie dein 30-Tage-Schnitt')
    expect(judge(METRICS.hrv, 20, gaps)!.text).not.toContain('Tendenz')
  })
  it('Schnitt 0 heißt nicht gleich', () => {
    expect(judge(METRICS.tsb, 20, Array(30).fill(0))!.vs).toBe('+20 zum 30-Tage-Schnitt')
  })
  it('Bedarf gedeckt und harte Einheit nur, wenn der Wert selbst es hergibt', () => {
    expect(judge(METRICS.sleepPct, 50, Array(30).fill(40))!.text).toContain('nicht gedeckt')
    expect(judge(METRICS.recovery, 20, Array(30).fill(10))!.text).not.toContain('harte')
    expect(judge(METRICS.sleepPct, 96, Array(30).fill(100))!.text).toContain('gut gedeckt')
  })
  it('kein Wert = keine Einordnung', () => {
    expect(judge(METRICS.hrv, null, hist)).toBeNull()
  })
  it('„Auffällig“ nur mit echtem Abstand, nicht allein nach Rang', () => {
    const calm = Array.from({ length: 365 }, (_, i) => 52 + [0, 1, -1, 0, 1, 0, -1][i % 7]) // 51…53
    const j = judge(METRICS.rhr, 54, calm)!
    expect(j.level).not.toBe('bad')
    expect(j.text).not.toContain('Infekt')
    expect(judge(METRICS.rhr, 57, calm)!.level).toBe('bad')
    const ef = judge(WEEKLY.ef, 1.3, Array.from({ length: 24 }, (_, i) => 1.31 + (i % 3) * 0.003), 'Einheiten')!
    expect([ef.level, ef.vs]).toEqual(['normal', 'wie dein Schnitt'])
    expect(ef.text).toContain('üblichen Bereich')
  })
})
