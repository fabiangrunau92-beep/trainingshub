/**
 * Morgen-Abfrage: Ja-Nein-Fragen zum Vortag und Nachfragen zum Körper, jeden Morgen neu gewählt, so viele wie nötig.
 *
 * Nötig ist eine Frage, wenn es heute einen Anlass gibt (Werte des Morgens, Training von gestern, Thema aus dem Gespräch
 * mit dem Coach) oder wenn die App dazu noch lernt. Ist eine Gewohnheit geklärt, kommt sie ohne Anlass nur noch alle
 * sieben Tage. So wird die Abfrage mit der Zeit von selbst kürzer. Vorbild ist das Tagebuch von WHOOP.
 * Gelernt wird nur aus gegebenen Antworten; eine offene Frage gilt nie als Nein. Alle Punkte und Grenzen sind eigene Regeln.
 */
import { filled, HABITS, type HabitKey, type JournalEntry } from '../store/journalStore'
import { normalize } from './ask'
import { addDaysIso } from './biometricsEngine'
import { REGULAR, type Ask, type TopicId } from './feelAsk'
import { MIN_SIDE } from './feelModel'
import type { HabitImpact } from './trends'

export const HABIT_Q: Record<HabitKey, string> = {
  alcohol: 'Vor dem Schlafen Alkohol getrunken?',
  lateMeal: 'Kurz vor dem Schlafen noch gegessen?',
  lateCaffeine: 'Gestern nach 14 Uhr noch Koffein?',
  screenLate: 'Im Bett noch am Bildschirm gewesen?',
  calm: 'Vor dem Schlafen bewusst abgeschaltet?',
  woken: 'Hat dich nachts etwas geweckt?',
  nap: 'Gestern tagsüber geschlafen?',
  drank: 'Gestern genug getrunken?',
  refuel: 'Nach dem Training richtig gegessen?',
  mobility: 'Gestern gedehnt oder Stabi gemacht?',
}

/** Geklärtes und mehrfach Offengelassenes kommt ohne Anlass erst nach so vielen Tagen wieder */
export const PAUSE = 7
/** so lange wirkt ein Gespräch nach */
const CHAT_DAYS = 7
/** Fragen nach dem laufenden Tag passen morgens noch nicht */
const AT_DAWN: TopicId[] = ['pain', 'sore', 'ill', 'gut', 'mood', 'drive']

const THEMES: { re: RegExp; t: string; habits: HabitKey[]; topics: TopicId[] }[] = [
  { re: / (?:\w*schmerz\w*|weh|knie\w*|verletz\w*|achilles\w*) /, t: 'Schmerzen', habits: ['mobility'], topics: ['pain'] },
  { re: / (?:muskelkater|schwere beine) /, t: 'Muskelkater', habits: ['mobility', 'refuel'], topics: ['sore'] },
  { re: / (?:\w*schlaf\w*|muede\w*|aufgewacht) /, t: 'Schlaf', habits: ['screenLate', 'lateCaffeine', 'calm', 'woken'], topics: [] },
  { re: / (?:erhol\w*|hrv|ruhepuls|uebertrain\w*) /, t: 'Erholung', habits: ['alcohol', 'calm', 'lateMeal'], topics: [] },
  { re: / (?:stress\w*|gestresst) /, t: 'Stress', habits: ['calm'], topics: ['mood'] },
  { re: / (?:ess\w{1,3}|gegessen|ernaehr\w*|abnehm\w*|gewicht|trinken) /, t: 'Ernährung', habits: ['lateMeal', 'drank', 'refuel'], topics: [] },
]
/** Themen aus den eigenen Fragen der letzten Tage, neueste zuerst */
export function chatThemes(chat: { t: number; by: string; text: string }[], now: number) {
  const mine = chat.filter((c) => c.by === 'you' && now - c.t < CHAT_DAYS * 864e5).reverse().map((c) => normalize(c.text))
  return THEMES.map((x) => ({ x, at: mine.findIndex((s) => x.re.test(s)) })).filter((x) => x.at >= 0).sort((a, b) => a.at - b.at).map(({ x }) => x)
}

export interface MorningInput {
  day: string
  now: number
  entries: Record<string, JournalEntry>
  /** Werte der letzten Nacht */
  sleepPct: number | null
  hrvZ: number | null
  /** Last von gestern */
  loadBefore: number
  trained: boolean
  /** offene Nachfragen aus utils/feelAsk, wichtigste zuerst */
  asks: Ask[]
  chat: { t: number; by: string; text: string }[]
  impact: HabitImpact[]
}
export type MorningAsk = { kind: 'habit'; id: HabitKey; q: string; why: string | null } | { kind: 'topic'; id: TopicId; q: string; why: string; at?: string }

/** gegebene Antwort auf eine Frage; null = nicht gefragt oder offen gelassen */
export const habitOf = (e: JournalEntry | undefined, k: HabitKey): boolean | null => {
  if (!e) return null
  if (e.asked?.[k] != null) return e.asked[k] === 1
  if (k === 'alcohol' || k === 'lateMeal') return e.evening != null || filled(e) ? e[k] : null
  return (k === 'lateCaffeine' || k === 'screenLate') && filled(e) ? e[k] : null
}

/** Lernt die App zu dieser Gewohnheit noch? `v` = Rang in der Liste, `due` = auch ohne Anlass fragen */
function value(k: HabitKey, i: MorningInput, past: [string, JournalEntry][]): { v: number; due: boolean } {
  const got = past.flatMap(([d, e]) => { const v = habitOf(e, k); return v == null ? [] : [{ d, v }] })
  const im = i.impact.find((x) => x.key === k), l10 = got.slice(-10)
  // geklärt: klarer Unterschied, trotz vieler Antworten keiner, oder immer dieselbe Antwort
  const settled = !!im?.clear || (!!im && im.withN >= 15 && im.withoutN >= 15) || (l10.length === 10 && l10.every((x) => x.v === l10[0].v))
  // zuletzt mehrmals gezeigt und offen gelassen
  const seen = past.filter(([, e]) => e.shown?.includes(k))
  let open = 0
  for (const [, e] of [...seen].reverse()) { if (habitOf(e, k) != null) break; open++ }
  const last = [got.at(-1)?.d, seen.at(-1)?.[0]].filter((d): d is string => !!d).sort().at(-1)
  const ago = last ? (Date.parse(i.day) - Date.parse(last)) / 864e5 : Infinity
  // beides kam schon vor, für den Vergleich fehlen noch Tage
  const close = !!im && im.withN > 0 && im.withoutN > 0 && Math.min(im.withN, im.withoutN) < MIN_SIDE
  return { v: (close ? 8 : 0) - Math.min(3, open) * 4, due: ago >= PAUSE || (!settled && open < 3) }
}

/** Die Fragen für diesen Morgen; leer, wenn heute schon gefragt wurde */
export function morningAsks(i: MorningInput): MorningAsk[] {
  if (i.entries[i.day]?.shown) return []
  const past = Object.entries(i.entries).filter(([d]) => d < i.day && d >= addDaysIso(i.day, -120)).sort(([a], [b]) => a.localeCompare(b))
  const themes = chatThemes(i.chat, i.now)
  const talked = (t: string) => `Weil du zuletzt beim Coach nach ${t} gefragt hast.`

  const topics = i.asks.filter((a) => AT_DAWN.includes(a.id)).flatMap((a): (MorningAsk & { kind: 'topic' })[] => {
    const t = themes.find((x) => x.topics.includes(a.id))
    // ohne Anlass aus Werten, Training oder Gespräch keine Nachfrage
    return a.why !== REGULAR || t ? [{ kind: 'topic', id: a.id, q: a.q, why: a.why !== REGULAR ? a.why : talked(t!.t), ...(a.at ? { at: a.at } : {}) }] : []
  })

  const why: Partial<Record<HabitKey, [number, string]>> = {}
  const because = (k: HabitKey, p: number, t: string) => { if (!why[k] || why[k]![0] < p) why[k] = [p, t] }
  if (i.loadBefore >= 60) for (const [k, p] of [['refuel', 26], ['drank', 20], ['mobility', 16]] as const) because(k, p, 'Gestern hast du fordernd trainiert.')
  if (i.sleepPct != null && i.sleepPct < 75) for (const [k, p] of [['woken', 28], ['screenLate', 24], ['lateCaffeine', 22]] as const) because(k, p, `Deine letzte Schlafphase deckte nur ${Math.round(i.sleepPct)} % deines Bedarfs.`)
  if (i.hrvZ != null && i.hrvZ <= -1) for (const [k, p] of [['alcohol', 28], ['lateMeal', 24], ['calm', 16]] as const) because(k, p, 'Deine HRV ist niedriger als sonst.')
  for (const t of themes) t.habits.forEach((k, n) => because(k, 25 - n * 2, talked(t.t)))
  const habits = HABITS.filter((h) => habitOf(i.entries[i.day], h.key) == null && (h.key !== 'refuel' || i.trained))
    .map((h, k) => { const x = value(h.key, i, past), w = why[h.key]; return { key: h.key, due: x.due || !!w, v: x.v + (w ? 100 + w[0] : 0) - k * 0.5 } })
    .filter((h) => h.due)
    .sort((a, b) => b.v - a.v)
    .map((h): MorningAsk => ({ kind: 'habit', id: h.key, q: HABIT_Q[h.key], why: why[h.key]?.[1] ?? null }))
  return [...habits, ...topics]
}

/** Ein Satz nach der Abfrage: klares Ergebnis zuerst, sonst der nächste Vergleich, der fast steht */
export function learnedLine(keys: HabitKey[], impact: HabitImpact[]): string | null {
  const l = impact.filter((x) => keys.includes(x.key))
  const c = l.filter((x) => x.clear && x.delta).sort((a, b) => Math.abs(b.delta!) - Math.abs(a.delta!))[0]
  if (c) return `${c.label}: Dein Erholungswert lag danach im Schnitt ${Math.abs(c.delta!)} Punkte ${c.delta! > 0 ? 'höher' : 'niedriger'} als an den übrigen Tagen. Das ist ein Zusammenhang, keine Ursache.`
  const o = l.filter((x) => x.delta == null && x.withN + x.withoutN > 0).sort((a, b) => Math.min(b.withN, b.withoutN) - Math.min(a.withN, a.withoutN) || b.withN + b.withoutN - a.withN - a.withoutN)[0]
  return o ? `${o.label}: bisher ${o.withN}-mal Ja und ${o.withoutN}-mal Nein. Ab je ${MIN_SIDE} Antworten vergleiche ich deinen Erholungswert.` : null
}
