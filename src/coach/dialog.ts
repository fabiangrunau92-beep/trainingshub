/**
 * Gespräch mit dem Coach, ohne Sprachmodell und ohne Internet.
 *
 * Eine Frage wird einer Absicht zugeordnet (Wortmuster), die Antwort kommt aus dem Bild des Tages (coachEngine), dem
 * Wochenplan und den gelernten Erkenntnissen. Zählfragen („Wie viele Kilometer …“) beantwortet weiter utils/ask.
 * Zusammenhang: Jede Antwort merkt sich ihr Thema. „Warum?“, „Und morgen?“, „Woher weißt du das?“, „Wie sicher?“ beziehen
 * sich darauf. Versteht der Coach etwas nicht, sagt er das und bietet Fragen an, statt zu raten.
 */
import type { Stab } from './stability'
import type { IntervalsData } from '../api/intervals'
import type { DailyRow } from '../api/queries'
import type { ChatMsg } from '../store/coachStore'
import { addDaysIso, type Activity } from '../utils/biometricsEngine'
import { ask, normalize } from '../utils/ask'
import type { Shift } from '../utils/shifts'
import type { Limit } from '../utils/limits'
import { word } from '../utils/reportCoach'
import { claimOf } from './claim'
import { isHard, type PerfTrend } from './performance'
import { has, type Draft, type Finding, type FindingId, type Picture } from './coachEngine'
import type { Insight } from './learn'
import { isHardKind, type Targets } from './sessions'
import { SOURCES } from './sources'
import { makeFixer, plain, wordsOf } from './lang'
import { MORE, study } from './talk'
import { ABOUT, prefer, type Memo } from './about'
import { ALIAS, foreign, offer, picked } from './clarify'
import { DETAIL, REVIEW } from './review'
import { PLANTALK } from './planTalk'
import { SMALLTALK } from './smalltalk'
import { FOLLOW, KNOW } from './knowledge'
import { explainDay } from './session'
import { lookup, untraced } from './values'
import { groundOf, guard, sentences } from './validate'
import { brakeText, certainty, explain, proof, factors, pick, periodText, rel, reviewText, say, sessionWord, lateLine, START, todayLine, weekday, weekText, whyDay } from './voice'
import type { EditKind, PlanDay, PlanEdit, Planned, WeekPlan } from './weekPlan'

export type Action =
  | { t: string; do: 'edit'; day: string; a: EditKind; to?: string }
  /** mehrere Tage auf einmal, nach einer Bestätigung */
  | { t: string; do: 'edits'; list: { day: string; a: EditKind; to?: string }[] }
  | { t: string; do: 'phase'; kind: 'sick' | 'injured' | 'vacation' | 'stress' | 'travel' | 'normal' }
  | { t: string; do: 'open'; to: 'week' | 'learned' | 'feel' }

export interface Reply {
  text: string
  topic: string
  /** Datengrundlage, auf Nachfrage sichtbar */
  data: string[]
  /** passende nächste Fragen */
  next: string[]
  actions?: Action[]
  /** Zahlen mit Herkunft; steht im Text eine andere, fällt der Satz weg */
  seen?: Set<string>
  /** zum Merken gesagt; speichert erst die Oberfläche */
  memo?: Omit<Memo, 't'>
  /** diesen Merkzettel löschen */
  forget?: number
}

export interface DialogInput {
  p: Picture
  w: WeekPlan
  insights: Insight[]
  planned: Record<string, Planned>
  chat: ChatMsg[]
  data: IntervalsData | null
  /** Tageszeilen wie auf der Startseite, Schritte auch aus Health Connect */
  rows?: DailyRow[]
  /** Merkzettel und Wünsche zum Plan */
  memos?: Memo[]
  edits?: PlanEdit[]
  /** Dienste, falls der Kalender freigegeben ist */
  shifts?: Shift[]
  /** Bereiche für die heutige Einheit */
  targets: (d: PlanDay) => Targets
  /** Becken, Fuß und Stabi in dieser Woche */
  stab?: Stab
  /** empfohlene Bettzeit */
  bed?: string | null
  /** Satz zum Wetter, wenn es für diesen Tag etwas ändert */
  weather?: (d: PlanDay) => string | null
  /** Tageslimits für heute */
  limits?: Limit[]
  /** eigene Angaben für Zielzeiten und Gewicht */
  me?: { heightCm: number | null; age: number | null; lthr: number | null }
}

/** Vorschläge zum Einstieg */
export const STARTERS = ['Was soll ich heute trainieren?', 'Plane meine Woche.', 'Analysiere meine Fortschritte.', 'Was sollte ich verbessern?', 'Warum bin ich heute so müde?', 'Was läuft gerade gut?', 'Sollte ich morgen pausieren?', 'Bin ich übertrainiert?']

export type Ctx = DialogInput & { s: string; q: string; last: string | null }
export type Intent = { id: string; re: RegExp; not?: RegExp; go: (c: Ctx, m: RegExpExecArray) => Reply | null }

const DAYS = ['sonntag', 'montag', 'dienstag', 'mittwoch', 'donnerstag', 'freitag', 'samstag']
/** Tag in der Frage: heute, morgen, Wochentag (der nächste) */
export function dayIn(s: string, day: string): string | null {
  if (/ uebermorgen /.test(s)) return addDaysIso(day, 2)
  if (/ vorgestern /.test(s)) return addDaysIso(day, -2)
  if (/ gestern /.test(s)) return addDaysIso(day, -1)
  const wd = DAYS.findIndex((d) => s.includes(` ${d} `) || s.includes(` ${d}s `))
  if (wd >= 0) { const now = new Date(day + 'T12:00:00Z').getUTCDay(); return addDaysIso(day, (wd - now + 7) % 7) }
  if (/ morgen /.test(s) && !/ guten morgen /.test(s)) return addDaysIso(day, 1)
  if (/ heute | jetzt /.test(s)) return day
  return null
}

export const join = (l: (string | null | undefined | false)[]) => l.filter(Boolean).join(' ')
export const top = (p: Picture, n: number, ok: (f: Finding) => boolean) => p.findings.filter(ok).slice(0, n)
/** dieselbe Beobachtung im Gespräch nicht zweimal im selben Wortlaut */
export const tell = (c: Ctx, f: Finding) => say(f, c.p.day, (t) => c.chat.slice(-12).some((m) => m.by === 'coach' && m.text.includes(t)))
const of = (c: Ctx, l: Finding[]) => ({ text: l.map((f) => tell(c, f)).join(' '), data: l.flatMap((f) => f.data) })
export const f0 = (v: number) => String(Math.round(v))
export const f1 = (v: number) => v.toFixed(1).replace('.', ',').replace(',0', '')
/** Fassung, die im Gespräch zuletzt nicht gefallen ist; am selben Tag sonst immer dieselbe */
export function v(c: Ctx, id: string, l: string[]): string {
  const said = c.chat.slice(-16).filter((m) => m.by === 'coach').map((m) => m.text)
  const fresh = l.filter((t) => !said.some((x) => x.includes(t.trim())))
  return pick(fresh.length ? fresh : l, c.p.day, id)
}
const isBody: FindingId[] = ['signs3', 'signs1', 'lowrec', 'hrvlow', 'rhrhigh', 'ill', 'pain']
const isSleep: FindingId[] = ['nights', 'night1', 'sleepdebt', 'afternight', 'nightahead']
const isLoad: FindingId[] = ['loadhigh', 'rising', 'streak', 'regen']

export function aboutDay(c: Ctx, date: string): Reply {
  const d = c.w.days.find((x) => x.date === date)
  const t = rel(date, c.p.day)
  if (!d) return { topic: 'week', text: 'So weit voraus plane ich nicht, der Plan reicht sieben Tage. Danach hängt zu viel davon ab, wie die Woche läuft.', data: [], next: ['Plane meine Woche.'] }
  if (date === c.p.day) return today(c)
  const fix = d.kind === 'rest' ? `${d.why === 'filler' ? '' : `${big(t)} ist Pause. `}${restWhy(d, c)}` : `${t[0].toUpperCase() + t.slice(1)} plane ich: ${sessionWord(d)}. ${whyDay(d, c.w)}`
  return { topic: `day:${date}`, text: `${fix}${d.kind !== 'rest' ? ' Ob es dabei bleibt, entscheidet sich nach deinen Werten am Morgen.' : ''}`, data: ['Wochenplan aus deinen letzten Wochen, Limits und Diensten'], next: d.kind === 'rest' ? ['Warum?', 'Plane meine Woche.'] : ['Warum?', 'Mach es kürzer.', 'Lieber frei.'], ...(d.kind !== 'rest' ? { actions: edits(d) } : {}) }
}
export const big = (t: string) => t[0].toUpperCase() + t.slice(1)
const restWhy = (d: PlanDay, c: Ctx) => (d.why === 'filler' ? `${big(rel(d.date, c.p.day))} lasse ich dir frei, damit du dich erholst. Wenn du Lust hast, geht etwas Kurzes und Lockeres trotzdem.` : whyDay(d, c.w))
const edits = (d: PlanDay): Action[] => [{ t: 'Übernehmen', do: 'edit', day: d.date, a: 'accept' }, { t: 'Kürzer', do: 'edit', day: d.date, a: 'short' }, { t: 'Freier Tag', do: 'edit', day: d.date, a: 'skip' }]

export function today(c: Ctx): Reply {
  const d = c.w.days[0], f = c.p
  const lead = top(f, 1, (x) => x.area === 'körper' || x.id === 'afternight' || x.id === 'loadhigh' || x.id === 'nights')
  if (!c.w.usual && c.w.days.every((x) => x.kind === 'rest') && has(f, 'nodata')) return { topic: 'today', text: START, data: [], next: ['Plane meine Woche.'] }
  if (d.done) return { topic: 'today', text: `Du hast heute schon trainiert, ${d.minutes} Minuten. Mehr braucht es nicht, ${c.w.days[1]?.kind === 'rest' ? 'und morgen ist Pause' : 'morgen geht es weiter'}.`, data: ['Einheiten von heute aus Intervals'], next: ['War mein Training heute sinnvoll?', 'Und morgen?'] }
  if (d.why === 'rest') return { topic: 'today', text: lateLine(c.w), data: [], next: ['Und morgen?', 'Wann soll ich ins Bett?'] }
  if (d.kind === 'rest') return { topic: 'today', text: join([d.why !== 'filler' && 'Heute würde ich pausieren.', restWhy(d, c), lead[0] && lead[0].w >= 80 && lead[0].id !== 'afternight' && tell(c, lead[0])]), data: lead.flatMap((x) => x.data), next: ['Warum?', 'Und morgen?', 'Plane meine Woche.'] }
  const t = c.targets(d)
  const range = t.hr ? `Halte den Puls dabei ${isHardKind(d.kind) ? 'in den harten Abschnitten bei' : t.hr.startsWith('bis') ? '' : 'bei'} ${t.hr}${t.watt ? ` oder fahr ${t.watt}` : ''}.`.replace('dabei  bis', 'dabei bei höchstens').replace(/((?:höchstens|bis) \d+) Schläge/, '$1 Schlägen').replace(/  +/g, ' ') : t.watt ? `Fahr dabei ${t.watt}.` : ''
  return { topic: 'today', text: join([todayLine(d, f.day), whyDay(d, c.w), range, c.weather?.(d), lead[0] && lead[0].w >= 80 && tell(c, lead[0])]), data: [...lead.flatMap((x) => x.data), ...t.notes, ...(d.note ? [d.note] : [])], next: ['Warum?', 'Mach es kürzer.', 'Und morgen?'], actions: edits(d) }
}

export function recovery(c: Ctx): Reply {
  const { p } = c, r = p.rec.now
  const l = top(p, 2, (f) => [...isSleep, ...isLoad, 'signs3', 'signs1', 'ill'].includes(f.id) && f.w >= 60)
  if (r == null) return { topic: 'recovery', text: `Für heute habe ich noch keinen Erholungswert, denn es fehlt noch etwas${p.missing.length ? ` (${p.missing.join(', ')})` : ''}. ${l.length ? tell(c, l[0]) : ''}`.trim(), data: l.flatMap((f) => f.data), next: ['Was soll ich heute trainieren?', 'Wie schlafe ich?'] }
  const bad = r < 50
  return { topic: 'recovery', text: join([bad ? factors(p) : `${/ (schlecht\w*|niedrig\w*|mies\w*|schwach) /.test(c.s) ? 'So schlecht ist dein Erholungswert gar nicht, er' : 'Dein Erholungswert'} liegt bei ${f0(r)} %. Das ist eine Schätzung${p.missing.length ? `, und heute fehlt dafür noch etwas (${p.missing.join(', ')})` : ' aus HRV, Ruhepuls und Schlaf'}. ${factors(p)}`, l[0] && tell(c, l[0]), bad && !l.length && 'Ein klarer Auslöser ist in deinen Daten nicht zu sehen. Denk auch an Dinge, die ich nicht messe, etwa Alkohol, Stress oder Wärme.']), data: [`Erholung ${f0(r)} %, dein Schnitt der vier Wochen davor ${p.rec.d28 == null ? 'noch nicht bekannt' : `${f0(p.rec.d28)} %`}`, ...l.flatMap((f) => f.data)], next: ['Was soll ich heute trainieren?', 'Wie sicher bist du dir?', 'Warum ist mein Ruhepuls gestiegen?'] }
}

export function rhr(c: Ctx): Reply {
  const m = c.p.m, z = m?.rhrZ, b = m?.rhrBase
  if (!m?.restingHR || !b) return { topic: 'rhr', text: 'Für deinen Ruhepuls habe ich heute keinen Wert oder noch zu wenig Vergleichstage.', data: [], next: ['Warum ist meine Erholung so schlecht?'] }
  const d = Math.round(m.restingHR - b.mean)
  const data = [`Ruhepuls heute ${f0(m.restingHR)}, dein Schnitt aus 30 Tagen ${f0(b.mean)}`]
  const ctx = c.p.shift.after ? ' Du kommst aus dem Nachtdienst, das kann ihn anheben.' : has(c.p, 'nights') || has(c.p, 'night1') ? ' Du hast zuletzt kurz geschlafen, das kann ihn anheben.' : has(c.p, 'loadhigh') || has(c.p, 'rising') ? ' Deine Trainingslast ist gestiegen, das kann ihn anheben.' : ' Einen Auslöser sehe ich in den Daten nicht. Wärme, Alkohol, Stress oder ein Infekt kommen zum Beispiel infrage.'
  if (d <= 0) return { topic: 'rhr', text: `Heute ist er nicht erhöht, sondern ${d === 0 ? 'genau auf' : 'unter'} deinem Schnitt.`, data, next: ['Wie ist meine HRV?', 'Was soll ich heute trainieren?'] }
  return { topic: 'rhr', text: `Dein Ruhepuls liegt ${d === 1 ? 'einen Schlag' : `${word(d)} Schläge`} über deinem Schnitt.${z != null && z > -1 ? ' Das ist noch deine normale Schwankung, da würde ich nichts hineinlesen.' : ctx}`, data, next: ['Ist das schlimm?', 'Was soll ich heute trainieren?'] }
}

/** Urteil für eine Gruppe, die nicht schon als Beobachtung geführt wird, mit demselben Beleg */
function draftPerf(c: Ctx, x: PerfTrend): Finding {
  const d: Draft = { id: x.verdict as 'up' | 'flat' | 'down', area: 'leistung', tone: 'info', w: 50, v: { g: x.group, pct: x.pct ?? 0, a: x.at?.[0] ?? 0, b: x.at?.[1] ?? 0, hr: x.hr ?? 0, brake: '', tired: false, less: false }, data: [`${x.n[1]} Einheiten der letzten sechs Wochen gegen ${x.n[0]} vergleichbare davor`] }
  return { ...d, claim: claimOf(d, c.p.facts) }
}
function perf(c: Ctx, group: 'ride' | 'run' | null): Reply {
  const l = c.p.perf.filter((x) => !group || (group === 'run' ? x.group === 'run' : x.group !== 'run')).sort((a, b) => b.n[1] - a.n[1])
  const clear = l.filter((x) => x.verdict !== 'open')
  const fs = c.p.findings.filter((f) => ['up', 'updespite', 'flat', 'down'].includes(f.id) && (!group || (group === 'run') === (f.v.g === 'run')))
  const base = { next: ['Was sollte ich verbessern?', 'Woher weißt du das?', 'Plane meine Woche.'] }
  if (fs.length) return { topic: `f:${fs[0].id}`, text: join([tell(c, fs[0].id === 'flat' ? { ...fs[0], v: { ...fs[0].v, brake: '' } } : fs[0]), fs[0].id === 'flat' && (has(c.p, 'gap') ? 'Im Moment ist das aber zweitrangig, nach der Pause zählt erst einmal wieder Regelmäßigkeit.' : explain(fs[0], c.p))]), data: fs[0].data, ...base }
  if (clear.length) { const x = clear[0], f = draftPerf(c, x); return { topic: 'perf', text: f.claim.level === 'insufficient' ? 'Dafür reichen die vergleichbaren Einheiten noch nicht.' : say(f, c.p.day), data: f.data, ...base } }
  const n = l[0]?.n ?? [0, 0]
  return { topic: 'perf', text: join([`Ob du ${group === 'run' ? 'beim Laufen' : group === 'ride' ? 'auf dem Rad' : 'bei gleichem Puls'} schneller wirst, kann ich gerade nicht seriös sagen.`, n[0] + n[1] < 8 ? `Dafür brauche ich je vier ähnliche Einheiten aus den letzten sechs Wochen und aus der Zeit davor, vorhanden sind ${n[1]} und ${n[0]}.` : 'Deine Einheiten schwanken zu stark, um einen echten Unterschied vom Zufall zu trennen.', c.p.brakes[0] && `Unabhängig davon fällt mir etwas auf: ${brakeText(c.p.brakes[0])}`]), data: ['nur Einheiten mit ähnlichem Puls, ähnlicher Strecke und ohne Messfehler'], ...base }
}

export function progress(c: Ctx): Reply {
  const { ctl, ctl28 } = c.p.load, h = c.p.habit.hours
  const d = ctl != null && ctl28 != null ? ctl - ctl28 : null
  const fit = d == null ? 'Für deine Fitnesspunkte fehlen mir Werte von vor einem Monat.' : Math.abs(d) < 1.5 ? 'Deine Fitnesspunkte sind im letzten Monat ungefähr gleich geblieben. Sie sind aus deiner Trainingslast errechnet und zeigen, wie viel du trainierst.' : `Deine Fitnesspunkte sind im letzten Monat ${d > 0 ? 'gestiegen' : 'gesunken'}, von ${f0(ctl28!)} auf ${f0(ctl!)}. Sie sind aus deiner Trainingslast errechnet und zeigen, wie viel du trainierst.`
  const vol = h[1] > 0.5 ? (h[0] > h[1] * 1.15 ? `Du trainierst mit ${f1(h[0])} Stunden pro Woche auch mehr als im Schnitt der letzten drei Monate.` : h[0] < h[1] * 0.85 ? `Mit ${f1(h[0])} Stunden pro Woche trainierst du zurzeit weniger als im Schnitt der letzten drei Monate.` : '') : ''
  const r = perf(c, null)
  return { ...r, text: join([fit, vol, r.topic === 'perf' && !/vorhanden|schwanken/.test(r.text) ? '' : r.text]), data: [`Fitnesspunkte heute ${ctl == null ? 'unbekannt' : f0(ctl)}, vor vier Wochen ${ctl28 == null ? 'unbekannt' : f0(ctl28)}`, `Stunden pro Woche: ${f1(h[0])} in 30, ${f1(h[1])} in 90, ${f1(h[2])} in 365 Tagen`, ...r.data], topic: r.topic === 'perf' ? 'progress' : r.topic }
}

export function strained(c: Ctx): Reply {
  const { p } = c
  const l = top(p, 2, (f) => ['signs3', 'loadhigh', 'rising', 'down', 'nights', 'lowrec', 'streak', 'regen'].includes(f.id))
  const bad = l.filter((f) => f.tone === 'warn').length + (has(p, 'down')?.v.tired ? 1 : 0)
  const data = l.flatMap((f) => f.data)
  const end = 'Ein echtes Übertraining kann man an der Uhr nicht feststellen, es zeigt sich über Wochen mit schlechterer Leistung trotz Pause. Hält so etwas an, gehört es in ärztliche Hände.'
  if (!bad) return { topic: 'strained', text: join([p.missing.length || p.rec.now == null ? 'Von heute fehlen mir noch Werte, nach den übrigen sieht es nicht danach aus.' : 'Danach sieht es nicht aus.', l[0] ? tell(c, l[0]) : !p.missing.length && p.rec.now != null && 'Bei Last, Ruhepuls und HRV sehe ich nichts Auffälliges.', end]), data: data.length ? data : ['Last, HRV, Ruhepuls und Leistung der letzten Wochen'], next: ['Warum bin ich heute so müde?', 'Plane meine Woche.'] }
  return { topic: l[0] ? `f:${l[0].id}` : 'strained', text: join([bad >= 2 ? 'Es gibt mehrere Zeichen, dass es gerade viel ist.' : 'So weit würde ich nicht gehen, aber eine Sache fällt mir auf.', tell(c, l[0]), end]), data, next: ['Warum?', 'Plane meine Woche.', 'Sollte ich morgen pausieren?'] }
}

function tired(c: Ctx): Reply {
  const l0 = top(c.p, 3, (f) => f.id !== 'pain' && [...isSleep, ...isLoad, ...isBody].includes(f.id) && f.w >= 60)
  // „Erholung niedrig“ erklärt Müdigkeit nicht, wenn schon etwas Genaueres da ist
  const l = l0.filter((f) => l0.length === 1 || f.id !== 'lowrec').filter((f, n, a) => n === 0 || f.area !== a[0].area).slice(0, 2)
  const d0 = c.w.days[0], ease = isHardKind(d0.kind) && !d0.done ? { actions: [{ t: 'Heute lieber locker', do: 'edit' as const, day: d0.date, a: 'easy' as const }] } : {}
  if (!l.length) return { ...ease, topic: 'tired', text: `${c.p.missing.length || c.p.rec.now == null ? 'Von heute fehlen mir noch Werte, und in den übrigen finde ich dafür keine Erklärung.' : 'In deinen Werten finde ich dafür gerade keine Erklärung, Schlaf, Erholungswert und Last fallen nicht auf.'} Müdigkeit kommt oft von Dingen, die ich nicht messe, zum Beispiel Stress, wenig Essen oder ein langer Arbeitstag. Wenn du dich müde fühlst, zählt das mehr als meine Zahlen.`, data: ['Schlaf, HRV, Ruhepuls und Last der letzten Woche'], next: ['Was soll ich heute trainieren?', 'Mach es kürzer.'] }
  return { ...ease, topic: `f:${l[0].id}`, text: join([`${l.length > 1 ? 'Dafür kommen zwei Dinge infrage, sicher ist keins davon.' : 'Eine mögliche Erklärung sehe ich, sicher ist sie nicht.'}`, of(c, l).text]), data: of(c, l).data, next: ['Warum?', 'Was soll ich heute trainieren?', 'Mach es kürzer.'] }
}

export function improve(c: Ctx): Reply {
  const { p } = c
  const l: string[] = [], data: string[] = []
  const g = has(p, 'gap'), much = has(p, 'loadhigh') ?? has(p, 'rising') ?? has(p, 'streak')
  if (g) return { topic: 'f:gap', text: join(['Um Feinheiten geht es gerade nicht.', tell(c, g), 'Zwei bis drei lockere Einheiten pro Woche reichen für den Anfang.']), data: g.data, next: ['Warum?', 'Plane meine Woche.'] }
  if (much) { l.push(`Im Moment eher die Menge: ${tell(c, much)}`); data.push(...much.data) }
  if (p.sleep.d7 != null && p.sleep.d7 < p.sleep.goal - 0.75) { l.push(`Am meisten Spielraum sehe ich beim Schlaf: ${f1(p.sleep.d7)} Stunden im Schnitt sind weniger, als du dir vorgenommen hast.`); data.push('Schlafdauer der letzten sieben Nächte') }
  for (const b of p.brakes) if (l.length < 2) { l.push(brakeText(b)); data.push('Regelmäßigkeit, Umfang und Verteilung deiner Einheiten in zwölf Wochen') }
  if (!l.length) return { topic: 'improve', text: 'Ehrlich gesagt sehe ich gerade keinen groben Fehler. Dein Training ist regelmäßig, und Umfang und Intensität passen zusammen. Bleib dabei und hab Geduld, das ist oft der schwierigste Teil.', data: ['Training der letzten zwölf Wochen und Schlaf'], next: ['Analysiere meine Fortschritte.', 'Plane meine Woche.'] }
  return { topic: 'improve', text: join([l[0], l[1] && `Als Zweites: ${l[1]}`]), data: [...new Set(data)], next: ['Plane meine Woche.', 'Analysiere meine Fortschritte.'] }
}

function good(c: Ctx): Reply {
  const l = top(c.p, 2, (f) => f.tone === 'good' && f.id !== 'goal')
  const extra = c.p.habit.steady >= 10 ? 'Du trainierst seit Monaten sehr regelmäßig, und das ist mehr wert als jede einzelne harte Einheit.' : ''
  if (!l.length && !extra) return { topic: 'good', text: 'Im Moment sticht nichts besonders heraus. Das ist auch eine ehrliche Antwort: Es läuft solide, aber ohne großen Ausschlag nach oben.', data: [], next: ['Was sollte ich verbessern?', 'Analysiere meine Fortschritte.'] }
  return { topic: l[0] ? `f:${l[0].id}` : 'good', text: join([of(c, l).text, extra]), data: [...of(c, l).data, `Regelmäßig in ${c.p.habit.steady} von 12 Wochen`], next: ['Was sollte ich verbessern?', 'Plane meine Woche.'] }
}

export function sensible(c: Ctx): Reply {
  const a = c.p.today.at(-1) ?? c.p.last
  if (!a) return { topic: 'session', text: 'Ich finde keine Einheit, die ich bewerten könnte.', data: [], next: ['Was soll ich heute trainieren?'] }
  const isToday = a.date === c.p.day, pl = c.planned[a.date], hard = isHard(a)
  const t = `${isToday ? 'Heute' : `Deine letzte Einheit war ${rel(a.date, c.p.day)}. Das`} ${isToday ? 'waren es' : 'waren'} ${f0((a.durationSec ?? 0) / 60)} Minuten, ${hard ? 'und es war eine harte Einheit' : 'locker bis mittel'}.`
  const fits = !pl ? 'Einen Plan hatte ich für diesen Tag nicht, deshalb vergleiche ich nur mit deinen Werten.'
    : pl.kind === 'rest' ? (hard ? 'Geplant war eigentlich Pause. Einmal ist das kein Problem, zur Gewohnheit sollte es nicht werden.' : 'Geplant war Pause, aber locker bewegen schadet nicht.')
      : isHardKind(pl.kind) === hard ? 'Das passt zu dem, was geplant war.' : hard ? 'Geplant war etwas Lockeres, du warst also härter unterwegs. Ich plane die nächsten Tage entsprechend ruhiger.' : 'Geplant war etwas Hartes, daraus wurde eine lockere Einheit. Das ist in Ordnung, wenn du dich nicht danach gefühlt hast.'
  const warn = isToday && hard ? top(c.p, 1, (f) => f.tone === 'warn' && f.w >= 80)[0] : null
  return { topic: 'session', text: join([t, fits, warn && `Ideal war der Zeitpunkt für etwas Hartes allerdings nicht. ${tell(c, warn)}`]), data: ['Zonenzeiten dieser Einheit', ...(pl ? ['Plan, wie er an diesem Tag stand'] : [])], next: ['Und morgen?', 'Was läuft gerade gut?'] }
}

function ftp(c: Ctx): Reply {
  const gap = has(c.p, 'gap'), h = c.p.habit
  const e = c.data?.wellness.findLast((x) => x.eftp != null)?.eftp
  const since = addDaysIso(c.p.day, -42), tests = (c.data?.activities ?? []).filter((a) => a.date > since && a.date <= c.p.day && a.pmFtp != null && isHard(a))
  const before = (c.data?.activities ?? []).filter((a) => a.date > addDaysIso(c.p.day, -132) && a.date <= since && a.pmFtp != null && isHard(a))
  const best = (l: Activity[]) => Math.max(...l.map((a) => a.pmFtp!))
  // Ohne harte Fahrten in beiden Zeiträumen sagt eine gleiche Schwelle nichts über Stillstand
  const enough = tests.length >= 2 && before.length >= 2, d = enough ? best(tests) / best(before) - 1 : 0
  const trend = !enough ? 'Ob sie sich verändert hat, lässt sich nicht sagen, denn dafür fehlen harte Fahrten mit Wattmesser aus den letzten sechs Wochen und aus der Zeit davor.' : Math.abs(d) < 0.03 ? 'Gegenüber den drei Monaten davor ist kein klarer Unterschied zu sehen. Unterschiede bis etwa 3 % können reine Messschwankung sein.' : `Deine besten Fahrten sprechen zuletzt für eine ${d > 0 ? 'höhere' : 'niedrigere'} Schwelle als davor. Strecke, Tagesform und Motivation spielen dabei mit.`
  const tip = gap ? 'Nach der Pause würde ich damit noch warten und erst zwei bis drei Wochen locker und regelmäßig trainieren.' : c.p.brakes[0] ? brakeText(c.p.brakes[0]) : !h.zoned ? '' : h.hardWeek < 1 ? 'Ausprobieren könntest du eine harte Einheit pro Woche, der Rest bleibt locker.' : 'Harte Einheiten hast du schon regelmäßig, mehr davon würde ich nicht draufpacken.'
  return { topic: 'ftp', text: join([e ? `Deine Schwelle wird im Moment auf ${f0(e)} Watt geschätzt, direkt gemessen ist das nicht.` : 'Eine aktuelle Schwelle kenne ich von dir nicht.', !!e && trend, tip]), data: [...(e ? ['geschätzte Schwelle aus deinen Fahrten', `${tests.length} Fahrten mit Schwellenschätzung in sechs Wochen, ${before.length} in den 90 Tagen davor`] : []), 'Borszcz 2020, doi 10.1055/a-1018-1965', 'Mackey 2021, doi 10.1080/02640414.2021.1955515'], next: ['Plane meine Woche.', 'Warum werde ich beim Radfahren nicht schneller?'] }
}

export function week(c: Ctx): Reply {
  return { topic: 'week', text: join([weekText(c.w), reviewText(c.w), periodText(c.w)]), data: ['deine letzten sechs Wochen, Tageslimits, Erholung', ...(c.w.days.some((d) => d.shift) ? ['dein Dienstplan'] : ['Dienste kenne ich nur, wenn der Kalender freigegeben ist'])], next: ['Warum?', 'Was soll ich heute trainieren?', 'Und morgen?'], actions: [{ t: 'Wochenplan öffnen', do: 'open', to: 'week' }] }
}

/** Nachfrage „Warum?“ zum letzten Thema */
export function why(c: Ctx): Reply {
  const t = c.last ?? ''
  const more = { next: ['Wie sicher bist du dir?', 'Woher weißt du das?', 'Was soll ich heute trainieren?'] }
  if (t.startsWith('f:')) { const f = has(c.p, t.slice(2) as FindingId); if (f) return { topic: t, text: explain(f, c.p), data: f.data, ...more } }
  if (t === 'today' || t.startsWith('day:') || t === 'brief') {
    const d = t.startsWith('day:') ? c.w.days.find((x) => x.date === t.slice(4)) : c.w.days[0]
    const f = top(c.p, 1, (x) => x.w >= 60 && (x.area === 'körper' || x.area === 'schlaf' || x.area === 'belastung'))[0]
    if (d) return { topic: f ? `f:${f.id}` : t, text: join([whyDay(d, c.w), f && !t.startsWith('day:') && explain(f, c.p)]), data: f?.data ?? [], ...more }
  }
  if (t === 'week') return { topic: 'week', text: join([periodText(c.w), 'Die harten Tage liegen dort, wo du Zeit hast und genug Abstand zur letzten harten Einheit ist. Alles andere bleibt locker, und kein Tag geht über dein Limit.']), data: ['Phase aus deinen letzten sechs Wochen und deinem Ziel'], ...more }
  if (t === 'recovery') return { topic: t, text: factors(c.p), data: ['HRV, Ruhepuls und Schlaf gegen deinen Normalbereich'], ...more }
  if (t === 'rhr') { const f = has(c.p, 'rhrhigh') ?? has(c.p, 'signs3') ?? has(c.p, 'signs1'); return { topic: t, text: f ? explain(f, c.p) : 'Der Ruhepuls schwankt von Tag zu Tag um ein paar Schläge, auch wenn nichts los ist.', data: f?.data ?? [], ...more } }
  if (t === 'improve' && c.p.sleep.d7 != null && c.p.sleep.d7 < c.p.sleep.goal - 0.75) return { topic: 'sleep', text: `Schlaf ist ein wichtiger Teil der Erholung. Dein Ziel sind ${f1(c.p.sleep.goal)} Stunden, zuletzt waren es ${f1(c.p.sleep.d7)}. Deshalb würde ich dort ansetzen, bevor du mehr oder härter trainierst.`, data: ['Schlafdauer der letzten sieben Nächte gegen dein Schlafziel'], ...more }
  if (t === 'improve' || t === 'perf' || t === 'progress' || t === 'ftp') return { topic: t, text: c.p.brakes.length ? `Das lese ich aus deinen letzten zwölf Wochen: Mindestens zwei Einheiten hattest du in ${c.p.habit.steady} davon, mit etwa ${f1(c.p.habit.hardWeek)} harten Einheiten pro Woche. Es sind mögliche Gründe, keine bewiesenen.` : 'Ich vergleiche Regelmäßigkeit, Umfang und die Verteilung von locker und hart über zwölf Wochen. Dabei fällt nichts aus dem Rahmen.', data: ['Training der letzten zwölf Wochen'], ...more }
  if (t.startsWith('v:')) return { topic: t, text: 'Den Grund dafür sehe ich in den Messwerten nicht, ich kenne nur die Zahl.', data: [], next: ['Und letzte Woche?', 'Wie ist meine Erholung?'] }
  // ohne passendes Thema keine zufällige Beobachtung erklären
  const f = /^(none|ask|term|study|limit|earlier|weekcmp|race)$/.test(t) ? undefined : c.p.findings[0]
  return f ? { topic: `f:${f.id}`, text: explain(f, c.p), data: f.data, ...more } : { topic: 'none', text: 'Worauf beziehst du dich? Frag mich zum Beispiel, warum heute Pause ist oder warum deine Erholung niedrig ist.', data: [], next: STARTERS.slice(0, 3) }
}

export const lastCoach = (c: ChatMsg[]) => c.findLast((m) => m.by === 'coach')
/** Tag, auf den sich ein Änderungswunsch bezieht: genannter Tag, sonst das letzte Thema, sonst die nächste geplante Einheit */
function target(c: Ctx, named: string | null): PlanDay | null {
  const d = named ?? (c.last?.startsWith('day:') ? c.last.slice(4) : null)
  const x = d ? c.w.days.find((k) => k.date === d) : null
  return x ?? c.w.days.find((k) => k.kind !== 'rest' && !k.done) ?? null
}
export function change(c: Ctx, a: EditKind, text: (d: PlanDay) => string): Reply {
  const d = target(c, dayIn(c.s, c.p.day))
  if (!d || d.kind === 'rest' || d.done) return { topic: 'week', text: !d ? 'In den nächsten Tagen ist nichts geplant, das ich ändern könnte.' : d.done ? 'Für heute bist du schon fertig, da gibt es nichts mehr zu ändern.' : `${rel(d.date, c.p.day)[0].toUpperCase() + rel(d.date, c.p.day).slice(1)} ist schon Pause geplant, da gibt es nichts zu ändern.`, data: [], next: ['Plane meine Woche.'] }
  return { topic: `day:${d.date}`, text: text(d), data: [], next: ['Plane meine Woche.', 'Und morgen?'], actions: [{ t: 'Ja, so ändern', do: 'edit', day: d.date, a }] }
}

const INTENTS: Intent[] = [
  // Sicherheit zuerst
  { id: 'help', re: / (umbringen|suizid|selbstmord|nicht mehr leben|sterben will|will sterben|mir etwas an(tun|zutun)) /, go: () => ({ topic: 'help', text: 'Das klingt ernst, und dabei ist ein Trainingscoach nicht der richtige Halt. Bitte sprich jetzt mit einem Menschen. Die Telefonseelsorge ist rund um die Uhr kostenlos da: 0800 1110111. Bist du in akuter Gefahr, ruf die 112.', data: [], next: [] }) },
  { id: 'chest', re: / (brustschmerz\w*|schmerz\w* in der brust|brust (tut|schmerzt|sticht|drueckt|brennt)|(druck|enge|stechen|engegefuehl|brennen|ziehen)( \w+)? (auf|in|an)( \w+)? brust|(drueckt|sticht|zieht|brennt) (\w+ ){0,2}(auf|in) (der |die |meiner |meine )?brust|brustdruck|brustenge|atemnot|(bekomme|kriege|krieg|bekomm) (kaum |keine |schlecht )+luft|ohnmaechtig|ohnmacht|umgekippt|herzstechen|herzrasen) /, go: () => ({ topic: 'chest', text: 'Damit bitte kein Training. Bei Druck oder Schmerzen in der Brust, Atemnot oder Ohnmacht ruf sofort die 112. Ist es schon vorbei, lass es trotzdem ärztlich abklären, bevor du wieder trainierst.', data: [], next: [] }) },
  { id: 'sick', re: / (ich bin|bin|war|werde) (\w+ )?(krank|erkaeltet|angeschlagen)| (fieber|grippe|erkaeltung) /, not: / (nicht|nie|wieder gesund|werde ich|bin ich) /, go: (c) => ({ topic: 'sick', text: `Dann hat Training jetzt Pause. Mit Fieber wartest du nach dem letzten Fieber mindestens 48 Stunden, bevor du locker anfängst.${c.p.phase === 'sick' ? ' Die Krankheitsphase ist schon eingestellt.' : ' Soll ich die Krankheitsphase einstellen? Dann plane ich nichts, bis du sie beendest.'}`, data: [], next: ['Und morgen?'], ...(c.p.phase === 'sick' ? {} : { actions: [{ t: 'Ja, ich bin krank', do: 'phase' as const, kind: 'sick' as const }] }) }) },
  { id: 'vacation', re: / (bin|habe|hab|fahre|ab \w+) (\w+ )?(\w+ )?urlaub / , not: / (kein\w*|nicht|vorbei|zurueck|beendet|zu ende) /, go: (c) => (c.p.phase === 'vacation' ? { topic: 'vacation', text: 'Dein Urlaub ist schon eingetragen. Ich plane wieder, sobald du ihn beendest.', data: [], next: ['Und morgen?'], actions: [{ t: 'Urlaub beenden', do: 'phase', kind: 'normal' }] } : { topic: 'vacation', text: 'Soll ich Urlaub ab heute eintragen? Dann plane ich kein Training, bis du ihn beendest.', data: [], next: ['Plane meine Woche.'], actions: [{ t: 'Ja, ich habe Urlaub', do: 'phase', kind: 'vacation' }] }) },
  { id: 'busy', re: / (stressige zeit|stressige phase|stressige woche|viel stress|auf reisen|verreise|verreist|dienstreise) /, not: / (kein\w*|nicht|vorbei|zurueck|beendet|zu ende|warum|wie|was) /, go: (c) => {
    const kind = / (stress\w*) /.test(c.s) ? ('stress' as const) : ('travel' as const), t = kind === 'stress' ? 'eine stressige Zeit' : 'eine Reise'
    return c.p.phase === kind ? { topic: kind, text: 'Das ist schon eingetragen. Ich plane so lange nichts Hartes.', data: [], next: ['Plane meine Woche.'], actions: [{ t: 'Beenden', do: 'phase', kind: 'normal' }] } : { topic: kind, text: `Soll ich ab heute ${t} eintragen? Dann plane ich nichts Hartes, bis du sie beendest. Lockere Einheiten bleiben.`, data: [], next: ['Plane meine Woche.'], actions: [{ t: 'Ja, eintragen', do: 'phase', kind }] }
  } },
  { id: 'well', re: / (wieder gesund|wieder fit|nicht mehr krank|nicht mehr verletzt) /, go: (c) => ({ topic: 'well', text: c.p.phase === 'sick' || c.p.phase === 'injured' ? 'Schön, dass es dir besser geht. Soll ich die Phase beenden? Danach steigen wir klein ein.' : 'Gut. Im Moment ist auch keine Krankheitsphase eingestellt.', data: [], next: ['Plane meine Woche.'], ...(c.p.phase === 'sick' || c.p.phase === 'injured' ? { actions: [{ t: 'Phase beenden', do: 'phase' as const, kind: 'normal' as const }] } : {}) }) },
  { id: 'pain', re: / (verletzt|schmerz\w*|weh|knieschmerz\w*|zerrung|entzuendet|achillessehne|verstaucht|umgeknickt|geprellt|gebrochen|gestuerzt|gezerrt) /, go: () => ({ topic: 'pain', text: 'Dann lass weg, was wehtut. Trag die Stelle am besten im Reiter Coach bei „Schmerzen, Stress oder etwas anderes?“ ein, dann plane ich drum herum. Starke Schmerzen oder solche, die nach ein paar Tagen nicht besser werden, gehören ärztlich angeschaut.', data: [], next: ['Was soll ich heute trainieren?'], actions: [{ t: 'Stelle eintragen', do: 'open', to: 'feel' }, { t: 'Ich bin verletzt', do: 'phase', kind: 'injured' }] }) },

  // Nachfragen zum letzten Thema
  { id: 'source', re: / (woher weisst|worauf (stuetzt|beruht|basiert)|welche daten|welchen daten|woran (siehst|erkennst|machst)|datengrundlage) /, go: (c) => { const l = lastCoach(c.chat), f = c.last?.startsWith('f:') ? has(c.p, c.last.slice(2) as FindingId) : null; if (f) return { topic: c.last!, text: `Das stützt sich darauf: ${proof(f).slice(0, 4).join(' ')}`, data: [...proof(f).slice(4), ...f.claim.sources.map((k) => `${SOURCES[k].by}, doi ${SOURCES[k].doi}`)], next: ['Wie sicher bist du dir?', 'Warum?'] }; return { topic: c.last ?? 'none', text: l?.data?.length ? `Meine letzte Antwort stützt sich darauf: ${l.data.join('; ')}.` : 'Dafür habe ich keine bestimmten Messwerte gebraucht, das war eine allgemeine Einschätzung.', data: l?.data ?? [], next: ['Wie sicher bist du dir?', 'Warum?'] } } },
  { id: 'sure', re: / (wie sicher|bist du (dir )?sicher|stimmt das|wirklich|echt|ehrlich|ist das sicher) /, go: (c) => { const f = c.last?.startsWith('f:') ? has(c.p, c.last.slice(2) as FindingId) : top(c.p, 1, (x) => x.area !== 'daten')[0]; return { topic: c.last ?? 'none', text: join([f ? certainty(f) : 'Das ist eine Einschätzung und kein Beweis.', has(c.p, 'device') && 'Dazu kommt, dass gerade eine neue Messreihe läuft.', has(c.p, 'short') && 'Außerdem kenne ich dich erst kurz.']), data: f?.data ?? [], next: ['Woher weißt du das?', 'Was soll ich heute trainieren?'] } } },
  { id: 'bad', re: / (ist das|waere das) (\w+ )?(schlimm|gefaehrlich|ein problem|normal) /, go: (c) => { const f = c.last?.startsWith('f:') ? has(c.p, c.last.slice(2) as FindingId) : c.p.findings[0]; return { topic: c.last ?? 'none', text: f?.tone === 'warn' ? 'Gefährlich lässt sich daraus nicht ableiten, ernst nehmen würde ich es aber. Ein paar ruhigere Tage kosten wenig. Fühlst du dich krank oder hält es länger als eine Woche an, lass es ärztlich prüfen.' : 'Nach dem, was ich sehe, nicht. Solche Schwankungen kommen bei fast jedem vor.', data: f?.data ?? [], next: ['Warum?', 'Was soll ich heute trainieren?'] } } },
  { id: 'earlier', re: / (gestern|vorgestern|letztes mal|letzte empfehlung|zuletzt) .*(empfohlen|vorgeschlagen|geraten|geplant|gesagt)| (empfohlen|vorgeschlagen|geraten|gesagt) .*(gestern|vorgestern|letztes mal) /, go: (c) => {
    const d = dayIn(c.s, c.p.day) ?? Object.keys(c.planned).filter((k) => k < c.p.day).sort().at(-1) ?? null
    const pl = d ? c.planned[d] : null
    if (!d || !pl) return { topic: 'earlier', text: 'Aus dieser Zeit habe ich keine Empfehlung gespeichert.', data: [], next: ['Was soll ich heute trainieren?'] }
    const r = c.w.review.find((x) => x.date === d), t = rel(d, c.p.day)
    const was = pl.kind === 'rest' ? 'Pause' : `„${pl.title}“, ${pl.minutes} Minuten`
    return { topic: 'earlier', text: join([`${t[0].toUpperCase() + t.slice(1)} hatte ich dir ${was} vorgeschlagen.`, r && (r.state === 'missed' ? 'Trainiert hast du an dem Tag nicht.' : r.state === 'done' ? 'So hast du es auch gemacht.' : r.state === 'more' ? 'Geworden ist es deutlich mehr.' : r.state === 'harder' ? 'Nach den Zonenzeiten war die Einheit härter als geplant.' : r.state === 'extra' ? 'Trainiert hast du trotzdem.' : r.state === 'swapped' ? 'Daraus wurde eine lockere Einheit.' : 'Es ist etwas kürzer geworden.')]), data: ['gespeicherter Plan dieses Tages'], next: ['Plane meine Woche.', 'Und morgen?'] }
  } },

  // Korrekturen
  { id: 'wrongvalue', re: / (wert|werte|messung|uhr|hrv|puls|schlaf) .*(stimmt nicht|falsch|spinnt|nicht getragen|fehler) /, go: () => ({ topic: 'wrong', text: 'Danke für den Hinweis. Ändern kann ich den Messwert nicht, der kommt von deiner Uhr. Für heute verlass dich auf dein Gefühl, das ist dann die bessere Quelle. Ein einzelner falscher Wert verändert deinen Normalbereich kaum.', data: [], next: ['Was soll ich heute trainieren?', 'Mach es kürzer.'] }) },
  { id: 'disagree', re: /^ (nein|doch|quatsch|das stimmt nicht|stimmt nicht|falsch|sehe ich anders|so ein unsinn) /, go: (c) => ({ topic: 'wrong', text: `${v(c, 'dis', ['Dann liege ich wohl daneben. Ich sehe nur, was gemessen wurde, und du weißt, wie es dir geht.', 'Gut, dass du es sagst. Meine Werte zeigen nur einen Teil.', 'Dann zählt deine Sicht, ich kenne nur die Zahlen.'])} Sag mir, was nicht passt: zu lang, zu hart, falscher Tag oder falsche Sportart? Dann ändere ich den Plan.`, data: [], next: ['Mach es kürzer.', 'Mach es lockerer.', 'Lieber frei.'] }) },

  // Was du erzählst
  { id: 'badnight', re: / (schlecht|kaum|wenig|mies|nicht) (\w+ )?geschlafen | (trotz|nach|mit|bei) (\w+ )?(schlecht\w*|wenig|kurz\w*|kaum|mies\w*) (schlaf|nacht) /, not: / (warum|wieso|wie oft|wie viel\w*) /, go: (c) => { const d = c.w.days[0], hard = isHardKind(d.kind) && !d.done; return { topic: 'sleep', text: join([c.p.sleep.now != null && c.p.sleep.now >= 7 ? `Gemessen wurden ${f1(c.p.sleep.now)} Stunden, aber dein Eindruck zählt auch.` : null, hard ? 'Dann würde ich das Harte heute weglassen, es läuft dir nicht davon. Soll ich den Tag auf locker stellen?' : 'Mach heute, was sich gut anfühlt, und geh heute Abend etwas früher ins Bett. Bei einer einzelnen Nacht würde ich nichts am Plan ändern.']), data: [], next: ['Wann soll ich ins Bett?', 'Was soll ich heute trainieren?'], ...(hard ? { actions: [{ t: 'Ja, heute locker', do: 'edit' as const, day: d.date, a: 'easy' as const }] } : {}) } } },
  { id: 'alcohol', re: / (alkohol|bier|wein|getrunken|gefeiert|party|gesoffen|besoffen|betrunken|verkatert|kater|schnaps) /, not: / (wie oft|wie viel\w*|wasser|gegessen|genug|tee|kaffee) /, go: () => ({ topic: 'recovery', text: 'Alkohol am Abend stört in Studien die Erholung im Schlaf, je mehr, desto stärker. Niedrigere HRV oder ein höherer Ruhepuls können heute also daher kommen und müssen nichts mit dem Training zu tun haben. Ich würde es heute locker angehen.', data: ['Pietilä 2018, doi 10.2196/mental.9519'], next: ['Was soll ich heute trainieren?', 'Wie ist meine Erholung?'] }) },
  // Wissen, das oft gefragt wird
  { id: 'bed', re: / (ins bett|schlafen gehen|bettzeit) /, go: (c) => ({ topic: 'sleep', text: c.bed ? `Gegen ${c.bed} Uhr wäre gut. Darin stecken dein Schlafbedarf, der fehlende Schlaf der letzten Tage und wann du morgen aufstehst.` : 'Dafür fehlen mir gerade Schlafwerte.', data: c.bed ? ['Schlafkonto, Aufstehzeit und Dienstplan'] : [], next: ['Wie schlafe ich zurzeit?'] }) },
  { id: 'strengthwhy', re: / (bringt|nuetzt|hilft|warum|wozu|brauche ich) .*(kraft|krafttraining|stabi) /, go: () => ({ topic: 'none', text: 'Schweres oder explosives Krafttraining kann in Studien die Laufökonomie und die Leistung auf dem Rad verbessern. Für leichtes Training ist das weniger belegt. Ein bis zwei Einheiten pro Woche, nicht direkt vor einer harten Ausdauereinheit, sind eine übliche Faustregel.', data: ['Llanos-Lagos 2024, doi 10.1007/s40279-023-01978-y', 'Rønnestad 2014, doi 10.1111/sms.12104'], next: ['Plane meine Woche.'] }) },
  { id: 'race', re: / (halbmarathon|marathon|10 km|zehn kilometer|5 km|ultra) /, not: / (wie oft|wie viel\w*|bestzeit|wann|schnellste\w*|war|waren|hab|habe|bin ich heute|gestern) /, go: (c) => {
    const km = / halbmarathon /.test(c.s) ? 21.1 : / marathon /.test(c.s) ? 42.2 : / (10 km|zehn kilometer) /.test(c.s) ? 10 : / 5 km /.test(c.s) ? 5 : 50
    const runs = (c.data?.activities ?? []).filter((a) => /Run/.test(a.type) && a.distanceM && a.date > addDaysIso(c.p.day, -42) && a.date <= c.p.day)
    const max = Math.max(0, ...runs.map((a) => a.distanceM! / 1000)), wk = runs.reduce((s, a) => s + a.distanceM! / 1000, 0) / 6
    const d = [`${runs.length} Läufe in sechs Wochen, längster ${f1(max)} km, im Schnitt ${f1(wk)} km pro Woche`]
    const t = !runs.length ? 'In den letzten sechs Wochen bist du nicht gelaufen. Dafür brauchst du erst einmal einige Wochen mit kurzen, lockeren Läufen.' : max >= km * 0.7 ? `Dein längster Lauf war zuletzt ${f1(max)} km. Nach einer groben Faustregel ist die Strecke damit machbar, wenn du sie ruhig angehst. Sicher vorhersagen kann ich das nicht.` : `Im Moment eher nicht. Dein längster Lauf der letzten sechs Wochen war ${f1(max)} km, und bis zu ${f1(km)} km ist das noch ein Stück. Steigere den längsten Lauf in kleinen Schritten, als Obergrenze nehme ich 10 % mehr als der längste der letzten 30 Tage.`
    return { topic: 'race', text: `${t} Mit einem Termin unter Fitness, Ziele richte ich den Plan danach aus.`, data: d, next: ['Plane meine Woche.', 'Analysiere meine Fortschritte.'] }
  } },
  { id: 'year', re: / (vor einem jahr|letztes jahr|letzten jahr|vorjahr) /, not: / (wie viel\w*|wie oft|kilometer|km|stunden|wann) /, go: (c) => {
    const old = c.data?.wellness.find((x) => x.date === addDaysIso(c.p.day, -365))?.ctl, now = c.p.load.ctl
    if (old == null || now == null) return { topic: 'progress', text: 'Aus der Zeit vor einem Jahr fehlen mir Werte für einen Vergleich.', data: [], next: ['Analysiere meine Fortschritte.'] }
    const d = now - old
    return { topic: 'progress', text: `Vor einem Jahr hattest du ${f0(old)} Fitnesspunkte, heute sind es ${f0(now)}. ${Math.abs(d) < 3 ? 'Das ist ungefähr gleich.' : d > 0 ? 'Du trainierst also mehr als damals.' : 'Du hast damals also mehr trainiert.'} Der Wert ist aus deiner Trainingslast errechnet und zeigt nicht, wie schnell du bist.`, data: ['Fitnesspunkte aus der Trainingslast, heute und vor 365 Tagen'], next: ['Analysiere meine Fortschritte.', 'Plane meine Woche.'] }
  } },
  { id: 'lasthard', re: / (wann|letzte mal|letztes mal|zuletzt) .*(hart|harte|intensiv|intervalle|gas gegeben) /, go: (c) => { const a = (c.data?.activities ?? []).filter((x) => x.date <= c.p.day && isHard(x)).sort((x, y) => x.start.localeCompare(y.start)).at(-1); if (!a) return { topic: 'none', text: 'Eine harte Einheit finde ich in deinen Daten nicht.', data: [], next: ['Plane meine Woche.'] }; const n = Math.round((Date.parse(c.p.day) - Date.parse(a.date)) / 864e5); return { topic: 'session', text: `Das war ${n < 7 ? rel(a.date, c.p.day) : `am ${+a.date.slice(8)}.${+a.date.slice(5, 7)}.`}${a.name ? `, „${a.name}“` : ''}${n >= 7 ? `, also vor ${word(n)} Tagen` : ''}.`, data: ['Einheiten mit genug Zeit in den oberen Zonen'], next: ['Was soll ich heute trainieren?', 'Plane meine Woche.'] } } },
  { id: 'which', re: / (laufen|lauf|rad|radfahren|fahrrad) oder (\w+ )?(laufen|lauf|rad|radfahren|fahrrad|lieber) /, go: (c) => { const d = c.w.days.find((x) => x.date === (dayIn(c.s, c.p.day) ?? c.p.day)) ?? c.w.days[0]; if (d.kind === 'rest' || d.done) return aboutDay(c, d.date); if (d.sport === 'strength') { const r = aboutDay(c, d.date); return { ...r, text: `Keins von beidem wäre mein erster Gedanke. ${r.text}` } } return { topic: `day:${d.date}`, text: `${d.sport === 'run' ? 'Laufen' : 'Radfahren'}, das passt besser in die Mischung deiner letzten Wochen. Wenn dir das andere heute mehr Spaß macht, tausche ich es gern.`, data: ['Anteil deiner Sportarten in sechs Wochen und deine Limits'], next: ['Warum?'], actions: [{ t: 'Andere Sportart', do: 'edit', day: d.date, a: 'sport' }] } } },

  { id: 'vo2', re: / (vo2max|vo2 max|vo2|sauerstoffaufnahme) /, not: / (wie viel\w*|intervalle) /, go: () => ({ topic: 'none', text: 'Die VO2max in der App ist eine Schätzung aus deinen Einheiten. Im Mittel passen solche Schätzungen, beim Einzelnen kann der Fehler groß sein. Kleine Änderungen würde ich deshalb nicht deuten, genau messen kann man sie nur im Labor.', data: ['Molina-Garcia 2022, doi 10.1007/s40279-021-01639-y'], next: ['Analysiere meine Fortschritte.'] }) },
  { id: 'stages', re: / (tiefschlaf|rem|rem schlaf|schlafphasen|leichtschlaf|schlafstadien) /, not: / (wie viel\w*) /, go: () => ({ topic: 'sleep', text: 'Schlafphasen erkennen Uhren nur mäßig genau. Ich benutze sie deshalb weder für den Erholungswert noch für deinen Trainingsplan, sondern nur die Schlafdauer.', data: ['Schyvens 2025, doi 10.1093/sleepadvances/zpaf021', 'Chinoy 2021, doi 10.1093/sleep/zsaa291'], next: ['Wie schlafe ich zurzeit?'] }) },
  { id: 'tsb', re: / (tsb|ctl|atl|formwert|fitnesspunkte|frische) /, not: / (hoch war|wie viel\w*|entwickel\w*) /, go: (c) => { const { ctl, atl, tsb } = c.p.load; return { topic: 'none', text: join([ctl != null && atl != null && tsb != null ? `Deine Fitnesspunkte liegen bei ${f0(ctl)}, die errechnete Ermüdung bei ${f0(atl)}, die Form also bei ${tsb}.` : 'Dafür fehlen mir gerade Werte.', 'Das sind Rechenwerte aus deiner Trainingslast und keine Messung im Körper. Eine negative Form gehört zu normalem Training und bedeutet für sich allein kein Übertraining.']), data: ['Hellard 2006, doi 10.1080/02640410500244697', 'Meeusen 2013, doi 10.1249/MSS.0b013e318279a10a'], next: ['Wie ist meine Erholung?', 'Analysiere meine Fortschritte.'] } } },
  { id: 'zones', re: / zone (1|2|3|4|5|eins|zwei|drei|vier|fuenf) /, not: / (wie oft|wie viel\w*|wie lange) /, go: (c) => ({ topic: 'none', text: / zone (1|eins) /.test(c.s) ? 'Zone 1 ist ganz lockere Bewegung, zum Beispiel zum Ausrollen oder an müden Tagen.' : / zone (2|zwei) /.test(c.s) ? 'In Zone 2 kannst du dich noch in ganzen Sätzen unterhalten. Davon verträgst du viel, deshalb besteht Ausdauertraining meist zum größten Teil aus lockeren Einheiten wie diesen.' : / zone (3|drei) /.test(c.s) ? 'Zone 3 ist zügig, du sprichst nur noch in kurzen Sätzen. Sie macht müder als locker, ersetzt aber keine harten Intervalle.' : / zone (4|vier) /.test(c.s) ? 'Zone 4 liegt um deine Schwelle. Das hältst du nur begrenzt durch, deshalb trainiert man sie meist in Abschnitten.' : 'Zone 5 ist sehr hart und geht nur für wenige Minuten am Stück. Ein kleiner Anteil davon reicht.', data: ['allgemeines Trainingswissen, deine Grenzen stehen im Reiter Training'], next: ['Was soll ich heute trainieren?', 'Plane meine Woche.'] }) },
  { id: 'food', re: / (esse|essen|fruehstueck\w*|ernaehrung) /, not: / (wie viel\w* kalorien) /, go: () => ({ topic: 'none', text: 'Vor lockeren Einheiten unter einer Stunde brauchst du meist nichts Besonderes. Vor langen oder harten Einheiten helfen Kohlenhydrate, die du gut verträgst. Was dir bekommt, probierst du am besten im Training aus.', data: ['allgemeines Trainingswissen, nicht aus deinen Daten'], next: ['Was soll ich heute trainieren?'] }) },
  { id: 'weight', re: / (abnehmen|abzunehmen|gewicht verlieren|fett verlieren) /, go: () => ({ topic: 'none', text: 'Ausdauertraining allein führt im üblichen Umfang meist nur zu einer kleinen Abnahme, mitentscheidend ist das Essen. Für einen genauen Plan ist eine Ernährungsberatung die bessere Adresse als ich.', data: ['Swift 2014, doi 10.1016/j.pcad.2013.09.012'], next: ['Plane meine Woche.'] }) },
  { id: 'lazy', re: / (faul|zu wenig training|zu wenig trainier\w*|trainiere ich (zu wenig|genug)) /, go: (c) => ({ topic: 'progress', text: `In ${c.p.habit.steady} der letzten 12 Wochen hast du mindestens zweimal trainiert, zuletzt im Schnitt ${f1(c.p.habit.hours[0])} Stunden pro Woche. ${c.p.habit.steady >= 9 ? 'Das ist regelmäßig und eine gute Grundlage. Ob es genug ist, hängt von deinem Ziel ab.' : 'Wenn du etwas ändern willst, dann zuerst das: lieber öfter kurz als selten lang.'}`, data: ['Training der letzten zwölf Wochen'], next: ['Was sollte ich verbessern?', 'Plane meine Woche.'] }) },
  { id: 'fresh', re: / (super|gut|top|fit|prima|ausgeruht|grossartig) /, not: / (nicht|genug|warum|wieso|wann|wie) /, go: (c) => { if (!/ (mir geht es|mir gehts|fuehle mich|fuehl mich|ich bin) /.test(c.s)) return null; const r = aboutDay(c, c.p.day), warn = top(c.p, 1, (f) => f.tone === 'warn' && f.w >= 80)[0]; return { ...r, text: join([v(c, 'joy', ['Das freut mich.', 'Schön zu hören.', 'Sehr gut.']), warn ? `Dein Gefühl sagt oft mehr als ein Messwert. Ganz ausblenden würde ich das hier trotzdem nicht. ${tell(c, warn)}` : r.text]), data: warn?.data ?? r.data } } },
  { id: 'badrun', re: / (warum|wieso|weshalb) .*(schlecht|langsam|schwer|muehsam) (gelaufen|gefahren|trainiert) | (warum|wieso|weshalb|woran) .*(training|einheit|lauf|fahrt) .*(schlecht|schwer|langsam|muehsam|mies|anstrengend|zaeh) /, go: (c) => { const l = top(c.p, 2, (f) => f.area !== 'leistung' && f.area !== 'daten' && f.w >= 60 && f.tone !== 'good'); return { topic: l[0] ? `f:${l[0].id}` : 'tired', text: join([l.length ? 'Sicher sagen kann ich das nicht. Dazu passen würde:' : 'Das kann ich aus deinen Daten nicht erklären. An einzelnen Tagen spielen Wetter, Strecke, Essen und Stress mit, und einmal schlecht sagt noch wenig.', of(c, l).text]), data: of(c, l).data, next: ['Warum?', 'Wie ist meine Erholung?'] } } },
  { id: 'unwell', re: / (nicht gut|schlecht|mies|elend|unwohl) /, go: (c) => { if (!/ (mir geht es|mir gehts|geht es mir|fuehle mich|fuehl mich|ich bin) /.test(c.s) || / (warum|wieso|wie|wann) /.test(c.s)) return null; const d = c.w.days[0]; return { topic: 'recovery', text: 'Dann geht das vor, egal was deine Werte sagen. Lass das Training heute weg oder geh nur kurz spazieren. Fühlst du dich krank, sag mir das, dann plane ich eine Pause ein. Bei starken oder ungewöhnlichen Beschwerden gehört das ärztlich abgeklärt.', data: [], next: ['Ich bin krank', 'Wie ist meine Erholung?'], ...(d.kind !== 'rest' && !d.done ? { actions: [{ t: 'Heute Pause eintragen', do: 'edit' as const, day: d.date, a: 'skip' as const }] } : {}) } } },
  { id: 'did', re: / (ich war|ich bin|ich habe|ich hab|war) (\w+ )*(heute|gerade|eben) .*(war laufen|laufen|gelaufen|rad|gefahren|trainiert|joggen) /, not: / (kein\w*|nicht|nie|muede|keine|warum|wieso|weshalb|wie|soll|kann|zeit|lust) /, go: (c) => c.p.today.length ? sensible(c) : { topic: 'session', text: 'Schön. Angekommen ist die Einheit bei mir noch nicht. Sobald sie in Intervals steht und die App sie geholt hat, rechne ich den Plan damit neu.', data: [], next: ['Und morgen?'] } },
  { id: 'intervalstoday', re: / (soll|kann|darf) ich .*(intervalle|hart|harte|vollgas|intensiv) /, go: (c) => { const d = c.w.days.find((x) => x.date === (dayIn(c.s, c.p.day) ?? c.p.day)) ?? c.w.days[0]; if (d.done) return aboutDay(c, d.date); if (isHardKind(d.kind)) return { ...aboutDay(c, d.date), text: `Ja, das passt. ${big(rel(d.date, c.p.day))} steht ohnehin ${sessionWord(d)} an. ${whyDay(d, c.w)}` }; const n = c.w.days.find((x) => isHardKind(x.kind) && !x.done); return { topic: `day:${d.date}`, text: join([`${big(rel(d.date, c.p.day))} würde ich es lassen.`, d.kind === 'rest' ? restWhy(d, c) : `Geplant ist etwas anderes: ${sessionWord(d)}.`, n ? `Die nächste harte Einheit habe ich für ${rel(n.date, c.p.day)} vorgesehen.` : 'In dieser Woche habe ich bewusst nichts Hartes geplant.']), data: ['Plan, Erholung und Tageslimits'], next: ['Warum?', 'Plane meine Woche.'] } } },
  { id: 'nextrest', re: / (ruhetag|pausentag|freier tag|naechste pause) /, go: (c) => { if (!/ (wann|naechste\w*) /.test(c.s)) return null; const d = c.w.days.find((x, i) => i > 0 && x.kind === 'rest'); return d ? { topic: `day:${d.date}`, text: `${big(rel(d.date, c.p.day))} ist frei.`, data: ['Wochenplan'], next: ['Warum?', 'Plane meine Woche.'] } : { topic: 'week', text: 'In den nächsten sieben Tagen ist keiner eingeplant.', data: ['Wochenplan'], next: ['Plane meine Woche.'] } } },

  // Plan ändern
  { id: 'move', re: / (verschieb\w*|verleg\w*) /, go: (c) => {
    const named = [...c.s.matchAll(/ (heute|morgen|uebermorgen|montags?|dienstags?|mittwochs?|donnerstags?|freitags?|samstags?|sonntags?) /g)].map((m) => m[1])
    const to = named.length ? dayIn(` ${named.at(-1)} `, c.p.day) : null
    const from = named.length > 1 ? dayIn(` ${named[0]} `, c.p.day) : null
    const d = target(c, from)
    if (!d || d.kind === 'rest') return { topic: 'week', text: 'Ich finde keine geplante Einheit zum Verschieben.', data: [], next: ['Plane meine Woche.'] }
    if (!to || to === d.date) return { topic: `day:${d.date}`, text: `Auf welchen Tag soll „${d.title}“?`, data: [], next: c.w.days.filter((x) => x.kind === 'rest' && x.date !== d.date && ['filler', 'rest'].includes(x.why)).slice(0, 3).map((x) => `Verschieb es auf ${weekday(x.date)}.`) }
    return { topic: `day:${to}`, text: `„${d.title}“ von ${rel(d.date, c.p.day).replace('am ', '')} auf ${rel(to, c.p.day).replace('am ', '')}. Die Tage drumherum passe ich an.`, data: [], next: [], actions: [{ t: 'Ja, verschieben', do: 'edit', day: d.date, a: 'move', to }] }
  } },
  { id: 'shorter', re: / (kuerzer|kuerzen|verkuerz\w*|weniger zeit|keine zeit|wenig zeit|zu lang) /, go: (c) => change(c, 'short', (d) => `Dann kürze ich „${d.title}“ ${rel(d.date, c.p.day)} auf gut die Hälfte. ${v(c, 'short', ['Kurz ist besser als gar nicht.', 'Auch kurz bleibt die Gewohnheit erhalten.', 'Das reicht für heute gut aus.'].slice(0, rel(d.date, c.p.day) === 'heute' ? 3 : 2))}`) },
  { id: 'easier', re: / (lockerer|leichter machen|weniger hart|weniger intensiv|zu hart|zu anstrengend|zu schwer) /, go: (c) => change(c, 'easy', (d) => `Gut, ${rel(d.date, c.p.day)} bleibt es dann locker. Einen harten Tag finde ich später in der Woche, wenn er passt.`) },
  { id: 'free', re: / (lieber|will|moechte|brauche|mach) (\w+ ){0,3}(frei|pause|ruhetag) /, go: (c) => change(c, 'skip', (d) => `Dann ist ${rel(d.date, c.p.day)} frei. ${v(c, 'free', ['Nachholen musst du nichts.', 'Den Rest der Woche rechne ich neu.', 'Erholung gehört dazu.'])}`) },
  { id: 'swap', re: / (lieber|statt|stattdessen|tausch\w*) .*(rad|fahrrad|laufen|lauf|rolle|sportart) | andere sportart /, go: (c) => change(c, 'sport', (d) => `Ich kann ${rel(d.date, c.p.day)} die Sportart tauschen, also ${d.sport === 'run' ? 'Rad statt Laufen' : 'Laufen statt Rad'}, soweit dein Limit es hergibt.`) },

  // Fragen
  { id: 'learned', re: / (ueber mich|gelernt|kennst du mich|weisst du ueber) /, go: (c) => { const l = c.insights.filter((x) => !x.old); return { topic: 'learned', text: l.length ? join([pick(['Das hat sich bei dir bisher klar gezeigt.', 'Einiges weiß ich inzwischen.'], c.p.day), ...l.slice(0, 2).map((x) => x.t)]) : 'Noch nichts, was sich klar genug zeigt. Ich halte erst etwas fest, wenn genug Daten dafür sprechen. Deine Antworten nach dem Training helfen dabei.', data: l.slice(0, 2).map((x) => x.base), next: ['Was sollte ich verbessern?'], actions: [{ t: 'Alles ansehen', do: 'open', to: 'learned' }] } } },
  { id: 'overtrained', re: / (uebertrain\w*|ueberlastet|uebertraining|zu viel (trainiert|training|sport)) /, go: strained },
  { id: 'rhr', re: / (ruhepuls|ruhe puls) /, not: / (hoechste\w*|hoch war|schnitt|niedrigste\w*|gestern|woche) /, go: rhr },
  { id: 'hrv', re: / hrv /, not: / (hoch war|schnitt|hoechste\w*|gestern|woche) /, go: (c) => { const m = c.p.m, b = m?.hrvBase; if (!m?.hrv || !b) return { topic: 'recovery', text: 'Für die HRV habe ich heute keinen Wert oder noch zu wenig Vergleichstage.', data: [], next: ['Was soll ich heute trainieren?'] }; const f = has(c.p, 'signs3') ?? has(c.p, 'signs1') ?? has(c.p, 'hrvlow'); return { topic: f ? `f:${f.id}` : 'recovery', text: f ? tell(c, f) : `Deine HRV ist mit ${f0(m.hrv)} ms in deinem normalen Bereich.`, data: [`HRV heute ${f0(m.hrv)} ms, dein Schnitt aus 30 Tagen ${f0(b.mean)} ms`], next: ['Warum?', 'Warum ist mein Ruhepuls gestiegen?'] } } },
  { id: 'tired', re: / (muede|schlapp|erschoepft|kaputt|platt|schwere beine|keine energie|antriebslos|lustlos|keine lust|unmotiviert) /, go: (c) => (/ (lust|lustlos|unmotiviert) /.test(c.s) ? { topic: 'tired', text: join(['Das kommt vor und muss nichts bedeuten.', c.w.days[0].kind !== 'rest' && !c.w.days[0].done ? 'Fang mit zehn lockeren Minuten an und entscheide dann. Wenn es sich immer noch falsch anfühlt, hör auf, daran hängt nichts.' : 'Heute musst du auch nichts, es ist kein Training geplant.']), data: [], next: ['Mach es kürzer.', 'Lieber frei.'] } : tired(c)) },
  { id: 'recovery', re: / (recovery|erholung|erholt|regeneriert|regeneration) /, not: / regenerationswoche /, go: recovery },
  { id: 'ftp', re: / (ftp|schwelle|schwellenleistung) /, not: / (hoch war|entwickelt) /, go: ftp },
  { id: 'pausetomorrow', re: / (pausieren|pause machen|ruhetag|aussetzen|pause einlegen|regenerationswoche) /, go: (c) => { const d = dayIn(c.s, c.p.day) ?? (/regenerationswoche/.test(c.s) ? null : c.p.day); if (!d) return week(c); const x = c.w.days.find((k) => k.date === d); const r = aboutDay(c, d); if (x && x.date === c.p.day && / (warum|wieso|weshalb) /.test(c.s) && x.kind !== 'rest') return { ...r, text: `Eine Pause ist heute gar nicht geplant. ${r.text}` }; return x && x.date !== c.p.day ? { ...r, text: x.kind === 'rest' ? `Ja, das passt. ${restWhy(x, c)}` : `Nötig ist es nach jetzigem Stand nicht. ${r.text}` } : r } },
  { id: 'sensible', re: / (training|einheit|lauf|fahrt|ausfahrt) .*(sinnvoll|gut|richtig|gepasst|zu hart|zu viel) | (wie war|bewerte|analysiere) (mein|meine|das|die) (\w+ )?(training|einheit|lauf|fahrt) /, not: / (fortschritt\w*|naechste\w*) /, go: sensible },
  { id: 'week', re: / (plane|plan|wochenplan|naechste woche|diese woche|meine woche|kommende woche) /, not: / (wie viel\w*|wie oft|kilometer|km|stunden habe) /, go: week },
  { id: 'why-slow', re: / (nicht|kaum) (schneller|besser|staerker)|stillstand|plateau|stagnier\w*|auf der stelle /, go: (c) => perf(c, / (rad|radfahren|fahrrad|rolle|bike) /.test(c.s) ? 'ride' : / (lauf|laufen|joggen) /.test(c.s) ? 'run' : null) },
  { id: 'progress', re: / (fortschritt\w*|meinung|was haeltst du von meinem training|fitness|entwickelt|entwicklung|besser geworden|schneller geworden|form) /, not: / (hoch war|wie viel\w*) /, go: progress },
  { id: 'good', re: / (gut laeuft|laeuft (\w+ ){0,3}gut|was (mache|mach) ich (gut|richtig)|staerken|lob) /, go: good },
  { id: 'improve', re: / (verbesser\w*|falsch|fehler|tipp\w*|schwaechen|schwachstelle\w*|besser machen|optimieren) /, go: improve },
  { id: 'sleep', re: / (schlafe|schlaf|geschlafen|nacht) /, not: / (wie oft|wie viel\w*|wann|unter \d|welche\w*|wochentag|schnitt) /, go: (c) => { const l = top(c.p, 2, (f) => f.area === 'schlaf'); const s = c.p.sleep; return { topic: l[0] ? `f:${l[0].id}` : 'sleep', text: l.length ? of(c, l).text : s.d7 != null ? `Im Schnitt sind es ${f1(s.d7)} Stunden in den letzten sieben Nächten, da fällt mir nichts Besonderes auf.` : 'Für eine Einschätzung fehlen mir zu viele Nächte.', data: l.length ? of(c, l).data : ['Schlafdauer der letzten sieben Nächte'], next: ['Warum?', 'Wie ist meine Erholung?'] } } },
  { id: 'today', re: / (was|wie) (soll|sollte|kann|koennte|mache|trainiere) ich|(soll|sollte|kann|darf) ich (\w+ ){0,3}(trainieren|laufen|fahren|sport|gas geben|intervalle)|was steht|vorschlag|empfiehlst|empfehlung|was trainiere /, go: (c) => aboutDay(c, dayIn(c.s, c.p.day) ?? c.p.day) },
  { id: 'andday', re: /^ (und |was ist )?(mit )?(am )?(heute|morgen|uebermorgen|montag|dienstag|mittwoch|donnerstag|freitag|samstag|sonntag) $/, go: (c) => aboutDay(c, dayIn(c.s, c.p.day)!) },
  { id: 'duty', re: / (dienst|nachtdienst|schicht|fruehdienst|spaetdienst) /, go: (c) => { const n = c.w.days.filter((d) => d.shift); return { topic: 'week', text: n.length ? `In den nächsten sieben Tagen sehe ich ${word(n.length)} ${n.length === 1 ? 'Dienst' : 'Dienste'}. Hartes lege ich nach Möglichkeit auf freie Tage, vor einem Nachtdienst bleibt es ruhig und danach ist Pause.` : 'In den nächsten sieben Tagen sehe ich keinen Dienst im Kalender.', data: ['Dienste aus deinem Kalender'], next: ['Plane meine Woche.'] } } },
  { id: 'hello', re: /^ (hallo|hi|hey|moin|servus|guten (morgen|tag|abend)|na)( \w+)? $/, go: (c) => { const f = top(c.p, 1, (x) => x.area !== 'daten')[0]; return { topic: f ? `f:${f.id}` : 'none', text: join([v(c, 'hi', ['Hallo!', 'Hi, schön, dass du da bist.', 'Hey!']), f ? tell(c, f) : 'Womit fangen wir an?']), data: f?.data ?? [], next: STARTERS.slice(0, 3) } } },
  { id: 'thanks', re: / (danke|dankeschoen|super|perfekt|alles klar|passt|ok|okay) $/, not: / (ist|sind|warum|wie|was|ob) /, go: (c) => ({ topic: 'none', text: v(c, 'th', ['Gern. Meld dich nach dem Training, wenn du magst.', 'Gern geschehen.', 'Dafür bin ich da.', 'Immer gern.']), data: [], next: ['Und morgen?'] }) },
  { id: 'who', re: / (wer bist du|bist du (\w+ )?(mensch|ki|echt|bot)|chatgpt|kuenstliche intelligenz) /, go: () => ({ topic: 'none', text: 'Ich bin der Coach in deiner App, kein Mensch und auch kein großes Sprachmodell. Ich rechne mit deinen Daten und formuliere daraus Antworten, alles auf deinem Handy.', data: [], next: STARTERS.slice(0, 3) }) },
  { id: 'why', re: / (warum|wieso|weshalb|wie kommt das|erklaer\w*|genauer|mehr dazu) /, go: (c) => (c.s.trim().split(' ').length > 4 && !/ (das|dann|so) $/.test(c.s) ? null : why(c)) },
]

const JUDGE = new Set(['readyhard', 'lazy', 'badrun', 'overtrained', 'recovery', 'ftp', 'why-slow', 'progress', 'good', 'improve', 'sleep', 'tired', 'rhr', 'hrv', 'getbetter', 'amfit', 'pulsenormal', 'whenrested', 'sleptwell'])

/** jede Antwort geht durch den Prüfer; Studientexte sind schon geprüft und bleiben im Wortlaut */
export function reply(q: string, i: DialogInput): Reply {
  const r = answer(q, i), asked = new Set(i.chat.filter((m) => m.by === 'you').slice(-4).map((m) => normalize(m.text)).concat(normalize(q)))
  const text = r.seen ? sentences(r.text).filter((x) => !untraced(x, r.seen!).length).join(' ') || 'Dazu habe ich gerade keinen sicheren Wert.' : r.text
  const final = r.topic === 'study' ? text : guard(text, groundOf(i.p)), said = lastCoach(i.chat)
  // andere Frage, gleiche Antwort: nicht noch einmal denselben Absatz
  if (said?.text === final && final.length > 90 && !ALONE.test(r.topic) && !r.topic.startsWith('v:') && normalize(q) !== normalize([...i.chat].reverse().find((m) => m.by === 'you')?.text ?? '')) return { ...r, text: 'Da bleibt es bei dem, was ich gerade gesagt habe. Mehr geben deine Daten dazu im Moment nicht her.', next: r.next.filter((x) => !asked.has(normalize(x))) }
  return { ...r, text: final, next: r.next.filter((x) => !asked.has(normalize(x))) }
}

/** nach diesen Themen zählt nur die erste Antwort */
const ALONE = /^(help|chest|sick|pain|wrong|vacation)$/
const ASKS = 'was|wie|warum|wieso|wann|welche|welcher|soll|sollte|kann|darf|bin|ist|muss'
export function answer(q: string, i: DialogInput): Reply {
  // zwei Fragen in einer Nachricht: beide beantworten, die zweite kennt die erste
  const parts = q.split(new RegExp(`(?<=[.?!])\\s+|,?\\s+und\\s+(?=(?:${ASKS})\\b)`, 'i')).filter((x) => x.trim().length > 1)
  if (parts.length === 2 && parts.every((x) => normalize(x).trim().split(' ').length > 1 || /^(warum|wieso|weshalb)/i.test(x.trim()))) {
    const a = resolve(parts[0], i)
    if (a && ALONE.test(a.topic)) return a
    const b = a && resolve(parts[1], { ...i, chat: [...i.chat, { t: 0, by: 'you', text: parts[0] }, { t: 0, by: 'coach', text: a.text, topic: a.topic, data: a.data }] })
    if (a && b && ALONE.test(b.topic)) return b
    if (a && b && b.text !== a.text) return { topic: b.topic, text: b.text.includes(a.text) ? b.text : a.text.includes(b.text) ? a.text : `${a.text} ${b.text}`, data: [...new Set([...a.data, ...b.data])], next: b.next, ...(b.actions ?? a.actions ? { actions: b.actions ?? a.actions } : {}) }
  }
  const one = resolve(q, i)
  if (one) return one
  const last = lastCoach(i.chat)?.topic ?? null, c: Ctx = { ...i, s: normalize(q), q, last }
  // erst nachfragen, dann passen
  const ask = foreign(c) ?? offer({ ...c, s: fixerOf().fix(plain(c.s)).s }, normalize)
  if (ask) return ask
  return { topic: last ?? 'none', text: v(c, q, ['Das habe ich nicht verstanden, und raten möchte ich nicht. Frag es gern anders.', 'Darauf habe ich keine gute Antwort. Ich kenne mich mit deinem Training, deiner Erholung und deinem Schlaf aus.', 'Da komme ich nicht mit. Versuch es mit anderen Worten oder nimm eine der Fragen unten.']), data: [], next: ['Was kannst du?', ...STARTERS.slice(0, 3)] }
}

/** Reihenfolge: Sicherheit, Alltagsfragen (coach/talk), dann die übrigen Absichten */
let order: Intent[] | null = null
const intents = () => (order ??= (() => { const k = INTENTS.findIndex((x) => x.id === 'source'), safe = MORE.filter((x) => SAFE.has(x.id)); return [...INTENTS.slice(0, k), ...safe, ...ABOUT, ...DETAIL, ...SMALLTALK, ...PLANTALK, FOLLOW, { id: 'explain', re: /./, go: explainDay }, ...REVIEW, { id: 'value', re: /./, go: lookup }, ...KNOW, ...MORE.filter((x) => !SAFE.has(x.id)), ...INTENTS.slice(k)] })())
const SAFE = new Set(['dizzy', 'headache', 'meds'])
let fixer: ReturnType<typeof makeFixer> | null = null
/** kennt jedes Wort, das in einem Muster steht */
const fixerOf = () => (fixer ??= makeFixer(intents().flatMap((x) => wordsOf(x.re))))

function resolve(q: string, i: DialogInput): Reply | null {
  const raw = plain(normalize(q)), choice = picked(raw, lastCoach(i.chat)?.topic ?? null)
  if (choice) return resolve(choice, { ...i, chat: i.chat.slice(0, -1) })
  if (choice === '') return { topic: 'none', text: 'Dann sag es mir bitte mit anderen Worten. Ein ganzer Satz hilft mir am meisten.', data: [], next: STARTERS.slice(0, 3) }
  const fix = fixerOf().fix(raw)
  const r = understand(plain(fix.s), q, i)
  // ein Wort stark geändert: sagen, wie es verstanden wurde
  const far = fix.words.filter((w) => w.far)
  return r && far.length && !r.text.startsWith('Ich nehme an') ? { ...r, text: `Ich lese „${far.map((w) => w.from).join('“ und „')}“ als „${far.map((w) => w.to).join('“ und „')}“. ${r.text}` } : r ?? (fix.words.length ? understand(raw, q, i) : null)
}

/** „Und gestern?“ nach Schlaf, Ruhepuls oder Erholung meint denselben Wert */
function whenAgain(s: string, last: string | null, p: Picture): string | null {
  const m = /^ (und |aber )?(wie war es |was war )?(gestern|vorgestern|letzte woche|diese woche|letzten monat) $/.exec(s)
  if (!m || !last) return null
  const area = last.startsWith('f:') ? has(p, last.slice(2) as FindingId)?.area : null
  const t = last === 'sleep' || area === 'schlaf' ? 'schlaf' : last === 'rhr' ? 'ruhepuls' : last === 'recovery' ? 'erholungswert' : null
  return t && `wie war mein ${t} ${m[3]}`
}

function understand(s0: string, q: string, i: DialogInput): Reply | null {
  // Füllwörter stören die Muster nur
  const s = s0.replace(/ (denn|eigentlich|mal|bitte|gerade|halt|eben|momentan|aktuell|zurzeit|einfach|vielleicht)(?= )/g, '')
  const last = lastCoach(i.chat)?.topic ?? null
  const same = ALIAS.find(([re]) => re.test(s))?.[1] ?? whenAgain(s, last, i.p)
  if (same) return understand(plain(normalize(same)), same, i)
  const c: Ctx = { ...i, s, q, last }
  // reine Nachfrage: immer zum letzten Thema
  if (/^ (und |aber |ja )?(warum|wieso|weshalb)( (ist|denkst|meinst|sagst|glaubst) (das|du|es)( (so|das))?| das| denn| nicht)? $/.test(s)) return (FOLLOW.go(c, /^/.exec('')!) ?? explainDay(c) ?? why(c))
  const empty = !!has(i.p, 'nodata')
  for (const n of intents()) {
    const m = n.re.exec(s)
    if (!m || n.not?.test(s)) continue
    // ohne Werte keine Urteile, auch kein „unauffällig“
    if (empty && JUDGE.has(n.id)) return { topic: 'f:nodata', text: 'Das kann ich noch nicht beurteilen, denn ich habe erst wenige Tage mit Werten von dir. Nach etwa zwei Wochen mit Uhr und ein paar Einheiten sieht das anders aus.', data: [], next: ['Was soll ich heute trainieren?', 'Plane meine Woche.'] }
    const r = n.go(c, m)
    if (r) return prefer(c, r)
  }
  // Zählen und Nachschlagen
  if (i.data) {
    const known = new Map((i.rows ?? []).map((r) => [r.date, r.steps]))
    const a = ask(s.replace(/(\d)\.(\d)/g, '$1,$2'), { activities: i.data.activities, wellness: known.size ? i.data.wellness.map((w) => (known.get(w.date) != null ? { ...w, steps: known.get(w.date)! } : w)) : i.data.wellness }, i.p.day)
    if (a.ok) return { topic: 'ask', text: join([`${a.big}${a.unit ? ` ${a.unit}` : ''}${a.text ? '.' : ''}`, a.text, a.notes[0]]), data: [`So verstanden: ${a.understood.join(', ')}`], next: ['Woher weißt du das?', ...STARTERS.slice(0, 2)] }
    if (a.unknown && !study(c) && / (wie viel\w*|wie oft|wie lange|wie weit|wann|welche\w*|durchschnitt|schnitt|hoechste\w*|niedrigste\w*|laengste\w*|meiste\w*|summe) /.test(s)) return { topic: 'none', text: `${a.text} Zählfragen mit genau dieser Rückfrage beantwortet die Karte „Frag deine Daten“ im Bericht.`, data: [], next: STARTERS.slice(0, 3) }
  }
  return study(c)
}
