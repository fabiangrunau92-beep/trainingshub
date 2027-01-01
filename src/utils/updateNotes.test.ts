import { describe, expect, it } from 'vitest'
import { notesSince, sameVersion, type UpdateCommit } from './updateNotes'

// e = Merge aus d (Hauptzweig) und c (Nebenzweig), beide ab b
const C: UpdateCommit[] = [
  { h: 'eeeeeeeeeeee', p: ['dddddddddddd', 'cccccccccccc'], t: [] },
  { h: 'dddddddddddd', p: ['bbbbbbbbbbbb'], t: ['D'] },
  { h: 'cccccccccccc', p: ['bbbbbbbbbbbb'], t: ['C1', 'C2'], n: 1 },
  { h: 'bbbbbbbbbbbb', p: ['aaaaaaaaaaaa'], t: ['B'] },
]

describe('Das ist neu', () => {
  it('zeigt nur, was seit der installierten Version dazukam', () => {
    expect(notesSince(C, 'bbbbbbb')).toEqual({ items: ['D', 'C1', 'C2'], exact: true, native: true })
  })
  it('zählt über Merges hinweg nur Fehlendes', () => {
    expect(notesSince(C, 'ddddddd')).toEqual({ items: ['C1', 'C2'], exact: true, native: true })
    expect(notesSince(C, 'ccccccc')).toEqual({ items: ['D'], exact: true, native: false })
    expect(notesSince(C, 'eeeeeee').items).toEqual([])
  })
  it('unbekannte Version: letzte Änderungen', () => {
    expect(notesSince(C, 'dev')).toEqual({ items: ['D', 'C1', 'C2', 'B'], exact: false, native: false })
  })
  it('ältere Version als die Liste: APK-Hinweis bleibt', () => expect(notesSince(C, '1234567')).toMatchObject({ exact: false, native: true }))
  it('vergleicht kurze und lange Kürzel', () => {
    expect(sameVersion('09bd174', '09bd17441aa0')).toBe(true)
    expect(sameVersion('09bd174', '4ebe4b1')).toBe(false)
    expect(sameVersion('', '4ebe4b1')).toBe(false)
  })
})
