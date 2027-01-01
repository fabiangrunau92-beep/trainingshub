/**
 * Gefühl schätzen: lernt aus den Eingaben „So fühle ich mich gerade“, welche Werte zu welchem Gefühl gehören.
 *
 * Rechenweg (eigenes Modell): Gefühl 1–5 = Grundwert + Σ Gewicht · Wert. Vor der ersten Eingabe gelten Startgewichte
 * (eigene Annahmen, Richtung aus den Studien unten). Jede Eingabe verschiebt sie, je mehr Tage, desto stärker
 * (Ridge-Regression mit den Startgewichten als Mitte). Viel Tippen an einem Tag zählt nicht mehr als zwei Zeitpunkte,
 * sonst würde ein einzelner Tag alles bestimmen. „Gestresst“ ist keine Stufe zwischen müde und fit und wird getrennt gelernt.
 *
 * Belege:
 * - Befinden zeigt Trainingsbelastung empfindlicher als Messwerte, beides stimmt meist nicht überein (Saw 2016, Br J Sports Med 50:281)
 * - Schlaftrunkenheit nach dem Aufwachen lässt mit der Wachzeit nach (Hilditch & McHill 2019, Nat Sci Sleep 11:155)
 * - nach 17–19 h ohne Schlaf in manchen Tests so schlecht wie mit 0,5 Promille (Williamson & Feyer 2000, Occup Environ Med 57:649)
 * - bei dauerhaft kurzem Schlaf sinkt die Leistung weiter, das Müdigkeitsgefühl kaum noch (Van Dongen 2003, Sleep 26:117)
 * - 10 min Mittagsschlaf nach kurzer Nacht macht sofort wacher (Brooks & Lack 2006, Sleep 29:831)
 */
import { addDaysIso, type DayMetrics } from './biometricsEngine'
import { KIND_LABEL, localDay, minOfDay, nightEndingOn, shiftOn, wakeOn, type Shift, type ShiftKind } from './shifts'

export type FeelId = 'power' | 'good' | 'normal' | 'tired' | 'exhausted' | 'stressed'
/** Reihenfolge der Knöpfe */
export const FEELS: { id: FeelId; t: string }[] = [
  { id: 'power', t: 'Voller Power' },
  { id: 'good', t: 'Gut' },
  { id: 'normal', t: 'Normal' },
  { id: 'tired', t: 'Müde' },
  { id: 'exhausted', t: 'Erschöpft' },
  { id: 'stressed', t: 'Gestresst' },
]
export const FEEL_T = Object.fromEntries(FEELS.map((f) => [f.id, f.t])) as Record<FeelId, string>
/** Stufe 1–5, gestresst hat keine */
export const FEEL_V: Record<FeelId, number | null> = { exhausted: 1, tired: 2, normal: 3, good: 4, power: 5, stressed: null }
const BY_V: FeelId[] = ['exhausted', 'tired', 'normal', 'good', 'power']
export const idOfValue = (v: number): FeelId => BY_V[Math.min(5, Math.max(1, Math.round(v))) - 1]

export interface Tap {
  /** 1 = Antwort am Morgen aus dem Journal, Uhrzeit unbekannt */
  m?: 1
  /** Zeitpunkt (ms) */
  t: number
  k: FeelId
  /** Schätzung der App unmittelbar vor dem Tippen */
  g?: FeelId
  /** 1 = die Schätzung war beim Tippen nicht zu sehen */
  b?: 1
  /** Schritte des Tages, soweit beim Tippen bekannt */
  s?: number
}

export interface FeelCtx {
  metrics: (day: string) => DayMetrics | null
  /** Form (CTL − ATL) am Ende des Tages */
  tsb: (day: string) => number | null
  /** Einheiten je Tag: Ende (ms) und Last */
  acts: Map<string, { end: number; load: number }[]>
  shifts: Shift[]
  /** weiß der Kalender an diesem Tag, ob Dienst ist? */
  covered: (day: string) => boolean
  /** Hauptschlaf je Datum, Minuten seit 0 Uhr */
  sleeps: Map<string, { startMin: number; endMin: number }>
  usualWake: number
  /** Antworten auf Fragen (utils/feelAsk): Stärke 0–3 der Beschwerde, die zum Zeitpunkt galt */
  answer?: (key: AnsKey, t: number, day: string) => number | null
}

/* ---------------------------- Werte zu einem Zeitpunkt ---------------------------- */

/** Antworten, die in die Schätzung eingehen; Stimmung, Motivation und Konzentration nicht, sie sind selbst ein Gefühl */
export const ANS_KEYS = ['pain', 'ill', 'stress', 'sore', 'food', 'gut'] as const
export type AnsKey = (typeof ANS_KEYS)[number]
export type FKey = 'sleep' | 'debt' | 'hrv' | 'rhr' | 'awake' | 'inertia' | 'today' | 'before' | 'form' | 'duty' | 'night' | 'steps' | AnsKey
const KEYS: FKey[] = ['sleep', 'debt', 'hrv', 'rhr', 'awake', 'inertia', 'today', 'before', 'form', 'duty', 'night', 'steps', ...ANS_KEYS]
/** Startgewicht in Stufen je Einheit von x */
const PRIOR: Record<FKey, number> = { sleep: 0.25, debt: -0.15, hrv: 0.15, rhr: 0.15, awake: -0.2, inertia: -0.3, today: -0.2, before: -0.1, form: 0.1, duty: -0.1, night: -0.3, steps: 0, pain: -0.2, ill: -0.4, stress: -0.15, sore: -0.1, food: -0.15, gut: -0.15 }
/** nur diese Richtung ist plausibel; das Gegenteil wäre Zufall und wird auf 0 gesetzt */
const SIGN: Partial<Record<FKey, 1 | -1>> = { sleep: 1, debt: -1, hrv: 1, rhr: 1, pain: -1, ill: -1, stress: -1, sore: -1, food: -1, gut: -1 }

export interface Situation {
  t: number
  /** Tag, zu dem die letzte Nacht gehört (nachts noch der Vortag) */
  day: string
  awakeH: number
  /** Wachzeit aus gemessenem Schlaf, sonst aus Dienstplan oder üblicher Aufstehzeit */
  measured: boolean
  sleepH: number | null
  sleepPct: number | null
  /** fehlender Schlaf der drei Nächte davor (h), null = nicht gemessen */
  debtH: number | null
  hrvZ: number | null
  rhrZ: number | null
  loadToday: number
  loadBefore: number
  /** Last der sieben Tage davor */
  load7: number
  tsb: number | null
  /** laufender oder anstehender Dienst des Tages; nach = Nachtdienst endete heute früh */
  duty: ShiftKind | 'nach' | 'frei' | null
  steps: number | null
  x: Record<FKey, number | null>
}

const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v))
export const atMin = (day: string, min: number) => { const [y, m, d] = day.split('-').map(Number); return new Date(y, m - 1, d, 0, min).getTime() }

/** Aufstehzeit eines Tages in ms */
export function wakeAt(c: FeelCtx, day: string): { from: number; to: number; measured: boolean } {
  const s = c.sleeps.get(day)
  if (s) return { from: atMin(day, s.startMin > s.endMin ? s.startMin - 1440 : s.startMin), to: atMin(day, s.endMin), measured: true }
  const to = atMin(day, wakeOn(c.shifts, day, c.usualWake, 8))
  // ohne Messung: bis 3 h vor der üblichen Zeit kann er schon wach sein
  return { from: to - 3 * 3600000, to, measured: false }
}

export function situation(c: FeelCtx, t: number, steps: number | null = null): Situation {
  let day = localDay(t)
  let w = wakeAt(c, day)
  if (t < w.from) {
    day = addDaysIso(day, -1)
    w = wakeAt(c, day)
  }
  const awakeH = clamp((t - w.to) / 3600000, 0, 30)
  // mitten im gemessenen Schlaf eingetippt: die Nacht ist noch nicht vorbei
  const m = w.measured && t < w.to - 3600000 ? null : c.metrics(day)
  const loadToday = (c.acts.get(day) ?? []).concat(localDay(t) !== day ? (c.acts.get(localDay(t)) ?? []) : []).reduce((s, a) => s + (a.end <= t ? a.load : 0), 0)
  const loadOn = (d: string) => (c.acts.get(d) ?? []).reduce((s, a) => s + a.load, 0)
  const loadBefore = loadOn(addDaysIso(day, -1))
  const load7 = [1, 2, 3, 4, 5, 6, 7].reduce((s, i) => s + loadOn(addDaysIso(day, -i)), 0)
  const tsb = c.tsb(addDaysIso(day, -1))
  const sh = shiftOn(c.shifts, day)
  const after = nightEndingOn(c.shifts, day)
  const duty = sh ? sh.kind : after ? 'nach' : c.covered(day) ? 'frei' : null
  const debtH = m?.debt3H ?? null
  const x: Situation['x'] = {
    sleep: m?.sleepPct != null ? clamp((m.sleepPct - 85) / 10, -4, 1.5) : null,
    debt: debtH != null ? clamp(debtH / 3, 0, 4) : null,
    hrv: m?.hrvZ != null ? clamp(m.hrvZ, -3, 3) : null,
    rhr: m?.rhrZ != null ? clamp(m.rhrZ, -3, 3) : null,
    awake: clamp((awakeH - 6) / 4, -1.5, 4),
    inertia: awakeH < 1 ? 1 : 0,
    today: clamp(loadToday / 50, 0, 4),
    before: clamp(loadBefore / 50, 0, 4),
    form: tsb != null ? clamp(tsb / 15, -3, 3) : null,
    duty: duty == null ? null : sh ? 1 : 0,
    night: duty == null ? null : (sh?.kind === 'nacht' && t >= sh.start) || after ? 1 : 0,
    steps: steps != null ? clamp((steps - 6000) / 4000, -1.5, 3) : null,
    ...(Object.fromEntries(ANS_KEYS.map((k) => [k, c.answer?.(k, t, day) ?? null])) as Record<AnsKey, number | null>),
  }
  return { t, day, awakeH, measured: w.measured, sleepH: m?.sleepSecs != null ? m.sleepSecs / 3600 : null, sleepPct: m?.sleepPct ?? null, debtH, hrvZ: m?.hrvZ ?? null, rhrZ: m?.rhrZ ?? null, loadToday, loadBefore, load7, tsb, duty, steps, x }
}

/* ---------------------------- Lernen ---------------------------- */

const BLOCK_MS = 3 * 3600000
/** ein Tag zählt höchstens so viel wie zwei Zeitpunkte */
const DAY_WEIGHT = 2
/** nach so vielen Tagen zählt eine Eingabe nur noch halb, damit das Modell mit dir mitgeht */
const HALF_LIFE = 180
const START = 3.3
/** Streuung des Gefühls (0,8 Stufen) gegen Spielraum der Gewichte (0,3) bzw. des Grundwerts (0,5) */
const LAMBDA = (0.8 / 0.3) ** 2
const LAMBDA0 = (0.8 / 0.5) ** 2
const STRESS_START = 0.1

interface Sample { s: Situation; y: number | null; stress: number; w: number }

/** Eingaben innerhalb von drei Stunden zählen zusammen wie eine */
function samples(taps: { tap: Tap; s: Situation }[]): Sample[] {
  const by = new Map<string, typeof taps>()
  for (const q of taps) {
    const k = `${q.s.day}|${Math.floor(minOfDay(q.tap.t) / 180)}|${localDay(q.tap.t)}`
    by.set(k, [...(by.get(k) ?? []), q])
  }
  // jede Eingabe behält ihre eigene Lage (z. B. vor und nach dem Training), der Block zählt zusammen einmal
  const list = [...by.values()].flatMap((l) => l.map((q) => ({ s: q.s, y: FEEL_V[q.tap.k] ?? null, stress: q.tap.k === 'stressed' ? 1 : 0, part: 1 / l.length })))
  const n = new Map<string, number>()
  for (const q of list) n.set(q.s.day, (n.get(q.s.day) ?? 0) + q.part)
  const end = Math.max(...list.map((q) => q.s.t))
  return list.map(({ part, ...q }) => ({ ...q, w: part * Math.min(1, DAY_WEIGHT / n.get(q.s.day)!) * 0.5 ** ((end - q.s.t) / 86400000 / HALF_LIFE) }))
}

/** (XᵀWX + Λ) · δ = XᵀW(y − Startwert), δ = Abweichung von den Startgewichten */
function fit(rows: { x: number[]; y: number; w: number }[], prior: number[]): number[] {
  const n = prior.length
  const a = Array.from({ length: n }, (_, i) => Array.from({ length: n + 1 }, (_, j) => (i === j ? (i ? LAMBDA : LAMBDA0) : 0)))
  for (const r of rows) {
    const e = r.y - r.x.reduce((s, v, i) => s + v * prior[i], 0)
    for (let i = 0; i < n; i++) {
      for (let j = 0; j < n; j++) a[i][j] += r.w * r.x[i] * r.x[j]
      a[i][n] += r.w * r.x[i] * e
    }
  }
  // Gauß; durch Λ immer lösbar
  for (let i = 0; i < n; i++) for (let k = i + 1; k < n; k++) {
    const f = a[k][i] / a[i][i]
    for (let j = i; j <= n; j++) a[k][j] -= f * a[i][j]
  }
  const d = Array<number>(n).fill(0)
  for (let i = n - 1; i >= 0; i--) d[i] = (a[i][n] - a[i].slice(i + 1, n).reduce((s, v, j) => s + v * d[i + 1 + j], 0)) / a[i][i]
  return d.map((v, i) => v + prior[i])
}
const vec = (s: Situation) => [1, ...KEYS.map((k) => s.x[k] ?? 0)]

export interface FeelModel {
  w: number[]
  ws: number[]
  /** Eingaben und Tage, aus denen gelernt wurde */
  taps: number
  days: number
}

export function learn(taps: { tap: Tap; s: Situation }[]): FeelModel {
  const q = samples(taps)
  const w = fit(q.flatMap((r) => (r.y == null ? [] : [{ x: vec(r.s), y: r.y, w: r.w }])), [START, ...KEYS.map((k) => PRIOR[k])])
  KEYS.forEach((k, i) => { if (SIGN[k] && w[i + 1] * SIGN[k]! < 0) w[i + 1] = 0 })
  // Wahrscheinlichkeit für „gestresst“, ohne Vorannahme zu den Ursachen
  const ws = fit(q.map((r) => ({ x: vec(r.s), y: r.stress, w: r.w })), [STRESS_START, ...KEYS.map(() => 0)])
  return { w, ws, taps: taps.length, days: new Set(taps.map((x) => x.s.day)).size }
}

/* ---------------------------- Schätzen ---------------------------- */

export interface Part { key: FKey; v: number; t: string }
export interface Estimate {
  id: FeelId
  /** Stufe 1–5 mit Nachkommastellen */
  value: number
  s: Situation
  /** was die Schätzung hebt oder drückt, stärkstes zuerst (in Stufen) */
  parts: Part[]
  /** fehlende Messwerte der letzten Nacht */
  missing: string[]
}

const de1 = (v: number) => v.toFixed(1).replace('.', ',')
export const hm = (h: number) => { const m = Math.round(h * 60); return `${Math.floor(m / 60)}:${String(m % 60).padStart(2, '0')}` }
const hours = (h: number) => (h < 1.5 ? 'gut eine Stunde' : `${Math.round(h)} Stunden`)

/** Wert in Klartext mit der Zahl dahinter */
function describe(k: FKey, s: Situation): string {
  const x = s.x[k] ?? 0
  switch (k) {
    case 'sleep': return `Schlaf ${s.sleepH != null ? `${hm(s.sleepH)} h, ` : ''}${Math.round(s.sleepPct ?? 0)} % deines Bedarfs`
    case 'debt': return `Schlafschuld aus den drei Nächten davor: ${de1(s.debtH ?? 0)} h`
    case 'hrv': return x < 0 ? 'HRV niedriger als sonst' : 'HRV höher als sonst'
    case 'rhr': return x < 0 ? 'Ruhepuls höher als sonst' : 'Ruhepuls niedriger als sonst'
    case 'awake': return s.awakeH < 1 ? 'Du bist gerade erst wach' : `Seit ${s.measured ? '' : 'etwa '}${hours(s.awakeH)} wach`
    case 'inertia': return 'Gerade aufgestanden'
    case 'today': return `Heute schon trainiert, Last ${Math.round(s.loadToday)}`
    case 'before': return `Training am Vortag, Last ${Math.round(s.loadBefore)}`
    case 'form': return x < 0 ? `Ermüdung aus dem Training, Form ${Math.round(s.tsb ?? 0)}`.replace('-', '−') : `Vom Training ausgeruht, Form +${Math.round(s.tsb ?? 0)}`
    case 'duty': return s.duty && s.duty in KIND_LABEL ? `${KIND_LABEL[s.duty as ShiftKind]} heute` : 'Dienst heute'
    case 'night': return s.duty === 'nacht' ? 'Mitten im Nachtdienst' : 'Nach dem Nachtdienst'
    case 'pain': return ['', 'Leichte Schmerzen', 'Schmerzen', 'Starke Schmerzen'][x] + ' angegeben'
    case 'ill': return x >= 3 ? 'Fieber angegeben' : 'Krankheitsanzeichen angegeben'
    case 'stress': return ['', 'Etwas Stress', 'Viel Stress', 'Sehr viel Stress'][x] + ' angegeben'
    case 'sore': return ['', 'Leichter', 'Deutlicher', 'Starker'][x] + ' Muskelkater angegeben'
    case 'food': return 'Wenig gegessen oder getrunken'
    case 'gut': return 'Magen oder Darm unruhig'
    case 'steps': return `${Math.round(s.steps ?? 0).toLocaleString('de-DE')} Schritte bis jetzt`
  }
}

export function estimate(m: FeelModel, s: Situation): Estimate {
  const x = vec(s)
  const dot = (w: number[]) => w.reduce((a, v, i) => a + v * x[i], 0)
  const value = clamp(dot(m.w), 1, 5)
  const stress = dot(m.ws)
  const parts = KEYS.map((key, i) => ({ key, v: m.w[i + 1] * x[i + 1] })).filter((p) => Math.abs(p.v) >= 0.1).sort((a, b) => Math.abs(b.v) - Math.abs(a.v)).map((p) => ({ ...p, t: describe(p.key, s) }))
  const missing = [s.sleepPct == null && 'Schlaf', s.hrvZ == null && 'HRV', s.rhrZ == null && 'Ruhepuls'].filter((v): v is string => !!v)
  return { id: stress > 0.5 ? 'stressed' : idOfValue(value), value, s, parts, missing }
}

/* ---------------------------- Trefferquote ---------------------------- */

export interface Score {
  /** gewertete Zeitpunkte: je drei Stunden nur die erste Eingabe */
  n: number
  hit: number
  /** höchstens eine Stufe daneben (nur Eingaben mit Stufe) */
  near: number
  nearN: number
  /** Treffer, wenn man immer das häufigste Gefühl geraten hätte */
  base: number
  baseId: FeelId | null
  blindN: number
  blindHit: number
  /** klar besser als dieses Raten (mehr als 2 Standardfehler, ab 20 Zeitpunkten) */
  proven: boolean
  last: { t: number; k: FeelId; g: FeelId }[]
}
export const MIN_SCORE_N = 10

export function score(log: Tap[]): Score {
  const seen = new Set<number>()
  const l = log.filter((x): x is Tap & { g: FeelId } => {
    const b = Math.floor((x.t - new Date(x.t).getTimezoneOffset() * 60000) / BLOCK_MS)
    if (!x.g || seen.has(b)) return false
    return !!seen.add(b)
  })
  const cnt = new Map<FeelId, number>()
  for (const x of l) cnt.set(x.k, (cnt.get(x.k) ?? 0) + 1)
  const top = [...cnt].sort((a, b) => b[1] - a[1])[0]
  const lv = l.filter((x) => FEEL_V[x.k] != null && FEEL_V[x.g] != null)
  const hit = l.filter((x) => x.k === x.g).length
  const blind = l.filter((x) => x.b)
  const d = l.map((x) => +(x.k === x.g) - +(x.k === top?.[0]))
  const mu = d.reduce((a, b) => a + b, 0) / (d.length || 1)
  const se = Math.sqrt(d.reduce((a, b) => a + (b - mu) ** 2, 0) / Math.max(1, d.length - 1) / (d.length || 1))
  return { n: l.length, hit, near: lv.filter((x) => Math.abs(FEEL_V[x.k]! - FEEL_V[x.g]!) <= 1).length, nearN: lv.length, base: top?.[1] ?? 0, baseId: top?.[0] ?? null, blindN: blind.length, blindHit: blind.filter((x) => x.k === x.g).length, proven: l.length >= 20 && mu > 0 && mu > 2 * se, last: l.slice(-20) }
}

/* ---------------------------- Muster aus echten Eingaben ---------------------------- */

export const mean = (l: number[]) => l.reduce((a, b) => a + b, 0) / l.length
/** Abstand zweier Gruppen größer als `z` Standardfehler */
export function apart(a: number[], b: number[], z: number): boolean {
  const v = (l: number[]) => { const m = mean(l); return l.reduce((s, x) => s + (x - m) ** 2, 0) / (l.length - 1) / l.length }
  const se = Math.sqrt(v(a) + v(b))
  return a.length > 1 && b.length > 1 && Math.abs(mean(a) - mean(b)) > z * Math.max(se, 0.05)
}

/** Tagesmittel des Gefühls mit den Werten dieses Tages */
export interface DayFeel { s: Situation; v: number }
export function dayFeels(taps: { tap: Tap; s: Situation }[]): DayFeel[] {
  const by = new Map<string, { s: Situation; v: number[] }>()
  for (const { tap, s } of taps) {
    const v = FEEL_V[tap.k]
    if (v == null) continue
    const o = by.get(s.day)
    if (o) o.v.push(v)
    else by.set(s.day, { s, v: [v] })
  }
  return [...by.values()].map((o) => ({ s: o.s, v: mean(o.v) }))
}

export interface Cause { key: string; hi: string; lo: string; a: number; b: number; na: number; nb: number; clear: boolean; text: string }
export const MIN_SIDE = 5
/** mehrere Vergleiche nebeneinander, deshalb strenger als 2 Standardfehler */
export const CAUSE_Z = 2.8

/** Woran hängt das Gefühl? Tage in zwei Gruppen, Mittel des getippten Gefühls */
export function causes(taps: { tap: Tap; s: Situation }[]): Cause[] {
  const d = dayFeels(taps)
  const defs: { key: string; hi: string; lo: string; f: (s: Situation) => boolean | null; good: string; bad: string }[] = [
    { key: 'sleep', hi: 'Schlaf ab 85 % des Bedarfs', lo: 'weniger Schlaf', f: (s) => (s.sleepPct == null ? null : s.sleepPct >= 85), good: 'Nach ausreichend Schlaf fühlst du dich besser.', bad: '' },
    { key: 'hrv', hi: 'HRV über deinem Schnitt', lo: 'HRV darunter', f: (s) => (s.hrvZ == null ? null : s.hrvZ >= 0), good: 'An Tagen mit höherer HRV fühlst du dich besser.', bad: '' },
    { key: 'rhr', hi: 'Ruhepuls unter deinem Schnitt', lo: 'Ruhepuls darüber', f: (s) => (s.rhrZ == null ? null : s.rhrZ >= 0), good: 'An Tagen mit niedrigerem Ruhepuls fühlst du dich besser.', bad: '' },
    { key: 'before', hi: 'nach einem Trainingstag', lo: 'nach einem Ruhetag', f: (s) => s.loadBefore >= 20, good: 'Nach Trainingstagen fühlst du dich am Tag darauf besser.', bad: 'Nach Trainingstagen fühlst du dich am Tag darauf schlechter.' },
    ...(['frueh', 'tag', 'spaet', 'nacht', 'nach'] as const).map((k) => {
      const t = k === 'nach' ? 'Tag nach dem Nachtdienst' : KIND_LABEL[k]
      const pre = k === 'nach' ? 'Nach dem Nachtdienst' : `An Tagen mit ${KIND_LABEL[k]}`
      return { key: k, hi: t, lo: 'freier Tag', f: (s: Situation) => (s.duty === k ? true : s.duty === 'frei' ? false : null), good: `${pre} fühlst du dich besser als an freien Tagen.`, bad: `${pre} fühlst du dich schlechter als an freien Tagen.` }
    }),
  ]
  return defs.flatMap((c) => {
    const a = d.filter((x) => c.f(x.s) === true).map((x) => x.v)
    const b = d.filter((x) => c.f(x.s) === false).map((x) => x.v)
    if (a.length < MIN_SIDE || b.length < MIN_SIDE) return []
    const text = mean(a) > mean(b) ? c.good : c.bad
    return [{ key: c.key, hi: c.hi, lo: c.lo, a: mean(a), b: mean(b), na: a.length, nb: b.length, text, clear: !!text && apart(a, b, CAUSE_Z) }]
  })
}

/** Welche Werte lagen vor, wenn dieses Gefühl getippt wurde? Ein Wert je Tag */
export interface Profile { id: FeelId; days: number; sleepH: number | null; awakeH: number; load: number; duty: number | null }
export function profiles(taps: { tap: Tap; s: Situation }[], minDays = 3): Profile[] {
  return FEELS.flatMap(({ id }) => {
    const by = new Map(taps.filter((x) => x.tap.k === id).map((x) => [x.s.day, x.s]))
    const l = [...by.values()]
    if (l.length < minDays) return []
    const nn = (v: (number | null)[]) => { const q = v.filter((x): x is number => x != null); return q.length ? mean(q) : null }
    return [{ id, days: l.length, sleepH: nn(l.map((s) => s.sleepH)), awakeH: mean(l.map((s) => s.awakeH)), load: mean(l.map((s) => s.loadToday + s.loadBefore)), duty: nn(l.map((s) => (s.duty == null ? null : s.duty === 'frei' ? 0 : 1))) }]
  })
}

export const TIMES = [
  { t: '5–9', from: 5, to: 9, name: 'am frühen Morgen' },
  { t: '9–12', from: 9, to: 12, name: 'am Vormittag' },
  { t: '12–15', from: 12, to: 15, name: 'am Mittag' },
  { t: '15–18', from: 15, to: 18, name: 'am Nachmittag' },
  { t: '18–22', from: 18, to: 22, name: 'am Abend' },
  { t: '22–5', from: 22, to: 29, name: 'in der Nacht' },
] as const
export type DayType = 'alle' | 'frei' | 'frueh' | 'tag' | 'spaet' | 'nacht'
export interface TimeRow { v: number | null; n: number }

/** Verlauf über den Tag: je Tag und Tageszeit ein Mittelwert, Anzeige ab 3 Tagen */
export function dayCourse(taps: { tap: Tap; s: Situation }[], type: DayType = 'alle'): { rows: TimeRow[]; text: string | null } {
  const g = TIMES.map(() => new Map<string, number[]>())
  for (const { tap, s } of taps) {
    const v = FEEL_V[tap.k]
    if (v == null || tap.m || (type !== 'alle' && s.duty !== type)) continue
    const h = new Date(tap.t).getHours()
    const i = TIMES.findIndex((b) => (h < 5 ? h + 24 : h) >= b.from && (h < 5 ? h + 24 : h) < b.to)
    g[i].set(s.day, [...(g[i].get(s.day) ?? []), v])
  }
  const vals = g.map((m) => [...m.values()].map(mean))
  const rows = vals.map((l) => ({ n: l.length, v: l.length >= 3 ? mean(l) : null }))
  const ok = vals.map((l, i) => ({ i, l })).filter((x) => x.l.length >= MIN_SIDE).sort((a, b) => mean(a.l) - mean(b.l))
  const lo = ok[0], hi = ok.at(-1)
  const text = lo && hi && lo !== hi && apart(lo.l, hi.l, CAUSE_Z) ? `Am besten geht es dir ${TIMES[hi.i].name}, das Tief kommt meist ${TIMES[lo.i].name}.` : null
  return { rows, text }
}

/* ---------------------------- Ratschläge ---------------------------- */

export interface FeelTip { key: string; tone: 'warn' | 'tip' | 'good'; t: string }

/**
 * Woran es liegen könnte und was hilft. `tap` = letzte Eingabe (höchstens 3 h alt), sonst zählt die Schätzung.
 * lowDays = Tage der letzten 7 mit getipptem Mittel bis 2.
 */
export function feelTips(e: Estimate, tap: FeelId | null, lowDays: number, now = new Date(e.s.t)): FeelTip[] {
  const { s } = e
  const id = tap ?? e.id
  const v = FEEL_V[id] ?? 2
  const low = v <= 2
  const out: FeelTip[] = []
  const h = now.getHours()
  if (lowDays >= 5) out.push({ key: 'days', tone: 'warn', t: `An ${lowDays} der letzten 7 Tage warst du müde oder erschöpft. Plane bewusst Erholung ein. Bleibt es so oder kommen Beschwerden dazu, sprich mit deiner Ärztin oder deinem Arzt.` })
  if (s.awakeH >= 17) out.push({ key: 'awake', tone: 'warn', t: `Du bist ${s.measured ? 'rund' : 'geschätzt'} ${Math.round(s.awakeH)} Stunden wach. Nach 17 bis 19 Stunden ohne Schlaf waren Testpersonen in manchen Tests so langsam wie mit 0,5 Promille. Fahr jetzt möglichst nicht selbst.` })
  if (id === 'stressed') out.push({ key: 'stress', tone: 'tip', t: 'Stress messen deine Daten nicht direkt. Ein lockerer Spaziergang oder ein paar Minuten ruhiges, langsames Atmen können helfen. Eine harte Einheit ist zusätzliche Belastung.' })
  if (low && id !== 'stressed' && s.awakeH < 1) out.push({ key: 'inertia', tone: 'tip', t: 'Direkt nach dem Aufstehen ist Müdigkeit normal und lässt mit der Zeit nach. Tippe später noch einmal, dann ist das Bild genauer.' })
  if (low && s.sleepPct != null && s.sleepPct < 80) {
    const base = `Deine letzte Schlafphase deckte ${Math.round(s.sleepPct)} % deines Bedarfs.`
    out.push({ key: 'sleep', tone: 'tip', t: h >= 12 && h < 17 && s.duty !== 'nacht' ? `${base} Ein Nickerchen von etwa 10 Minuten kann dich jetzt wacher machen, heute Abend früher ins Bett.` : `${base} Das kann der Grund sein. Hol den Schlaf bei der nächsten Gelegenheit nach.` })
  }
  if (!low && v >= 4 && s.sleepPct != null && (s.sleepPct < 70 || (s.debtH ?? 0) >= 4.5)) out.push({ key: 'fooled', tone: 'tip', t: 'Du fühlst dich gut, hast aber zu wenig geschlafen. Bei dauerhaft kurzem Schlaf spürt man das kaum noch, während Aufmerksamkeit und Reaktion weiter nachlassen. Geh trotzdem früh schlafen.' })
  if (low && s.loadToday >= 20) out.push({ key: 'today', tone: 'tip', t: 'Nach dem Training heute ist Müdigkeit zu erwarten. Iss und trink genug und lass weitere harte Belastung weg.' })
  else if (low && ((s.tsb != null && s.tsb <= -15) || s.loadBefore >= 80)) out.push({ key: 'load', tone: 'tip', t: 'Dein Training der letzten Tage war fordernd. Mehr Training verschlechtert das Befinden oft, ein paar leichtere Tage bessern es meist wieder.' })
  if (low && s.duty === 'nach') out.push({ key: 'night', tone: 'tip', t: 'Der Nachtdienst verschiebt deinen Schlaf gegen die innere Uhr. Müdigkeit ist danach normal, auch wenn du genug Stunden geschlafen hast.' })
  if (tap && FEEL_V[tap] != null && FEEL_V[tap]! - e.value <= -1.5) out.push({ key: 'gap', tone: 'tip', t: 'Deine Daten erklären das nur zum Teil. Was keine Uhr misst: Ärger, zu wenig gegessen oder getrunken, Schmerzen oder ein beginnender Infekt. Nimm dein Gefühl ernst.' })
  if (!out.length) out.push(low ? { key: 'open', tone: 'tip', t: 'In deinen Daten sticht kein Grund heraus. Mögliche Ursachen, die keine Uhr misst: Stress, zu wenig gegessen oder getrunken oder ein beginnender Infekt.' } : { key: 'ok', tone: 'good', t: 'Nichts in deinen Daten spricht gegen einen normalen Tag. Bleib innerhalb deines Limits.' })
  return out
}
