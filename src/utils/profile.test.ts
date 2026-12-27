import { describe, expect, it } from 'vitest'
import type { DailyRow } from '../api/queries'
import { addDaysIso, type Activity } from './biometricsEngine'
import { gaps, profile, type ProfileInput } from './profile'

const T = '2026-06-30'
const act = (d: string, h: string, km: number, type = 'Ride', min = 60) => ({ id: d + h, date: d, start: `${d}T${h}:00`, type, name: '', durationSec: min * 60, distanceM: km * 1000, load: 40 }) as Activity
const row = (d: string, p: Partial<DailyRow> = {}) => ({ date: d, era: 0, recovery: 60, hrv: 40, rhr: 52, sleepH: 7, load: 0, steps: 8000, ...p }) as DailyRow
const rows = Array.from({ length: 365 }, (_, i) => row(addDaysIso(T, i - 364), { hrv: 40 + (i % 5), sleepH: 6.5 + (i % 3) / 2 }))
const base: ProfileInput = { today: T, acts: [], rows, shifts: [], covered: () => false, sleeps: [], feel: { days: 0, causes: [], course: null, topics: [] }, answers: [], now: Date.parse(T + 'T12:00:00') }
const ids = (i: ProfileInput) => profile(i).map((x) => x.id)

describe('Das weiß ich über dich', () => {
  const acts = Array.from({ length: 40 }, (_, i) => addDaysIso(T, -i * 7)).flatMap((d) => [act(d, '05:35', 23.2), act(d, '15:40', 24.2)])
  it('erkennt Pendelstrecken mit Uhrzeit', () => {
    const l = profile({ ...base, acts })
    expect(l.find((x) => x.id === 'rep-ride-0')?.t).toBe('Eine Strecke von rund 23 km bist du 40-mal gefahren, meist gegen 5:35 Uhr.')
    expect(l.find((x) => x.id === 'rep-ride-1')?.t).toContain('24 km')
    expect(l.find((x) => x.id === 'mix')?.t).toBe('Dein Sport ist Radfahren: 100 % deiner Trainingszeit.')
  })
  it('eigener Normalbereich nur mit genug Werten', () => {
    expect(ids(base)).toEqual(expect.arrayContaining(['n-sleep', 'n-hrv', 'n-rhr']))
    expect(ids({ ...base, rows: rows.slice(-10) })).toEqual([])
  })
  it('Jahreszeit nur, wenn jedes Jahr dieselbe Richtung zeigt', () => {
    const y = (n: number, s: number, w: number) => [act(`${n}-07-01`, '10:00', 30, 'Ride', s * 60), act(`${n}-01-10`, '10:00', 30, 'Ride', w * 60)]
    expect(profile({ ...base, acts: [...y(2024, 60, 20), ...y(2025, 90, 30)] }).find((x) => x.id === 'season')?.t).toContain('Sommersportler')
    expect(ids({ ...base, acts: [...y(2024, 60, 20), ...y(2025, 20, 60)] })).not.toContain('season')
  })
  it('zufällige Schwankung ergibt keinen Unterschied', () => expect(profile(base).filter((x) => x.kind === 'diff')).toEqual([]))
  it('sagt, was noch fehlt', () => {
    expect(gaps(base).map((x) => x.t)).toEqual(['Was dein Gefühl hebt oder drückt', 'Wie Dienste auf dich wirken', 'Zusammenhänge bei Schmerzen', 'Zusammenhänge bei Stress'])
    expect(gaps({ ...base, feel: { ...base.feel, days: 20 } })[0].t).not.toContain('Gefühl')
  })
})
