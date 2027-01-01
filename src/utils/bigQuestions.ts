/**
 * Fünf Fragen, die beschreiben, wie der eigene Körper tickt: Schlafbedarf, Erholungsdauer, Dienste, Wochenpensum, Warnzeichen.
 * Jede Antwort kommt aus eigenen Werten. Reichen sie nicht, steht da, was fehlt; dann zählt die eigene Einschätzung, als solche benannt.
 *
 * „Körperwert“ = HRV und Ruhepuls am Morgen, gemeinsam: Abstand zum eigenen Schnitt der 21 Tage davor und danach (nur dieselbe Uhr),
 * geteilt durch die übliche Schwankung. 0 = normal, negativ = schlechter. So stört weder Uhrenwechsel noch langsamer Trend.
 * Nicht der Erholungswert: darin steckt der Schlaf schon selbst.
 * Klar = Abstand größer als CLEAR Standardfehler; streng, weil je Frage mehrere Grenzen geprüft werden.
 */
import type { DailyRow } from '../api/queries'
import { addDaysIso, type Activity } from './biometricsEngine'
import type { SleepSession } from '../store/healthStore'
import { dailyPerf } from './calibrate'
import { sleepBefore } from './sleepOrder'
import { dutyCompare, dutyVerdict, groupName, MIN_NIGHTS } from './dutyCompare'
import { groupOf } from './effect'
import type { Answer } from './feelAsk'
import { mean } from './feelModel'
import { localDay, type Shift } from './shifts'

export type BigId = 'sleep' | 'rest' | 'duty' | 'week' | 'signs'
export interface Big {
  id: BigId
  /** clear = klare Antwort, none = genug Daten, aber kein klarer Unterschied, open = zu wenig Daten */
  state: 'clear' | 'none' | 'open'
  t: string
  base: string
  rows: [string, string][]
}
export const BIG: { id: BigId; q: string; ask: string; o: string[] }[] = [
  { id: 'sleep', q: 'Wie viel Schlaf brauchst du?', ask: 'Nach wie viel Schlaf fühlst du dich ausgeruht?', o: ['Unter 6 Stunden', '6 bis 7 Stunden', '7 bis 8 Stunden', 'Über 8 Stunden'] },
  { id: 'rest', q: 'Wie lange erholst du dich nach harten Einheiten?', ask: 'Wann fühlst du dich nach einer harten Einheit wieder frisch?', o: ['Am nächsten Tag', 'Nach 2 Tagen', 'Nach 3 Tagen', 'Später'] },
  { id: 'duty', q: 'Nach welchen Diensten ist dein Erholungswert am niedrigsten?', ask: 'Welcher Dienst strengt dich am meisten an?', o: ['Frühdienst', 'Spätdienst', 'Nachtdienst', 'Z-Dienst', 'Alle gleich'] },
  { id: 'week', q: 'Wie viel Training pro Woche verträgst du gut?', ask: 'Bei wie viel Training pro Woche fühlst du dich wohl?', o: ['Bis 3 Stunden', '3 bis 6 Stunden', '6 bis 9 Stunden', 'Über 9 Stunden'] },
  { id: 'signs', q: 'Woran erkennst du früh, dass es zu viel wird?', ask: 'Was merkst du zuerst, wenn es zu viel wird?', o: ['Schlechter Schlaf', 'Schwere Beine', 'Gereizt, lustlos', 'Hoher Puls'] },
]

export interface BigInput {
  today: string
  acts: Activity[]
  /** 365 Tage, aufsteigend */
  rows: DailyRow[]
  shifts: Shift[]
  /** Schlafzeiten aus Health Connect: welcher Schlaf lag vor der Einheit? */
  sleeps?: SleepSession[]
  /** kennt der Kalender diesen Tag? */
  covered?: (day: string) => boolean
  answers: Answer[]
  /** Tagesmittel des getippten Gefühls */
  moods: { day: string; v: number }[]
}

export const CLEAR = 3
const SIDE = 8
const f1 = (v: number) => v.toFixed(1).replace('.', ',').replace('-', '−')
const sgn = (v: number) => `${v > 0.05 ? '+' : ''}${f1(Math.abs(v) < 0.05 ? 0 : v)}`
const points = (v: number) => { const r = Math.round(v); return r > 0 ? `+${r}` : r < 0 ? `−${-r}` : '0' }
const hours = (h: number) => `${f1(h).replace(',0', '')} Stunden`
const nights = (n: number) => `${n} ${n === 1 ? 'Nacht' : 'Nächte'}`
export const sd = (l: number[]) => { const m = mean(l); return Math.sqrt(l.reduce((s, x) => s + (x - m) ** 2, 0) / Math.max(1, l.length - 1)) }
/** Abstand der Mittelwerte in Standardfehlern; Untergrenze gegen zufällig gleiche Werte */
const tOf = (a: number[], b: number[]) => (mean(a) - mean(b)) / Math.max(0.02, Math.hypot(sd(a) / Math.sqrt(a.length), sd(b) / Math.sqrt(b.length)))

const WIN = 21
/** je Tag Abstand zum eigenen Schnitt der Umgebung, in üblichen Schwankungen; dir −1 = weniger ist besser */
export function dev(rows: DailyRow[], f: (r: DailyRow) => number | null, dir: 1 | -1): Map<string, number> {
  const res: { d: string; e: number; v: number }[] = []
  rows.forEach((r, i) => {
    const v = f(r)
    if (v == null) return
    const near = rows.slice(Math.max(0, i - WIN), i + WIN + 1).filter((x) => x.era === r.era && x !== r).map(f).filter((x): x is number => x != null)
    if (near.length >= 10) res.push({ d: r.date, e: r.era ?? 0, v: (v - mean(near)) * dir })
  })
  const by = new Map<number, number[]>()
  for (const x of res) by.set(x.e, [...(by.get(x.e) ?? []), x.v])
  const s = new Map([...by].map(([e, l]) => [e, sd(l)]))
  return new Map(res.flatMap((x) => (s.get(x.e)! > 0 ? [[x.d, x.v / s.get(x.e)!] as [string, number]] : [])))
}
/** HRV und Ruhepuls gemeinsam */
export function bodyScore(rows: DailyRow[]): Map<string, number> {
  const h = dev(rows, (r) => r.hrv, 1), p = dev(rows, (r) => r.rhr, -1)
  return new Map([...new Set([...h.keys(), ...p.keys()])].map((d) => [d, mean([h.get(d), p.get(d)].filter((x): x is number => x != null))]))
}

const LIMITS = [6, 6.5, 7, 7.5, 8]
function sleepNeed(i: BigInput, body: Map<string, number>): Big {
  const n = i.rows.flatMap((r) => (r.sleepH != null && body.has(r.date) ? [{ h: r.sleepH, v: body.get(r.date)! }] : []))
  const side = (l: number, up: boolean) => n.filter((x) => (up ? x.h >= l : x.h < l)).map((x) => x.v)
  const ok = LIMITS.filter((l) => side(l, true).length >= SIDE && side(l, false).length >= SIDE)
  const bins: [string, number, number][] = [['unter 6 Stunden', 0, 6], ['6 bis 7 Stunden', 6, 7], ['7 bis 8 Stunden', 7, 8], ['ab 8 Stunden', 8, 24]]
  const rows = bins.flatMap(([t, a, b]): [string, string][] => { const l = n.filter((x) => x.h >= a && x.h < b).map((x) => x.v); return l.length >= 4 ? [[`${t}, ${nights(l.length)}`, sgn(mean(l))]] : [] })
  const base = `${nights(n.length)} mit Schlaf und HRV oder Ruhepuls`
  if (!ok.length) return { id: 'sleep', state: 'open', base, rows, t: n.length < 2 * SIDE ? `Dafür brauche ich mindestens ${2 * SIDE} Nächte mit Schlaf, HRV und Ruhepuls. Auswertbar sind ${n.length}.` : `Deine Nächte waren bisher zu ähnlich lang. Zum Vergleich brauche ich ${SIDE} kurze und ${SIDE} lange.` }
  const best = ok.map((l) => ({ l, t: tOf(side(l, true), side(l, false)) })).sort((a, b) => b.t - a.t)[0]
  if (best.t <= CLEAR) return { id: 'sleep', state: 'none', base, rows, t: 'Bisher sind HRV und Ruhepuls nach langen Nächten nicht klar besser als nach kurzen.' }
  // Leistung mit derselben Grenze: Tempo oder Watt je Herzschlag gegen den eigenen Normalwert
  const sleep = new Map(i.rows.map((r) => [r.date, r.sleepH]))
  const p = [...dailyPerf(i.acts, groupOf, sleepBefore(i.sleeps ?? [], i.shifts))].flatMap(([d, v]) => { const h = sleep.get(d); return h != null ? [{ h, v: v * 100 }] : [] })
  const hi = p.filter((x) => x.h >= best.l).map((x) => x.v), lo = p.filter((x) => x.h < best.l).map((x) => x.v)
  const perf = hi.length < 6 || lo.length < 6 ? 'Für die Leistung fehlen noch Trainingstage zum Vergleich.' : tOf(hi, lo) > 2 ? `Auch deine Leistung bei gleichem Puls ist dann ${f1(mean(hi) - mean(lo))} % besser.` : 'Bei der Leistung zeigt sich noch kein klarer Unterschied.'
  return { id: 'sleep', state: 'clear', base, rows, t: `Ab etwa ${hours(best.l)} Schlaf sind HRV und Ruhepuls am Morgen klar besser als darunter. ${perf}` }
}

export const LAGS = 4
function restTime(i: BigInput, body: Map<string, number>): Big {
  const loads = i.rows.map((r) => r.load).filter((l) => l >= 20).sort((a, b) => a - b)
  const open = (t: string): Big => ({ id: 'rest', state: 'open', t, base: `${loads.length} Trainingstage der letzten 12 Monate`, rows: [] })
  if (loads.length < 20) return open(`Dafür brauche ich mindestens 20 Trainingstage in 12 Monaten, bisher sind es ${loads.length}.`)
  const hard = loads[Math.floor(loads.length * 0.75)]
  const isHard = i.rows.map((r) => r.load >= hard)
  const lag: number[][] = Array.from({ length: LAGS }, () => []), calm: number[] = []
  i.rows.forEach((r, k) => {
    const v = body.get(r.date)
    if (v == null || k < LAGS) return
    // Abstand zur letzten harten Einheit; der Morgenwert liegt vor dem Training des Tages
    const back = [1, 2, 3, 4].find((b) => isHard[k - b])
    if (back) lag[back - 1].push(v)
    else calm.push(v)
  })
  const base = `${lag[0].length} Morgen nach harten Tagen (ab ${Math.round(hard)} Last), ${calm.length} ohne harte Einheit davor`
  const rows = lag.flatMap((l, k): [string, string][] => (l.length >= 4 ? [[`${k + 1}. Morgen danach, ${l.length}-mal`, sgn(mean(l))]] : [])).concat(calm.length >= 4 ? [['ohne harte Einheit davor', sgn(mean(calm))]] : [])
  if (lag[0].length < SIDE || calm.length < SIDE) return { ...open(`Ich brauche je ${SIDE} Morgen mit HRV oder Ruhepuls nach harten und nach ruhigen Tagen. Bisher sind es ${lag[0].length} und ${calm.length}.`), base, rows }
  if (tOf(lag[0], calm) >= -CLEAR) return { id: 'rest', state: 'none', base, rows, t: 'Schon am Morgen nach harten Einheiten sind HRV und Ruhepuls nicht klar schlechter als sonst.' }
  const back = lag.findIndex((l, k) => k > 0 && l.length >= 5 && mean(l) >= mean(calm) - 0.25)
  // letzter Morgen mit genug Werten, auch wenn davor einer fehlt
  const seen = lag.findLastIndex((l) => l.length >= 5) + 1
  if (back < 0) return { id: 'rest', state: 'clear', base, rows, t: seen < 2 ? 'Am Morgen nach harten Einheiten sind HRV und Ruhepuls klar schlechter. Wie lange das anhält, kann ich noch nicht sagen.' : `Harte Einheiten wirken bei dir lange nach: Auch am ${seen}. Morgen sind HRV und Ruhepuls noch nicht wieder normal.` }
  return { id: 'rest', state: 'clear', base, rows, t: `Am Morgen nach harten Einheiten sind HRV und Ruhepuls klar schlechter, am ${back + 1}. Morgen im Schnitt wieder normal.` }
}

function duties(i: BigInput): Big {
  const list = dutyCompare(i.shifts, i.rows, i.covered), on = list.filter((x) => x.group !== 'frei'), free = list.find((x) => x.group === 'frei')
  const rows = on.map((x): [string, string] => [groupName(x.group, i.shifts), x.diff.recovery ? `${points(x.diff.recovery.d)} Punkte Erholung` : nights(x.nights)])
  const base = 'Morgen nach dem Dienst gegen Morgen nach freien Tagen'
  if (!i.shifts.length) return { id: 'duty', state: 'open', base: 'Handy-Kalender', rows: [], t: 'Dafür brauche ich deinen Dienstplan. Gib den Kalender in den Einstellungen unter Extras frei.' }
  const v = dutyVerdict(list, i.shifts)
  if (!v) {
    const few = [...on, ...(free ? [free] : [])].filter((x) => x.nights < MIN_NIGHTS).map((x) => `${groupName(x.group, i.shifts)} ${x.nights}`)
    return { id: 'duty', state: 'open', base, rows: [], t: `Ich brauche je Dienstart und für freie Tage ${MIN_NIGHTS} gemessene Nächte. Bisher: ${few.length ? few.join(', ') : 'keine'}.` }
  }
  return { id: 'duty', state: on.some((x) => Object.values(x.diff).some((d) => d?.clear)) ? 'clear' : 'none', t: v, base, rows }
}

function weekly(i: BigInput, body: Map<string, number>): Big {
  // feste Wochen rückwärts ab gestern; Wirkung = Körperwert der ersten 3 Morgen danach
  const by = new Map(i.rows.map((r) => [r.date, r.load]))
  const secs = new Map<string, number>()
  for (const a of i.acts) secs.set(a.date, (secs.get(a.date) ?? 0) + (a.durationSec ?? 0))
  const sum = (end: string, m: Map<string, number>, n = 7) => Array.from({ length: n }, (_, k) => m.get(addDaysIso(end, -k)) ?? 0).reduce((a, b) => a + b, 0)
  const weeks = Array.from({ length: 51 }, (_, k) => addDaysIso(i.today, -3 - k * 7)).map((end) => {
    const v = [1, 2, 3].map((k) => body.get(addDaysIso(end, k))).filter((x): x is number => x != null)
    return { end, load: sum(end, by), h: sum(end, secs) / 3600, v: v.length >= 2 ? mean(v) : null }
  }).filter((w) => w.end >= (i.rows[6]?.date ?? '9'))
  const top = weeks.map((w) => ({ end: w.end, h: sum(w.end, secs, 28) / 3600 / 4 })).sort((a, b) => b.h - a.h)[0]
  const did = top && top.h > 0 ? `In deinen stärksten vier Wochen am Stück waren es im Schnitt ${hours(top.h)} pro Woche. ` : ''
  const use = weeks.filter((w) => w.v != null && w.load > 0).sort((a, b) => a.load - b.load)
  const base = `${use.length} Wochen mit Training und Messwerten danach`
  if (use.length < 3 * SIDE) return { id: 'week', state: 'open', base, rows: [], t: `${did}Ob dir das guttat, kann ich noch nicht sagen: Dafür brauche ich ${3 * SIDE} Wochen mit Training, HRV und Ruhepuls. Bisher sind es ${use.length}.` }
  const cut = Math.floor((use.length * 2) / 3), hi = use.slice(cut), lo = use.slice(0, cut)
  const rows: [string, string][] = [[`stärkste Wochen, im Schnitt ${hours(mean(hi.map((w) => w.h)))}`, sgn(mean(hi.map((w) => w.v!)))], [`übrige Wochen, im Schnitt ${hours(mean(lo.map((w) => w.h)))}`, sgn(mean(lo.map((w) => w.v!)))]]
  if (tOf(hi.map((w) => w.v!), lo.map((w) => w.v!)) < -CLEAR) return { id: 'week', state: 'clear', base, rows, t: `Nach deinen stärksten Wochen mit im Schnitt ${hours(mean(hi.map((w) => w.h)))} sind HRV und Ruhepuls klar schlechter. Nach Wochen um ${hours(mean(lo.map((w) => w.h)))} war das bisher nicht so.` }
  return { id: 'week', state: 'none', base, rows, t: `${did}Auch nach deinen stärksten Wochen sind HRV und Ruhepuls bisher nicht klar schlechter als sonst.` }
}

const BAD = 5, GOOD = 10
function signs(i: BigInput): Big {
  const ill = new Map<string, number>()
  for (const a of i.answers) if (a.q === 'ill') { const d = localDay(a.t); ill.set(d, Math.max(ill.get(d) ?? 0, a.v)) }
  const mood = new Map(i.moods.map((m) => [m.day, m.v]))
  const days = [...new Set([...ill.keys(), ...mood.keys()])].map((day) => ({ day, bad: (mood.get(day) ?? 5) <= 2 || (ill.get(day) ?? 0) >= 1 }))
  const nb = days.filter((d) => d.bad).length, ng = days.length - nb
  const base = `${nb} Tage müde, erschöpft oder krank, ${ng} andere`
  if (nb < BAD || ng < GOOD) return { id: 'signs', state: 'open', base, rows: [], t: `Dafür vergleiche ich die drei Tage vor schlechten Tagen mit den übrigen. Ich brauche ${BAD} Tage, an denen du müde, erschöpft oder krank tippst, und ${GOOD} andere. Bisher sind es ${nb} und ${ng}.` }
  const hrv = dev(i.rows, (r) => r.hrv, 1), rhr = dev(i.rows, (r) => r.rhr, 1), sleep = dev(i.rows, (r) => r.sleepH, 1), load = new Map(i.rows.map((r) => [r.date, r.load / 10]))
  const before = (m: Map<string, number>, d: string) => { const l = [1, 2, 3].map((k) => m.get(addDaysIso(d, -k))).filter((x): x is number => x != null); return l.length >= 2 ? mean(l) : null }
  const list = ([['HRV', hrv, 'eine höhere HRV', 'eine niedrigere HRV', 1], ['Ruhepuls', rhr, 'ein höherer Ruhepuls', 'ein niedrigerer Ruhepuls', 1], ['Schlafdauer', sleep, 'längerer Schlaf', 'kürzerer Schlaf', 1], ['Last pro Tag', load, 'mehr Training', 'weniger Training', 10]] as const).flatMap(([t, m, up, down, k]) => {
    const of = (bad: boolean) => days.filter((d) => d.bad === bad).map((d) => before(m, d.day)).filter((x): x is number => x != null)
    const a = of(true), b = of(false)
    return a.length < BAD || b.length < GOOD ? [] : [{ t, k, a: mean(a) * k, b: mean(b) * k, s: tOf(a, b), say: mean(a) > mean(b) ? up : down }]
  })
  const rows = list.map((x): [string, string] => [x.t, x.k === 1 ? `${sgn(x.a)} zu ${sgn(x.b)}` : `${Math.round(x.a)} zu ${Math.round(x.b)}`])
  if (!list.length) return { id: 'signs', state: 'open', base, rows, t: 'Zu deinen Eingaben fehlen noch Messwerte der Tage davor.' }
  const hit = list.filter((x) => Math.abs(x.s) > CLEAR).sort((a, b) => Math.abs(b.s) - Math.abs(a.s))
  if (!hit.length) return { id: 'signs', state: 'none', base, rows, t: 'Bisher kündigt kein einzelner Wert deine schlechten Tage klar an.' }
  return { id: 'signs', state: 'clear', base, rows, t: `Das steht bei dir oft in den drei Tagen vor schlechten Tagen: ${hit.slice(0, 2).map((x) => x.say).join(' und ')}.` }
}

export function bigQuestions(i: BigInput): Big[] {
  // heute fehlt oft noch Training, Körperwerte von heute zählen mit
  const body = bodyScore(i.rows)
  return [sleepNeed(i, body), restTime(i, body), duties(i), weekly(i, body), signs(i)]
}
