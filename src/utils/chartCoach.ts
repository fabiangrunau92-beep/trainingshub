/**
 * Einschätzung unter den großen Diagrammen: Fitness und Form, Zeit in Zonen, Leistungskurve.
 * Feste Regeln ohne KI. Jeder Satz stützt sich auf Werte, die im Diagramm darüber stehen.
 */
import type { PowerCurve } from '../api/intervals'
import type { Distribution } from './load'

export type Tone = 'good' | 'ok' | 'warn' | 'bad'
export interface Take {
  tone: Tone
  /** Urteil in wenigen Worten */
  chip: string
  /** höchstens drei Sätze */
  text: string[]
  /** genau ein Rat; null, wenn heute keiner passt (krank, Limit erreicht, Rückblick) */
  tip: string | null
}

const MON = ['Januar', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember']
const day = (iso: string) => `${+iso.slice(8, 10)}. ${MON[+iso.slice(5, 7) - 1]}`
const sgn = (v: number) => (v > 0 ? `+${v}` : v < 0 ? `−${-v}` : '0')
const half = (h: number) => {
  const x = Math.round(h * 2) / 2
  return x <= 0.5 ? 'eine halbe Stunde' : x === 1 ? 'eine Stunde' : `${String(x).replace('.', ',')} Stunden`
}

/* ------------------------------ Fitness und Form ------------------------------ */

/** Bereiche der Form wie in Intervals.icu (Faustregel, keine festen Grenzen des Körpers) */
export const FORM_ZONES = [
  { id: 'risk', name: 'Sehr tief', lo: -Infinity, hi: -30 },
  { id: 'build', name: 'Aufbau', lo: -30, hi: -10 },
  { id: 'hold', name: 'Ausgeglichen', lo: -10, hi: 5 },
  { id: 'fresh', name: 'Frisch', lo: 5, hi: 20 },
  { id: 'rest', name: 'Sehr ausgeruht', lo: 20, hi: Infinity },
] as const
export type FormZone = (typeof FORM_ZONES)[number]['id']
export const formZone = (f: number) => FORM_ZONES.find((z) => f < z.hi) ?? FORM_ZONES[FORM_ZONES.length - 1]

export interface FitPoint {
  date: string
  ctl: number | null
  atl: number | null
  /** Vorausschau ohne weiteres Training */
  ahead?: boolean
}
/** Form = Fitness minus Ermüdung, beide vorher gerundet (so zeigt es auch Intervals) */
export const formOf = (p: { ctl: number | null; atl: number | null }) => (p.ctl == null || p.atl == null ? null : Math.round(p.ctl) - Math.round(p.atl))

/** die nächsten `n` Tage ohne jede Einheit: CTL klingt mit 42, ATL mit 7 Tagen ab */
export function coast(last: FitPoint, n: number, add: (iso: string, d: number) => string): FitPoint[] {
  if (last.ctl == null || last.atl == null) return []
  return Array.from({ length: n }, (_, i) => ({ date: add(last.date, i + 1), ctl: last.ctl! * Math.exp(-(i + 1) / 42), atl: last.atl! * Math.exp(-(i + 1) / 7), ahead: true }))
}

/** @param week Last der letzten 7 Tage, die auf die Fitness zählt @param perHour eigene Last je Stunde (90 Tage) */
export function fitnessTake(all: FitPoint[], week: number, perHour: number | null, advise: boolean): Take | null {
  const p = all.filter((x): x is FitPoint & { ctl: number; atl: number } => !x.ahead && x.ctl != null && x.atl != null)
  if (p.length < 14) return null
  const now = p[p.length - 1]
  const c = Math.round(now.ctl)
  const peak = p.reduce((m, x) => (x.ctl > m.ctl ? x : m))
  const gone = (x: FitPoint) => Math.round((Date.parse(now.date) - Date.parse(x.date)) / 864e5)
  /** Stand vor `n` Tagen nach Datum; reichen die Daten nicht so weit, der älteste */
  const before = (n: number) => p.findLast((x) => gone(x) >= n) ?? p[0]
  const ago = gone(peak)
  const back = before(28)
  const span = Math.abs(gone(back) - 28) <= 2 ? null : day(back.date)
  const since = span ? `seit dem ${span}` : 'in vier Wochen'
  const d28 = now.ctl - back.ctl
  const step = Math.max(2, back.ctl * 0.08)
  const form = formOf(now)!
  const z = formZone(form).id
  const text: string[] = []

  if (ago > 21 && now.ctl < peak.ctl * 0.85) {
    const d14 = now.ctl - before(14).ctl
    const turn = d14 > 1 ? ', zuletzt steigt sie aber wieder' : d14 > -1.5 ? ', in den letzten zwei Wochen hat sie sich fast gehalten' : ' und sie sinkt weiter'
    text.push(`Am ${day(peak.date)} lag deine Fitness bei ${Math.round(peak.ctl)}, heute steht sie bei ${c}${turn}.`)
  } else if (d28 > step) text.push(`Deine Fitness ist ${since} von ${Math.round(back.ctl)} auf ${c} gestiegen${ago <= 3 ? ' und so hoch wie sonst nie in diesem Zeitraum' : ''}.`)
  else if (d28 < -step) text.push(`Deine Fitness ist ${since} von ${Math.round(back.ctl)} auf ${c} gesunken.`)
  else text.push(`Deine Fitness hält sich seit ${span ? `dem ${span}` : 'vier Wochen'} bei rund ${c}.`)

  const falling = d28 < -1
  if (z === 'rest' || z === 'fresh') text.push(falling ? `Mit einer Form von ${sgn(form)} bist du rechnerisch ausgeruht, weil du zuletzt wenig trainiert hast. Über deine Leistung sagt das nichts.` : `Mit einer Form von ${sgn(form)} bist du rechnerisch ausgeruht und hast deine Fitnesspunkte trotzdem gehalten${advise ? ', das passt gut für eine harte Einheit oder einen Wettkampf' : ''}.`)
  else if (z === 'hold') text.push(`Eine Form von ${sgn(form)} heißt, dass du zuletzt etwa so viel trainierst wie gewohnt.`)
  else if (z === 'build') text.push(`Mit einer Form von ${sgn(form)} trainierst du gerade mehr als gewohnt. Nach der üblichen Faustregel ist das der Aufbaubereich.`)
  else text.push(`Eine Form von ${sgn(form)} heißt, dass du viel mehr trainierst als gewohnt. Nach der üblichen Faustregel ist das auf Dauer zu viel.`)

  // Gleichgewicht der CTL-Formel: Wochenlast = 7 · CTL
  const hold = Math.round(7 * now.ctl)
  const w = Math.round(week)
  if (hold >= 20) {
    const hours = perHour ? `, bei dir etwa ${half(hold / perHour)}` : ''
    text.push(`Um das Niveau zu halten, brauchst du rund ${hold} Last pro Woche${hours}, in den letzten sieben Tagen waren es ${w}.`)
  }

  const tone: Tone = z === 'risk' ? 'bad' : falling && d28 < -step ? 'warn' : d28 > step || z === 'build' ? 'good' : 'ok'
  const chip = z === 'risk' ? 'Viel Last' : d28 > step ? 'Im Aufbau' : d28 < -step ? 'Fitness sinkt' : 'Stabil'
  const tip = !advise
    ? null
    : z === 'risk'
      ? 'Mach die nächsten Tage nur locker, bis die Form wieder über −30 liegt.'
      : z === 'build'
        ? 'Lass auf jeden harten Tag einen lockeren folgen, das ist eine bewährte Faustregel.'
        : w < hold * 0.9
          ? 'Eine lockere Einheit mehr in der Woche reicht als erster Schritt. Nach ruhigen Wochen ist ein langsamer Aufbau die vorsichtigere Wahl.'
          : w > hold * 1.5
            ? 'Du steigerst gerade deutlich. Bleib ein paar Tage bei dieser Menge, bevor mehr dazukommt.'
            : 'So weitermachen. Wenn du mehr willst, verlängere zuerst eine lockere Einheit.'
  return { tone, chip, text, tip }
}

/* ------------------------------- Zeit in Zonen ------------------------------- */

const pc = (v: number) => Math.round(v * 100)

/**
 * @param d Verteilung aller Einheiten wie im Diagramm @param sport dieselbe ohne Gehen und Wandern
 * @param prev Sport im gleich langen Zeitraum davor
 */
export function zonesTake(d: Distribution, sport: Distribution, prev: Distribution, days: number, advise: boolean): Take | null {
  if (d.model === 'zu wenig Daten') return null
  const walkH = d.totalH - sport.totalH
  const onlyWalk = sport.model === 'zu wenig Daten'
  const s = onlyWalk ? d : sport
  const perWeek = (onlyWalk ? 0 : sport.totalH) / (days / 7)
  const text: string[] = []
  if (onlyWalk) text.push('Fast die ganze Zeit in diesem Diagramm ist Gehen, für eine Aussage zu deinem Training fehlt das Training.')
  else {
    // erst ab 15 % Gehen und 5 Punkten Unterschied lohnt der Hinweis
    if (walkH / d.totalH >= 0.15 && pc(d.low) - pc(sport.low) >= 5) text.push(`Im Diagramm steckt auch viel Gehen (${Math.round(walkH)} h). Beim Sport allein sind ${pc(sport.low)} % locker, ${pc(sport.mid)} % mittel und ${pc(sport.high)} % hart.`)
    else text.push(`Beim Sport sind ${pc(sport.low)} % der Zeit locker, ${pc(sport.mid)} % mittel und ${pc(sport.high)} % hart.`)
    text.push(
      s.low >= 0.75 && s.high >= 0.05
        ? 'Viel Lockeres und ein kleiner harter Anteil, so ähnlich verteilen auch gute Ausdauersportler ihr Training.'
        : s.low >= 0.75
          ? 'Das ist eine ruhige Grundlage, harte Reize für die VO₂max fehlen aber fast ganz.'
          : s.high > s.mid
            ? 'Der harte Anteil ist hoch. Ob das bei dir mehr bringt als eine ruhigere Mischung, ist offen.'
            : 'Viel Zeit liegt im mittleren Bereich. Klarer zwischen locker und hart zu trennen wäre einen Versuch wert, sicher besser ist es nicht.',
    )
    const dl = prev.model === 'zu wenig Daten' ? 0 : pc(sport.low) - pc(prev.low)
    if (Math.abs(dl) >= 8) text.push(`Im Zeitraum davor waren ${pc(prev.low)} % locker, du trainierst also ${dl > 0 ? 'ruhiger' : 'härter'} als vorher.`)
  }
  const tone: Tone = onlyWalk ? 'ok' : s.low >= 0.75 && s.high >= 0.05 ? 'good' : s.low >= 0.7 ? 'ok' : 'warn'
  const chip = onlyWalk ? 'Kaum Training' : s.low >= 0.75 && s.high >= 0.05 ? 'Gut gemischt' : s.low >= 0.75 ? 'Fast nur locker' : s.low >= 0.7 ? 'Etwas viel Mitte' : s.high > s.mid ? 'Viel hart' : 'Viel Mitte'
  const tip = !advise
    ? null
    : perWeek < 3
      ? `Du kommst gerade auf ${perWeek < 0.25 ? 'kaum' : `etwa ${half(perWeek)}`} Sport pro Woche. Da ist die Mischung noch zweitrangig, mehr regelmäßige lockere Zeit ist der einfachste nächste Schritt.`
      : s.low < 0.7
        ? 'Fahr und lauf die lockeren Einheiten so ruhig, dass du dich dabei unterhalten kannst.'
        : s.high < 0.05
          ? 'Ersetze eine lockere Einheit pro Woche durch Intervalle, zum Beispiel 4 × 4 Minuten hart.'
          : 'Behalte die Mischung bei und steigere, wenn du willst, nur den lockeren Teil.'
  return { tone, chip, text, tip }
}

/* ------------------------------- Leistungskurve ------------------------------ */

/** Wert einer Kurve bei genau `sec`, sonst bei der nächstkleineren Stützstelle (höchstens 10 % kürzer) */
export function curveAt(c: PowerCurve | undefined, sec: number, kg = false): { v: number; act: string | null } | null {
  const val = kg ? c?.wkg : c?.watts
  if (!c || !val) return null
  let i = -1
  for (let k = 0; k < c.secs.length; k++) if (c.secs[k] <= sec) i = k
  if (i < 0 || c.secs[i] < sec * 0.9 || !val[i]) return null
  return { v: val[i], act: (kg ? c.wkgActivityId : c.activityId)?.[i] ?? null }
}

export const durDe = (s: number) => (s < 60 ? `${s} s` : s < 5400 ? `${Math.round(s / 60)} min` : `${(Math.round(s / 360) / 10).toString().replace('.', ',')} h`)
const long = (s: number) => (s < 60 ? `${s} Sekunden` : s === 60 ? 'eine Minute' : `${s / 60} Minuten`)
const KEYS = [5, 60, 300, 1200, 3600]

export function powerTake(c42: PowerCurve | undefined, s0: PowerCurve | undefined, s1: PowerCurve | undefined, advise: boolean, kg = false): Take | null {
  if (!c42?.secs.length) return null
  const same = (r: PowerCurve | undefined) => !r || KEYS.every((s) => (curveAt(r, s, kg)?.v ?? 0) <= (curveAt(c42, s, kg)?.v ?? 0) * 1.01)
  // am Anfang einer Saison sind 42 Tage und Saison fast dasselbe: dann zählt die letzte
  const ref = !same(s0) ? s0 : s1
  const name = ref === s0 ? 'dieser Saison' : 'der letzten Saison'
  const rows = KEYS.flatMap((s) => {
    const a = curveAt(c42, s, kg)?.v
    const b = curveAt(ref, s, kg)?.v
    return a && b ? [{ s, a, b, r: a / b }] : []
  })
  if (rows.length < 2) return null
  const text: string[] = []
  const f = c42.ftp && ref?.ftp ? c42.ftp / ref.ftp : null
  if (f) text.push(f >= 0.98 ? `Deine geschätzte Schwelle liegt mit ${Math.round(c42.ftp!)} W auf dem Stand ${name}.` : `Aus den letzten 42 Tagen schätzt Intervals deine Schwelle auf ${Math.round(c42.ftp!)} W, das sind ${pc(f)} % vom Bestwert ${name} (${Math.round(ref!.ftp!)} W).`)
  const by = [...rows].sort((x, y) => y.r - x.r)
  const [top, low] = [by[0], by[by.length - 1]]
  if (top.r > 1.01 && low.r < 0.95) text.push(`Über ${long(top.s)} bist du stärker als in ${name}, am weitesten weg bist du über ${long(low.s)} (${pc(low.r)} %).`)
  else if (top.r - low.r >= 0.05) text.push(`Am nächsten an deiner Bestform bist du über ${long(top.s)} (${pc(top.r)} %), am weitesten weg über ${long(low.s)} (${pc(low.r)} %).`)
  else text.push(`Über alle Dauern liegst du bei rund ${pc(rows.reduce((t, x) => t + x.r, 0) / rows.length)} % deiner Bestwerte ${name}.`)
  if (ref === s0) {
    const up = [1200, 300, 3600].flatMap((s) => {
      const a = curveAt(c42, s, kg)?.v
      const b = curveAt(s1, s, kg)?.v
      return a && b && a > b * 1.03 ? [{ s, d: kg ? `${(a - b).toFixed(1).replace('.', ',')} W/kg` : `${Math.round(a - b)} W` }] : []
    })[0]
    if (up) text.push(`Über ${long(up.s)} bist du trotzdem ${up.d} stärker als in der ganzen letzten Saison.`)
  }
  // die Schwelle kommt in Watt, für W/kg zählen deshalb die Punkte der Kurve
  const level = (kg ? null : f) ?? rows.reduce((t, x) => t + x.r, 0) / rows.length
  const tone: Tone = level >= 0.95 ? 'good' : level >= 0.85 ? 'ok' : 'warn'
  const chip = level >= 0.95 ? 'Nah an Bestform' : level >= 0.85 ? 'Etwas unter Bestform' : 'Deutlich unter Bestform'
  const tip = !advise
    ? null
    : low.r < 0.9
      ? `Die Kurve zeigt nur, was du gefahren bist, nicht was möglich ist. Ein ernsthafter Versuch über ${long(low.s)} an einem erholten Tag bringt dort Klarheit.`
      : 'Halte die Form mit einer harten Einheit pro Woche, der Rest darf locker sein.'
  return { tone, chip, text, tip }
}
