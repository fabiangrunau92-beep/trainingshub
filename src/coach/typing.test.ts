import { expect, it } from 'vitest'
import { PAUSE, typed, typeMs } from './typing'

it('schreibt ganze Wörter, erst nach der Denkpause, am Ende alles', () => {
  const s = 'Heute passt eine lockere Runde.'
  expect(typed(s, 0)).toBe(0)
  expect(typed(s, PAUSE - 1)).toBe(0)
  let before = 0
  for (let t = PAUSE; t <= typeMs(s); t += 16) {
    const n = typed(s, t)
    expect(n).toBeGreaterThanOrEqual(before)
    expect(n === s.length || s[n - 1] === ' ').toBe(true)
    before = n
  }
  expect(typed(s, typeMs(s))).toBe(s.length)
})
it('dauert auch bei langen Antworten höchstens gut drei Sekunden', () => {
  expect(typeMs('Wort '.repeat(300))).toBeLessThanOrEqual(3200)
  expect(typed('', 5000)).toBe(0)
})
