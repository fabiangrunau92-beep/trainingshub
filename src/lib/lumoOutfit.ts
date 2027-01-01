import type { LumoContext } from './lumo'
import { easter } from './faith'

export type Outfit = 'headband' | 'helmet' | 'nightcap' | 'towel' | 'medal' | 'cap'
export type Extra = Extra2 | 'none' | 'sunglasses' | 'party' | 'bowtie' | 'headphones' | 'flower' | 'scarf' | 'balloon' | 'bottle' | 'santa' | 'egg' | 'leaf' | 'umbrella' | 'thermo' | 'bandage' | 'halo' | 'suitcase'
export const EXTRA2_META = {
  crown: ['Krone', 11],
  nerd: ['Hornbrille', 1],
  monocle: ['Monokel', 6],
  mustache: ['Schnurrbart', 2],
  bandana: ['Bandana', 1],
  beanie: ['Wollmütze', 0],
  cowboy: ['Cowboyhut', 5],
  eyepatch: ['Augenklappe', 4],
  skigoggles: ['Skibrille', 3],
  swimgoggles: ['Schwimmbrille', 2],
  earmuffs: ['Ohrenschützer', 1],
  cape: ['Heldenumhang', 9],
  backpack: ['Rucksack', 2],
  wand: ['Sternenstab', 7],
  heartballoon: ['Herzballon', 3],
  coffee: ['Kaffeebecher', 0],
  bible: ['Bibel', 0],
  guitar: ['Gitarre', 6],
  mic: ['Mikrofon', 5],
  camera: ['Kamera', 4],
  stopwatch: ['Stoppuhr', 3],
  dumbbell: ['Hantel', 4],
  trophy: ['Pokal', 8],
  flag: ['Fähnchen', 0],
  kite: ['Drachen', 5],
  rose: ['Rose', 7],
  sunflower: ['Sonnenblume', 3],
  clover: ['Kleeblatt', 6],
  bee: ['Hummel-Freund', 8],
  butterfly: ['Schmetterling', 9],
  gum: ['Kaugummiblase', 2],
  lantern: ['Laterne', 10],
} as const satisfies Record<string, readonly [string, number]>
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
/** Garderobe: alles Wählbare (Feste-Teile erscheinen zusätzlich automatisch) */
export const WARDROBE: Extra[] = [...EXTRAS, 'leaf', 'umbrella', 'santa']
export const EXTRA_LABEL: Record<Extra, string> = {
  ...(Object.fromEntries(EXTRA2_IDS.map((k) => [k, EXTRA2_META[k][0]])) as Record<Extra2, string>), none: 'Ohne', santa: 'Weihnachtsmütze', thermo: 'Fieberthermometer', bandage: 'Pflaster', halo: 'Heiligenschein', suitcase: 'Koffer', egg: 'Osterei', leaf: 'Herbstblatt', umbrella: 'Schirm', sunglasses: 'Sonnenbrille', party: 'Partyhut', bowtie: 'Fliege', headphones: 'Kopfhörer', flower: 'Blume', scarf: 'Schal', balloon: 'Ballon', bottle: 'Trinkflasche' }
/** Garderobe: Accessoire wird ab dieser Stufe (0–11, beste Liga aller Bereiche) freigeschaltet */
export const EXTRA_TIER: Record<Extra, number> = {
  ...(Object.fromEntries(EXTRA2_IDS.map((k) => [k, EXTRA2_META[k][1]])) as Record<Extra2, number>), thermo: 99, bandage: 99, halo: 99, suitcase: 99, santa: 0, egg: 0, leaf: 4, umbrella: 7, none: 0, bottle: 0, headphones: 1, sunglasses: 2, scarf: 3, flower: 5, bowtie: 6, balloon: 8, party: 10 }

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

export function lumoLook(ctx: LumoContext): { outfit: Outfit; extra: Extra } {
  // sachlicher Auftritt: kein täglich wechselndes Zubehör, nur selbst Gewähltes oder die Phase (useLumoLook)
  return { outfit: BY_CTX[ctx], extra: 'none' }
}
