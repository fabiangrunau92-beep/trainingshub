import type { PhaseKind } from '../store/extrasStore'
import type { LumoContext } from './lumo'
import { easter } from './faith'

export type Outfit = 'headband' | 'helmet' | 'nightcap' | 'towel' | 'medal' | 'cap'
export type Extra = Extra2 | 'none' | 'sunglasses' | 'party' | 'bowtie' | 'headphones' | 'flower' | 'scarf' | 'balloon' | 'bottle' | 'santa' | 'egg' | 'leaf' | 'umbrella' | 'thermo' | 'bandage' | 'halo' | 'suitcase'
/** Accessoires mit Namen für die Prüfansicht ?lumoextras */
export const EXTRA2_META = {
  crown: 'Krone',
  nerd: 'Hornbrille',
  monocle: 'Monokel',
  mustache: 'Schnurrbart',
  bandana: 'Bandana',
  beanie: 'Wollmütze',
  cowboy: 'Cowboyhut',
  eyepatch: 'Augenklappe',
  skigoggles: 'Skibrille',
  swimgoggles: 'Schwimmbrille',
  earmuffs: 'Ohrenschützer',
  cape: 'Heldenumhang',
  backpack: 'Rucksack',
  wand: 'Sternenstab',
  heartballoon: 'Herzballon',
  coffee: 'Kaffeebecher',
  bible: 'Bibel',
  guitar: 'Gitarre',
  mic: 'Mikrofon',
  camera: 'Kamera',
  stopwatch: 'Stoppuhr',
  dumbbell: 'Hantel',
  trophy: 'Pokal',
  flag: 'Fähnchen',
  kite: 'Drachen',
  rose: 'Rose',
  sunflower: 'Sonnenblume',
  clover: 'Kleeblatt',
  bee: 'Hummel-Freund',
  butterfly: 'Schmetterling',
  gum: 'Kaugummiblase',
  lantern: 'Laterne',
} as const satisfies Record<string, string>
export type Extra2 = keyof typeof EXTRA2_META
export const EXTRA2_IDS = Object.keys(EXTRA2_META) as Extra2[]

/** Umgebung: Jahreszeit-Effekt um Lumo */
export type Ambient = 'none' | 'snow' | 'petals' | 'leaves' | 'sun' | 'stars' | 'rain' | 'storm'

const BY_CTX: Record<LumoContext, Outfit> = {
  home: 'headband',
  sleep: 'nightcap',
  recovery: 'towel',
  training: 'cap',
  run: 'headband',
  ride: 'helmet',
  league: 'medal',
  fitness: 'medal',
}
export const EXTRAS: Extra[] = ['sunglasses', 'party', 'bowtie', 'headphones', 'flower', 'scarf', 'balloon', 'bottle', ...EXTRA2_IDS]
/** alle Accessoires der Prüfansicht; gewählt wird nicht mehr, Lumo zieht sich selbst passend an (lumoLook) */
export const WARDROBE: Extra[] = [...EXTRAS, 'leaf', 'umbrella', 'santa']
export const EXTRA_LABEL: Record<Extra, string> = {
  ...(Object.fromEntries(EXTRA2_IDS.map((k) => [k, EXTRA2_META[k]])) as Record<Extra2, string>), none: 'Ohne', santa: 'Weihnachtsmütze', thermo: 'Fieberthermometer', bandage: 'Pflaster', halo: 'Heiligenschein', suitcase: 'Koffer', egg: 'Osterei', leaf: 'Herbstblatt', umbrella: 'Schirm', sunglasses: 'Sonnenbrille', party: 'Partyhut', bowtie: 'Fliege', headphones: 'Kopfhörer', flower: 'Blume', scarf: 'Schal', balloon: 'Ballon', bottle: 'Trinkflasche' }
/** Feste und Jahreszeiten: Weihnachten, Silvester, Ostern; Schnee, Blüten, Laub, Sommersonne */
export function season(date: string): { festive: Extra | null; ambient: Ambient; name: string | null } {
  const m = +date.slice(5, 7)
  const d = +date.slice(8, 10)
  const y = +date.slice(0, 4)
  const e = new Date(easter(y) + 'T12:00:00Z').getTime()
  const t = new Date(date + 'T12:00:00Z').getTime()
  const de = Math.round((t - e) / 864e5)
  if (m === 12 && d >= 24 && d <= 26) return { festive: 'santa', ambient: 'snow', name: 'Frohe Weihnachten' }
  if ((m === 12 && d === 31) || (m === 1 && d === 1)) return { festive: 'party', ambient: 'stars', name: 'Gutes neues Jahr' }
  if (de >= -2 && de <= 1) return { festive: 'egg', ambient: 'petals', name: de === 0 ? 'Frohe Ostern – er ist auferstanden' : de < 0 ? 'Karwoche' : 'Ostermontag' }
  const ambient: Ambient = m === 12 || m <= 2 ? 'snow' : m <= 5 ? 'petals' : m <= 8 ? 'sun' : 'leaves'
  return { festive: null, ambient, name: null }
}

export interface LookNow {
  /** eingetragene Phase (krank, verletzt, Urlaub …) */
  phase?: PhaseKind | null
  /** heute beim Coach deutliche Krankheitszeichen angegeben */
  ill?: boolean
  festive?: Extra | null
  /** Nachtdienst heute Abend oder gerade */
  nightDuty?: boolean
  wx?: { temp: number; rain: number; sky: string } | null
  hour?: number
}
const PHASE_EXTRA: Partial<Record<PhaseKind, Extra>> = { sick: 'thermo', injured: 'bandage', rest: 'halo', vacation: 'sunglasses', travel: 'suitcase', stress: 'headphones', taper: 'flower' }
const OUTSIDE: LumoContext[] = ['home', 'training', 'run', 'ride']
/** Mütze und Sonnenbrille: eigene Schwellen in °C */
const COLD = 4
const HOT = 24

/** Lumo zieht sich selbst an: zuerst, was dich gerade betrifft, dann Feste, Nachtdienst und Wetter; sonst schlicht */
export function lumoLook(ctx: LumoContext, n: LookNow = {}): { outfit: Outfit; extra: Extra } {
  const outfit = BY_CTX[ctx]
  const wear = (extra: Extra) => ({ outfit, extra })
  if (n.phase && PHASE_EXTRA[n.phase]) return wear(PHASE_EXTRA[n.phase]!)
  if (n.ill) return wear('thermo')
  if (n.festive) return wear(n.festive)
  if (!OUTSIDE.includes(ctx)) return wear('none')
  if (n.nightDuty && ctx === 'home') return wear('lantern')
  const w = n.wx
  const day = n.hour != null && n.hour >= 8 && n.hour < 19
  if (w && ctx !== 'ride' && (w.sky === 'rain' || w.sky === 'storm')) return wear('umbrella')
  // unter Helm und Kappe passt keine Mütze
  if (w && w.temp <= COLD) return wear(outfit === 'headband' ? 'beanie' : 'scarf')
  if (w && w.temp >= HOT && day) return wear(w.sky === 'clear' ? 'sunglasses' : 'bottle')
  return wear('none')
}
