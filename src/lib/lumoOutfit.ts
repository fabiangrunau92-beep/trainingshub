import type { LumoContext } from './lumo'

export type Outfit = 'headband' | 'helmet' | 'nightcap' | 'towel' | 'medal' | 'cap'
export type Extra = 'none' | 'sunglasses' | 'party' | 'bowtie' | 'headphones' | 'flower' | 'scarf' | 'balloon' | 'bottle'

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
const HEAD: Outfit[] = ['helmet', 'nightcap', 'cap']
const EXTRAS: Extra[] = ['sunglasses', 'party', 'bowtie', 'headphones', 'flower', 'scarf', 'balloon', 'bottle']

const hash = (s: string) => {
  let h = 7
  for (const c of s) h = (h * 31 + c.charCodeAt(0)) | 0
  return Math.abs(h)
}

/** Outfit nach Bereich, Überraschungs-Accessoire wechselt täglich (an ca. 2 von 3 Tagen) */
export function lumoLook(ctx: LumoContext, date: string): { outfit: Outfit; extra: Extra } {
  const outfit = BY_CTX[ctx]
  const h = hash(date + ctx)
  if (h % 3 === 0) return { outfit, extra: 'none' }
  let pool = EXTRAS.filter((e) => !(HEAD.includes(outfit) && (e === 'party' || e === 'headphones')))
  if (outfit === 'towel' || outfit === 'medal') pool = pool.filter((e) => e !== 'scarf' && e !== 'bowtie')
  if (date.slice(5, 7) === '12' || date.slice(5, 7) === '01') pool = [...pool, 'scarf', 'scarf']
  return { outfit, extra: pool[h % pool.length] }
}
