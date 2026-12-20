/** Tagesverse, Luther 1912 (gemeinfrei). Kurz-Auswahl hier, dazu ~250 Verse aus allen 66 Büchern (bible.ts) */
import { BIBLE } from './bible'

export type DailyKind = 'rest' | 'power' | 'day' | 'sabbath' | 'night'
export interface Verse {
  t: string
  ref: string
  /** Tagesarten oder Themen (thanks, hope, body, wisdom, love, courage) oder Kirchenjahr (advent1, easter …) */
  kind: string
}

/** Themen, die je Tagesart mit ausgewählt werden */
const POOL: Record<DailyKind, string[]> = {
  rest: ['rest'],
  power: ['power', 'courage'],
  day: ['day', 'hope', 'wisdom', 'love', 'thanks', 'body'],
  sabbath: ['sabbath', 'thanks', 'rest'],
  night: ['night'],
}

export const VERSES: Verse[] = [
  { kind: 'rest', ref: 'Matthäus 11,28', t: 'Kommet her zu mir alle, die ihr mühselig und beladen seid; ich will euch erquicken.' },
  { kind: 'rest', ref: 'Psalm 23,1–2', t: 'Der HERR ist mein Hirte; mir wird nichts mangeln. Er weidet mich auf einer grünen Aue und führet mich zum frischen Wasser.' },
  { kind: 'rest', ref: 'Psalm 4,9', t: 'Ich liege und schlafe ganz mit Frieden; denn allein du, HERR, hilfst mir, daß ich sicher wohne.' },
  { kind: 'rest', ref: 'Psalm 127,2', t: 'Es ist umsonst, daß ihr früh aufstehet und hernach lange sitzet und esset euer Brot mit Sorgen; denn seinen Freunden gibt er’s schlafend.' },
  { kind: 'rest', ref: 'Psalm 46,11', t: 'Seid stille und erkennet, daß ich Gott bin!' },
  { kind: 'rest', ref: 'Jesaja 30,15', t: 'Durch Stillesein und Hoffen würdet ihr stark sein.' },
  { kind: 'rest', ref: '2. Korinther 12,9', t: 'Laß dich an meiner Gnade genügen; denn meine Kraft ist in den Schwachen mächtig.' },
  { kind: 'rest', ref: 'Prediger 3,1', t: 'Ein jegliches hat seine Zeit, und alles Vornehmen unter dem Himmel hat seine Stunde.' },
  { kind: 'power', ref: 'Jesaja 40,31', t: 'Aber die auf den HERRN harren, kriegen neue Kraft, daß sie auffahren mit Flügeln wie Adler, daß sie laufen und nicht matt werden, daß sie wandeln und nicht müde werden.' },
  { kind: 'power', ref: 'Philipper 4,13', t: 'Ich vermag alles durch den, der mich mächtig macht, Christus.' },
  { kind: 'power', ref: '1. Korinther 9,24', t: 'Wisset ihr nicht, daß die, so in den Schranken laufen, die laufen alle, aber einer erlangt das Kleinod? Laufet nun also, daß ihr es ergreifet!' },
  { kind: 'power', ref: '2. Timotheus 1,7', t: 'Denn Gott hat uns nicht gegeben den Geist der Furcht, sondern der Kraft und der Liebe und der Zucht.' },
  { kind: 'power', ref: 'Josua 1,9', t: 'Siehe, ich habe dir geboten, daß du getrost und freudig seist. Laß dir nicht grauen und entsetze dich nicht; denn der HERR, dein Gott, ist mit dir in allem, was du tun wirst.' },
  { kind: 'power', ref: 'Psalm 18,33', t: 'Gott rüstet mich mit Kraft und macht meine Wege ohne Tadel.' },
  { kind: 'power', ref: 'Nehemia 8,10', t: 'Die Freude am HERRN ist eure Stärke.' },
  { kind: 'day', ref: 'Psalm 118,24', t: 'Dies ist der Tag, den der HERR macht; lasset uns freuen und fröhlich darin sein.' },
  { kind: 'day', ref: 'Klagelieder 3,22–23', t: 'Die Güte des HERRN ist’s, daß wir nicht gar aus sind; seine Barmherzigkeit hat noch kein Ende, sondern sie ist alle Morgen neu.' },
  { kind: 'day', ref: 'Galater 6,9', t: 'Lasset uns aber Gutes tun und nicht müde werden; denn zu seiner Zeit werden wir auch ernten ohne Aufhören.' },
  { kind: 'day', ref: 'Sprüche 16,3', t: 'Befiehl dem HERRN deine Werke, so werden deine Anschläge fortgehen.' },
  { kind: 'day', ref: 'Römer 5,3–4', t: 'Wir wissen, daß Trübsal Geduld bringt; Geduld aber bringt Erfahrung; Erfahrung aber bringt Hoffnung.' },
  { kind: 'sabbath', ref: '1. Mose 2,2', t: 'Und also vollendete Gott am siebenten Tage seine Werke, die er machte, und ruhte am siebenten Tage von allen seinen Werken, die er machte.' },
  { kind: 'sabbath', ref: 'Markus 2,27', t: 'Der Sabbat ist um des Menschen willen gemacht, und nicht der Mensch um des Sabbats willen.' },
  { kind: 'sabbath', ref: '2. Mose 20,9–10', t: 'Sechs Tage sollst du arbeiten und alle deine Dinge beschicken; aber am siebenten Tage ist der Sabbat des HERRN, deines Gottes.' },
  { kind: 'night', ref: 'Psalm 4,9', t: 'Ich liege und schlafe ganz mit Frieden; denn allein du, HERR, hilfst mir, daß ich sicher wohne.' },
  { kind: 'night', ref: 'Psalm 121,4', t: 'Siehe, der Hüter Israels schläft noch schlummert nicht.' },
]

/** alle Verse (Kurz-Auswahl zuerst, doppelte Stellen nur einmal) */
export const ALL_VERSES: Verse[] = (() => {
  const seen = new Set<string>()
  return [...VERSES, ...BIBLE].filter((v) => {
    const k = v.ref + v.kind
    if (seen.has(k)) return false
    seen.add(k)
    return true
  })
})()

export const poolOf = (kind: DailyKind) => ALL_VERSES.filter((v) => POOL[kind].includes(v.kind))

/** Abendvers für den Schlaf-Reiter */
export const nightVerse = (dateIso: string): Verse => pick(poolOf('night'), dateIso, 3)

/** deterministisch je Tag, gestreut (Primzahl-Schritt), damit Nachbartage nicht im Buch nebeneinander liegen */
export const pick = (pool: Verse[], dateIso: string, salt = 0) => {
  const dayNo = Math.floor(Date.parse(dateIso + 'T12:00:00Z') / 864e5) + salt
  const i = (dayNo * 97) % pool.length
  return pool[(i + pool.length) % pool.length]
}

/** Vers des Tages: nach Zustand (Erholung) gefiltert, wechselt täglich */
export function verseFor(dateIso: string, recovery: number | null): Verse {
  const sunday = new Date(dateIso + 'T12:00:00Z').getUTCDay() === 0
  const kind: DailyKind = sunday ? 'sabbath' : recovery == null ? 'day' : recovery < 40 ? 'rest' : recovery >= 67 ? 'power' : 'day'
  return pick(poolOf(kind), dateIso)
}

/** Stimmung nach Uhrzeit und Zustand */
export function moodFor(hour: number, kind: string): 'dawn' | 'day' | 'dusk' | 'night' | 'rest' {
  if (kind === 'sabbath' || kind === 'rest') return hour >= 20 || hour < 5 ? 'night' : 'rest'
  if (hour < 5 || hour >= 21) return 'night'
  if (hour < 9) return 'dawn'
  if (hour >= 18) return 'dusk'
  return 'day'
}
