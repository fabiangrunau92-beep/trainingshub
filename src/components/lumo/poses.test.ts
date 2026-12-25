import { describe, expect, it } from 'vitest'
import { nerdArt } from './nerdArt'
import { POSES, poseFor } from './poses'

describe('Lumos Haltungen', () => {
  it('sind genau 100, alle verschieden', () => {
    expect(POSES).toHaveLength(100)
    expect(new Set(POSES.map((p) => p.id)).size).toBe(100)
    const art = POSES.map((p) => JSON.stringify(nerdArt(4, { face: 'happy', wear: 'own', hat: false, band: false, sick: false, pose: p })))
    expect(new Set(art).size).toBe(100)
  })
  it('lassen sich auf jeder Stufe ohne ungültige Zahlen zeichnen', () => {
    for (let s = 0; s < 12; s++) for (const p of POSES) expect(JSON.stringify(nerdArt(s, { face: 'happy', wear: 'own', hat: false, band: false, sick: false, pose: p })), `${s} ${p.id}`).not.toMatch(/NaN|undefined|null|Infinity/)
  })
  it('kommen alle ohne Szene vor, ohne Wiederholung solange neue passen', () => {
    const seen = new Set<string>()
    for (const mood of ['tired', 'sleepy', 'think', 'cheer', 'happy']) for (let i = 0; i < 100; i++) seen.add(poseFor(`t${i}`, mood).id)
    expect(seen.size).toBe(100)
    const a = Array.from({ length: 5 }, (_, i) => poseFor(`n${i}`, 'happy').id)
    expect(new Set(a).size).toBe(5)
  })
})
