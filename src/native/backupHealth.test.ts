import { expect, it } from 'vitest'
import { decrypt, encrypt } from './backup'
import { joinReads } from './health'

it('sichert auch große Datenmengen', async () => {
  const data = { 'fh-health': 'x'.repeat(400_000) }
  expect(await decrypt(await encrypt(data, 'k'), 'k')).toEqual(data)
})
it('nimmt an der Grenze abgeschnittene Tage aus dem zweiten Abruf', () => {
  const s = (d: number, h: number) => ({ startDate: new Date(2026, 11, d, h).toISOString() })
  const l = joinReads([s(1, 1), s(2, 1), s(2, 5), s(3, 1)], [s(24, 1), s(28, 6)])
  expect(l).toEqual([s(1, 1), s(2, 1), s(2, 5), s(24, 1), s(28, 6)])
})
