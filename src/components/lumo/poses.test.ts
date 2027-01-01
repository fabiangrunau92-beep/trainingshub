import { describe, expect, it } from 'vitest'
import { dress } from './kits'
import { nerdArt } from './nerdArt'
import { POSES, poseFor } from './poses'
import { sceneOf } from './sportScene'

describe('Lumos Haltungen', () => {
  it('sind mindestens 100, davon 40 von der Seite, alle verschieden', () => {
    expect(POSES).toHaveLength(new Set(POSES.map((p) => p.id)).size)
    expect(POSES.length).toBeGreaterThanOrEqual(100)
    expect(POSES.filter((p) => p.side).length).toBeGreaterThanOrEqual(40)
    const art = POSES.map((p) => p.room + JSON.stringify(nerdArt(4, { face: p.face ?? 'happy', wear: 'own', hat: false, band: false, sick: false, pose: p, kit: p.kit })))
    expect(new Set(art).size).toBe(POSES.length)
  })
  it('lassen sich auf jeder Stufe ohne ungültige Zahlen zeichnen', () => {
    for (let s = 0; s < 12; s++) for (const p of POSES) expect(JSON.stringify(nerdArt(s, { face: 'happy', wear: 'own', hat: false, band: false, sick: false, pose: p, kit: p.kit })), `${s} ${p.id}`).not.toMatch(/NaN|undefined|null|Infinity/)
  })
  it('kommen alle vor, ohne Wiederholung solange neue passen', () => {
    const seen = new Set<string>()
    for (const mood of ['tired', 'sleepy', 'think', 'cheer', 'happy', 'calm']) for (const sc of [undefined, 'bike', 'indoor', 'treadmill', 'walk', 'track', 'training', 'pool', 'ski', 'bed', 'home', 'doctor', 'office', 'church', 'podium', 'xmas', 'gym']) for (let i = 0; i < 40; i++) seen.add(poseFor(`t${i}`, mood, sc).id)
    expect(seen.size).toBe(POSES.length)
    const a = Array.from({ length: 5 }, (_, i) => poseFor(`n${i}`, 'happy').id)
    expect(new Set(a).size).toBe(5)
  })
  it('passen zur Sportart', () => {
    for (const [type, tag] of [['Ride', 'ride'], ['VirtualRide', 'indoor'], ['VirtualRun', 'treadmill'], ['Run', 'run'], ['Hike', 'walk'], ['OpenWaterSwim', 'water'], ['WeightTraining', 'gym']] as const)
      for (let i = 0; i < 12; i++) expect(poseFor(`${type}${i}`, 'happy', sceneOf(type)).tags, type).toContain(tag)
    for (let i = 0; i < 40; i++) expect(poseFor(`draussen${i}`, 'happy', sceneOf('Run')).tags).not.toContain('treadmill')
    expect(sceneOf('Ride', true)).toBe('indoor')
    expect(sceneOf('Other')).toBeUndefined()
  })
  it('haben eine stimmige Szene mit höchstens einem Gegenstand', () => {
    for (const p of POSES) {
      expect(p.kit && p.room, p.id).toBeTruthy()
      expect((p.props ?? []).filter((x) => x[1] === ':' && x !== 'L:dumbbell').length, p.id).toBeLessThanOrEqual(1)
      const bed = p.tags.includes('bed')
      expect(p.kit === 'sleep', p.id).toBe(bed)
    }
  })
  it('im Bett Schlafmütze, keine Brille und nichts Festliches', () => {
    for (const x of ['party', 'santa', 'umbrella', 'sunglasses', 'thermo'] as const) expect(dress('sleep', false, x)).toEqual({ outfit: 'nightcap', extra: 'none', wear: 'none' })
    expect(dress('ride', true, 'party').extra).toBe('none')
    expect(dress('casual', false, 'party').extra).toBe('party')
    expect(dress('casual', true, 'umbrella').extra).toBe('umbrella')
    expect(dress('casual', false, 'umbrella').extra).toBe('none')
  })
  it('bringen Bett und Sport nur, wenn die Szene dazu passt', () => {
    for (const m of ['happy', 'calm', 'cheer', 'think', 'tired', 'sleepy']) for (let i = 0; i < 40; i++) expect(['sleep', 'swim', 'winter', 'ride']).not.toContain(poseFor(`o${i}`, m).kit)
  })
})
