import { expect, it } from 'vitest'
import { parseNum, within } from './num'

it('liest deutsche Zahlen', () => {
  for (const [t, v] of [['84,2', 84.2], ['84.2', 84.2], ['1.200', 1200], ['1.200,5', 1200.5], ['1,234.5', 1234.5], ['0,9', 0.9], ['0.125', 0.125], [' 2 400 ', 2400], ['7,', 7]] as const) expect(parseNum(t), t).toBe(v)
  for (const t of ['', 'abc', '1,2,3', '12kg', '-']) expect(parseNum(t), t).toBeNull()
  expect(within(1.2, [50, 15000])).toBe(false)
})
