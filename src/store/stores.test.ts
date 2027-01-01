import { beforeEach, describe, expect, it, vi } from 'vitest'
import { onOpenUi, openUi } from '../native/bus'
import { clockMin } from '../utils/shifts'
import { scaleFor } from '../widgets/render'
import { useFeelLog } from './feelStore'
import { emptyEntry, useJournal } from './journalStore'
import { useStabi } from './stabiStore'

const at = (h: number) => new Date(2027, 0, 12, h).getTime()
const D = '2027-01-12'
const feeling = () => useJournal.getState().entries[D]?.feeling ?? null
describe('Gefühl und Journal', () => {
  beforeEach(() => {
    useFeelLog.setState({ log: [] })
    useJournal.setState({ entries: {} })
  })
  it('eigene Bewertung am Morgen bleibt bei einer Eingabe am Nachmittag', () => {
    useJournal.getState().save(D, { ...emptyEntry, feeling: 4 })
    useFeelLog.getState().add({ t: at(15), k: 'tired' })
    expect(feeling()).toBe(4)
  })
  it('übernommene Eingabe verschwindet mit dem Löschen', () => {
    useFeelLog.getState().add({ t: at(8), k: 'good' })
    expect(feeling()).not.toBeNull()
    useFeelLog.getState().remove(at(8))
    expect(feeling()).toBeNull()
  })
})
it('Stabi: Zähler läuft über den gespeicherten Verlauf hinaus', () => {
  useStabi.setState({ done: Array(4000).fill({ date: D, focus: 'hip' }), total: undefined })
  useStabi.getState().add({ date: D, focus: 'hip' })
  useStabi.getState().add({ date: D, focus: 'hip', part: true })
  expect([useStabi.getState().done.length, useStabi.getState().total]).toEqual([4000, 4001])
})
it('Link beim Kaltstart kommt an, sobald die Seite da ist, und nur einmal', () => {
  const fn = vi.fn()
  openUi('goals')
  onOpenUi('goals', fn)()
  onOpenUi('goals', fn)
  expect(fn).toHaveBeenCalledTimes(1)
  openUi('goals')
  expect(fn).toHaveBeenCalledTimes(2)
})
it('Uhrzeit am Tag der Zeitumstellung, auch nach Mitternacht', () => {
  expect(clockMin(new Date(2026, 2, 29, 7, 30).getTime(), '2026-03-29')).toBe(450)
  expect(clockMin(new Date(2026, 2, 29, 1, 0).getTime(), '2026-03-28')).toBe(1500)
})
it('Widget-Bild bleibt unter der Grenze von Android', () => {
  for (const [w, h] of [[800, 800], [800, 1600]]) expect((w * h * scaleFor(w, h, 720 * 1280) ** 2) / (720 * 1280)).toBeLessThan(1.5)
  expect(scaleFor(400, 400, 1080 * 2400)).toBe(2)
})
