import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useUi } from './uiStore'

const at = (d: string) => vi.setSystemTime(new Date(d))
beforeEach(() => void vi.useFakeTimers())
afterEach(() => void vi.useRealTimers())

describe('Tageswechsel in der offenen App', () => {
  it('nimmt „heute“ mit, lässt einen gewählten früheren Tag aber stehen', () => {
    at('2027-01-01T23:50:00')
    useUi.getState().rollDay()
    useUi.getState().resetDate()
    at('2027-01-02T00:00:02')
    useUi.getState().rollDay()
    expect(useUi.getState().day).toBe('2027-01-02')
    expect(useUi.getState().date.getDate()).toBe(2)
    useUi.getState().shiftDate(-1)
    at('2027-01-03T08:00:00')
    useUi.getState().rollDay()
    expect(useUi.getState().day).toBe('2027-01-03')
    expect(useUi.getState().date.getDate()).toBe(1)
  })
})
