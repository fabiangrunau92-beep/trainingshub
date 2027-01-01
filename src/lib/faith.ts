/**
 * Kirchenjahr (evangelisch), Segen nach Luthers Kleinem Katechismus, Psalm der Woche.
 * Osterdatum: Gaußsche Osterformel (anonymer gregorianischer Algorithmus).
 */
import { ALL_VERSES, type Verse } from './verses'

const iso = (d: Date) => d.toISOString().slice(0, 10)
const add = (s: string, n: number) => {
  const d = new Date(s + 'T12:00:00Z')
  d.setUTCDate(d.getUTCDate() + n)
  return iso(d)
}
const dow = (s: string) => new Date(s + 'T12:00:00Z').getUTCDay()
const diff = (a: string, b: string) => Math.round((Date.parse(a) - Date.parse(b)) / 864e5)

export function easter(y: number): string {
  const a = y % 19
  const b = Math.floor(y / 100)
  const c = y % 100
  const d = Math.floor(b / 4)
  const e = b % 4
  const f = Math.floor((b + 8) / 25)
  const g = Math.floor((b - f + 1) / 3)
  const h = (19 * a + b - d - g + 15) % 30
  const i = Math.floor(c / 4)
  const k = c % 4
  const l = (32 + 2 * e + 2 * i - h - k) % 7
  const m = Math.floor((a + 11 * h + 22 * l) / 451)
  const month = Math.floor((h + l - 7 * m + 114) / 31)
  const day = ((h + l - 7 * m + 114) % 31) + 1
  return `${y}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`
}

/** 1. Advent: Sonntag zwischen 27.11. und 3.12. */
export function advent1(y: number): string {
  const xmas = `${y}-12-25`
  const sundayBefore = add(xmas, -(dow(xmas) || 7))
  return add(sundayBefore, -21)
}

export type Color = 'violett' | 'weiß' | 'grün' | 'rot' | 'schwarz'
export const LITURGY: Record<Color, string> = { violett: '#8E6FC4', weiß: '#E9E4D4', grün: '#4CC38A', rot: '#D9576B', schwarz: '#5A5A66' }

export interface ChurchDay {
  season: string
  color: Color
  /** besonderer Tag (z. B. 4. Advent, Karfreitag) */
  feast: string | null
  /** Schlüssel für den Vers (advent1 …) */
  key: string | null
  /** Advent: Zahl der brennenden Kerzen */
  candles: number
}

export function churchDay(date: string): ChurchDay {
  const y = +date.slice(0, 4)
  const a1 = advent1(y)
  const e = easter(y)
  const sunday = dow(date) === 0
  const d = (s: string) => diff(date, s)
  const base = { feast: null as string | null, key: null as string | null, candles: 0 }
  if (date === `${y}-12-31`) return { ...base, season: 'Weihnachtszeit', color: 'weiß', feast: 'Altjahrsabend', key: 'newyear' }
  if (date >= `${y}-12-24`) return { ...base, season: 'Weihnachtszeit', color: 'weiß', feast: date === `${y}-12-24` ? 'Heiligabend' : date <= `${y}-12-26` ? 'Weihnachten' : null, key: 'christmas', candles: 4 }
  if (d(a1) >= 0) {
    const n = Math.min(4, Math.floor(d(a1) / 7) + 1)
    return { ...base, season: 'Advent', color: 'violett', feast: sunday ? `${n}. Advent` : null, key: `advent${n}`, candles: n }
  }
  if (date <= `${y}-01-05`) return { ...base, season: 'Weihnachtszeit', color: 'weiß', feast: date === `${y}-01-01` ? 'Neujahr' : null, key: date === `${y}-01-01` ? 'newyear' : 'christmas' }
  if (date === `${y}-01-06`) return { ...base, season: 'Epiphaniaszeit', color: 'weiß', feast: 'Epiphanias', key: 'epiphany' }
  const ash = add(e, -46)
  // die Epiphaniaszeit endet mit der Woche (ab Sonntag), in die der 2. Februar fällt
  const candle = `${y}-02-02`
  const pre = add(candle, 7 - dow(candle))
  if (date < pre && date < ash) return { ...base, season: 'Epiphaniaszeit', color: 'grün', key: 'epiphany' }
  if (date < ash) return { ...base, season: 'Vorpassionszeit', color: 'grün' }
  if (date < e) {
    if (date === add(e, -2)) return { ...base, season: 'Passionszeit', color: 'schwarz', feast: 'Karfreitag', key: 'goodfriday' }
    if (date === add(e, -3)) return { ...base, season: 'Passionszeit', color: 'weiß', feast: 'Gründonnerstag', key: 'goodfriday' }
    return { ...base, season: 'Passionszeit', color: 'violett', feast: date === ash ? 'Aschermittwoch' : date === add(e, -7) ? 'Palmsonntag' : null, key: date >= add(e, -7) ? 'goodfriday' : 'lent' }
  }
  if (date < add(e, 49)) {
    const feast = date === e ? 'Ostersonntag' : date === add(e, 1) ? 'Ostermontag' : date === add(e, 39) ? 'Himmelfahrt' : null
    return { ...base, season: 'Osterzeit', color: 'weiß', feast, key: date >= add(e, 39) ? 'ascension' : 'easter' }
  }
  if (date <= add(e, 50)) return { ...base, season: 'Pfingsten', color: 'rot', feast: date === add(e, 49) ? 'Pfingstsonntag' : 'Pfingstmontag', key: 'pentecost' }
  const eternity = add(a1, -7)
  const bussTag = add(a1, -11)
  if (date === eternity) return { ...base, season: 'Ende des Kirchenjahres', color: 'weiß', feast: 'Ewigkeitssonntag', key: 'eternity' }
  if (date >= add(a1, -21)) return { ...base, season: 'Ende des Kirchenjahres', color: date === bussTag ? 'violett' : 'grün', feast: date === bussTag ? 'Buß- und Bettag' : null, key: 'eternity' }
  const oct1 = `${y}-10-01`
  const harvest = add(oct1, (7 - dow(oct1)) % 7)
  if (date === harvest) return { ...base, season: 'Trinitatiszeit', color: 'grün', feast: 'Erntedank', key: 'harvest' }
  if (date === `${y}-10-31`) return { ...base, season: 'Trinitatiszeit', color: 'rot', feast: 'Reformationstag', key: 'reformation' }
  return { ...base, season: 'Trinitatiszeit', color: date === add(e, 56) ? 'weiß' : 'grün', feast: date === add(e, 56) ? 'Trinitatis' : null }
}

/** Vers zum Kirchenjahr (Wochenspruch-Auswahl), sonst null */
export function seasonVerse(c: ChurchDay): Verse | null {
  if (!c.key) return null
  const l = ALL_VERSES.filter((v) => v.kind === c.key)
  return l.length ? l[0] : null
}

/** Psalm der Woche: Kalenderwoche seit 2020 → Psalm 1…150 im Kreis */
export function psalmOfWeek(date: string): number {
  const weeks = Math.floor(diff(date, '2020-01-06') / 7)
  return (((weeks % 150) + 150) % 150) + 1
}

/** Luthers Morgen- und Abendsegen (Kleiner Katechismus, gemeinfrei) */
export const MORNING =
  'Ich danke dir, mein himmlischer Vater, durch Jesus Christus, deinen lieben Sohn, dass du mich diese Nacht vor allem Schaden und Gefahr behütet hast, und bitte dich, du wollest mich diesen Tag auch behüten vor Sünden und allem Übel, dass dir all mein Tun und Leben gefalle. Denn ich befehle mich, meinen Leib und Seele und alles in deine Hände. Dein heiliger Engel sei mit mir, dass der böse Feind keine Macht an mir finde. Amen.'
export const EVENING =
  'Ich danke dir, mein himmlischer Vater, durch Jesus Christus, deinen lieben Sohn, dass du mich diesen Tag gnädiglich behütet hast, und bitte dich, du wollest mir vergeben alle meine Sünden, wo ich Unrecht getan habe, und mich diese Nacht auch gnädiglich behüten. Denn ich befehle mich, meinen Leib und Seele und alles in deine Hände. Dein heiliger Engel sei mit mir, dass der böse Feind keine Macht an mir finde. Amen.'

/** Atemgebete für die Stille-Minute: Einatmen / Ausatmen (ca. 6 Atemzüge pro Minute) */
export const BREATH_PRAYERS: { inn: string; out: string; src: string }[] = [
  { inn: 'Herr Jesus Christus,', out: 'erbarme dich meiner.', src: 'Jesusgebet' },
  { inn: 'Seid stille', out: 'und erkennet, dass ich Gott bin.', src: 'Psalm 46,11' },
  { inn: 'Der HERR ist mein Hirte,', out: 'mir wird nichts mangeln.', src: 'Psalm 23,1' },
  { inn: 'Meine Seele sei stille', out: 'zu Gott, der mir hilft.', src: 'Psalm 62,2' },
  { inn: 'Kommet her zu mir,', out: 'ich will euch erquicken.', src: 'Matthäus 11,28' },
  { inn: 'Den Frieden lasse ich euch,', out: 'meinen Frieden gebe ich euch.', src: 'Johannes 14,27' },
]

const MAJOR = ['Heiligabend', 'Weihnachten', 'Neujahr', 'Epiphanias', 'Aschermittwoch', 'Palmsonntag', 'Karfreitag', 'Ostersonntag', 'Himmelfahrt', 'Pfingstsonntag', 'Trinitatis', 'Erntedank', 'Reformationstag', 'Buß- und Bettag', 'Ewigkeitssonntag', '1. Advent']

/** nächstes großes Fest ab `date` (heute eingeschlossen) */
export function nextFeast(date: string): { name: string; days: number } | null {
  for (let i = 0; i < 200; i++) {
    const f = churchDay(add(date, i)).feast
    if (f && MAJOR.includes(f)) return { name: f, days: i }
  }
  return null
}
