/**
 * „Frag deine Daten“: versteht einfache deutsche Fragen und rechnet die Antwort aus der eigenen Historie aus.
 *
 * Kein Sprachmodell: feste Wortlisten → Abfrage → Rechnung. Deshalb gilt:
 * - Die Antwort nennt immer, wie die Frage verstanden wurde (`understood`).
 * - Bleibt ein Wort übrig, das nicht verstanden wurde, gibt es keine Zahl, sondern die Rückfrage, ob es ohne dieses Wort
 *   gerechnet werden soll (`unknown`). So steht nie eine Zahl zu einer Frage da, die anders gemeint war.
 * - Verneinungen und Fragen ohne erkannten Wert werden nicht beantwortet, statt zu raten.
 */
import { addDaysIso, type Activity, type WellnessDay } from './biometricsEngine'
import { SPORT_RE } from './sport'

type ActMetric = 'km' | 'h' | 'elev' | 'kcal' | 'load' | 'watts' | 'speed' | 'hr' | 'n'
type DayMetric = 'sleep' | 'hrv' | 'rhr' | 'weight' | 'steps' | 'ctl' | 'eftp'
type Metric = ActMetric | DayMetric
type Agg = 'sum' | 'avg' | 'max' | 'min' | 'count' | 'last'
type Sport = 'ride' | 'run' | 'walk' | 'swim' | 'strength'
type Group = 'month' | 'year' | 'week' | 'weekday' | 'day'

export interface Period {
  from: string
  to: string
  label: string
  /** ganzer Kalendermonat oder -jahr: Vergleich mit dem Vorjahr sinnvoll */
  cal?: boolean
}
interface Limit {
  op: '>' | '>=' | '<' | '<='
  v: number
  unit: string | null
}
export interface Query {
  metric: Metric
  agg: Agg
  sports: Sport[]
  indoor: boolean | null
  periods: Period[]
  /** Wochentage 0 = Sonntag; leer = alle */
  weekdays: number[]
  limit: Limit | null
  group: Group | null
  per: 'day' | 'week' | 'month' | null
  /** Trainingstage statt Einheiten zählen */
  days?: boolean
}
export interface AskHit {
  /** Einheit zum Öffnen, null = Tageswert */
  id: string | null
  date: string
  name: string
  value: string
}
export interface AskAnswer {
  ok: true
  big: string
  unit: string
  text: string
  understood: string[]
  /** Wörter, die auf Wunsch weggelassen wurden */
  ignored: string[]
  notes: string[]
  bars: { label: string; v: number | null; show: string; hi?: boolean }[]
  hits: AskHit[]
}
export interface AskFail {
  ok: false
  text: string
  /** nicht verstandene Wörter; `ask(…, true)` rechnet ohne sie */
  unknown?: string[]
}

export const ASK_EXAMPLES = [
  'Wie viele Kilometer bin ich dieses Jahr Rad gefahren?',
  'Was war mein längster Lauf?',
  'Wie oft habe ich in den letzten 30 Tagen unter 6 Stunden geschlafen?',
  'In welchem Monat bin ich am meisten gelaufen?',
  'Wann bin ich zuletzt über 50 km gefahren?',
  'Wie viele Schritte gehe ich im Schnitt pro Tag?',
  'Wie viele Höhenmeter bin ich 2025 gefahren?',
  'An welchem Wochentag schlafe ich am längsten?',
  'Wie hoch war mein höchster Ruhepuls dieses Jahr?',
  'Wie viele Stunden habe ich letzten Monat trainiert?',
  'Wie oft war ich in den letzten 90 Tagen laufen?',
  'Wie hoch war meine HRV letzte Woche im Schnitt?',
]

/* ------------------------------ Verstehen ------------------------------ */

const MONTHS = ['januar', 'februar', 'maerz', 'april', 'mai', 'juni', 'juli', 'august', 'september', 'oktober', 'november', 'dezember']
const MONTH_DE = ['Januar', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember']
const MON = ['Jan', 'Feb', 'Mär', 'Apr', 'Mai', 'Jun', 'Jul', 'Aug', 'Sep', 'Okt', 'Nov', 'Dez']
const DAYS = ['sonntag', 'montag', 'dienstag', 'mittwoch', 'donnerstag', 'freitag', 'samstag']
const WD = ['So', 'Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa']
const WD_DE = ['Sonntag', 'Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag']
const SPORT_DE: Record<Sport, string> = { ride: 'Radfahren', run: 'Laufen', walk: 'Gehen und Wandern', swim: 'Schwimmen', strength: 'Kraft' }
const RE: Record<Sport, RegExp> = { ...SPORT_RE, walk: /^(Walk|Hike)$/i, swim: /Swim$/i }
const DAY_METRICS: Metric[] = ['sleep', 'hrv', 'rhr', 'weight', 'steps', 'ctl', 'eftp']
const isDay = (m: Metric): m is DayMetric => DAY_METRICS.includes(m)
const NAME: Record<Metric, string> = { km: 'Kilometer', h: 'Dauer', elev: 'Höhenmeter', kcal: 'Kalorien', load: 'Last', watts: 'Ø Leistung', speed: 'Ø Tempo', hr: 'Ø Puls', n: 'Anzahl', sleep: 'Schlaf', hrv: 'HRV', rhr: 'Ruhepuls', weight: 'Gewicht', steps: 'Schritte', ctl: 'Fitnesspunkte', eftp: 'eFTP' }
const AGG_DE: Record<Agg, string> = { sum: 'Summe', avg: 'Schnitt', max: 'Höchster Wert', min: 'Niedrigster Wert', count: 'Anzahl', last: 'Zuletzt' }
/** Uhrwerte: Vergleich über Jahre mischt oft verschiedene Uhren */
const DEVICE: Metric[] = ['sleep', 'hrv', 'rhr', 'steps']

const STOP = new Set(
  ('ich mein meine meinen meinem meiner meines mir mich du dein deine habe hab hatte hast bin war waren ist sind wird wurde worden sein es das der die den dem des ein eine einen einem einer eines ' +
    'wie viel viele vielen was wann wo an am im in ins auf bei mit von vom zu zum zur und oder als denn eigentlich so mal nochmal bitte zeig zeige sag nenne gib alle allen aller hoch gross ' +
    'gemacht geschafft gehabt gewesen insgesamt gesamt pro je jede jeden jeder tag tage tagen nacht naechte naechten nachts woche wochen monat monate jahr jahre uhr mehr weniger ueber unter dann da noch schon ' +
    'ungefaehr etwa circa rund gerade aktuell aktuelle aktueller aktuelles momentan derzeit jetzt fuer nach seit bis meistens immer verbrannt zurueckgelegt absolviert unterwegs wert werte hoehe laenge ' +
    'gefahrene gelaufene mal male malen welche welcher welches welchem welchen vergleich verglichen gegen durchschnittliche durchschnittlicher beim ihr ihre ueber').split(' '),
)

export const normalize = (s: string) =>
  ` ${s
    .toLowerCase()
    .replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/ß/g, 'ss')
    .replace(/(\d)\.(\d{3})(?!\d)/g, '$1$2')
    .replace(/(\d),(\d)/g, '$1#$2')
    .replace(/[^a-z0-9#/]+/g, ' ')
    .replace(/#/g, '.')
    .replace(/durchschnitts(?=[a-z])/g, 'durchschnitt ')
    .trim()} `

const pad = (n: number) => String(n).padStart(2, '0')
const lastDay = (y: number, m: number) => new Date(Date.UTC(y, m + 1, 0)).getUTCDate()
const wdOf = (iso: string) => new Date(iso + 'T12:00:00Z').getUTCDay()
const dm = (iso: string) => `${+iso.slice(8, 10)}.${+iso.slice(5, 7)}.${iso.slice(0, 4)}`

const monthP = (y: number, m: number): Period => ({ from: `${y}-${pad(m + 1)}-01`, to: `${y}-${pad(m + 1)}-${pad(lastDay(y, m))}`, label: `${MONTH_DE[m]} ${y}`, cal: true })
const yearP = (y: number): Period => ({ from: `${y}-01-01`, to: `${y}-12-31`, label: String(y), cal: true })

type Fail = { fail: string }

export function parseAsk(input: string, today: string): { q: Query; ignored: string[] } | Fail {
  let s = normalize(input)
  if (!s.trim()) return { fail: 'Stell mir eine Frage zu deinen Daten.' }
  /** Muster suchen und aus dem Text nehmen, damit am Ende nur Unverstandenes übrig ist */
  const take = (re: RegExp): RegExpExecArray | null => {
    const m = re.exec(s)
    if (m) s = `${s.slice(0, m.index)} | ${s.slice(m.index + m[0].length)}`
    return m
  }
  const all = (re: RegExp) => {
    let n = 0
    while (n < 20 && take(re)) n++
    return n > 0
  }

  if (/ (nicht|nie|niemals|kein|keine|keinen|keinem|ohne|ausser) /.test(s)) return { fail: 'Fragen mit „nicht“, „kein“ oder „ohne“ kann ich nicht sicher beantworten. Frag bitte nach dem, was du gemacht hast.' }
  if (/ (warum|wieso|weshalb|soll|sollte|kann|darf|werde|wuerde) /.test(s)) return { fail: 'Ich kann nur zählen und nachschlagen, was in deinen Daten steht. Gründe und Ratschläge stehen in den anderen Reitern.' }
  if (/ (ins bett|schlafen gegangen|eingeschlafen|aufgestanden|aufgewacht) /.test(s)) return { fail: 'Uhrzeiten vom Schlafen kann ich hier nicht auswerten. Sie stehen im Reiter Schlaf unter „Schläfst du regelmäßig?“.' }

  if (/ (bestzeit|bestzeiten|bestleistung) | (beste|besten|schnellste|schnellsten) \d+ ?(km|kilometer|minuten|min) /.test(s)) return { fail: 'Bestzeiten über eine feste Strecke stehen unter Fitness → Rekorde. Hier kann ich nur ganze Einheiten vergleichen.' }
  const wantsCompare = / (vergleich|verglichen|gegen|als 20\d\d) /.test(s)

  /* Grenze: „über 50 km“, „unter 6 Stunden“ */
  let limit: Limit | null = null
  const lm = take(/ (ueber|mehr als|laenger als|weiter als|hoeher als|schwerer als|mindestens|ab|unter|weniger als|kuerzer als|niedriger als|leichter als|hoechstens|maximal|bis zu) (?!20[0-3]\d (?!km|k|h|s|m|w|b))(\d+(?:\.\d+)?) ?(km|kilometern?|h|std|stunden?|min|minuten?|schritten?|kg|kilo|hm|hoehenmetern?|watt|w|kcal|kalorien|bpm|ms)?(?= )/)
  if (lm) {
    const op = /^(ueber|mehr|laenger|weiter|hoeher|schwerer)/.test(lm[1]) ? '>' : /^(mindestens|ab)/.test(lm[1]) ? '>=' : /^(hoechstens|maximal|bis)/.test(lm[1]) ? '<=' : '<'
    const u = lm[3] ?? null
    const unit = !u ? null : /^k(m|ilometer)/.test(u) ? 'km' : /^(h$|std|stunde)/.test(u) ? 'h' : /^min/.test(u) ? 'min' : /^schritt/.test(u) ? 'steps' : /^(kg|kilo$)/.test(u) ? 'kg' : /^(hm|hoehen)/.test(u) ? 'elev' : /^w/.test(u) ? 'watts' : /^(kcal|kalor)/.test(u) ? 'kcal' : u
    limit = { op, v: +lm[2], unit }
  }

  /* Gruppe: „in welchem Monat“ und „pro Woche“ */
  const G: Record<string, Group> = { monat: 'month', jahr: 'year', woche: 'week', wochentag: 'weekday', tag: 'day', nacht: 'day' }
  const gm = take(/ welche[mnrs]? (monat|jahr|woche|wochentag|tag|nacht)(?= )/)
  const group = gm ? G[gm[1]] : null
  const pm = take(/ (?:pro|je|jeden|jede) (tag|nacht|woche|monat)(?= )/) ?? take(/ (taeglich|woechentlich|monatlich)(?= )/)
  const per = pm ? (/^(tag|nacht|taeg)/.test(pm[1]) ? 'day' : /^woe?che?/.test(pm[1]) ? 'week' : 'month') : null

  /* Zeitraum */
  const Y = +today.slice(0, 4)
  const M = +today.slice(5, 7) - 1
  const periods: Period[] = []
  const add = (p: Period) => periods.push(p)
  const mon = MONTHS.join('|')
  const mIdx = (x: string) => MONTHS.indexOf(x)
  /** Monat ohne Jahr: der letzte, der schon begonnen hat */
  const guessY = (m: number) => (m > M ? Y - 1 : Y)
  let m: RegExpExecArray | null
  // einzelnes Datum und „von Mai bis Juli“ zuerst, sonst blieben Teile davon übrig
  while (periods.length < 3 && (m = take(/ (?:am )?(\d{1,2}) (\d{1,2}) (20\d\d)(?= )/) ?? take(new RegExp(` (?:am )?(\\d{1,2}) (${mon})(?: (20\\d\\d))?(?= )`)))) {
    const mm = /^\d/.test(m[2]) ? +m[2] - 1 : mIdx(m[2])
    const md = `${pad(mm + 1)}-${pad(+m[1])}`
    const y = m[3] ? +m[3] : `${Y}-${md}` > today ? Y - 1 : Y
    if (mm < 0 || mm > 11 || +m[1] < 1 || +m[1] > lastDay(y, mm)) return { fail: 'Dieses Datum gibt es nicht.' }
    add({ from: `${y}-${md}`, to: `${y}-${md}`, label: dm(`${y}-${md}`) })
  }
  if ((m = take(new RegExp(` (?:zwischen|von) (?:(${mon}) ?)?(20\\d\\d)? ?(?:und|bis) (?:(${mon}) ?)?(20\\d\\d)?(?= )`)))) {
    if ((!m[1] && !m[2]) || (!m[3] && !m[4])) return { fail: 'Diesen Zeitraum habe ich nicht verstanden. Schreib zum Beispiel „von Mai bis Juli 2026“.' }
    const y2 = m[4] ? +m[4] : m[3] ? guessY(mIdx(m[3])) : Y
    const b = m[3] ? monthP(y2, mIdx(m[3])) : yearP(y2)
    const y1 = m[2] ? +m[2] : m[1] && m[3] && mIdx(m[1]) > mIdx(m[3]) ? y2 - 1 : y2
    const a = m[1] ? monthP(y1, mIdx(m[1])) : yearP(y1)
    if (a.from > b.to) return { fail: 'Der Zeitraum endet vor seinem Anfang.' }
    add({ from: a.from, to: b.to, label: `${a.label} bis ${b.label}` })
  }
  if ((m = take(new RegExp(` seit (?:anfang |beginn )?(?:des jahres|(${mon})(?: (20\\d\\d))?|(20\\d\\d)|gestern)(?= )`)))) {
    const f = m[1] ? monthP(m[2] ? +m[2] : guessY(mIdx(m[1])), mIdx(m[1])) : m[3] ? yearP(+m[3]) : / gestern/.test(m[0]) ? { from: addDaysIso(today, -1), label: 'gestern' } : { ...yearP(Y) }
    add({ from: f.from, to: today, label: `seit ${f.label}` })
  }
  if ((m = take(/ (?:der |die |den |dem )?(?:letzten|letzte|vergangenen|vergangene) (\d+|zwei|drei|vier|sechs|zwoelf) (tagen?|naechten?|wochen|monaten?|jahren?)(?= )/))) {
    const n = +m[1] || ({ zwei: 2, drei: 3, vier: 4, sechs: 6, zwoelf: 12 } as Record<string, number>)[m[1]]
    if (!(n > 0) || n > 9999) return { fail: 'Diesen Zeitraum habe ich nicht verstanden. Schreib zum Beispiel „letzte 30 Tage“.' }
    const u = m[2][0] === 't' || m[2][0] === 'n' ? 'd' : m[2][0]
    let from = addDaysIso(today, 1 - n * (u === 'w' ? 7 : 1))
    if (u === 'm' || u === 'j') {
      const t = Y * 12 + M - n * (u === 'j' ? 12 : 1)
      const y = Math.floor(t / 12)
      const mm = t % 12
      from = addDaysIso(`${y}-${pad(mm + 1)}-${pad(Math.min(+today.slice(8, 10), lastDay(y, mm)))}`, 1)
    }
    const word = u === 'd' ? (m[2][0] === 'n' ? 'Nächte' : 'Tage') : u === 'w' ? 'Wochen' : u === 'm' ? 'Monate' : 'Jahre'
    add({ from, to: today, label: `letzte ${n} ${word}` })
  }
  const season = { fruehling: 2, fruehjahr: 2, sommer: 5, herbst: 8, winter: 11 } as Record<string, number>
  while (periods.length < 3 && (m = take(/ (?:(letzten|letzter|diesen|diesem|vergangenen) )?(fruehling|fruehjahr|sommer|herbst|winter)(?: (20\d\d))?(?= )/))) {
    const start = season[m[2]]
    let y = m[3] ? +m[3] : start > M ? Y - 1 : Y
    // „letzter Sommer“ im Sommer meint den vom Vorjahr
    if (!m[3] && /^(letzt|vergangen)/.test(m[1] ?? '') && y * 12 + start + 2 >= Y * 12 + M) y--
    const e = y * 12 + start + 2
    add({ from: `${y}-${pad(start + 1)}-01`, to: monthP(Math.floor(e / 12), e % 12).to, label: `${m[2][0].toUpperCase()}${m[2].slice(1).replace('ue', 'ü')} ${start === 11 ? `${y}/${String(y + 1).slice(2)}` : y}` })
  }
  while (periods.length < 3 && (m = take(new RegExp(` (${mon})(?: (20\\d\\d))?(?= )`)))) add(monthP(m[2] ? +m[2] : guessY(mIdx(m[1])), mIdx(m[1])))
  while (periods.length < 3 && (m = take(/ (20[0-3]\d)(?= )/))) add(yearP(+m[1]))
  const monStart = addDaysIso(today, -((wdOf(today) + 6) % 7))
  const REL: [RegExp, () => Period][] = [
    [/ (?:heute nacht|letzte nacht|heute)(?= )/, () => ({ from: today, to: today, label: 'heute' })],
    [/ vorgestern(?= )/, () => ({ from: addDaysIso(today, -2), to: addDaysIso(today, -2), label: 'vorgestern' })],
    [/ gestern(?= )/, () => ({ from: addDaysIso(today, -1), to: addDaysIso(today, -1), label: 'gestern' })],
    [/ (?:diese|dieser) woche(?= )/, () => ({ from: monStart, to: today, label: 'diese Woche' })],
    [/ (?:letzte|letzter|vorige|voriger|vergangene) woche(?= )/, () => ({ from: addDaysIso(monStart, -7), to: addDaysIso(monStart, -1), label: 'letzte Woche' })],
    [/ (?:diesen|diesem|dieser) monat(?= )/, () => monthP(Y, M)],
    [/ (?:letzten|letzter|vorigen|vergangenen) monat(?= )/, () => (M ? monthP(Y, M - 1) : monthP(Y - 1, 11))],
    [/ (?:dieses|diesem) jahr(?= )/, () => yearP(Y)],
    [/ vorletzte[sn] jahr(?= )/, () => yearP(Y - 2)],
    [/ (?:letztes|letzten|letztem|voriges|vorigen|vergangenes|vergangenen) jahr(?= )/, () => yearP(Y - 1)],
    // am Wochenende selbst meint „letztes Wochenende“ das der Vorwoche
    [/ (?:letztes|letzten|vergangenes|vergangenen) wochenende(?= )/, () => { const sun = addDaysIso(today, -(wdOf(today) || 7)); return { from: addDaysIso(sun, -1), to: sun, label: 'letztes Wochenende' } }],
    [/ (?:dieses|diesem) wochenende(?= )/, () => { const sun = addDaysIso(today, -wdOf(today)); const x = wdOf(today) === 6 ? today : addDaysIso(sun, -1); return { from: x, to: wdOf(today) === 6 ? today : sun, label: [0, 6].includes(wdOf(today)) ? 'dieses Wochenende' : 'letztes Wochenende' } }],
  ]
  for (const [re, p] of REL) if (take(re)) add(p())
  if ((m = take(new RegExp(` (?:am |letzten |letzter |vergangenen )(${DAYS.join('|')})(?= )`)))) {
    const back = (wdOf(today) - DAYS.indexOf(m[1]) + 7) % 7 || (/letzt|vergang/.test(m[0]) ? 7 : 0)
    const d = addDaysIso(today, -back)
    add({ from: d, to: d, label: `${WD_DE[wdOf(d)]}, ${dm(d)}` })
  }
  all(/ (jemals|ueberhaupt|bisher|aller zeiten|allzeit)(?= )/)
  const weekdays: number[] = []
  while ((m = take(new RegExp(` (${DAYS.join('|')})s(?= )`)))) weekdays.push(DAYS.indexOf(m[1]))
  if (take(/ (?:am |an )?(?:wochenenden?)(?= )/)) weekdays.push(6, 0)
  // „im Vergleich zu 2025“: gemeint ist das laufende Jahr gegen dieses
  if (wantsCompare && periods.length === 1) {
    if (!/^20\d\d$/.test(periods[0].label) || +periods[0].label === Y) return { fail: 'Für einen Vergleich brauche ich zwei Zeiträume, zum Beispiel „Kilometer 2025 und 2026“.' }
    periods.unshift(yearP(Y))
  }
  if (periods.length > 2) return { fail: 'Ich kann höchstens zwei Zeiträume vergleichen.' }
  for (const p of periods) if (p.from > today) return { fail: `Für ${p.label} gibt es noch keine Daten.` }

  /* Sportart */
  const sports: Sport[] = []
  let indoor: boolean | null = null
  const sp = (x: Sport) => !sports.includes(x) && sports.push(x)
  if (all(/ (zwift|rolle|rollentrainer)(?= )/)) (sp('ride'), (indoor = true))
  if (all(/ laufband(?= )/)) (sp('run'), (indoor = true))
  if (all(/ (draussen|outdoor|im freien)(?= )/)) indoor = false
  if (all(/ (drinnen|indoor)(?= )/)) indoor = true
  if (all(/ (rad|fahrrad|rennrad|radfahren|radtour|radtouren|radfahrt|radfahrten|radeln|geradelt|gefahren|fahre|fahren|fuhr|fahrt|fahrten|bike|biken)(?= )/)) sp('ride')
  if (all(/ (laufen|gelaufen|lauf|laeufe|laeufen|laufe|lief|joggen|gejoggt|jogge|rennen gewesen)(?= )/)) sp('run')
  const walk = all(/ (spazieren|spaziergang|spaziergaenge|spaziert|gegangen|gehen|gehe|ging|wandern|gewandert|wanderung|wanderungen|zu fuss)(?= )/)
  if (all(/ (schwimmen|geschwommen|schwimme)(?= )/)) sp('swim')
  if (all(/ (kraft|krafttraining|krafteinheiten|kraftsport)(?= )/)) sp('strength')
  const generic = all(/ (training|trainings|trainiert|trainiere|einheit|einheiten|sport|aktivitaet|aktivitaeten|workout|workouts|tour|touren|bewegt)(?= )/)

  /* Art der Rechnung */
  let agg: Agg | null = null
  const load = all(/ (haerteste|haertesten|haertester|anstrengendste|anstrengendsten|anstrengendster)(?= )/)
  const fast = all(/ (schnellste|schnellsten|schnellster|schnellstes)(?= )/)
  const far = all(/ (weiteste|weitesten|weitester)(?= )/)
  const long = all(/ (laengste|laengsten|laengster|laengstes)(?= )/)
  if (load || fast || far || long || all(/ (groesste|groessten|groesster|hoechste|hoechsten|hoechster|hoechstes|meiste|meisten|beste|besten|bester|maximal|maximale|maximaler|rekord)(?= )/)) agg = 'max'
  if (all(/ (kuerzeste|kuerzesten|kuerzester|niedrigste|niedrigsten|niedrigster|niedrigstes|tiefste|tiefster|wenigsten|wenigste|kleinste|minimal|minimaler|leichteste|leichtesten)(?= )/)) {
    if (agg) return { fail: 'Frag bitte entweder nach dem höchsten oder nach dem niedrigsten Wert.' }
    agg = 'min'
  }
  if (!agg && all(/ (durchschnitt|schnitt|durchschnittlich|mittel)(?= )/)) agg = 'avg'
  // „An wie vielen Tagen“: zwei Fahrten am selben Tag zählen einmal
  const onDays = / (?:an )?wie vielen? tagen? /.test(s)
  const often = all(/ (wie oft|wie haeufig|anzahl|wie viele (?:tage|naechte|male|mal)|an wie vielen (?:tagen|naechten))(?= )/)
  if (!agg && often) agg = 'count'
  if (!agg && all(/ (zuletzt|letztes mal|letzte mal|letzten mal|letzte|letzter|letztes|letzten)(?= )/)) agg = 'last'

  /* Wert */
  const found: Metric[] = []
  const mt = (x: Metric, re: RegExp) => all(re) && found.push(x)
  mt('rhr', / (ruhepuls|ruheherzfrequenz)(?= )/)
  mt('hrv', / (hrv|herzratenvariabilitaet)(?= )/)
  mt('sleep', / (schlaf|geschlafen|schlafe|schlafen|schlafdauer)(?= )/)
  mt('weight', / (gewicht|gewogen|wiege|wog|schwer|koerpergewicht|kg|kilo)(?= )/)
  mt('steps', / (schritte|schritten|schrittzahl)(?= )/)
  mt('eftp', / (ftp|eftp|schwellenleistung)(?= )/)
  mt('ctl', / (fitness|fitnesspunkte|fit|ctl)(?= )/)
  mt('elev', / (hoehenmeter|hoehenmetern|hm)(?= )/)
  mt('kcal', / (kalorien|kcal)(?= )/)
  mt('load', / (last|belastung|trainingslast)(?= )/)
  mt('watts', / (watt|leistung)(?= )/)
  mt('hr', / (puls|herzfrequenz)(?= )/)
  mt('speed', / (schnell|tempo|pace|geschwindigkeit|km\/h|kmh)(?= )/)
  mt('km', / (kilometer|kilometern|km|weit|strecke|distanz)(?= )/)
  const time = all(/ (stunden|stunde|std|h|minuten|zeit|lange|lang|dauer)(?= )/)
  if (load && !found.includes('load')) found.push('load')
  if (fast && !found.includes('speed')) found.push('speed')
  if (far && !found.includes('km')) found.push('km')
  // „Stunden geschlafen“ ist ein Wert, nicht zwei
  const night = / (nacht|naechte|naechten) /.test(s)
  if (night && !found.length && !sports.length && !generic) found.push('sleep')
  if (time && !found.length) found.push('h')
  if (!found.length && limit) {
    if (limit.unit === 'steps') found.push('steps')
    else if (limit.unit === 'kg') found.push('weight')
  }
  if (found.length > 1) return { fail: `Das sind zwei Werte auf einmal (${found.map((x) => NAME[x]).join(' und ')}). Frag bitte nach einem davon.` }

  let metric = found[0] as Metric | undefined
  const hasAct = sports.length > 0 || walk || generic
  if (!metric) {
    if (!hasAct) return { fail: 'Ich habe nicht erkannt, um welchen Wert es geht. Möglich sind zum Beispiel Kilometer, Stunden, Schlaf, Schritte, Gewicht, Ruhepuls oder HRV.' }
    metric = agg === 'max' || agg === 'min' || group ? (sports.length === 1 && sports[0] === 'strength' ? 'h' : 'km') : 'n'
    // „In welchem Monat habe ich am meisten trainiert“: Stunden, weil Sportarten verschieden weit kommen
    if (metric === 'km' && !sports.length && !walk) metric = 'h'
  }

  const ignored: string[] = []
  if (isDay(metric)) {
    if (sports.length && metric !== 'steps') ignored.push(...sports.map((x) => SPORT_DE[x]))
    if (indoor != null) ignored.push(indoor ? 'drinnen' : 'draußen')
    sports.length = 0
    indoor = null
    // „Wie viel wiege ich?“ fragt nach jetzt, nicht nach dem Schnitt aller Jahre
    if (!agg && !limit && !group && !per && !periods.length && metric !== 'sleep' && metric !== 'steps') agg = 'last'
    agg ??= limit ? 'count' : metric === 'steps' && !per ? 'sum' : 'avg'
    if (per && per !== 'day') return { fail: `${NAME[metric]} kann ich nur je Tag mitteln.` }
    if (per) agg = 'avg'
  } else {
    if (walk) sp('walk')
    agg ??= group ? 'max' : metric === 'n' ? 'count' : ['watts', 'speed', 'hr'].includes(metric) ? 'avg' : 'sum'
    if (metric === 'n' && agg === 'avg' && !per) return { fail: 'Sag bitte dazu, ob du die Einheiten pro Woche oder pro Monat meinst.' }
    if (metric === 'speed' && sports.length !== 1) return { fail: 'Tempo kann ich nur für eine Sportart vergleichen, zum Beispiel Radfahren oder Laufen.' }
  }
  if (limit) {
    const own: Partial<Record<Metric, string>> = { sleep: 'h', steps: 'steps', weight: 'kg', km: 'km', h: 'h', elev: 'elev', watts: 'watts', kcal: 'kcal', eftp: 'watts', rhr: 'bpm', hrv: 'ms', ctl: 'ctl' }
    if (!limit.unit) {
      const u = own[metric]
      if (!u) return { fail: `Bitte schreib die Einheit zur Zahl ${String(limit.v).replace('.', ',')}, zum Beispiel km oder Stunden.` }
      limit.unit = u
    }
    if (limit.unit === 'min') limit = { ...limit, v: limit.v / 60, unit: 'h' }
    if (isDay(metric) ? limit.unit !== own[metric] : !['km', 'h', 'elev', 'watts', 'kcal'].includes(limit.unit!)) return { fail: `Die Grenze passt nicht zu ${NAME[metric]}.` }
  }
  if (periods.length === 2 && (group || agg === 'last')) return { fail: 'Für einen Vergleich brauche ich zwei Zeiträume und einen Wert, zum Beispiel „Kilometer 2025 und 2026“.' }
  for (const w of s.split(/[ |]+/)) if (w && !STOP.has(w) && !ignored.includes(w)) ignored.push(w)
  return { q: { metric, agg, sports, indoor, periods, weekdays, limit, group, per, ...(onDays && agg === 'count' && !isDay(metric) ? { days: true } : {}) }, ignored }
}

/* ------------------------------ Rechnen ------------------------------ */

const de = (v: number, d = 0) => v.toLocaleString('de-DE', { minimumFractionDigits: d, maximumFractionDigits: d })
const hmin = (h: number) => {
  const t = Math.round(h * 60)
  return `${de(Math.floor(t / 60))}:${pad(t % 60)}`
}
function fmt(metric: Metric, v: number, run = false): [string, string] {
  switch (metric) {
    case 'km': return [de(v, v < 100 ? 1 : 0), 'km']
    case 'h': case 'sleep': return [v >= 100 ? de(v) : hmin(v), 'h']
    case 'elev': return [de(v), 'm']
    case 'kcal': return [de(v), 'kcal']
    case 'load': return [de(v), 'Last']
    case 'watts': case 'eftp': return [de(v), 'W']
    case 'hr': case 'rhr': return [de(v), 'bpm']
    case 'hrv': return [de(v), 'ms']
    case 'weight': return [de(v, 1), 'kg']
    case 'steps': return [de(v), 'Schritte']
    case 'ctl': return [de(v), 'Punkte']
    case 'speed': {
      if (!run) return [de(v, 1), 'km/h']
      const sec = Math.round(3600 / v)
      return [`${Math.floor(sec / 60)}:${pad(sec % 60)}`, 'min/km']
    }
    case 'n': return [de(v, Number.isInteger(v) ? 0 : 1), '']
  }
}
const pos = (v: number | null | undefined) => (v != null && v > 0 ? v : null)
function actVal(a: Activity, m: ActMetric): number | null {
  switch (m) {
    case 'km': return pos(a.distanceM) && a.distanceM! / 1000
    case 'h': return pos(a.durationSec) && a.durationSec! / 3600
    case 'elev': return a.elevationM ?? null
    case 'kcal': return pos(a.kcal)
    case 'load': return pos(a.load)
    case 'watts': return pos(a.avgWatts)
    case 'hr': return pos(a.avgHr)
    // unter 10 Minuten sagt ein Durchschnittstempo nichts aus
    case 'speed': return pos(a.distanceM) && (a.durationSec ?? 0) >= 600 ? a.distanceM! / a.durationSec! * 3.6 : null
    case 'n': return 1
  }
}
function dayVal(w: WellnessDay, m: DayMetric): number | null {
  switch (m) {
    case 'sleep': return pos(w.sleepSecs) && w.sleepSecs! / 3600
    case 'hrv': return pos(w.hrv)
    case 'rhr': return pos(w.restingHR)
    case 'weight': return pos(w.weight)
    case 'steps': return pos(w.steps)
    case 'ctl': return w.ctl ?? null
    case 'eftp': return pos(w.eftp)
  }
}

interface Item {
  id: string | null
  date: string
  name: string
  v: number
}
const sum = (l: number[]) => l.reduce((a, b) => a + b, 0)
const passes = (x: number | null, l: Limit) => x != null && (l.op === '>' ? x > l.v : l.op === '>=' ? x >= l.v : l.op === '<' ? x < l.v : x <= l.v)
const days = (a: string, b: string) => Math.round((Date.parse(b) - Date.parse(a)) / 86400000) + 1
const yearBack = (iso: string) => {
  const y = +iso.slice(0, 4) - 1
  return `${y}${iso.slice(4) === '-02-29' ? '-02-28' : iso.slice(4)}`
}

function collect(q: Query, p: Period, acts: Activity[], well: WellnessDay[]): { items: Item[]; missing: number } {
  const inP = (d: string) => d >= p.from && d <= p.to && (!q.weekdays.length || q.weekdays.includes(wdOf(d)))
  const { limit, metric } = q
  if (isDay(metric)) {
    const items = well.flatMap((w) => {
      const v = inP(w.date) ? dayVal(w, metric) : null
      return v != null && (!limit || passes(v, limit)) ? [{ id: null, date: w.date, name: `${WD_DE[wdOf(w.date)]}`, v }] : []
    })
    return { items, missing: 0 }
  }
  let missing = 0
  const items: Item[] = []
  for (const a of acts) {
    if (!inP(a.date)) continue
    if (q.sports.length && !q.sports.some((s) => RE[s].test(a.type))) continue
    if (q.indoor != null && !!a.indoor !== q.indoor) continue
    if (limit && !passes(actVal(a, limit.unit as ActMetric), limit)) continue
    const v = actVal(a, metric)
    if (v == null) {
      missing++
      continue
    }
    items.push({ id: a.id, date: a.date, name: a.name || 'Einheit', v })
  }
  return { items, missing }
}

/** Schnittwerte je Gruppe mitteln, alles andere addieren */
const adds = (q: Query) => !(isDay(q.metric) && q.metric !== 'steps') && !['watts', 'speed', 'hr'].includes(q.metric) && !(q.metric === 'steps' && q.agg === 'avg')
const count = (q: Query) => q.agg === 'count' || q.metric === 'n'

const keyOf: Record<Group, (d: string) => string> = {
  day: (d) => d,
  week: (d) => addDaysIso(d, -((wdOf(d) + 6) % 7)),
  month: (d) => d.slice(0, 7),
  year: (d) => d.slice(0, 4),
  weekday: (d) => String((wdOf(d) + 6) % 7),
}
const groupName: Record<Group, (k: string) => string> = {
  day: (k) => dm(k),
  week: (k) => `Woche ab ${dm(k)}`,
  month: (k) => `${MONTH_DE[+k.slice(5) - 1]} ${k.slice(0, 4)}`,
  year: (k) => k,
  weekday: (k) => WD_DE[(+k + 1) % 7],
}
function grouped(q: Query, items: Item[], g: Group): Map<string, number> {
  const by = new Map<string, number[]>()
  for (const x of items) {
    const k = keyOf[g](x.date)
    by.set(k, [...(by.get(k) ?? []), x.v])
  }
  return new Map([...by].map(([k, l]) => [k, count(q) ? l.length : adds(q) ? sum(l) : sum(l) / l.length]))
}

/** Säulen für den Verlauf: Tage bis 31, Monate bis 3 Jahre, sonst Jahre */
function barsOf(q: Query, items: Item[], p: Period, run: boolean): AskAnswer['bars'] {
  if (!items.length) return []
  const n = days(p.from, p.to)
  const g: Group = q.group ?? (n <= 31 ? 'day' : n <= 1100 ? 'month' : 'year')
  if (g === 'week' || (g === 'day' && n > 31) || n < 3) return []
  const m = grouped(q, items, g)
  const keys: string[] = []
  if (g === 'weekday') for (let i = 0; i < 7; i++) keys.push(String(i))
  else for (let d = p.from; d <= p.to; d = addDaysIso(d, 1)) if (keys.at(-1) !== keyOf[g](d)) keys.push(keyOf[g](d))
  const shown = keys.slice(-36)
  if (shown.length < 2) return []
  const vals = shown.map((k) => m.get(k) ?? null)
  const known = vals.filter((v): v is number => v != null)
  const best = q.agg === 'min' ? Math.min(...known) : Math.max(...known)
  return shown.map((k, i) => ({
    label: g === 'day' ? String(+k.slice(8)) : g === 'month' ? MON[+k.slice(5) - 1] : g === 'year' ? `’${k.slice(2)}` : WD[(+k + 1) % 7],
    v: vals[i],
    show: `${groupName[g](k)}: ${vals[i] == null ? (adds(q) ? 'nichts' : 'kein Wert') : count(q) ? de(vals[i]!) : fmt(q.metric, vals[i]!, run).join(' ')}`,
    hi: vals[i] === best,
  }))
}

/** „mit 9.000 Schritten“ */
const dat = (t: string[]) => t.join(' ').replace(/(Schritte|Punkte|Tage|Nächte)$/, '$1n').replace('Einheitenn', 'Einheiten')

const limitText = (l: Limit) => {
  const [a, b] = l.unit === 'ctl' ? [de(l.v), 'Punkte'] : fmt((l.unit === 'steps' ? 'steps' : l.unit === 'kg' ? 'weight' : l.unit === 'bpm' ? 'rhr' : l.unit === 'ms' ? 'hrv' : l.unit) as Metric, l.v)
  const n = a.replace(/,0$/, '')
  return `${{ '>': 'über', '>=': 'mindestens', '<': 'unter', '<=': 'höchstens' }[l.op]} ${n} ${b}`
}

/** nicht verstandenes Wort so zurückgeben, wie es getippt wurde */
const asTyped = (word: string, input: string) => input.split(/[^\p{L}\p{N}.,:-]+/u).map((w) => w.replace(/[.,:]+$/, '')).find((w) => normalize(w).trim() === word) ?? word

export function ask(input: string, data: { activities: Activity[]; wellness: WellnessDay[] }, today: string, force = false): AskAnswer | AskFail {
  const r = parseAsk(input, today)
  if ('fail' in r) return { ok: false, text: r.fail }
  const { q } = r
  const ignored = r.ignored.map((w) => asTyped(w, input))
  if (ignored.length && !force) return { ok: false, text: `${ignored.map((x) => `„${x}“`).join(', ')} verstehe ich hier nicht. Deshalb rechne ich lieber nichts Falsches.`, unknown: ignored }
  const day = isDay(q.metric)
  const run = q.sports.length === 1 && q.sports[0] !== 'ride'
  const acts = data.activities.filter((a) => a.date <= today)
  const well = data.wellness.filter((w) => w.date <= today)
  // Beginn der Daten für genau diesen Wert
  const first = (day ? well.filter((w) => dayVal(w, q.metric as DayMetric) != null).map((w) => w.date) : acts.map((a) => a.date)).reduce((m, d) => (d < m ? d : m), '9999')
  if (first === '9999') return { ok: false, text: `Zu ${NAME[q.metric]} liegen keine Daten vor.` }
  const clip = (p: Period): Period => ({ ...p, to: p.to > today ? today : p.to })
  const p = q.periods[0] ? clip(q.periods[0]) : { from: first, to: today, label: 'gesamter Zeitraum' }

  const what = day ? NAME[q.metric] : q.sports.length ? q.sports.map((x) => SPORT_DE[x]).join(' und ') : 'Alle Einheiten mit Spaziergängen'
  const understood = [
    what,
    ...(q.indoor == null ? [] : [q.indoor ? 'drinnen' : 'draußen']),
    ...(day || q.metric === 'n' ? [] : [NAME[q.metric]]),
    q.group ? `${{ month: 'Monat', year: 'Jahr', week: 'Woche', weekday: 'Wochentag', day: 'Tag' }[q.group]} mit dem ${q.agg === 'min' ? 'niedrigsten' : 'höchsten'} Wert` : q.per && !day ? `Schnitt pro ${{ day: 'Tag', week: 'Woche', month: 'Monat' }[q.per]}` : AGG_DE[q.agg],
    ...(q.limit ? [limitText(q.limit)] : []),
    ...(q.weekdays.length ? [q.weekdays.map((x) => WD[x]).join(' und ')] : []),
    ...(q.periods.length ? q.periods.map((x) => x.label) : [p.label]),
  ].filter((x, i, l) => l.indexOf(x) === i)

  const { items, missing } = collect(q, p, acts, well)
  const notes: string[] = []
  if (missing) notes.push(`${missing} ${missing === 1 ? 'Einheit zählt' : 'Einheiten zählen'} nicht mit, weil dieser Wert dort fehlt${q.metric === 'speed' ? ' oder sie kürzer als 10 Minuten waren' : ''}.`)
  if (q.periods.some((x) => x.from < first)) notes.push(`Deine Daten dazu beginnen am ${dm(first)}.`)
  if (DEVICE.includes(q.metric) && days(p.from < first ? first : p.from, p.to) > 365) notes.push('Über mehrere Jahre kann der Wert von verschiedenen Uhren stammen, die etwas anders messen.')
  const base = { ok: true as const, understood, ignored, notes }
  const out = (x: number) => (count(q) ? [de(x), day ? (q.metric === 'sleep' ? (x === 1 ? 'Nacht' : 'Nächte') : x === 1 ? 'Tag' : 'Tage') : q.days ? (x === 1 ? 'Tag' : 'Tage') : x === 1 ? 'Einheit' : 'Einheiten'] : fmt(q.metric, x, run)) as [string, string]
  const hit = (x: Item): AskHit => ({ id: x.id, date: x.date, name: x.name, value: q.metric === 'n' ? '' : fmt(q.metric, x.v, run).join(' ') })
  const newest = [...items].sort((a, b) => b.date.localeCompare(a.date))
  /** Gesamtwert eines Zeitraums */
  const total = (l: Item[]) => (count(q) ? (q.days ? new Set(l.map((x) => x.date)).size : l.length) : q.agg === 'max' ? Math.max(...l.map((x) => x.v)) : q.agg === 'min' ? Math.min(...l.map((x) => x.v)) : q.agg === 'sum' ? sum(l.map((x) => x.v)) : sum(l.map((x) => x.v)) / l.length)

  if (q.periods.length === 2) {
    const p2 = clip(q.periods[1])
    const b = collect(q, p2, acts, well)
    if ((!items.length && !count(q) && q.agg !== 'sum') || (!b.items.length && !count(q) && q.agg !== 'sum')) return { ok: false, text: `Für ${!items.length ? p.label : p2.label} liegen dazu keine Werte vor.` }
    if (b.missing && !missing) notes.push('Einheiten ohne diesen Wert zählen nicht mit.')
    const len = !q.per || day ? null : q.per === 'day' ? 1 : q.per === 'week' ? 7 : 30.44
    if (len && !count(q) && !adds(q)) return { ok: false, text: `${NAME[q.metric]} kann ich nicht pro Zeitraum addieren.` }
    // „pro Woche“: jede Summe durch ihren eigenen Zeitraum, erst ab dem ersten Tag mit Daten
    const rate = (v: number, x: Period) => (len ? (v / Math.max(len, days(x.from < first ? first : x.from, x.to))) * len : v)
    const sumOf = (l: Item[]) => (len && !count(q) ? sum(l.map((x) => x.v)) : total(l))
    const [v1, v2] = [rate(sumOf(items), p), rate(sumOf(b.items), p2)]
    const show = (v: number): [string, string] => (len && count(q) ? [de(v, 1), q.days ? 'Tage' : 'Einheiten'] : out(v))
    const [t1, t2] = [show(v1), show(v2)]
    const d = v1 - v2
    // Tempo beim Laufen steht als min/km, größer gerechnet heißt schneller
    const than = `${p2.label} (${t2.join(' ')})`
    const text = t1.join() === t2.join() ? `Das ist genauso viel wie ${than}.` : q.metric === 'speed' ? `Das ist ${d > 0 ? 'schneller' : 'langsamer'} als ${than}.` : `Das sind ${show(Math.abs(d)).join(' ')} ${d > 0 ? 'mehr' : 'weniger'} als ${than}.`
    if (Math.abs(days(p.from, p.to) - days(p2.from, p2.to)) > 3 && !len && (q.agg === 'sum' || count(q))) notes.push(`Die Zeiträume sind verschieden lang (${days(p.from, p.to)} und ${days(p2.from, p2.to)} Tage).`)
    return { ...base, big: t1[0], unit: t1[1], text, bars: [{ label: p.label, v: v1, show: `${p.label}: ${t1.join(' ')}`, hi: v1 >= v2 }, { label: p2.label, v: v2, show: `${p2.label}: ${t2.join(' ')}`, hi: v2 > v1 }], hits: [] }
  }

  if (!items.length) return { ...base, big: count(q) || q.agg === 'sum' ? '0' : '–', unit: count(q) || q.agg === 'sum' ? out(0)[1] : '', text: day ? 'Dazu habe ich keinen passenden Tag gefunden.' : 'Dazu habe ich keine passende Einheit gefunden.', bars: [], hits: [] }
  const bars = barsOf(q, items, { ...p, from: p.from < first ? first : p.from }, run)

  if (q.group) {
    const m = [...grouped(q, items, q.group)].sort((a, b) => (q.agg === 'min' ? a[1] - b[1] : b[1] - a[1]))
    const [k, v] = m[0]
    if (q.group === 'weekday' && q.agg !== 'min' && adds(q)) notes.push('Gezählt ist die Summe aller Wochen im Zeitraum.')
    if (q.agg === 'min' && adds(q)) notes.push('Zeiten ganz ohne passende Einheit sind nicht dabei.')
    const second = m[1] ? ` Danach folgt ${groupName[q.group](m[1][0])} mit ${dat(out(m[1][1]))}.` : ''
    return { ...base, big: groupName[q.group](k), unit: '', text: `Es waren ${out(v).join(' ')}${adds(q) || count(q) ? '' : ' im Schnitt'}.${second}`, bars, hits: [] }
  }

  if (q.agg === 'last') {
    const x = newest[0]
    const ago = days(x.date, today) - 1
    if (day) {
      const [big, unit] = fmt(q.metric, x.v)
      return { ...base, big, unit, text: `Das ist der letzte Wert, gemessen ${ago === 0 ? 'heute' : ago === 1 ? 'gestern' : `am ${dm(x.date)}`}.`, bars: [], hits: [] }
    }
    return { ...base, big: dm(x.date), unit: '', text: `Das war ${ago === 0 ? 'heute' : ago === 1 ? 'gestern' : `vor ${de(ago)} Tagen`}${q.metric === 'n' ? '' : `, mit ${fmt(q.metric, x.v, run).join(' ')}`}.`, bars: [], hits: newest.slice(0, 5).map(hit) }
  }

  if (q.agg === 'max' || q.agg === 'min') {
    // gleiche Werte: der neueste zuerst
    const l = [...newest].sort((a, b) => (q.agg === 'max' ? b.v - a.v : a.v - b.v))
    const [big, unit] = fmt(q.metric, l[0].v, run)
    return { ...base, big, unit, text: `Das war am ${dm(l[0].date)}${day ? '' : ` bei „${l[0].name}“`}.${l[1] ? ` Auf Platz zwei folgt der ${dm(l[1].date)} mit ${dat(fmt(q.metric, l[1].v, run))}.` : ''}`, bars: [], hits: l.slice(0, 5).map(hit) }
  }

  const span = days(p.from < first ? first : p.from, p.to)
  if (q.per && !day) {
    const len = q.per === 'day' ? 1 : q.per === 'week' ? 7 : 30.44
    const whole = count(q) ? total(items) : adds(q) ? sum(items.map((x) => x.v)) : null
    if (whole == null) return { ok: false, text: `${NAME[q.metric]} kann ich nicht pro Zeitraum addieren.` }
    if (span < len) return { ok: false, text: 'Dafür ist der Zeitraum zu kurz.' }
    const v = (whole / span) * len
    const u = count(q) ? ['', q.days ? 'Tage' : 'Einheiten'] : fmt(q.metric, v, run)
    return { ...base, big: count(q) ? de(v, 1) : u[0], unit: u[1], text: `Zusammen waren es ${out(whole).join(' ')} in ${de(span)} Tagen.`, bars, hits: [] }
  }

  const v = total(items)
  const [big, unit] = out(v)
  const parts: string[] = []
  if (day && count(q)) {
    const n = collect({ ...q, limit: null }, p, acts, well).items.length
    parts.push(`Gemessen sind ${n} ${q.metric === 'sleep' ? (n === 1 ? 'Nacht' : 'Nächte') : n === 1 ? 'Tag' : 'Tage'}, das sind also ${Math.round((v / n) * 100)} %.`)
  } else if (day) parts.push(items.length === 1 ? `Gemessen am ${dm(items[0].date)}.` : `${q.agg === 'sum' ? 'Gezählt' : 'Gemittelt'} über ${de(items.length)} ${items.length === 1 ? 'Tag' : 'Tage'} mit Messwert${span > items.length ? ` von ${de(span)}` : ''}.`)
  else if (q.agg === 'avg') parts.push(`Gemittelt über ${de(items.length)} ${items.length === 1 ? 'Einheit' : 'Einheiten'}.`)
  else if (!count(q)) parts.push(`Das waren ${de(items.length)} ${items.length === 1 ? 'Einheit' : 'Einheiten'}.`)
  if (count(q) && !day && span >= 28) parts.push(`Das sind ${de((v / span) * 7, 1)} pro Woche.`)
  // Kalendermonat und -jahr: gleicher Abschnitt im Vorjahr
  if (p.cal && !DEVICE.includes(q.metric) && yearBack(p.from) >= first) {
    const o = collect(q, { ...p, from: yearBack(p.from), to: yearBack(p.to) }, acts, well).items
    if (o.length || q.agg === 'sum' || count(q)) parts.push(`Im gleichen Zeitraum ein Jahr davor: ${out(total(o)).join(' ')}.`)
  }
  const list = q.metric === 'n' || q.limit ? newest : [...newest].sort((a, b) => b.v - a.v)
  return { ...base, big, unit, text: parts.join(' '), bars, hits: day && !q.limit ? [] : list.slice(0, 5).map(hit) }
}
