/**
 * Was der Coach über dich weiß, im Gespräch: Reaktion auf harte Einheiten, Fortschritt je Sportart, Vorlieben, angenommene und
 * abgelehnte Vorschläge. Gerechnet wird aus vorhandenen Werten und Erkenntnissen (learn, bigQuestions, performance).
 * Gespeichert wird nur, was ausdrücklich gesagt wurde: kurze Merkzettel mit Art, einsehbar und löschbar, nicht das Gespräch.
 */
import { addDaysIso } from '../utils/biometricsEngine'
import { bodyScore, CLEAR, sd } from '../utils/bigQuestions'
import { GROUP_LABEL } from '../utils/effect'
import { SPORT_RE } from '../utils/sport'
import { join, type Ctx, type Intent, type Reply } from './dialog'
import type { InsightId } from './learn'
import { isHard, isSession } from './performance'
import { rel } from './voice'

export interface Memo { t: number; kind: 'like' | 'dislike' | 'goal' | 'note'; /** eigener Wortlaut, gekürzt */ text: string; sport?: 'run' | 'ride' | 'strength' }
export const MEMO_KIND: Record<Memo['kind'], string> = { like: 'Magst du', dislike: 'Magst du nicht', goal: 'Dein Ziel', note: 'Gemerkt' }
const MAX = 140
const big = (s: string) => s[0].toUpperCase() + s.slice(1)
const SPORT = { run: 'Laufen', ride: 'Radfahren', strength: 'Krafttraining' } as const
const sportIn = (s: string): Memo['sport'] => (/ (laufen|laufe|joggen|laeufe) /.test(s) ? 'run' : / (rad|radfahren|fahrrad|rennrad|radtouren) /.test(s) ? 'ride' : / (kraft|krafttraining|gewichte) /.test(s) ? 'strength' : undefined)

/** ausdrücklich zum Merken gesagt? `s` ist vereinfacht, `q` der eigene Wortlaut */
export function memoIn(s: string, q: string): Omit<Memo, 't'> | null {
  if (/\?\s*$/.test(q) || / (ob|warum|wieso|was|wie|wann) ich /.test(s)) return null
  const clean = (t: string) => big(t.trim().replace(/[.!\s]+$/, '').slice(0, MAX) || ' ').trim()
  const m = /^\s*(?:bitte\s+)?(?:merke?\s+dir|notiere?(?:\s+dir)?|denk\s+(?:bitte\s+)?dran|vergiss\s+nicht)\s*(?:bitte|mal)?[,:]?\s*(.{3,})$/i.exec(q)
  if (m) return { kind: 'note', text: clean(m[1]).replace(/^Dass /, 'dass '), sport: undefined }
  const sport = sportIn(s)
  if (sport && / (ich hasse|(mag|liebe) ich (gar |ueberhaupt )?nicht|ich mag .*(nicht|kein\w*)|macht mir kein\w* spass|ich .*nicht gern) /.test(s)) return { kind: 'dislike', text: clean(q), sport }
  if (sport && / (ich (mag|liebe)|macht mir (viel |am meisten |richtig )?spass|am liebsten|ich .*(sehr )?gern) /.test(s) && !/ (nicht|kein\w*|wuerde|heute|morgen) /.test(s)) return { kind: 'like', text: clean(q), sport }
  const g = /^\s*(?:mein\s+(?:n[äa]chstes\s+)?ziel\s+ist|ich\s+habe\s+(?:mir\s+)?(?:das|als)\s+ziel)\s*[,:]?\s*(.{3,})$/i.exec(q)
  return g ? { kind: 'goal', text: clean(g[1]), sport } : null
}

const mean = (l: number[]) => l.reduce((a, b) => a + b, 0) / l.length
/** HRV und Ruhepuls an den Morgen nach harten Tagen gegen Morgen ohne harte Einheit in den zwei Tagen davor */
export function afterHard(c: Ctx): { state: 'worse' | 'same' | 'open'; n: [number, number]; second: boolean } {
  const body = bodyScore(c.rows ?? []), from = c.rows?.[0]?.date ?? '9', hard = new Set((c.data?.activities ?? []).filter((a) => a.date >= from && a.date <= c.p.day && isHard(a)).map((a) => a.date))
  const d1: number[] = [], d2: number[] = [], rest: number[] = []
  for (const [d, v] of body) { const a = hard.has(addDaysIso(d, -1)), b = hard.has(addDaysIso(d, -2)); if (a) d1.push(v); else if (b) d2.push(v); else rest.push(v) }
  if (d1.length < 10 || rest.length < 10) return { state: 'open', n: [d1.length, rest.length], second: false }
  const t = (l: number[]) => (l.length < 10 ? 0 : (mean(l) - mean(rest)) / Math.max(0.02, Math.hypot(sd(l) / Math.sqrt(l.length), sd(rest) / Math.sqrt(rest.length))))
  return { state: t(d1) < -CLEAR ? 'worse' : 'same', n: [d1.length, rest.length], second: t(d2) < -CLEAR }
}

const live = (c: Ctx, ...ids: InsightId[]) => c.insights.filter((x) => !x.old && ids.includes(x.id))
const reply = (topic: string, text: string, next: string[], data: string[] = []): Reply => ({ topic, text, data, next })

function hardReply(c: Ctx): Reply {
  const h = afterHard(c), l = live(c, 'rest', 'row'), next = ['Wann kann ich wieder hart trainieren?', 'Welches Training bringt mir am meisten?', 'Was weißt du über mich?']
  const data = [`${h.n[0]} Morgen nach harten Einheiten gegen ${h.n[1]} ohne harte Einheit in den zwei Tagen davor, HRV und Ruhepuls zusammen`, ...l.map((x) => x.base)]
  if (h.state === 'open' && !l.length) return reply('about', 'Das kann ich noch nicht sagen. Dafür brauche ich mindestens zehn Morgen nach harten Einheiten und zehn ruhige zum Vergleichen, jeweils mit HRV oder Ruhepuls.', next, data.slice(0, 1))
  return reply('about', join([h.state === 'worse' ? `Am Morgen nach harten Einheiten sind HRV und Ruhepuls bei dir im Schnitt klar schlechter als nach ruhigen Tagen.${h.second ? ' Auch am zweiten Morgen ist das noch zu sehen.' : ''}` : h.state === 'same' ? 'Am Morgen nach harten Einheiten sehe ich bei HRV und Ruhepuls im Schnitt keinen klaren Unterschied zu ruhigen Tagen.' : '', ...l.map((x) => x.t), 'Das ist ein Durchschnitt, einzelne Tage können anders sein.']), next, data)
}

function bestTraining(c: Ctx): Reply {
  const up = c.p.perf.filter((x) => x.verdict === 'up'), flat = c.p.perf.filter((x) => x.verdict === 'flat'), down = c.p.perf.filter((x) => x.verdict === 'down'), name = (l: typeof up) => l.map((x) => GROUP_LABEL[x.group]).join(' und ')
  const next = ['Was sollte ich verbessern?', 'Wie reagiere ich auf harte Einheiten?', 'Analysiere meine Fortschritte.']
  const see = [up.length && `Bei gleichem Puls bist du zuletzt besser geworden: ${name(up)}.`, flat.length && `Ungefähr gleich geblieben: ${name(flat)}.`, down.length && `Zuletzt schwächer: ${name(down)}.`].filter(Boolean) as string[]
  return reply('about', join([see.length ? see.join(' ') : 'Einen klaren Fortschritt kann ich gerade bei keiner Sportart sicher ablesen.', 'Welche einzelne Trainingsform das bewirkt, lässt sich aus deinen Daten nicht trennen, denn du machst mehreres gleichzeitig.', 'Allgemein bewährt hat sich viel lockeres Training mit ein bis zwei harten Einheiten pro Woche.']), next, [...c.p.perf.filter((x) => x.verdict !== 'open').map((x) => `${GROUP_LABEL[x.group]}: ${x.n[1]} Einheiten der letzten sechs Wochen gegen ${x.n[0]} davor`), 'Die Verteilung ist eine Faustregel'])
}

function tolerate(c: Ctx): Reply {
  const l = live(c, 'week', 'row'), h = c.p.habit.hours
  return reply('about', join([l.length ? l.map((x) => x.t).join(' ') : 'Eine klare persönliche Grenze zeigt sich in deinen Daten bisher nicht.', `Zuletzt waren es ${h[0].toFixed(1).replace('.', ',')} Stunden pro Woche, in den letzten drei Monaten im Schnitt ${h[1].toFixed(1).replace('.', ',')}.`]), ['Plane meine Woche.', 'Wie reagiere ich auf harte Einheiten?'], ['Stunden pro Woche in 30 und 90 Tagen', ...l.map((x) => x.base)])
}

const DONE: Record<string, string> = { accept: 'übernommen', skip: 'gegen einen freien Tag getauscht', short: 'gekürzt', easy: 'lockerer gemacht', sport: 'in eine andere Sportart getauscht', alt: 'gegen etwas anderes getauscht', move: 'verschoben', form: 'mit anderem Ablauf gewählt' }
function choices(c: Ctx): Reply {
  const from = addDaysIso(c.p.day, -90), l = (c.edits ?? []).filter((e) => e.day >= from), by = new Map<string, number>()
  for (const e of l) by.set(e.a, (by.get(e.a) ?? 0) + 1)
  const parts = [...by].sort((a, b) => b[1] - a[1]).map(([a, n]) => `${n === 1 ? 'einmal' : `${n}-mal`} ${DONE[a]}`)
  return reply('about', l.length ? `In den letzten drei Monaten hast du meine Vorschläge so geändert oder bestätigt: ${parts.join(', ')}.` : 'In den letzten drei Monaten hast du an meinen Vorschlägen nichts geändert und keinen ausdrücklich übernommen.', ['Halte ich mich an den Plan?', 'Plane meine Woche.'], ['deine Knöpfe im Wochenplan, höchstens die letzten 60'])
}

export function aboutYou(c: Ctx): Reply {
  const acts = (c.data?.activities ?? []).filter((a) => a.date > addDaysIso(c.p.day, -84) && a.date <= c.p.day && isSession(a)), out: string[] = []
  const n = (['ride', 'run', 'strength'] as const).map((k) => [SPORT[k], acts.filter((a) => SPORT_RE[k].test(a.type)).length] as const).filter((x) => x[1]).sort((a, b) => b[1] - a[1])
  if (n.length) out.push(`In den letzten zwölf Wochen hast du vor allem ${n[0][0]} gemacht${n.length > 1 ? `, dazu ${n.slice(1).map((x) => x[0]).join(' und ')}` : ''}, zusammen ${acts.length === 1 ? 'eine Einheit' : `${acts.length} Einheiten`}.`)
  const l = c.insights.filter((x) => !x.old).slice(0, 2)
  out.push(l.length ? l.map((x) => x.t).join(' ') : 'Feste Muster haben sich noch nicht klar genug gezeigt.')
  const m = (c.memos ?? []).slice(-2)
  if (m.length) out.push(`Gesagt hast du mir: ${m.map((x) => `„${x.text}“`).join(' und ')}.`)
  return { ...reply('learned', out.join(' '), ['Wie reagiere ich auf harte Einheiten?', 'Welches Training bringt mir am meisten?', 'Was sollte ich verbessern?'], ['Einheiten der letzten zwölf Wochen', ...l.map((x) => x.base)]), actions: [{ t: 'Alles ansehen', do: 'open', to: 'learned' }] }
}

export const ABOUT: Intent[] = [
  { id: 'forget', re: /^ (vergiss (das|es)( wieder)?|loesch (das|es)( wieder)?|streich das( wieder)?) $/, go: (c) => (c.memos?.length ? { ...reply('memo', `Gelöscht: „${c.memos.at(-1)!.text}“.`, ['Was weißt du über mich?']), forget: c.memos.at(-1)!.t } : reply('memo', 'Ich habe nichts von dir notiert, das ich löschen könnte.', ['Was weißt du über mich?'])) },
  { id: 'memo', re: /./, go: (c) => {
    const m = memoIn(c.s, c.q)
    if (!m) return null
    const then = m.kind === 'dislike' ? `Steht ${SPORT[m.sport!]} im Plan, biete ich dir einen Tausch an.` : m.kind === 'goal' ? 'Mit einem Termin unter Fitness, Ziele kann ich den Plan danach ausrichten.' : m.kind === 'note' ? 'Den Plan ändert das nicht von allein. Sag mir dafür den Tag, den ich ändern soll.' : ''
    return { ...reply('memo', join([`Gemerkt: „${m.text}“.`, then, 'Löschen kannst du es jederzeit unter Über dich.']), ['Was weißt du über mich?', 'Plane meine Woche.']), memo: m }
  } },
  { id: 'memos', re: / was .*(gemerkt|notiert|gesagt habe) /, go: (c) => reply('learned', c.memos?.length ? `Das hast du mir gesagt: ${c.memos.slice(-5).map((x) => `„${x.text}“`).join(', ')}.` : 'Du hast mir noch nichts zum Merken gesagt. Schreib zum Beispiel „Merk dir, dass ich montags wenig Zeit habe“.', ['Was weißt du über mich?']) },
  { id: 'hardreact', re: / (reagiere|vertrage|verkrafte|stecke) ich .*(hart\w*|intensiv\w*|intervalle)|(hart\w*|intensiv\w*) .*(vertrage|verkrafte) ich /, go: hardReply },
  { id: 'besttraining', re: / (welche\w*|was fuer\w*) (training|sport|einheit\w*|trainingsform) .*(bringt|hilft|am meisten|am besten|wirkt)|was bringt mir am meisten /, go: bestTraining },
  { id: 'tolerate', re: / (wie viel|was) (\w+ )?(training |sport )?(vertrage|verkrafte|schaffe|halte) ich /, go: tolerate },
  { id: 'choices', re: / (vorschlaege|empfehlungen) .*(abgelehnt|angenommen|geaendert|uebernommen)|(abgelehnt|angenommen|uebernommen) .*(vorschlaege|empfehlungen) /, go: choices },
  { id: 'aboutyou', re: / (ueber mich|kennst du mich|weisst du ueber|bin ich fuer ein (sportler|typ)) /, go: aboutYou },
]

/** Steht im Plan etwas, das du nicht magst, bietet der Coach den Tausch an; der Plan selbst bleibt */
export function prefer(c: Ctx, r: Reply): Reply {
  const d = r.topic === 'today' ? c.p.day : r.topic.startsWith('day:') ? r.topic.slice(4) : null, p = d && c.w.days.find((x) => x.date === d)
  if (!p || p.kind === 'rest' || p.done || !p.swap || !r.actions?.some((a) => a.do === 'edit' && a.a === 'accept')) return r
  const no = c.memos?.findLast((m) => m.sport === p.sport && (m.kind === 'like' || m.kind === 'dislike'))
  if (no?.kind !== 'dislike' || p.edit) return r
  return { ...r, text: `${r.text} Du hast gesagt, dass du ${SPORT[no.sport!]} nicht magst. Ich kann die Sportart ${rel(p.date, c.p.day)} tauschen.`, actions: [...r.actions.slice(0, 2), { t: 'Andere Sportart', do: 'edit', day: p.date, a: 'sport' }] }
}
