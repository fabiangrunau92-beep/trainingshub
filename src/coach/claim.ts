/**
 * Beleg zu jeder Aussage des Coaches: Was wurde gemessen, wann, wie oft, womit verglichen, wie verlässlich, was käme
 * sonst infrage und welcher Schluss ist erlaubt?
 *
 * Evidenzstufen
 *   insufficient  trägt keine Aussage, die Beobachtung wird verworfen
 *   observed      der Messwert oder Vergleich wird genannt, mehr nicht
 *   emerging      vorsichtige Deutung als Möglichkeit
 *   supported     das Muster selbst gilt als gesichert, seine Ursache nicht
 *
 * ALLE ZAHLEN IN `RULES` SIND TECHNISCHE REGELN DIESER APP, keine wissenschaftlichen Grenzwerte. Die Quellen begründen
 * die Richtung (z. B. „ein einzelner HRV-Wert reicht nicht“), nicht den genauen Schwellenwert.
 * Die Zahl der Messungen allein entscheidet nie: Gleiche Uhr, zeitliche Abhängigkeit (nEff), Streuung, Messfehler,
 * Dienst, Wärme und Vergleichbarkeit senken die Stufe.
 */
import type { DailyRow } from '../api/queries'
import { addDaysIso, type DayMetrics } from '../utils/biometricsEngine'
import type { Finding, FindingId } from './coachEngine'
import type { PerfTrend } from './performance'
import type { SourceKey } from './sources'

export type Level = 'insufficient' | 'observed' | 'emerging' | 'supported'
/** Art der Aussage. `cause` gibt es nur, damit der Prüfer sie erkennt: Aus den Daten der App folgt nie eine Ursache. */
export type Kind = 'measurement' | 'trend' | 'association' | 'explanation' | 'cause'
/** gemessen, Modell, eigene Angabe oder Kalender */
export type Nature = 'measured' | 'model' | 'self' | 'record'
export type Metric = 'hrv' | 'rhr' | 'sleep' | 'recovery' | 'load' | 'fitness' | 'perf' | 'self' | 'record'
export type Issue = 'missing' | 'single' | 'device' | 'few' | 'scatter' | 'night' | 'heat' | 'incomplete' | 'uncomparable' | 'model'

export interface Claim {
  id: FindingId
  kind: Kind
  nature: Nature
  level: Level
  metrics: Metric[]
  /** verwendete Werte in Worten */
  used: string[]
  from: string
  to: string
  /** gültige Messungen und wie viele davon nach zeitlicher Abhängigkeit noch zählen */
  n: number
  nEff: number | null
  /** Vergleichsbasis */
  base: string | null
  issues: Issue[]
  alternatives: string[]
  /** erlaubte Schlussfolgerung */
  allowed: string
  sources: SourceKey[]
}

const ORDER: Level[] = ['insufficient', 'observed', 'emerging', 'supported']
export const atLeast = (l: Level, min: Level) => ORDER.indexOf(l) >= ORDER.indexOf(min)
const cap = (l: Level, max: Level): Level => (ORDER.indexOf(l) > ORDER.indexOf(max) ? max : l)

/** Mindestbedingungen je Messgröße: technische Regeln, keine wissenschaftlichen Grenzwerte */
export const RULES = {
  /** Normalbereich aus 30 Tagen; nEff nach Autokorrelation; höchstens 30 % Werte einer anderen Uhr */
  hrv: { base: 14, baseMin: 7, eff: 6, week: 3, foreign: 0.3 },
  rhr: { base: 14, baseMin: 7, eff: 6, week: 3, foreign: 0.3 },
  /** Nächte mit Messung in sieben Tagen */
  sleep: { week: 6, weekMin: 4 },
  /** errechneter Gesamtwert eines einzigen Morgens: nie mehr als „beobachtet“ */
  recovery: { parts: 2, max: 'observed' as Level },
  /** Modellwert: nie mehr als „erste Hinweise“; Tage Vorlauf, Einheiten, Anteil mit Last, sichtbarer Anstieg */
  load: { days: 35, sessions: 6, covered: 0.8, rise: 1.2, max: 'emerging' as Level },
  /** je Seite: Einheiten und verschiedene Wochen; Temperaturabstand in °C; Vielfaches des Standardfehlers */
  perf: { n: 4, weeks: 3, nSure: 8, weeksSure: 4, tempMax: 8, tempSure: 5, seSure: 3, pctSure: 0.03 },
  /** Stillstand braucht mehr als einen fehlenden Unterschied: genug Einheiten und einen engen Fehlerbereich */
  flat: { n: 6, weeks: 4, band: 0.03 },
} as const

const num = (v: number | null | undefined): v is number => v != null && Number.isFinite(v)
/** wirksame Anzahl: aufeinanderfolgende Tage hängen zusammen und zählen deshalb weniger (Lag-1, nur positiv) */
export function effective(v: number[]): number {
  if (v.length < 4) return v.length
  const m = v.reduce((a, b) => a + b, 0) / v.length, q = v.reduce((s, x) => s + (x - m) ** 2, 0)
  if (!q) return v.length
  const r = Math.min(0.95, Math.max(0, v.slice(1).reduce((s, x, i) => s + (x - m) * (v[i] - m), 0) / q))
  return (v.length * (1 - r)) / (1 + r)
}

export interface Facts {
  day: string
  rows: DailyRow[]
  m: DayMetrics | null
  era: number
  /** Dienstnacht in der Nähe der Werte */
  night: boolean
  perf: PerfTrend[]
  /** Einheiten der 28 Tage vor der letzten Woche und Anteil mit Lastwert */
  sessions: number
  covered: number
  week: number
  usual: number | null
}

const SWING = ['gewöhnliche Schwankung von Tag zu Tag']
const BODY_ALT = ['Schlaf', 'Stress', 'Alkohol', 'Wärme', 'ein beginnender Infekt', 'Training', 'Messfehler der Uhr']
const PERF_ALT = ['Wetter und Wind', 'Strecke', 'Tagesform', 'andere Messgeräte', 'Müdigkeit']

/** Normalbereich der letzten 30 Tage: Anzahl, wirksame Anzahl, fremde Uhr */
function baseOf(f: Facts, key: 'hrv' | 'rhr') {
  const win = f.rows.filter((r) => r.date >= addDaysIso(f.day, -30) && r.date < f.day && num(r[key]))
  const week = f.rows.filter((r) => r.date > addDaysIso(f.day, -7) && num(r[key])).length
  return { n: win.length, eff: effective(win.map((r) => r[key] as number)), foreign: win.length ? win.filter((r) => (r.era ?? 0) !== f.era).length / win.length : 0, week }
}
function gradeBase(f: Facts, key: 'hrv' | 'rhr', issues: Issue[]): Level {
  const b = baseOf(f, key), R = RULES[key]
  if (b.foreign > 0) issues.push('device')
  if (b.n < R.baseMin || b.foreign > R.foreign) return 'insufficient'
  if (b.n < R.base || b.eff < R.eff || b.week < R.week) { issues.push('few'); return 'observed' }
  return b.foreign > 0 ? 'observed' : 'supported'
}
const low = (...l: Level[]) => l.reduce((a, b) => cap(a, b))

type Grade = Pick<Claim, 'kind' | 'nature' | 'metrics' | 'n' | 'allowed' | 'sources'> & Partial<Claim> & { level: Level; span: number }

function perfGrade(f: Facts, v: Finding['v'], flat: boolean): Grade {
  const p = f.perf.find((x) => x.group === v.g)!, R = RULES.perf, issues: Issue[] = []
  const [o, n] = p.n, w = Math.min(...p.weeks), side = Math.min(o, n)
  let level: Level = side < R.n ? 'insufficient' : 'emerging'
  const limit = (x: Issue, l: Level) => { issues.push(x); level = cap(level, l) }
  if (w < R.weeks) limit('few', 'observed')
  if (!p.sameSource) limit('uncomparable', 'observed')
  // ein Wechsel der Uhr kann den Puls der Einheiten verändern
  if (f.rows.some((r) => r.date > addDaysIso(f.day, -132) && num(r.rhr ?? r.hrv) && (r.era ?? 0) !== f.era)) limit('device', 'observed')
  if (p.dTemp != null && p.dTemp > R.tempMax) limit('heat', 'observed')
  if (flat) {
    if (side < RULES.flat.n || w < RULES.flat.weeks) limit('few', 'observed')
    if (Math.abs(p.pct!) + 1.645 * p.se! > RULES.flat.band) limit('scatter', 'observed')
  } else if (!issues.length && side >= R.nSure && w >= R.weeksSure && p.dTemp != null && p.dTemp <= R.tempSure && Math.abs(p.pct!) >= R.pctSure && Math.abs(p.pct!) > R.seSure * p.se!) level = 'supported'
  return { kind: 'trend', nature: 'measured', metrics: ['perf'], n: o + n, level, issues: [...new Set(issues)], span: 132, base: `${o} ähnliche Einheiten aus den 90 Tagen davor`, alternatives: PERF_ALT, allowed: flat ? 'Bei gleichem Puls ist kein klarer Unterschied zu sehen. Warum, bleibt offen.' : 'Bei gleichem Puls hat sich die Leistung verschoben. Dass Training der Grund ist, ist damit nicht bewiesen.', sources: ['hrday', 'heat'] }
}

/** ein einzelner Morgen: höchstens beobachtet */
function oneDay(f: Facts, keys: ('hrv' | 'rhr')[]): Grade {
  const issues: Issue[] = ['single', ...(f.night ? ['night' as const] : [])]
  return { kind: 'measurement', nature: 'measured', metrics: keys, n: 1, level: cap(low(...keys.map((k) => gradeBase(f, k, issues))), 'observed'), issues, span: 1, base: 'dein Schnitt aus 30 Tagen', alternatives: [...SWING, ...BODY_ALT, ...(f.night ? ['der Nachtdienst'] : [])], allowed: 'Der Wert weicht heute von deinem Üblichen ab. Mehr sagt ein einzelner Morgen nicht.', sources: ['buchheit', 'plews', 'bosquet'] }
}
function score(f: Facts): Grade {
  const parts = (f.m?.factors ?? []).filter((x) => x.key !== 'sleep').map((x) => x.key as 'hrv' | 'rhr'), issues: Issue[] = ['model', 'single', ...(f.night ? ['night' as const] : [])]
  const g = parts.length ? low(...parts.map((k) => gradeBase(f, k, issues))) : 'insufficient'
  if (parts.length < RULES.recovery.parts) issues.push('incomplete')
  return { kind: 'measurement', nature: 'model', metrics: ['recovery', ...parts], n: 1, level: cap(parts.length < RULES.recovery.parts ? cap(g, 'observed') : g, f.night ? 'observed' : RULES.recovery.max), issues, span: 1, base: 'deine letzten 30 Tage', alternatives: [...BODY_ALT, 'nach viel Training kann die HRV auch steigen'], allowed: 'Der errechnete Erholungswert ist heute hoch, mittel oder niedrig. Wie erholt du wirklich bist, misst er nicht direkt.', sources: ['composite', 'saw', 'lemeur'] }
}
function sleepWeek(f: Facts, kind: Kind, nature: Nature, allowed: string): Grade {
  const n = f.rows.slice(-7).filter((r) => num(r.sleepH)).length, R = RULES.sleep, issues: Issue[] = f.night ? ['night'] : []
  if (n < 7) issues.push('missing')
  return { kind, nature, metrics: ['sleep'], n, level: n < R.weekMin ? 'insufficient' : n < R.week || f.night ? 'observed' : nature === 'model' ? 'emerging' : 'supported', issues, span: 7, base: 'dein Schlafziel', alternatives: ['nicht erfasste Nickerchen oder Tagschlaf', 'Messfehler der Uhr'], allowed, sources: ['chinoy', 'chronic'] }
}
function loadGrade(f: Facts, up: boolean): Grade {
  const R = RULES.load, issues: Issue[] = ['model']
  let level: Level = f.rows.length < R.days || f.usual == null || f.sessions < R.sessions ? 'insufficient' : R.max
  if (f.covered < R.covered) { issues.push('incomplete'); level = cap(level, 'observed') }
  if (up && f.usual && f.week < f.usual * R.rise) { issues.push('scatter'); level = cap(level, 'observed') }
  return { kind: 'trend', nature: 'model', metrics: ['load'], n: f.sessions, level, issues, span: 35, base: 'die vier Wochen davor', alternatives: ['Einheiten ohne Lastwert', 'anstrengender Alltag, den die App nicht kennt'], allowed: 'Die errechnete Trainingslast ist höher oder niedriger als üblich. Über Erholung oder Verletzungsrisiko sagt das allein nichts.', sources: ['acwr', 'banister', 'runspike'] }
}
const own = (allowed: string, sources: SourceKey[] = ['saw']): Grade => ({ kind: 'measurement', nature: 'self', metrics: ['self'], n: 1, level: 'supported', span: 1, allowed, sources })
const fact = (allowed: string, span: number, n = 1, sources: SourceKey[] = []): Grade => ({ kind: 'measurement', nature: 'record', metrics: ['record'], n, level: 'supported', span, allowed, sources })

const GRADE: Record<FindingId, (f: Facts, x: Omit<Finding, 'claim'>) => Grade> = {
  nodata: (f) => fact('Es gibt noch zu wenige Werte für eine Einschätzung.', 30, f.rows.length),
  short: (f) => fact('Die Vorgeschichte ist kurz, Vergleiche sind grob.', 30, f.rows.length),
  late: () => fact('Werte von heute fehlen noch.', 1),
  faulty: () => fact('Ein Messwert ist unmöglich und wird nicht benutzt.', 3),
  device: () => fact('Alte und neue Werte sind nicht direkt vergleichbar.', 30, 1, ['dial']),
  pain: () => own('Du hast Schmerzen angegeben. Eine Diagnose folgt daraus nicht.'),
  ill: () => own('Du hast Krankheitsanzeichen angegeben. Eine Diagnose folgt daraus nicht.'),
  feels: () => own('Du fühlst dich heute nicht frisch. Das zählt mehr als gute Messwerte.'),
  signs3: (f) => {
    const issues: Issue[] = f.night ? ['night'] : [], g = low(gradeBase(f, 'hrv', issues), gradeBase(f, 'rhr', issues))
    return { kind: 'trend', nature: 'measured', metrics: ['hrv', 'rhr'], n: 6, level: cap(g, f.night ? 'observed' : 'supported'), issues, span: 4, base: 'dein Schnitt aus 30 Tagen', alternatives: [...BODY_ALT, ...(f.night ? ['der Nachtdienst'] : [])], allowed: 'Beide Werte weichen seit drei Morgen vom Üblichen ab. Der Grund lässt sich daraus nicht ablesen.', sources: ['buchheit', 'bosquet', 'ots'] }
  },
  signs1: (f) => oneDay(f, ['hrv', 'rhr']),
  hrvlow: (f) => ({ ...oneDay(f, ['hrv']), sources: ['plews', 'alcohol', 'stress'] }),
  rhrhigh: (f) => ({ ...oneDay(f, ['rhr']), sources: ['quer', 'alcohol', 'warm', 'flu'] }),
  body: score, recovered: score, lowrec: score,
  night1: (f) => ({ ...fact('Die letzte Nacht war kurz. Was das für heute heißt, ist bei jedem anders.', 1, 1, ['chinoy', 'craven']), nature: 'measured', metrics: ['sleep'], level: 'observed', issues: ['single', ...(f.night ? ['night' as const] : [])], base: 'dein Schlafziel', alternatives: ['nicht erfasster Schlaf', 'Messfehler der Uhr'] }),
  nights: (f, x) => ({ ...sleepWeek(f, 'trend', 'measured', 'Mehrere Nächte hintereinander lagen klar unter deinem Ziel.'), n: x.v.n as number, span: x.v.n as number, level: f.night ? 'observed' : 'supported' }),
  sleepdebt: (f) => sleepWeek(f, 'trend', 'model', 'Gegenüber deinem errechneten Bedarf fehlt Schlaf. Der Bedarf ist eine Schätzung.'),
  sleepok: (f) => sleepWeek(f, 'trend', 'measured', 'Die Schlafdauer erreicht dein Ziel. Über die Qualität sagt das nichts.'),
  irregular: (f) => sleepWeek(f, 'trend', 'measured', 'Die Schlafdauer schwankt stark.'),
  sleepperf: (f) => ({ ...sleepWeek(f, 'association', 'measured', 'Zwei Beobachtungen nebeneinander. Ob sie zusammenhängen, ist offen.'), level: 'observed', metrics: ['sleep', 'perf'], sources: ['craven', 'chinoy'] }),
  afternight: () => fact('Du hattest Nachtdienst. Deine Werte sind heute schlecht vergleichbar.', 1, 1, ['shift']),
  nightahead: () => fact('Heute Nacht ist Dienst.', 1),
  rising: (f) => { const g = loadGrade(f, true); return { ...g, kind: 'association', metrics: ['load', 'recovery'], allowed: 'Die errechnete Last steigt, der Erholungswert ist noch gut. Dass etwas nachkommt, ist möglich, aber nicht sicher.', sources: ['lemeur', 'banister', 'acwr'] } },
  loadhigh: (f) => loadGrade(f, true),
  loaddrop: (f) => ({ ...loadGrade(f, false), sources: ['detrain'] }),
  streak: (_, x) => fact('So viele Tage hintereinander war Training. Ab wann eine Pause nötig ist, ist eine Faustregel.', x.v.n as number, x.v.n as number),
  mono: (f) => loadGrade(f, false),
  gap: (_, x) => ({ ...fact('Seitdem steht keine Einheit in den Daten.', x.v.n as number, 1, ['detrain']), alternatives: ['Training, das nicht aufgezeichnet oder übertragen wurde'] }),
  regen: (f) => ({ ...loadGrade(f, false), allowed: 'Eine leichtere Woche ist hier eine Faustregel. Für Ausdauersport ist kein fester Rhythmus belegt.', sources: ['banister'] }),
  chance: (f) => ({ ...score(f), allowed: 'Die errechneten Werte sprechen nicht gegen eine harte Einheit. Dein Gefühl beim Einrollen zählt mehr.', sources: ['duking', 'saw', 'composite'] }),
  up: (f, x) => perfGrade(f, x.v, false), down: (f, x) => perfGrade(f, x.v, false), flat: (f, x) => perfGrade(f, x.v, true),
  updespite: (f, x) => ({ ...perfGrade(f, x.v, false), kind: 'association' }),
  goal: (f) => ({ kind: 'trend', nature: 'model', metrics: ['fitness'], n: f.sessions, level: f.sessions < 3 ? 'observed' : 'emerging', issues: ['model'], span: 42, base: 'Richtwert der App für dieses Ziel', alternatives: [], allowed: 'Grober Vergleich mit einem Richtwert der App. Ob das Ziel gelingt, sagt er nicht.', sources: ['banister', 'taper'] }),
}

export function claimOf(x: Omit<Finding, 'claim'>, f: Facts): Claim {
  const { span, ...g } = GRADE[x.id](f, x)
  const key = g.metrics[0]
  return { id: x.id, used: x.data, from: addDaysIso(f.day, 1 - Math.max(1, span)), to: f.day, nEff: key === 'hrv' || key === 'rhr' ? Math.round(baseOf(f, key).eff) : null, base: null, issues: [], alternatives: [], ...g }
}
/** Beobachtungen mit Beleg; was nicht trägt, fliegt raus */
export function graded(list: Omit<Finding, 'claim'>[], f: Facts): { kept: Finding[]; held: Finding[] } {
  const all = list.map((x) => ({ ...x, claim: claimOf(x, f) }))
  return { kept: all.filter((x) => x.claim.level !== 'insufficient'), held: all.filter((x) => x.claim.level === 'insufficient') }
}

export const LEVEL_TEXT: Record<Level, string> = { insufficient: 'zu wenig Daten', observed: 'nur beobachtet', emerging: 'erste Hinweise', supported: 'gut gestützt' }
/** Grund, warum eine Aussage schwächer ausfällt, als Nebensatz nach „weil“ */
export const ISSUE_TEXT: Record<Issue, string> = {
  missing: 'Werte fehlen', single: 'es nur ein einzelner Tag ist', device: 'ein Teil der Vergleichswerte aus einer anderen Messreihe stammt', few: 'es noch wenige Vergleichswerte gibt', scatter: 'die Werte dafür zu stark schwanken',
  night: 'ein Nachtdienst die Werte verschiebt', heat: 'es in den beiden Zeiträumen unterschiedlich warm war', incomplete: 'nicht alle Teile gemessen wurden', uncomparable: 'die Einheiten aus verschiedenen Quellen kommen', model: 'es ein errechneter Wert ist',
}
