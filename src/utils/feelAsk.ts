/**
 * Kluge Fragen: Was Uhr und Training nicht wissen, fragt die App kurz ab, und zwar das, was gerade am meisten erklärt.
 * Jede Frage hat vier Antworten (0 = keine Beschwerde … 3 = stark). Höchstens drei Fragen am Tag von selbst,
 * übersprungene kommen drei Tage lang seltener. Die Punkte je Anlass sind eigene Regeln.
 *
 * Belege in den Ratschlägen: Muskelkater: leichter trainieren an den ein bis zwei Tagen danach (Cheung 2003, Sports Med 33:145); Höhepunkt nach 1–3 Tagen ist Lehrbuchwissen,
 * nach Fieber mindestens 48 h Pause (Swiss Olympic). Zusammenhänge mit Schmerzen sind Hinweise, keine Diagnose.
 */
import { addDaysIso } from './biometricsEngine'
import { apart, CAUSE_Z, FEEL_V, mean, MIN_SIDE, type Estimate, type FeelId, type FeelTip, type Situation } from './feelModel'
import { localDay } from './shifts'

export type TopicId = 'pain' | 'sore' | 'ill' | 'gut' | 'food' | 'stress' | 'mood' | 'drive' | 'focus'
export interface Topic {
  id: TopicId
  t: string
  q: string
  /** Antworten von 0 bis 3 */
  o: [string, string, string, string]
  group: 'Körper' | 'Kopf'
  /** Satzteil „an Tagen mit …“ */
  days: string
}
export const TOPICS: Topic[] = [
  { id: 'pain', t: 'Schmerzen', q: 'Tut dir gerade etwas weh?', o: ['Nein', 'Leicht', 'Mittel', 'Stark'], group: 'Körper', days: 'Schmerzen' },
  { id: 'sore', t: 'Muskelkater', q: 'Hast du Muskelkater oder schwere Beine?', o: ['Nein', 'Leicht', 'Deutlich', 'Stark'], group: 'Körper', days: 'Muskelkater' },
  { id: 'ill', t: 'Erkältung', q: 'Spürst du Anzeichen einer Krankheit?', o: ['Nein', 'Hals oder Schnupfen', 'Husten oder Glieder', 'Fieber'], group: 'Körper', days: 'Krankheitsanzeichen' },
  { id: 'gut', t: 'Magen', q: 'Wie geht es deinem Magen und Darm?', o: ['Ruhig', 'Etwas unruhig', 'Unwohl', 'Stark'], group: 'Körper', days: 'unruhigem Magen' },
  { id: 'food', t: 'Essen und Trinken', q: 'Hast du heute genug gegessen und getrunken?', o: ['Ja', 'Fast', 'Zu wenig', 'Kaum etwas'], group: 'Körper', days: 'zu wenig Essen oder Trinken' },
  { id: 'stress', t: 'Stress', q: 'Wie viel Stress hast du heute?', o: ['Kaum', 'Etwas', 'Viel', 'Sehr viel'], group: 'Kopf', days: 'Stress' },
  { id: 'mood', t: 'Stimmung', q: 'Wie ist deine Stimmung?', o: ['Gut', 'Geht so', 'Gedrückt', 'Schlecht'], group: 'Kopf', days: 'gedrückter Stimmung' },
  { id: 'drive', t: 'Motivation', q: 'Hast du heute Lust auf Bewegung?', o: ['Große Lust', 'Etwas', 'Wenig', 'Gar nicht'], group: 'Kopf', days: 'wenig Motivation' },
  { id: 'focus', t: 'Konzentration', q: 'Wie gut kannst du dich konzentrieren?', o: ['Gut', 'Geht so', 'Schlecht', 'Gar nicht'], group: 'Kopf', days: 'schlechter Konzentration' },
]
export const topicOf = (id: TopicId) => TOPICS.find((x) => x.id === id)!

export interface Answer {
  t: number
  q: TopicId
  /** 0–3 */
  v: number
  /** Schmerzen: Stelle, mit Seite als Endung -l oder -r */
  at?: string
  /** Schmerzen: wobei */
  on?: PainOn
}

const SPOTS: Record<string, string> = { head: 'Kopf', neck: 'Nacken', shoulder: 'Schulter', arm: 'Arm', chest: 'Brust', belly: 'Bauch', upback: 'Oberer Rücken', lowback: 'Unterer Rücken', hip: 'Hüfte', glute: 'Gesäß', thigh: 'Oberschenkel vorn', ham: 'Oberschenkel hinten', knee: 'Knie', shin: 'Schienbein', calf: 'Wade', achilles: 'Achillessehne', foot: 'Fuß' }
export function spotName(id: string): string {
  const [a, side] = id.split('-')
  return `${SPOTS[a] ?? a}${side === 'l' ? ' links' : side === 'r' ? ' rechts' : ''}`
}
/** Punkte auf der Körperfigur in % der Breite und Höhe. Vorderansicht: rechts am Körper = links im Bild */
export const BODY: Record<'front' | 'back', { id: string; x: number; y: number }[]> = {
  front: [
    { id: 'head', x: 50, y: 7 }, { id: 'shoulder-r', x: 28, y: 20 }, { id: 'shoulder-l', x: 72, y: 20 }, { id: 'chest', x: 50, y: 24 }, { id: 'arm-r', x: 17, y: 36 }, { id: 'arm-l', x: 83, y: 36 },
    { id: 'belly', x: 50, y: 37 }, { id: 'hip-r', x: 34, y: 48 }, { id: 'hip-l', x: 66, y: 48 }, { id: 'thigh-r', x: 37, y: 60 }, { id: 'thigh-l', x: 63, y: 60 },
    { id: 'knee-r', x: 38, y: 72 }, { id: 'knee-l', x: 62, y: 72 }, { id: 'shin-r', x: 38, y: 83 }, { id: 'shin-l', x: 62, y: 83 }, { id: 'foot-r', x: 36, y: 95 }, { id: 'foot-l', x: 64, y: 95 },
  ],
  back: [
    { id: 'neck', x: 50, y: 14 }, { id: 'upback', x: 50, y: 26 }, { id: 'lowback', x: 50, y: 39 }, { id: 'glute-l', x: 36, y: 50 }, { id: 'glute-r', x: 64, y: 50 },
    { id: 'ham-l', x: 37, y: 63 }, { id: 'ham-r', x: 63, y: 63 }, { id: 'calf-l', x: 38, y: 79 }, { id: 'calf-r', x: 62, y: 79 }, { id: 'achilles-l', x: 38, y: 91 }, { id: 'achilles-r', x: 62, y: 91 },
  ],
}
export type PainOn = 'run' | 'ride' | 'day' | 'rest' | 'always'
export const PAIN_ON: { id: PainOn; t: string; s: string }[] = [
  { id: 'run', t: 'Beim Laufen', s: 'beim Laufen' },
  { id: 'ride', t: 'Beim Radfahren', s: 'beim Radfahren' },
  { id: 'day', t: 'Im Alltag', s: 'im Alltag' },
  { id: 'rest', t: 'In Ruhe', s: 'in Ruhe' },
  { id: 'always', t: 'Ständig', s: 'ständig' },
]

/* ---------------------------- Welche Frage jetzt? ---------------------------- */

export interface AskInput {
  s: Situation
  e: Estimate
  /** letzte Eingabe, höchstens drei Stunden alt */
  tap: FeelId | null
  /** Tage der letzten 7 mit getipptem Mittel bis 2 */
  lowDays: number
  answers: Answer[]
  skips: Partial<Record<TopicId, number>>
  /** Last je Tag */
  loadOn: (day: string) => number
}
export interface Ask { id: TopicId; q: string; why: string; /** bekannte Stelle, muss nicht neu gewählt werden */ at?: string }

/** Grund für Fragen ohne besonderen Anlass */
export const REGULAR = 'Eine kurze Frage zwischendurch, damit Zusammenhänge sichtbar werden.'
export const ASKS_PER_DAY = 3
const DAY = 86400000
const last = (l: Answer[], q: TopicId) => l.findLast((a) => a.q === q) ?? null
const when = (t: number, now: number) => { const d = localDay(t); return d === localDay(now) ? 'Heute' : d === addDaysIso(localDay(now), -1) ? 'Gestern' : `Am ${+d.slice(8)}.${+d.slice(5, 7)}.` }

/** Offene Fragen, wichtigste zuerst */
export function rank(i: AskInput): Ask[] {
  const { s, tap, answers, skips } = i
  const now = s.t
  const low = tap != null && (FEEL_V[tap] ?? 2) <= 2
  /** müde, aber die Daten erklären es nicht */
  const open = low && tap !== 'stressed' && i.e.value - (FEEL_V[tap!] ?? 2) >= 1
  const hard = (d: number) => i.loadOn(addDaysIso(s.day, -d))
  const recent = (q: TopicId) => { const a = last(answers, q); return a && a.v > 0 && now - a.t < 3 * DAY ? a : null }
  const hour = new Date(now).getHours()
  const odd = s.hrvZ != null && s.rhrZ != null && s.hrvZ <= -1 && s.rhrZ <= -1
  const c: Record<TopicId, [number, string][]> = {
    pain: [[15, REGULAR]],
    sore: [],
    ill: [[4, REGULAR]],
    gut: [[6, REGULAR]],
    food: hour >= 11 ? [[8, REGULAR]] : [],
    stress: [[18, REGULAR]],
    mood: [[20, REGULAR]],
    drive: hour < 20 ? [[16, REGULAR]] : [],
    focus: s.awakeH >= 1 ? [[8, REGULAR]] : [],
  }
  const p = recent('pain')
  if (p) c.pain.push([100, `${when(p.t, now)} hattest du Schmerzen${p.at ? ` (${spotName(p.at)})` : ''}.`])
  if (s.loadToday >= 40 || hard(1) >= 60) c.pain.push([40, `${s.loadToday >= 40 ? 'Heute' : 'Gestern'} hast du fordernd trainiert.`])
  if (hard(1) >= 60) c.sore.push([60, `Gestern war dein Training fordernd, Last ${Math.round(hard(1))}.`])
  else if (hard(2) >= 60) c.sore.push([55, `Vorgestern war dein Training fordernd, Last ${Math.round(hard(2))}.`])
  if (recent('sore')) c.sore.push([50, `${when(recent('sore')!.t, now)} hattest du Muskelkater.`])
  if (recent('ill')) c.ill.push([95, `${when(recent('ill')!.t, now)} hattest du Krankheitsanzeichen.`])
  if (odd) c.ill.push([90, 'Deine HRV ist niedriger und dein Ruhepuls höher als sonst.'])
  if (recent('gut')) c.gut.push([70, `${when(recent('gut')!.t, now)} war dein Magen unruhig.`])
  if (tap === 'stressed') c.stress.push([75, 'Du hast „Gestresst“ getippt.'])
  if (s.hrvZ != null && s.hrvZ <= -1) c.stress.push([52, 'Deine HRV ist niedriger als sonst.'])
  if (s.loadToday >= 60) c.food.push([50, 'Du hast heute schon fordernd trainiert.'])
  if (open) {
    const why = `Du hast „${tap === 'exhausted' ? 'Erschöpft' : 'Müde'}“ getippt, deine Daten erklären das nicht.`
    c.stress.push([65, why])
    if (hour >= 11) c.food.push([63, why])
    c.ill.push([45, why])
    c.gut.push([42, why])
  }
  if (i.lowDays >= 3) c.mood.push([58, `An ${i.lowDays} der letzten 7 Tage warst du müde oder erschöpft.`])
  if (s.tsb != null && s.tsb <= -10) c.drive.push([45, 'Dein Training war zuletzt fordernd.'])
  if (s.sleepPct != null && s.sleepPct < 75 && s.awakeH >= 1) c.focus.push([48, `Deine letzte Schlafphase deckte nur ${Math.round(s.sleepPct)} % deines Bedarfs.`])
  return TOPICS.flatMap(({ id, q }) => {
    const best = c[id].sort((a, b) => b[0] - a[0])[0]
    if (!best) return []
    const a = last(answers, id)
    const sk = skips[id]
    // heute schon beantwortet oder übersprungen
    if ((a && localDay(a.t) === localDay(now)) || (sk && localDay(sk) === localDay(now))) return []
    const gap = a ? Math.min(20, ((now - a.t) / DAY) * 3) : 20
    const again = id === 'pain' && p?.at && best[0] === 100
    return [{ id, score: best[0] + gap - (sk && now - sk < 3 * DAY ? 25 : 0), why: best[1], q: again ? `${spotName(p.at!)}: Wie ist es heute?` : q, ...(again ? { at: p.at } : {}) }]
  }).sort((a, b) => b.score - a.score).map(({ score: _, ...x }) => x)
}

/** Nächste Frage oder null, wenn für heute genug gefragt wurde */
export function nextAsk(i: AskInput): Ask | null {
  const d = localDay(i.s.t)
  const done = new Set(i.answers.filter((a) => localDay(a.t) === d).map((a) => a.q))
  for (const [q, t] of Object.entries(i.skips)) if (localDay(t) === d) done.add(q as TopicId)
  return done.size >= ASKS_PER_DAY ? null : (rank(i)[0] ?? null)
}

/* ---------------------------- Auswertung ---------------------------- */

export interface Link { t: string; a: string; b: string; clear: boolean; text: string }
export interface TopicStat {
  id: TopicId
  /** Tage mit Antwort */
  days: number
  /** Tage mit Beschwerde (ab Stufe `from`) */
  bad: number
  from: number
  links: Link[]
}
export interface DayAnswer { day: string; v: number; s: Situation }

/** höchste Antwort je Tag */
export function byDay(list: { a: Answer; s: Situation }[], q: TopicId): DayAnswer[] {
  const m = new Map<string, DayAnswer>()
  for (const { a, s } of list) if (a.q === q && (m.get(s.day)?.v ?? -1) < a.v) m.set(s.day, { day: s.day, v: a.v, s })
  return [...m.values()].sort((a, b) => a.day.localeCompare(b.day))
}

const d0 = (v: number) => String(Math.round(v)).replace('-', '−')
const d1 = (v: number) => v.toFixed(1).replace('.', ',').replace('-', '−')

/** Tage mit gegen Tage ohne Beschwerde: Was war anders? feel = Tagesmittel des getippten Gefühls */
export function topicStat(list: { a: Answer; s: Situation }[], q: TopicId, feel: Map<string, number>): TopicStat {
  const d = byDay(list, q)
  // hat er fast immer „etwas“, trennt erst die zweite Stufe
  const ok = (n: number) => d.filter((x) => x.v >= n).length >= MIN_SIDE && d.filter((x) => x.v < n).length >= MIN_SIDE
  const from = !ok(1) && ok(2) ? 2 : 1
  const A = d.filter((x) => x.v >= from), B = d.filter((x) => x.v < from)
  const name = topicOf(q).days
  const defs: { t: string; f: (x: DayAnswer) => number | null; fmt: (v: number) => string; more: string; less: string }[] = [
    { t: 'Gefühl (1 bis 5)', f: (x) => feel.get(x.day) ?? null, fmt: d1, more: `An Tagen mit ${name} fühlst du dich besser.`, less: `An Tagen mit ${name} fühlst du dich schlechter.` },
    { t: 'Schlaf, % vom Bedarf', f: (x) => x.s.sleepPct, fmt: d0, more: `Vor Tagen mit ${name} hast du mehr geschlafen.`, less: `Vor Tagen mit ${name} hast du weniger geschlafen.` },
    { t: 'Last am Vortag', f: (x) => x.s.loadBefore, fmt: d0, more: `Vor Tagen mit ${name} hast du mehr trainiert.`, less: `Vor Tagen mit ${name} hast du weniger trainiert.` },
    { t: 'Last der 7 Tage davor', f: (x) => x.s.load7, fmt: d0, more: `In der Woche vor Tagen mit ${name} war deine Last höher.`, less: `In der Woche vor Tagen mit ${name} war deine Last niedriger.` },
    { t: 'HRV gegen Normalbereich', f: (x) => x.s.hrvZ, fmt: d1, more: `An Tagen mit ${name} ist deine HRV höher.`, less: `An Tagen mit ${name} ist deine HRV niedriger.` },
    { t: 'Diensttage in %', f: (x) => (x.s.duty == null ? null : x.s.duty === 'frei' ? 0 : 100), fmt: d0, more: `Tage mit ${name} fallen öfter auf Dienste.`, less: `Tage mit ${name} fallen öfter auf freie Tage.` },
  ]
  const links = defs.flatMap((k) => {
    const a = A.map(k.f).filter((v): v is number => v != null), b = B.map(k.f).filter((v): v is number => v != null)
    if (a.length < MIN_SIDE || b.length < MIN_SIDE) return []
    const clear = apart(a, b, CAUSE_Z)
    return [{ t: k.t, a: k.fmt(mean(a)), b: k.fmt(mean(b)), clear, text: mean(a) > mean(b) ? k.more : k.less }]
  })
  return { id: q, days: d.length, bad: A.length, from, links }
}

export interface PainSpot { at: string; days: number; max: number; last: string; on: PainOn | null }
/** Schmerzstellen der letzten `n` Tage, häufigste zuerst */
export function painSpots(answers: Answer[], now: number, n = 90): PainSpot[] {
  const m = new Map<string, { days: Set<string>; max: number; last: string; on: Map<PainOn, number> }>()
  for (const a of answers) {
    if (a.q !== 'pain' || !a.v || !a.at || now - a.t > n * DAY) continue
    const o = m.get(a.at) ?? { days: new Set<string>(), max: 0, last: '', on: new Map<PainOn, number>() }
    const d = localDay(a.t)
    o.days.add(d)
    o.max = Math.max(o.max, a.v)
    if (d > o.last) o.last = d
    if (a.on) o.on.set(a.on, (o.on.get(a.on) ?? 0) + 1)
    m.set(a.at, o)
  }
  return [...m].map(([at, o]) => ({ at, days: o.days.size, max: o.max, last: o.last, on: [...o.on].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null })).sort((a, b) => b.days - a.days || b.last.localeCompare(a.last))
}

/** Ratschläge aus den Antworten von heute und der letzten Tage. Keine Diagnose, Tageslimits bleiben unberührt */
export function answerTips(answers: Answer[], now: number): FeelTip[] {
  const out: FeelTip[] = []
  const today = localDay(now)
  const of = (q: TopicId) => { const a = last(answers, q); return a && localDay(a.t) === today ? a : null }
  // je Stelle gilt die letzte Antwort von heute; „keine Schmerzen“ ohne Stelle hebt alle davor auf
  const spots = new Map<string, Answer>()
  for (const a of answers.filter((x) => x.q === 'pain' && localDay(x.t) === today && x.t <= now).sort((x, y) => x.t - y.t)) {
    if (!a.v && !a.at) spots.clear()
    else spots.set(a.at ?? '', a)
  }
  const hurt = [...spots.values()].filter((a) => a.v > 0)
  // Brust geht immer vor, sonst die stärkste und neueste Stelle
  const p = hurt.find((a) => a.at === 'chest') ?? hurt.sort((x, y) => y.v - x.v || y.t - x.t)[0]
  if (p) {
    const where = p.at ? spotName(p.at) : 'Schmerzen'
    if (p.at === 'chest') out.push({ key: 'chest', tone: 'warn', t: 'Schmerzen in der Brust: heute kein Sport und ärztlich abklären lassen. Bei Druck oder Enge, Atemnot oder Ausstrahlung in Arm, Rücken oder Kiefer sofort die 112 rufen.' })
    else {
      const w = painSpots(answers, now, 7).find((x) => x.at === p.at)
      if (p.v >= 3) out.push({ key: 'pain', tone: 'warn', t: `${where}, starke Schmerzen: heute kein Training. Lass es ärztlich abklären, wenn es nicht rasch besser wird.` })
      else if (w && w.days >= 3) out.push({ key: 'pain', tone: 'warn', t: `${where}: Schmerzen an ${w.days} der letzten 7 Tage. Lass die Belastung weg, bei der es wehtut, und hol dir Rat bei Arzt oder Physiotherapie, wenn es so bleibt.` })
      else out.push({ key: 'pain', tone: 'tip', t: `${where}: Mach nur, was nicht wehtut${p.on === 'run' ? ', also heute besser nicht laufen' : p.on === 'ride' ? ', also heute besser nicht Rad fahren' : ''}. Wird es beim Training stärker, hör auf.` })
    }
  }
  const i = of('ill')
  // Fieber wirkt über Mitternacht hinaus: zwei Tage lang daran erinnern
  const fever = answers.filter((a) => a.q === 'ill' && a.v >= 3 && a.t <= now && now - a.t < 2 * DAY).at(-1)
  if (fever && !(i && i.v >= 3)) out.push({ key: 'ill', tone: 'warn', t: 'Du hattest gerade Fieber. Warte nach dem letzten Fieber mindestens 48 Stunden, bevor du locker wieder anfängst.' })
  else if (i && i.v >= 3) out.push({ key: 'ill', tone: 'warn', t: 'Mit Fieber kein Sport. Warte nach dem letzten Fieber mindestens 48 Stunden, bevor du locker wieder anfängst.' })
  else if (i && i.v > 0) out.push({ key: 'ill', tone: 'warn', t: 'Du spürst Krankheitsanzeichen. Heute nichts Hartes, viel schlafen und morgen neu entscheiden.' })
  const f = of('food')
  if (f && f.v >= 2) out.push({ key: 'food', tone: 'tip', t: 'Du hast wenig gegessen oder getrunken. Hol das zuerst nach, vielleicht geht es dir danach schon besser.' })
  const m = of('sore')
  if (m && m.v >= 2) out.push({ key: 'sore', tone: 'tip', t: 'Muskelkater ist meist ein bis drei Tage nach der Belastung am stärksten. Lockere Bewegung ist in Ordnung, die betroffenen Muskeln heute nicht hart belasten.' })
  const s = of('stress')
  if (s && s.v >= 2) out.push({ key: 'stress', tone: 'tip', t: 'Viel Stress heute: Eine harte Einheit kommt als Belastung obendrauf. Ein lockerer Spaziergang passt besser.' })
  return out
}
