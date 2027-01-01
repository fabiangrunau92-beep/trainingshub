/**
 * Lernen aus eigenen Daten: Wie reagierst du, und was bedeutet das für den Plan?
 *
 * Jede Erkenntnis nennt ihre Grundlage und wird täglich neu geprüft. Gespeichert wird nur, was sich klar abhebt
 * (Abstand über CLEAR Standardfehler, wie in utils/bigQuestions). Hält eine alte Erkenntnis den neuen Daten nicht mehr
 * stand, steht sie als überholt da und wird nicht mehr benutzt. Zusammenhang, keine bewiesene Ursache.
 * Erholungsdauer, Wochenpensum und Schlafbedarf kommen aus den fünf Fragen (utils/bigQuestions), nicht doppelt gerechnet.
 */
import { effective } from './claim'
import type { DailyRow } from '../api/queries'
import type { NoteKey, SessionNote } from '../store/coachStore'
import { addDaysIso, type Activity } from '../utils/biometricsEngine'
import { bodyScore, CLEAR, sd, type Big } from '../utils/bigQuestions'
import { dailyPerf } from '../utils/calibrate'
import { GROUP_LABEL, type EffGroup } from '../utils/effect'
import { isTrainDay } from '../utils/science'
import { SPORT_RE } from '../utils/sport'
import { effGroup, isHard, isSession } from './performance'

export type InsightId = 'rest' | 'week' | 'sleep' | 'duty' | 'row' | 'sport' | 'time' | 'rpe' | 'legs'
export interface Insight {
  id: InsightId
  t: string
  /** Grundlage in Worten */
  base: string
  /** seit wann bekannt, zuletzt geprüft */
  since: string
  checked: string
  /** hält den aktuellen Daten nicht mehr stand */
  old?: boolean
  /** Zahl für den Planer: Tage Abstand bzw. Tage am Stück */
  v?: number
}

const mean = (l: number[]) => (l.length ? l.reduce((a, b) => a + b, 0) / l.length : 0)
const med = (l: number[]) => { const s = [...l].sort((a, b) => a - b), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2 }
const tOf = (a: number[], b: number[]) => (mean(a) - mean(b)) / Math.max(0.02, Math.hypot(sd(a) / Math.sqrt(a.length), sd(b) / Math.sqrt(b.length)))
const pct = (v: number) => `${(Math.abs(v) * 100).toFixed(1).replace('.', ',').replace(',0', '')} %`
const SIDE = 8

type New = Omit<Insight, 'since' | 'checked'>
export interface LearnInput {
  day: string
  acts: Activity[]
  rows: DailyRow[]
  notes: Record<string, SessionNote>
  big: Big[]
}

/** Morgen nach langen Trainingsserien gegen Morgen nach kurzen */
function row(i: LearnInput, body: Map<string, number>): New | null {
  const long: number[] = [], short: number[] = []
  let n = 0
  i.rows.forEach((r, k) => {
    const v = body.get(r.date)
    if (k > 0 && v != null && n > 0) (n >= 3 ? long : short).push(v)
    n = isTrainDay(r.load) ? n + 1 : 0
  })
  if (long.length < SIDE || short.length < SIDE) return null
  // aufeinanderfolgende Morgen hängen zusammen, deshalb zählt nur die wirksame Anzahl
  const all = [...body.values()], thin = Math.sqrt(effective(all) / all.length)
  const base = `${long.length} Morgen nach drei oder mehr Trainingstagen am Stück, ${short.length} nach ein oder zwei`
  const t = tOf(long, short) * thin
  if (t < -CLEAR) return { id: 'row', t: 'Nach drei Trainingstagen am Stück waren HRV und Ruhepuls bei dir im Schnitt schlechter als nach ein oder zwei. Ich plane deshalb höchstens zwei Tage hintereinander.', base, v: 2 }
  // genug lange Serien ohne jeden Unterschied
  if (long.length >= 2 * SIDE && t > -1) return { id: 'row', t: 'Nach drei Trainingstagen am Stück waren HRV und Ruhepuls bei dir bisher nicht schlechter als nach ein oder zwei.', base, v: 3 }
  return null
}

/** Welche Sportart wirkt am nächsten Morgen stärker nach, bei ähnlicher Last? */
function sport(i: LearnInput, body: Map<string, number>): New | null {
  const by: Record<'run' | 'ride' | 'strength', { v: number; l: number }[]> = { run: [], ride: [], strength: [] }
  const load = new Map(i.rows.map((r) => [r.date, r.load]))
  const days = new Map<string, Set<'run' | 'ride' | 'strength'>>()
  for (const a of i.acts) {
    if (!isSession(a) || a.date < (i.rows[0]?.date ?? '9')) continue
    const s = (['run', 'ride', 'strength'] as const).find((k) => SPORT_RE[k].test(a.type))
    if (s) days.set(a.date, (days.get(a.date) ?? new Set()).add(s))
  }
  for (const [d, s] of days) { const v = body.get(addDaysIso(d, 1)); if (s.size === 1 && v != null) by[[...s][0]].push({ v, l: load.get(d) ?? 0 }) }
  const NAME = { run: 'Laufen', ride: 'Radfahren', strength: 'Krafttraining' }
  let best: New | null = null, top = CLEAR
  for (const [a, b] of [['run', 'ride'], ['strength', 'ride'], ['strength', 'run']] as const) {
    // ähnliche Last: nur der gemeinsame Bereich
    const lo = Math.max(Math.min(...by[a].map((x) => x.l)), Math.min(...by[b].map((x) => x.l))), hi = Math.min(Math.max(...by[a].map((x) => x.l)), Math.max(...by[b].map((x) => x.l)))
    const A = by[a].filter((x) => x.l >= lo && x.l <= hi), B = by[b].filter((x) => x.l >= lo && x.l <= hi)
    if (A.length < SIDE || B.length < SIDE || Math.abs(mean(A.map((x) => x.l)) - mean(B.map((x) => x.l))) > 12) continue
    const t = tOf(A.map((x) => x.v), B.map((x) => x.v))
    if (Math.abs(t) <= top) continue
    top = Math.abs(t)
    const [worse, better] = t < 0 ? [a, b] : [b, a]
    best = { id: 'sport', t: `${NAME[worse]} und ${NAME[better]} unterscheiden sich bei dir: Am Morgen nach ${NAME[worse]} waren HRV und Ruhepuls bei ähnlicher Last im Schnitt schlechter.`, base: `${A.length} Morgen nach ${NAME[a]}, ${B.length} nach ${NAME[b]}` }
  }
  return best
}

const PARTS = [{ id: 'vormittags', a: 4, b: 12 }, { id: 'nachmittags', a: 12, b: 17 }, { id: 'abends', a: 17, b: 24 }]
/** Zu welcher Tageszeit ist die Leistung bei gleichem Puls am besten? */
function time(i: LearnInput): New | null {
  const from = i.rows[0]?.date ?? '9'
  const acts = i.acts.filter((a) => a.date >= from)
  const one = new Map<string, Activity | null>()
  for (const a of acts) if (effGroup(a)) one.set(a.date, one.has(a.date) ? null : a)
  const perf = dailyPerf(acts, effGroup)
  const l = [...perf].flatMap(([d, v]) => { const a = one.get(d); return a ? [{ h: +a.start.slice(11, 13), v }] : [] })
  const g = PARTS.map((p) => ({ p, v: l.filter((x) => x.h >= p.a && x.h < p.b).map((x) => x.v) })).filter((x) => x.v.length >= SIDE)
  if (g.length < 2) return null
  const best = g.reduce((a, b) => (mean(b.v) > mean(a.v) ? b : a))
  const rest = g.filter((x) => x !== best).flatMap((x) => x.v)
  if (tOf(best.v, rest) <= CLEAR || mean(best.v) - mean(rest) < 0.015) return null
  return { id: 'time', t: `Du leistest ${best.p.id} bei gleichem Puls im Schnitt ${pct(mean(best.v) - mean(rest))} mehr als zu anderen Zeiten.`, base: `${best.v.length} Einheiten ${best.p.id}, ${rest.length} zu anderen Zeiten` }
}

/** Fühlen sich ähnliche Einheiten leichter oder schwerer an als früher? Anstrengung aus Intervals (1 bis 10) oder aus deinen Antworten */
function rpe(i: LearnInput): New | null {
  const OWN = [0, 3, 5, 7, 9]
  const val = (a: Activity) => a.rpe ?? (i.notes[a.id]?.effort ? OWN[i.notes[a.id].effort!] : null)
  const l = i.acts.filter((a) => a.date <= i.day && a.date > addDaysIso(i.day, -180) && effGroup(a) && val(a) != null)
  let out: New | null = null, top = 2
  for (const g of ['rideOut', 'rideIn', 'run'] as EffGroup[]) {
    const all = l.filter((a) => effGroup(a) === g), now = all.filter((a) => a.date > addDaysIso(i.day, -42))
    if (now.length < 5) continue
    const min = med(now.map((a) => a.durationSec ?? 0)), hard = now.filter(isHard).length > now.length / 2
    const like = (a: Activity) => Math.abs((a.durationSec ?? 0) / min - 1) <= 0.3 && isHard(a) === hard
    const A = now.filter(like).map((a) => val(a)!), B = all.filter((a) => a.date <= addDaysIso(i.day, -42) && like(a)).map((a) => val(a)!)
    if (A.length < 5 || B.length < 5) continue
    const d = mean(A) - mean(B), t = Math.abs(d) / Math.max(0.15, Math.hypot(sd(A) / Math.sqrt(A.length), sd(B) / Math.sqrt(B.length)))
    if (t <= top || Math.abs(d) < 0.7) continue
    top = t
    out = { id: 'rpe', t: `Ähnliche Einheiten (${GROUP_LABEL[g]}) fühlen sich für dich zuletzt ${d < 0 ? 'leichter' : 'schwerer'} an als in den Monaten davor.`, base: `${A.length} Einheiten der letzten 6 Wochen, ${B.length} ähnliche davor` }
  }
  return out
}

/** Wann sind die Beine schwer? */
function legs(i: LearnInput): New | null {
  const load = new Map(i.rows.map((r) => [r.date, r.load]))
  const l = Object.values(i.notes).filter((n) => n.legs).map((n) => ({ heavy: n.legs === 3, before: (load.get(addDaysIso(n.day, -1)) ?? 0) + (load.get(addDaysIso(n.day, -2)) ?? 0) }))
  const a = l.filter((x) => x.heavy).map((x) => x.before), b = l.filter((x) => !x.heavy).map((x) => x.before)
  if (a.length < 5 || b.length < 5 || tOf(a, b) < CLEAR) return null
  return { id: 'legs', t: `Schwere Beine meldest du vor allem, wenn die zwei Tage davor viel Last hatten, im Schnitt ${Math.round(mean(a))} statt ${Math.round(mean(b))}.`, base: `${l.length} Rückmeldungen` }
}

export function learn(i: LearnInput): New[] {
  const body = bodyScore(i.rows)
  const out: (New | null)[] = i.big.filter((b) => b.state === 'clear' && b.id !== 'signs').map((b) => {
    // „am 3. Morgen im Schnitt wieder normal“ → so viele Tage Abstand
    const back = b.id === 'rest' ? /am (\d)\. Morgen/.exec(b.t) : null
    return { id: b.id as InsightId, t: b.t, base: b.base, ...(back ? { v: +back[1] } : {}) }
  })
  out.push(row(i, body), sport(i, body), time(i), rpe(i), legs(i))
  return out.filter((x): x is New => x != null)
}

/** Gespeicherte Erkenntnisse mit der neuen Prüfung abgleichen: Beginn bleibt, Überholtes wird markiert und nach 90 Tagen vergessen */
export function merge(old: Insight[], fresh: New[], day: string): Insight[] {
  const now = fresh.map((f) => ({ ...f, since: old.find((o) => o.id === f.id && !o.old && o.v === f.v)?.since ?? day, checked: day }))
  const gone = old.filter((o) => !fresh.some((f) => f.id === o.id)).map((o) => (o.old ? o : { ...o, old: true, checked: day })).filter((o) => o.checked > addDaysIso(day, -90))
  return [...now, ...gone]
}

/** Was der Planer benutzen darf: gültig und nicht gelöscht */
export function rules(list: Insight[], banned: string[]): { gap?: number; maxRun?: number } {
  const of = (id: InsightId) => list.find((x) => x.id === id && !x.old && !banned.includes(id))?.v
  const gap = of('rest')
  return { ...(gap && gap > 2 ? { gap: Math.min(4, gap) } : {}), ...(of('row') ? { maxRun: of('row') } : {}) }
}

/* ------------------------------ Rückfrage nach der Einheit ------------------------------ */

export const QUESTIONS: { k: NoteKey; q: string; o: [number, string][] }[] = [
  { k: 'effort', q: 'Wie anstrengend war es?', o: [[1, 'leicht'], [2, 'mittel'], [3, 'hart'], [4, 'sehr hart']] },
  { k: 'legs', q: 'Wie waren deine Beine?', o: [[1, 'frisch'], [2, 'normal'], [3, 'schwer']] },
  { k: 'harder', q: 'Härter als erwartet?', o: [[-1, 'leichter'], [0, 'wie erwartet'], [1, 'härter']] },
  { k: 'reserve', q: 'Wie viel Reserve hattest du noch?', o: [[1, 'keine'], [2, 'etwas'], [3, 'viel']] },
  { k: 'drive', q: 'Hattest du Lust darauf?', o: [[1, 'kaum'], [2, 'ging so'], [3, 'ja']] },
  { k: 'fit', q: 'Hat die Einheit heute gepasst?', o: [[1, 'ja'], [0, 'eher nicht']] },
]
/** je Einheit drei Fragen: Anstrengung immer, dazu zwei im Wechsel */
export function questionsFor(a: Activity): typeof QUESTIONS {
  const k = [...a.id].reduce((s, c) => s + c.charCodeAt(0), 0)
  const pool = SPORT_RE.strength.test(a.type) ? QUESTIONS.filter((q) => q.k !== 'effort' && q.k !== 'legs') : QUESTIONS.slice(1)
  return [QUESTIONS[0], pool[k % pool.length], pool[(k + 2) % pool.length]]
}

/** Lohnt sich eine Rückfrage? Nur zu harten, langen oder ungewohnten Einheiten, höchstens drei in sieben Tagen */
export function askAbout(acts: Activity[], notes: Record<string, SessionNote>, now: number): Activity | null {
  const day = new Date(now).toLocaleDateString('sv')
  const week = Object.values(notes).filter((n) => now - n.t < 7 * 864e5 && !n.skip)
  if (week.length >= 3) return null
  const a = acts.filter((x) => isSession(x) && !x.commute && x.date >= addDaysIso(day, -1)).sort((x, y) => x.start.localeCompare(y.start)).at(-1)
  if (!a || notes[a.id]) return null
  // höchstens eine Rückfrage pro Tag
  if (Object.values(notes).some((n) => n.day === a.date)) return null
  const end = Date.parse(a.start) + (a.elapsedSec ?? a.durationSec ?? 0) * 1000
  if (now < end || now - end > 36 * 36e5) return null
  const like = acts.filter((x) => isSession(x) && x.id !== a.id && x.date > addDaysIso(a.date, -30) && x.date <= a.date && x.type === a.type)
  const long = like.length >= 3 && (a.durationSec ?? 0) >= 1.25 * med(like.map((x) => x.durationSec ?? 0))
  const quiet = !Object.values(notes).some((n) => !n.skip && now - n.t < 10 * 864e5)
  return isHard(a) || long || like.length === 0 || quiet ? a : null
}
