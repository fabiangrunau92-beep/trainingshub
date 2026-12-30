import { expect, it } from 'vitest'
import { nb } from './nb'

it('hält Zahl und Einheit zusammen und lässt anderes in Ruhe', () => {
  expect(nb('noch höchstens 1 km drin, 43 % mehr')).toBe('noch höchstens 1\u00a0km drin, 43\u00a0% mehr')
  expect(nb('um 7:32 h bei 8 °C')).toBe('um 7:32\u00a0h bei 8\u00a0°C')
  expect(nb('6 Dienste, 3 kmh, 5 mal')).toBe('6 Dienste, 3 kmh, 5 mal')
})
