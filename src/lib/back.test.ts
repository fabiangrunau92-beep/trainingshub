import { expect, it, vi } from 'vitest'
import { useUi } from '../store/uiStore'
import { goBack, pushBack } from './back'

it('Zurück schließt nur das oberste Blatt, dann zur Startseite, dann aus der App', () => {
  const a = vi.fn()
  const b = vi.fn()
  const offA = pushBack(a)
  const offB = pushBack(b)
  useUi.getState().setTab('sleep')
  expect(goBack()).toBe(true)
  expect([a.mock.calls.length, b.mock.calls.length]).toEqual([0, 1])
  offB()
  expect(goBack()).toBe(true)
  expect(a).toHaveBeenCalledTimes(1)
  offA()
  expect(goBack()).toBe(true)
  expect(useUi.getState().tab).toBe('overview')
  expect(goBack()).toBe(false)
})
