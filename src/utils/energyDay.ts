/**
 * Energie-Akku und sein Verlauf über den Tag (eigenes Modell, 5–100 %). Eine Rechnung für Kachel, Widget und Kurve.
 *
 * Start = Erholung am Morgen. Dann je Viertelstunde:
 * - wache Zeit: 0,8 % je Stunde
 * - Training und Schritte: 2,5 % je Punkt Tageslast, genau in der Zeit, in der sie anfielen (2 Last je 1.000 Schritte)
 * - Puls höher als die Bewegung erklärt (utils/dayHours): je übliche Streuung 2 % je Stunde. Im Mittel hebt sich dieser Teil
 *   auf, eine ruhige Stunde kostet also weniger als sonst, eine angespannte deutlich mehr.
 * - „Gestresst“ eingetippt: die Stunde zählt mindestens wie ein klar erhöhter Puls (2 Streuungen)
 * - Nickerchen: + 5 % je Stunde (8 Stunden Schlaf gleichen damit einen üblichen Tag von rund 40 % aus)
 * Die Größen sind eigene Festlegungen. Dass Anstrengung und Anspannung leeren und Ruhe auflädt, nutzt auch Garmins Body Battery.
 *
 * Müde Stunden: Drei-Prozess-Modell aus Schlafdruck S und innerer Uhr C (Åkerstedt & Folkard; Parameter nach
 *   Ingre 2014, PLoS One 9:e108679). Unter 7 gilt als schläfrig (Åkerstedt, Folkard & Portin 2004).
 *   An Gruppen geprüft, nicht an einzelnen Menschen. Die 12-Stunden-Schwingung U bleibt weg.
 */
import { LOAD_PER_1000_STEPS } from './biometricsEngine'
import { overlap, quietHour, tensionAt, usualSteps, type HoursByDay, type HrModel, type Span, type Tension } from './dayHours'

export const STEP = 15
export const PER_STRAIN = 2.5
export const PER_AWAKE_H = 0.8
export const PER_NAP_H = 5
const PER_Z = 2
const PER_CALM = 0.5
/** mittlerer Abzug der Pulsrechnung bei normal verteilten Stunden: 2 · 0,4 − 0,5 · 0,4 */
const Z_MEAN = 0.6
const Z_MAX = 3
const Z_STRESSED = 2

export interface EnergyAct {
  start: number
  end: number
  load: number
  /** zu Fuß: ihre Schritte stecken schon in der Last */
  foot: boolean
}

export interface EnergyInput {
  day: string
  recovery: number
  acts: EnergyAct[]
  wake: number
  end: number
  sleepH: number | null
  /** jetzt; null = vergangener Tag */
  now: number | null
  /** Last aus Schritten des ganzen Tages, falls es keine Stundenwerte gibt */
  stepLoad: number
  /** weitere Schlafblöcke [Beginn, Ende] */
  naps?: Span[]
  hours?: HoursByDay
  model?: HrModel | null
  /** Zeitpunkte, zu denen „Gestresst“ eingetippt wurde */
  stressed?: number[]
}

export interface EnergyPoint {
  /** Minuten seit 0 Uhr, über 1440 = nächster Tag */
  t: number
  v: number
  tired: boolean
}

export interface EnergyParts {
  start: number
  train: number
  steps: number
  awake: number
  /** Puls ohne Bewegung und eingetippter Stress; kann bei ruhigen Stunden positiv sein */
  pulse: number
  nap: number
}

export interface EnergyHour {
  /** Beginn in Minuten seit 0 Uhr */
  t: number
  steps: number | null
  tension: Tension | null
  stressed: boolean
  /** Verbrauch in dieser Stunde in Prozentpunkten (positiv = verbraucht) */
  cost: number
  train: boolean
}

const S_LOW = 2.4
const S_HIGH = 14.3
const S_BED = 7.96
export const SLEEPY = 7
const pressure = (s0: number, h: number) => S_LOW + (s0 - S_LOW) * Math.exp(-0.0353 * h)
const recover = (s0: number, h: number) => S_HIGH - (S_HIGH - s0) * Math.exp(-0.381 * h)
const clockC = (min: number) => 2.5 * Math.cos((2 * Math.PI * (min / 60 - 16.8)) / 24)

/** Wachheit (etwa 1–16) zur Minute t */
export function alertness(t: number, wake: number, sleepH: number, naps: [number, number][] = []): number {
  let s = recover(S_BED, sleepH)
  let from = wake
  for (const [a, b] of [...naps].sort((x, y) => x[0] - y[0])) {
    if (a < from || b <= a || b > t) continue
    s = recover(pressure(s, (a - from) / 60), (b - a) / 60)
    from = b
  }
  return pressure(s, Math.max(0, t - from) / 60) + clockC(t)
}

const strainOf = (load: number) => Math.min(21, 6.2 * Math.log(1 + load / 22))
const nextDay = (day: string) => new Date(Date.parse(day + 'T12:00:00Z') + 864e5).toISOString().slice(0, 10)

/** Verlauf ab dem Aufstehen, dazu Abzüge bis jetzt (sonst bis zum Ende) */
export function energyRun(i: EnergyInput): { points: EnergyPoint[]; parts: EnergyParts; value: number; hours: EnergyHour[] } {
  const until = Math.min(i.end, Math.max(i.wake, i.now ?? i.end))
  const at = (h: number) => ({ d: i.hours?.[h < 24 ? i.day : nextDay(i.day)], h: h % 24 })
  const own = i.hours?.[i.day]?.steps.some((x) => x != null) ?? false
  const usual = i.hours ? usualSteps(i.hours, i.day) : null
  const busy: Span[] = i.acts.map((a) => [a.start, a.end])

  const info = new Map<number, EnergyHour>()
  const hourOf = (h: number): EnergyHour => {
    const old = info.get(h)
    if (old) return old
    const { d, h: k } = at(h)
    const span: Span = [h * 60, h * 60 + 60]
    // im Nickerchen und in Stunden mit Einheit sagt der Puls nichts über Anspannung
    const quiet = quietHour(h, i.wake, busy) && !(i.naps ?? []).some((q) => overlap(q, span) > 0)
    const x: EnergyHour = {
      t: h * 60,
      steps: d?.steps[k] ?? null,
      tension: quiet && i.model && d ? tensionAt(i.model, d, k) : null,
      stressed: i.stressed?.some((s) => s >= span[0] && s < span[1]) ?? false,
      cost: 0,
      train: busy.some((b) => overlap(b, span) > 0),
    }
    info.set(h, x)
    return x
  }

  const parts: EnergyParts = { start: i.recovery, train: 0, steps: 0, awake: 0, pulse: 0, nap: 0 }
  let v = Math.min(100, Math.max(5, i.recovery))
  let load = 0
  let value = v
  const points: EnergyPoint[] = []
  const add = (t: number) => points.push({ t, v: Math.round(v * 10) / 10, tired: i.sleepH != null && alertness(t, i.wake, i.sleepH, i.naps) < SLEEPY })
  // Schnitte: Viertelstunden, dazu jetzt und das Ende
  const cuts = new Set<number>([i.wake, until, i.end])
  for (let t = Math.ceil(i.wake / STEP) * STEP; t < i.end; t += STEP) cuts.add(t)
  const ts = [...cuts].sort((a, b) => a - b)
  add(ts[0])
  for (let n = 1; n < ts.length; n++) {
    const s: Span = [ts[n - 1], ts[n]]
    const dt = s[1] - s[0]
    const past = s[1] <= until
    const h = hourOf(Math.floor(s[0] / 60))
    const napMin = (i.naps ?? []).reduce((x, q) => x + overlap(q, s), 0)
    const up = (dt - napMin) / 60
    // Last dieser Viertelstunde
    const last = n === ts.length - 1
    const tr = i.acts.reduce((x, a) => {
      const len = Math.max(1, a.end - a.start)
      // was vor dem Aufstehen lag, steckt schon in der Erholung am Morgen; was über das Ende reicht, zählt am Rand mit
      const from = s[0]
      const to = last ? Math.max(a.start + len, s[1]) : s[1]
      return x + (a.load * overlap([a.start, a.start + len], [from, to])) / len
    }, 0)
    let st = 0
    const walked = i.acts.filter((a) => a.foot).reduce((x, a) => x + overlap([a.start, a.end], s), 0)
    // nach Mitternacht zählt, was der neue Tag liefert
    const has = past && at(Math.floor(s[0] / 60)).d?.steps.some((x) => x != null)
    if (own || has) {
      const k = past ? h.steps : (usual?.[Math.floor(s[0] / 60) % 24] ?? null)
      // angefangene Stunde: ihre Schritte verteilen sich auf die Zeit bis jetzt
      const len = past && i.now != null && i.now < h.t + 60 ? Math.max(1, i.now - Math.max(h.t, i.wake)) : 60
      st = ((((k ?? 0) / 1000) * LOAD_PER_1000_STEPS) / len) * Math.max(0, dt - walked)
    } else if (past) st = (i.stepLoad * dt) / Math.max(1, until - i.wake)
    const drop = PER_STRAIN * (strainOf(load + tr + st) - strainOf(load))
    load += tr + st
    const pTrain = tr + st > 0 ? (drop * tr) / (tr + st) : 0
    const pAwake = PER_AWAKE_H * up
    let z = past ? (h.tension?.z ?? null) : null
    if (past && h.stressed) z = Math.max(z ?? 0, Z_STRESSED)
    // ruhige Stunden senken den Abzug, laden aber wach nicht auf
    const pPulse = z == null ? 0 : Math.max(-PER_AWAKE_H, z > 0 ? PER_Z * Math.min(z, Z_MAX) - Z_MEAN : PER_CALM * z - Z_MEAN) * up
    const pNap = (PER_NAP_H * napMin) / 60
    const old = v
    v = Math.min(100, Math.max(5, v - drop - pAwake - pPulse + pNap))
    if (past) {
      parts.train -= pTrain
      parts.steps -= drop - pTrain
      parts.awake -= pAwake
      parts.pulse -= pPulse
      parts.nap += pNap
      h.cost += old - v
      value = v
    }
    add(s[1])
  }
  return { points, parts, value: Math.round(value), hours: [...info.values()].filter((x) => x.t < until) }
}

/** Stunde außerhalb des Trainings mit dem größten Verbrauch, nur wenn sie klar heraussticht */
export function hardestHour(l: EnergyHour[]): EnergyHour | null {
  const c = l.filter((x) => !x.train && x.cost > 0 && (x.stressed || (x.tension?.z ?? 0) >= 1))
  return c.length ? c.reduce((a, b) => (b.cost > a.cost ? b : a)) : null
}

/** längste zusammenhängende müde Zeit, mindestens eine Stunde; ein kurzes Tief nach frühem Aufstehen verdeckt sie nicht */
export function tiredSpan(p: EnergyPoint[]): [number, number] | null {
  let best: [number, number] | null = null
  for (let a = 0; a < p.length; a++) {
    if (!p[a].tired) continue
    let b = a
    while (b < p.length - 1 && p[b].tired) b++
    if (p[b].t - p[a].t >= 60 && (!best || p[b].t - p[a].t > best[1] - best[0])) best = [p[a].t, p[b].t]
    a = b
  }
  return best
}
