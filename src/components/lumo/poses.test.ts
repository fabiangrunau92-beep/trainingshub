import { describe, expect, it } from 'vitest'
import { nerdArt } from './nerdArt'
import { POSES, poseFor } from './poses'
import { sceneOf } from './sportScene'

describe('Lumos Haltungen', () => {
  it('sind mindestens 120, davon 30 von der Seite, alle verschieden', () => {
    expect(POSES).toHaveLength(new Set(POSES.map((p) => p.id)).size)
    expect(POSES.length).toBeGreaterThanOrEqual(120)
    expect(POSES.filter((p) => p.side).length).toBeGreaterThanOrEqual(30)
    const art = POSES.map((p) => JSON.stringify(nerdArt(4, { face: 'happy', wear: 'own', hat: false, band: false, sick: false, pose: p })))
    expect(new Set(art).size).toBe(POSES.length)
  })
  it('lassen sich auf jeder Stufe ohne ungültige Zahlen zeichnen', () => {
    for (let s = 0; s < 12; s++) for (const p of POSES) expect(JSON.stringify(nerdArt(s, { face: 'happy', wear: 'own', hat: false, band: false, sick: false, pose: p })), `${s} ${p.id}`).not.toMatch(/NaN|undefined|null|Infinity/)
  })
  it('kommen alle ohne Szene vor, ohne Wiederholung solange neue passen', () => {
    const seen = new Set<string>()
    for (const mood of ['tired', 'sleepy', 'think', 'cheer', 'happy']) for (let i = 0; i < 150; i++) seen.add(poseFor(`t${i}`, mood).id)
    expect(seen.size).toBe(POSES.length)
    const a = Array.from({ length: 5 }, (_, i) => poseFor(`n${i}`, 'happy').id)
    expect(new Set(a).size).toBe(5)
  })
  it('passen zur Sportart', () => {
    for (const [type, tag] of [['Ride', 'ride'], ['VirtualRide', 'indoor'], ['Run', 'run'], ['Hike', 'walk'], ['OpenWaterSwim', 'water'], ['WeightTraining', 'gym']] as const)
      for (let i = 0; i < 12; i++) expect(poseFor(`${type}${i}`, 'happy', sceneOf(type)).tags, type).toContain(tag)
    for (let i = 0; i < 40; i++) expect(poseFor(`draussen${i}`, 'happy', sceneOf('Run')).tags).not.toContain('treadmill')
    expect(sceneOf('Ride', true)).toBe('indoor')
    expect(sceneOf('Other')).toBeUndefined()
  })
  it('bleiben von vorn, wenn ein Accessoire im Profil nicht passt', () => {
    for (let i = 0; i < 40; i++) expect(poseFor(`v${i}`, 'happy', undefined, false, false).side).toBeUndefined()
  })
})
