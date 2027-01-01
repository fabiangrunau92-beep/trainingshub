import { describe, expect, it } from 'vitest'
import { emptyEntry, HABITS, type HabitKey, type JournalEntry } from '../store/journalStore'
import { addDaysIso } from './biometricsEngine'
import { REGULAR, type Ask } from './feelAsk'
import { chatThemes, habitOf, learnedLine, morningAsks, PAUSE, type MorningInput } from './morningAsk'

const D = '2026-12-20', NOW = new Date(`${D}T08:00:00`).getTime()
const inp = (p: Partial<MorningInput> = {}): MorningInput => ({ day: D, now: NOW, entries: {}, sleepPct: 95, hrvZ: 0, loadBefore: 0, trained: false, asks: [], chat: [], impact: [], ...p })
const ids = (p?: Partial<MorningInput>) => morningAsks(inp(p)).map((x) => x.id)
const past = (n: number, f: (k: number) => Partial<JournalEntry>) => Object.fromEntries(Array.from({ length: n }, (_, k) => [addDaysIso(D, k - n), { ...emptyEntry, ...f(k) }]))
const you = (text: string, ago = 1) => ({ t: NOW - ago * 864e5, by: 'you', text })
const all = (v: (k: HabitKey) => 0 | 1) => Object.fromEntries(HABITS.map((h) => [h.key, v(h.key)]))

describe('Morgen-Abfrage', () => {
  it('fragt am Anfang alles, was noch zu lernen ist, nach dem Essen nur mit Training, heute nur einmal', () => {
    expect(ids()).toHaveLength(HABITS.length - 1)
    expect(ids()).not.toContain('refuel')
    expect(ids({ trained: true })).toHaveLength(HABITS.length)
    expect(ids({ entries: { [D]: { ...emptyEntry, shown: [] } } })).toEqual([])
  })
  it('richtet sich nach Schlaf, HRV und Training', () => {
    expect(ids({ sleepPct: 60 }).slice(0, 3)).toEqual(['woken', 'screenLate', 'lateCaffeine'])
    expect(morningAsks(inp({ hrvZ: -1.4 }))[0]).toMatchObject({ id: 'alcohol', why: 'Deine HRV ist niedriger als sonst.' })
    expect(ids({ loadBefore: 90, trained: true })[0]).toBe('refuel')
  })
  it('greift eigene Fragen an den Coach auf, aber nicht ewig und nicht seine Antworten', () => {
    expect(morningAsks(inp({ chat: [you('Warum schlafe ich so schlecht?')] }))[0]).toMatchObject({ id: 'screenLate', why: 'Weil du zuletzt beim Coach nach Schlaf gefragt hast.' })
    expect(chatThemes([you('Mein Schlaf?', 9), { ...you('Dein Schlaf'), by: 'coach' }], NOW)).toEqual([])
    expect(chatThemes([you('Ist das interessant?'), you('Was war mein Tempo in Essenheim?')], NOW)).toEqual([])
  })
  it('Nachfragen zum Körper nur mit Anlass, dann alle', () => {
    const asks: Ask[] = [{ id: 'pain', q: 'Weh?', why: 'Gestern.' }, { id: 'stress', q: 'Stress?', why: 'HRV.' }, { id: 'mood', q: 'Stimmung?', why: REGULAR }, { id: 'ill', q: 'Krank?', why: 'HRV.' }]
    expect(ids({ asks }).filter((x) => ['pain', 'stress', 'mood', 'ill'].includes(x))).toEqual(['pain', 'ill'])
    expect(ids({ asks, chat: [you('Ich habe viel Stress')] })).toContain('mood')
  })
  it('wird kürzer: Geklärtes kommt nur mit Anlass oder nach einer Pause wieder', () => {
    const entries = past(12, (k) => ({ shown: HABITS.map((h) => h.key), asked: all((h) => (h === 'mobility' && k % 4 === 0 ? 1 : 0)) }))
    const impact = [{ key: 'mobility' as const, label: '', withN: 3, withoutN: 9, delta: null, clear: false }]
    expect(ids({ entries, impact })).toEqual(['mobility'])
    expect(ids({ entries, impact: [{ ...impact[0], clear: true }] })).toEqual([])
    expect(ids({ entries, impact, hrvZ: -1.4 }).slice(0, 2)).toEqual(['alcohol', 'lateMeal'])
    expect(ids({ entries, impact, day: addDaysIso(D, PAUSE - 1) })).toHaveLength(HABITS.length - 1)
  })
  it('dreimal offen gelassen: ohne Anlass Pause', () => {
    const entries = past(3, () => ({ shown: ['alcohol'] as HabitKey[], asked: {} }))
    expect(ids({ entries })).not.toContain('alcohol')
    expect(ids({ entries, hrvZ: -1.4 })).toContain('alcohol')
  })
  it('offen gelassen ist kein Nein', () => {
    expect(habitOf({ ...emptyEntry, shown: ['nap'], asked: { alcohol: 0 } }, 'nap')).toBeNull()
    expect(habitOf({ ...emptyEntry, shown: ['alcohol'], asked: { alcohol: 0 } }, 'alcohol')).toBe(false)
    expect(habitOf({ ...emptyEntry, evening: 1, alcohol: true }, 'alcohol')).toBe(true)
  })
  it('sagt ein klares Ergebnis zuerst, sonst den Stand', () => {
    const a = { key: 'alcohol' as const, label: 'Alkohol', withN: 6, withoutN: 9, delta: -12, clear: true }, n = { key: 'nap' as const, label: 'Tagsüber geschlafen', withN: 1, withoutN: 4, delta: null, clear: false }
    expect(learnedLine(['alcohol', 'nap'], [a, n])).toContain('12 Punkte niedriger')
    expect(learnedLine(['nap'], [a, n])).toContain('1-mal Ja und 4-mal Nein')
    expect(learnedLine([], [a])).toBeNull()
  })
})
