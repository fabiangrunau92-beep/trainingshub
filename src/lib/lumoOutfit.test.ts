import { describe, expect, it } from 'vitest'
import { lumoLook } from './lumoOutfit'

const wx = (temp: number, sky = 'cloud') => ({ temp, rain: 0, sky })
describe('Lumo zieht sich selbst an', () => {
  it('Krankheit geht vor Fest, Dienst und Wetter', () => {
    const rest = { festive: 'santa', nightDuty: true, wx: wx(0, 'rain') } as const
    expect(lumoLook('home', { phase: 'sick', ...rest }).extra).toBe('thermo')
    expect(lumoLook('sleep', { ill: true, ...rest }).extra).toBe('thermo')
    expect(lumoLook('home', rest).extra).toBe('santa')
  })
  it('Wetter nur draußen, auf dem Rad ohne Schirm, unter dem Helm ohne Mütze', () => {
    expect(lumoLook('home', { wx: wx(10, 'rain') }).extra).toBe('umbrella')
    expect(lumoLook('ride', { wx: wx(10, 'rain') }).extra).toBe('none')
    expect(lumoLook('sleep', { wx: wx(10, 'rain') }).extra).toBe('none')
    expect([lumoLook('run', { wx: wx(0) }).extra, lumoLook('ride', { wx: wx(0) }).extra]).toEqual(['beanie', 'scarf'])
  })
  it('Sonnenbrille nur am Tag, ohne Anlass nichts', () => {
    expect([lumoLook('home', { wx: wx(28, 'clear'), hour: 14 }).extra, lumoLook('home', { wx: wx(28, 'clear'), hour: 23 }).extra]).toEqual(['sunglasses', 'none'])
    expect(lumoLook('home', { wx: wx(12, 'clear'), hour: 14 }).extra).toBe('none')
    expect(lumoLook('home', { nightDuty: true }).extra).toBe('lantern')
  })
})
