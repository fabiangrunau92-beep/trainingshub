import { describe, expect, it } from 'vitest'
import type { Shift } from '../utils/shifts'
import { planNotices, type PlanInput } from './notifyPlan'

const ms = (d: number, h: number, m = 0) => new Date(2027, 0, d, h, m).getTime()
const night = (d: number): Shift => ({ day: `2027-01-${String(d).padStart(2, '0')}`, kind: 'nacht', title: 'Nachtdienst', start: ms(d, 20), end: ms(d + 1, 6) })
const early = (d: number): Shift => ({ day: `2027-01-${String(d).padStart(2, '0')}`, kind: 'frueh', title: 'Frühdienst', start: ms(d, 6), end: ms(d, 14) })
const all = { morning: true, bedtime: true, restday: true, challenge: true, limit: true, nudge: true, weekly: true, goal: true }
const input = (p: Partial<PlanInput>): PlanInput => ({
  now: new Date(2027, 0, 12, 12), // Dienstag
  n: { on: true, kinds: all as PlanInput['n']['kinds'], bedLead: 30, quietFrom: '22:00', quietTo: '07:00' },
  t: { balanceH: 0, paybackMin: 0, targetH: 8 },
  wake: ['', '07:00', '07:00', '07:00', '07:00', '07:00', ''],
  sh: { shifts: [], granted: true, from: '2026-12-20', to: '2027-02-10' },
  sleepGoal: 8, data: null, rows: [], rest: false, challenges: [], goals: [], phase: null, ...p,
})
const bed = (l: ReturnType<typeof planNotices>) => l.filter((x) => x.id >= 199 && x.id < 300)
const sh = (shifts: Shift[]) => ({ shifts, granted: true, from: '2026-12-20', to: '2027-02-10' })

describe('Hinweise nach Dienstplan', () => {
  it('schickt am Abend eines Nachtdienstes nicht ins Bett', () => {
    const l = bed(planNotices(input({ sh: sh([night(12)]) })))
    expect(l.some((x) => x.at.getDate() === 12)).toBe(false)
    expect(l.some((x) => x.at.getDate() === 13)).toBe(true)
  })
  it('rechnet die Bettzeit vor einem Frühdienst nach dem Dienstbeginn', () => {
    const l = bed(planNotices(input({ sh: sh([early(13)]) })))
    // Dienst 6:00, Aufstehen 5:00, 8 h Schlaf + 15 min: Bett 20:45, Hinweis 20:15
    expect(l[0].at).toEqual(new Date(2027, 0, 12, 20, 15))
  })
  it('weckt nicht aus dem Tagschlaf nach einem Nachtdienst', () => {
    const now = new Date(2027, 0, 12, 5)
    const l = planNotices(input({ now, rest: true, sh: sh([night(11)]) }))
    // Dienstende 6:00, Bett 6:45, 8 h + 15 min: auf um 15:00
    expect(l.find((x) => x.id === 500)!.at).toEqual(new Date(2027, 0, 12, 15, 30))
  })
  it('behält kurz nach Mitternacht die Bettzeit von diesem Abend', () => {
    // Dienst 11:00, Aufstehen 10:00, Bett 1:45, Hinweis 1:15
    const late: Shift = { ...early(13), start: ms(13, 11), end: ms(13, 19), kind: 'spaet' }
    const wake = ['', '09:30', '09:30', '09:30', '09:30', '09:30', '']
    const l = bed(planNotices(input({ now: new Date(2027, 0, 13, 0, 10), wake, sh: sh([late]) })))
    expect(l[0].at).toEqual(new Date(2027, 0, 13, 1, 15))
  })
})

describe('Tage zählen', () => {
  it('Bettzeit am Mittag gehört zum Folgetag', () => {
    const l = bed(planNotices(input({ now: new Date(2027, 0, 12, 10), wake: ['', '07:00', '07:00', '21:00', '07:00', '07:00', ''], sh: { ...sh([]), granted: false } })))
    expect(l[0].at).toEqual(new Date(2027, 0, 13, 12, 15))
  })
  it('Trainingspause hängt nicht von der Uhrzeit ab', () => {
    const data = { wellness: [], activities: [{ id: 'a', date: '2027-01-09', start: '2027-01-09T10:00:00', type: 'Run' }] } as unknown as PlanInput['data']
    for (const h of [0, 12]) expect(planNotices(input({ now: new Date(2027, 0, 12, h, 30), data })).find((x) => x.id === 700)!.at).toEqual(new Date(2027, 0, 12, 17))
  })
})

describe('Wochentage', () => {
  it('plant am Sonntag nach 19 Uhr den nächsten Rückblick', () => {
    const l = planNotices(input({ now: new Date(2027, 0, 17, 20) }))
    expect(l.find((x) => x.id === 300)!.at).toEqual(new Date(2027, 0, 24, 19))
  })
  it('behält am Montagmorgen den Hinweis zum Ziel und nimmt das nächste offene Ziel', () => {
    const goals = [{ id: 'a', name: 'Alt', date: '2026-10-01' }, { id: 'b', name: 'Marathon', date: '2027-04-11' }] as PlanInput['goals']
    const g = planNotices(input({ now: new Date(2027, 0, 11, 6), goals })).find((x) => x.id === 800)!
    expect(g.title).toBe('Marathon')
    expect(g.at).toEqual(new Date(2027, 0, 11, 7, 30))
  })
})
