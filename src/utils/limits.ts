/**
 * Tageslimits je Sportart statt Trainingsplan: Wie viel ist heute höchstens drin, bevor es zu viel wird?
 *
 * Belegt: Läufe, die mehr als 10 % länger sind als der längste Lauf der letzten 30 Tage, gehen mit mehr
 * Überlastungsverletzungen einher (Schuster Brandt Frandsen et al. 2025, Br J Sports Med, 5.205 Läufer).
 * Faustregeln (nicht belegt, bewusst vorsichtig): Neustart nach Pause mit der Hälfte, Wochenlimit = 130 % des
 * Üblichen, Abschläge bei mäßiger Erholung oder gelber Ampel, Übertragung auf das Rad.
 */
import { addDaysIso, type Activity } from './biometricsEngine'
import type { AcwrZone } from './science'
import { SPORT_RE } from './sport'

export type LimitSport = 'run' | 'ride'
/** done = Limit genau erreicht (nach Anzeige gerundet), noch nicht überschritten */
export type LimitState = 'pause' | 'ok' | 'near' | 'done' | 'over'

export interface Limit {
  sport: LimitSport
  unit: 'km' | 'min'
  /** Obergrenze für den ganzen Tag (0 = heute nicht) */
  max: number
  /** heute schon gemacht */
  done: number
  /** letzte 7 Tage inkl. heute und Obergrenze dafür */
  week: number
  weekMax: number
  state: LimitState
  /** Obergrenze in Minuten (Lauf: über das eigene Tempo) */
  maxMin: number
  why: string
}

/** Tagesform, gilt für beide Sportarten */
export interface LimitForm {
  /** Grund für eine Pause (Ruhetag, krank …) */
  pause: string | null
  injured?: boolean
  reduced?: boolean
  zone?: AcwrZone | null
  /** Abschlag durch den Dienst heute (utils/duty) */
  duty?: { factor: number; why: string } | null
}

const RULES = {
  run: { unit: 'km' as const, floor: 2, step: 0.5 },
  ride: { unit: 'min' as const, floor: 30, step: 5 },
}
const NEAR = 0.8
const NAME: Record<LimitSport, string> = { run: 'Laufen', ride: 'Radfahren' }

export const fmtLimit = (v: number, unit: 'km' | 'min') => (unit === 'km' ? `${v.toFixed(1).replace('.', ',').replace(',0', '')} km` : `${Math.round(v)} min`)

export function sportLimit(all: Activity[], day: string, sport: LimitSport, form: LimitForm): Limit | null {
  const r = RULES[sport]
  const size = (a: Activity) => (r.unit === 'km' ? (a.distanceM ?? 0) / 1000 : (a.durationSec ?? 0) / 60)
  const from = (n: number) => addDaysIso(day, -n)
  const acts = all.filter((a) => SPORT_RE[sport].test(a.type) && a.date <= day && a.date >= from(365) && size(a) > 0)
  if (!acts.length) return null
  const sum = (l: Activity[]) => l.reduce((s, a) => s + size(a), 0)
  const longest = (l: Activity[]) => l.reduce((m, a) => Math.max(m, size(a)), 0)
  const prior = acts.filter((a) => a.date < day)
  const done = sum(acts.filter((a) => a.date === day))

  const l30 = longest(prior.filter((a) => a.date >= from(30)))
  const l90 = longest(prior.filter((a) => a.date >= from(90)))
  let cap: number
  let why: string
  if (l30 > 0) {
    cap = Math.max(r.floor, l30 * 1.1)
    why =
      sport === 'run'
        ? `Dein längster Lauf der letzten 30 Tage war ${fmtLimit(l30, r.unit)}, und Läufe, die über 10 % länger sind, gehen öfter mit Verletzungen einher.`
        : `Deine längste Fahrt der letzten 30 Tage dauerte ${fmtLimit(l30, r.unit)}, mehr als 10 % obendrauf sollten es nicht sein.`
  } else {
    cap = l90 > 0 ? Math.max(r.floor, l90 / 2) : r.floor
    why = `Du bist über 30 Tage ${sport === 'run' ? 'nicht gelaufen' : 'nicht gefahren'}, steig deshalb kurz wieder ein${l90 > 0 ? `, höchstens die Hälfte von früher (${fmtLimit(l90, r.unit)})` : ''}.`
  }

  // Woche: 130 % des Üblichen (4 Wochen vor den letzten 7 Tagen), aber immer Platz für drei volle Einheiten
  const last6 = sum(prior.filter((a) => a.date >= from(6)))
  const usual = sum(prior.filter((a) => a.date < from(6) && a.date >= from(34))) / 4
  const weekMax = Math.max(usual * 1.3, cap * 3)
  const week = last6 + done

  // Abschläge nicht multiplizieren: der stärkere gilt
  const cut = form.zone === 'danger' ? 0.5 : form.reduced || form.zone === 'high' ? 0.7 : 1
  if (cut < 1) {
    cap *= cut
    why = form.zone === 'danger' ? 'Deine Last ist zuletzt stark gestiegen, deshalb heute nur die Hälfte.' : form.zone === 'high' ? 'Deine Last ist zuletzt schnell gestiegen, deshalb heute 30 % weniger.' : 'Dein Erholungswert ist nur mittelmäßig, deshalb heute 30 % weniger.'
  }
  if (form.duty && form.duty.factor < cut) {
    cap *= form.duty.factor / cut
    why = form.duty.why
  }
  if (weekMax - last6 < cap) {
    cap = Math.max(0, weekMax - last6)
    why = `In den letzten 6 Tagen waren es schon ${fmtLimit(last6, r.unit)}, und mehr als ${fmtLimit(weekMax, r.unit)} in 7 Tagen sind gerade zu viel.`
  }
  let max = Math.floor(cap / r.step + 1e-6) * r.step
  if (max < r.floor / 2) max = 0
  if (form.pause) {
    max = 0
    why = form.pause
  } else if (form.injured && sport === 'run') {
    max = 0
    why = 'Du bist verletzt, deshalb heute nicht laufen.'
  }

  // eigenes Tempo der letzten 90 Tage, sonst vorsichtig 8 min/km
  const paced = prior.filter((a) => a.date >= from(90) && a.durationSec && a.distanceM)
  const minPerKm = paced.length ? paced.reduce((s, a) => s + a.durationSec! / 60, 0) / (paced.reduce((s, a) => s + a.distanceM!, 0) / 1000) : 8
  const maxMin = r.unit === 'min' ? max : max * minPerKm

  // gleich angezeigte Werte gelten als erreicht, nie als „noch höchstens 0“ oder „1,5 km über 1,5 km“
  const same = max > 0 && fmtLimit(done, r.unit) === fmtLimit(max, r.unit)
  const state: LimitState = done > 0 && done > max * 1.02 && !same ? 'over' : max === 0 ? 'pause' : same || done >= max ? 'done' : done >= max * NEAR || week >= weekMax * NEAR ? 'near' : 'ok'
  return { sport, unit: r.unit, max, done, week, weekMax, state, maxMin: Math.round(maxMin), why }
}

/** Laufen und Rad, nur Sportarten, die du im letzten Jahr gemacht hast. Eine über dem Limit → die andere pausiert auch. */
export function dayLimits(acts: Activity[], day: string, form: LimitForm): Limit[] {
  const list = (['run', 'ride'] as const).map((s) => sportLimit(acts, day, s, form)).filter((x): x is Limit => x != null)
  const over = list.find((l) => l.state === 'over')
  if (!over) return list
  return list.map((l) => (l.state === 'over' ? l : { ...l, max: 0, maxMin: 0, state: 'pause' as const, why: `Für heute ist es genug, beim ${NAME[over.sport]} warst du schon über dem Limit.` }))
}

/** Kurze Warnung, sobald es eng wird oder zu viel war */
export function limitWarning(l: Limit): string | null {
  if (l.state === 'over')
    return l.max === 0 ? `Heute war eine Pause sinnvoll, du hast schon ${fmtLimit(l.done, l.unit)}. Mehr sollte es nicht werden.` : `Mit ${fmtLimit(l.done, l.unit)} bist du über deinem Limit von ${fmtLimit(l.max, l.unit)}. Hör für heute auf und mach morgen locker.`
  if (l.state !== 'near') return null
  const left = Math.max(0, Math.min(l.max - l.done, l.weekMax - l.week))
  return l.done >= l.max * NEAR ? `Dein Limit ist fast erreicht, es ${fmtLimit(left, l.unit) === '1 km' ? 'ist' : 'sind'} noch höchstens ${fmtLimit(left, l.unit)} drin.` : `In 7 Tagen waren es ${fmtLimit(l.week, l.unit)}, ab ${fmtLimit(l.weekMax, l.unit)} wird es zu viel.`
}
