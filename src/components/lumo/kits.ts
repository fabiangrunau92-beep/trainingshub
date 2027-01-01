/** Kleidung je Szene: genau ein stimmiger Satz statt vieler Einzelteile. Ohne Satz trägt Lumo den Laborkittel seiner Stufe. */
import type { Extra, Outfit } from '../../lib/lumoOutfit'
import type { Eyewear } from './nerdArt'
import { BLUE, NAVY, RED, SK, SKD } from './nerdDraw'

export type KitId = 'coat' | 'casual' | 'sport' | 'ride' | 'swim' | 'winter' | 'sleep'
interface Kit {
  top: string
  /** Kragen, Nähte */
  trim: string
  sleeve: string
  cuff: string
  pants: string
  /** kurze Hose */
  short: boolean
}
const GREY = '#7f8db0'
export const KITS: Record<KitId, Kit> = {
  coat: { top: '#f7f9ff', trim: '#cfd9ec', sleeve: '#f7f9ff', cuff: '#f7f9ff', pants: NAVY, short: false },
  casual: { top: '#5f9182', trim: '#487366', sleeve: '#5f9182', cuff: '#5f9182', pants: NAVY, short: false },
  sport: { top: BLUE, trim: '#3c74bd', sleeve: SK, cuff: SK, pants: NAVY, short: true },
  ride: { top: RED, trim: '#a8405a', sleeve: RED, cuff: SK, pants: '#262c44', short: true },
  swim: { top: SK, trim: SKD, sleeve: SK, cuff: SK, pants: BLUE, short: true },
  winter: { top: '#3f6fb5', trim: RED, sleeve: '#3f6fb5', cuff: '#3f6fb5', pants: NAVY, short: false },
  sleep: { top: GREY, trim: '#a9b5d3', sleeve: GREY, cuff: GREY, pants: GREY, short: false },
}

/** Was zu einer Szene dazukommen darf: Wetter nur draußen zu Fuß, Festliches nur im Alltag, im Bett und beim Sport nichts. */
const WEATHER: readonly Extra[] = ['umbrella', 'beanie', 'scarf', 'sunglasses']
const FESTIVE: readonly Extra[] = ['party', 'santa']
export function dress(kit: KitId, outdoor: boolean, extra: Extra): { outfit: Outfit | 'none'; extra: Extra; wear: Eyewear } {
  const wear: Eyewear = kit === 'sleep' ? 'none' : kit === 'swim' ? 'swim' : 'own'
  const daily = kit === 'casual' || kit === 'coat'
  const ok = (kit === 'casual' && outdoor && WEATHER.includes(extra)) || (daily && !outdoor && FESTIVE.includes(extra))
  const outfit = kit === 'sleep' ? 'nightcap' : kit === 'ride' ? 'helmet' : kit === 'sport' ? 'headband' : 'none'
  return { outfit, wear: ok && extra === 'sunglasses' ? 'sun' : wear, extra: kit === 'winter' ? 'beanie' : ok ? extra : 'none' }
}
