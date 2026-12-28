import { describe, expect, it } from 'vitest'
import { byChapter, moveInChapters } from './chapters'

const of = (id: string) => ({ a1: 'a', a2: 'a', b1: 'b', b2: 'b' })[id]
describe('Themen einer Seite', () => {
  it('stellt Zusammengehöriges zusammen und verliert nichts', () => {
    const g = byChapter(['a1', 'b1', 'x', 'a2', 'b2'], of)
    expect(g).toEqual([{ id: 'a', ids: ['a1', 'a2'] }, { id: 'b', ids: ['b1', 'b2'] }, { id: '', ids: ['x'] }])
  })
  it('verschiebt innerhalb des Themas, am Rand das ganze Thema', () => {
    const ids = ['a1', 'a2', 'b1', 'b2']
    expect(moveInChapters(ids, 'a1', 1, of)).toEqual(['a2', 'a1', 'b1', 'b2'])
    expect(moveInChapters(ids, 'a2', 1, of)).toEqual(['b1', 'b2', 'a1', 'a2'])
    expect(moveInChapters(ids, 'a1', -1, of)).toEqual(ids)
  })
})
