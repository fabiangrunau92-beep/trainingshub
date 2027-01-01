import { expect, it } from 'vitest'
import type { Activity } from '../utils/biometricsEngine'
import { earlyWake } from './energyInput'

const act = (t: string) => ({ start: `2026-12-10T${t}:00`, durationSec: 3600 }) as Activity
it('geschätzte Aufstehzeit: frühe Einheit zieht sie vor, Nachtfahrt nicht', () => {
  expect(earlyWake(420, [act('06:00'), act('18:00')])).toBe(360)
  expect(earlyWake(420, [act('00:30')])).toBe(420)
  expect(earlyWake(420, [])).toBe(420)
})
