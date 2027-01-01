/**
 * Auswertung je Sportart + regelbasierte Empfehlungen.
 * Grundlagen: Seiler 2010 (80/20), Helgerud 2007 (4×4 min), WHO 2020 (Kraft 2×/Woche, 150–300 min),
 * Paluch 2022 (Schritte: < 60 J. 8–10 Tsd., ≥ 60 J. 6–8 Tsd.), Coggan (EF = NP/HF).
 */
import { addDaysIso, type Activity } from './biometricsEngine'
import { strideLength } from './predict'
import { distribution, type Distribution } from './load'

export type SportId = 'ride' | 'run' | 'strength'

export const SPORT_RE: Record<SportId, RegExp> = {
  ride: /Ride$/i,
  run: /Run$/i,
  strength: /^(WeightTraining|Workout|Crossfit|Pilates)$/i,
}

export interface WeekVol {
  start: string
  h: number
  km: number
  n: number
}

export interface SportStats {
  weeks: WeekVol[]
  /** Ø je Woche, letzte 4 Wochen vs. die 4 davor */
  perWeek: { n: number; h: number; km: number }
  prevWeek: { n: number; h: number; km: number }
  /** Efficiency Factor (Rad: NP/HF, Lauf: m/min / HF), letzte 4 vs. 4 davor */
  ef: number | null
  efPrev: number | null
  dist: Distribution
  total: number
  /** Ø aerobe Entkopplung (Pw:HR) der Einheiten ≥ 60 min, letzte 4 Wochen; < 5 % = solide Grundlage (Friel) */
  decoupling: number | null
  cadence: number | null
}

const mean = (v: number[]) => (v.length ? v.reduce((a, b) => a + b, 0) / v.length : null)

/** Montag der Woche von iso */
export const monday = (iso: string) => {
  const d = new Date(iso + 'T12:00:00Z')
  return addDaysIso(iso, -((d.getUTCDay() + 6) % 7))
}

export function sportStats(all: Activity[], sport: SportId, end: string, nWeeks = 12): SportStats {
  const acts = all.filter((a) => SPORT_RE[sport].test(a.type) && a.date <= end)
  const m0 = monday(end)
  const weeks: WeekVol[] = Array.from({ length: nWeeks }, (_, i) => {
    const start = addDaysIso(m0, -7 * (nWeeks - 1 - i))
    const until = addDaysIso(start, 7)
    const w = acts.filter((a) => a.date >= start && a.date < until)
    return { start, h: w.reduce((s, a) => s + (a.durationSec ?? 0), 0) / 3600, km: w.reduce((s, a) => s + (a.distanceM ?? 0), 0) / 1000, n: w.length }
  })
  const win = (from: number, to: number) => acts.filter((a) => a.date > addDaysIso(end, -from) && a.date <= addDaysIso(end, -to))
  const last = win(28, 0)
  const prev = win(56, 28)
  const avg = (l: Activity[]) => ({ n: l.length / 4, h: l.reduce((s, a) => s + (a.durationSec ?? 0), 0) / 3600 / 4, km: l.reduce((s, a) => s + (a.distanceM ?? 0), 0) / 1000 / 4 })
  const efOf = (l: Activity[]) =>
    mean(
      l
        .map((a) => (a.ef != null ? a.ef : sport === 'run' && a.avgSpeed && a.avgHr ? (a.avgSpeed * 60) / a.avgHr : null))
        .filter((x): x is number => x != null && x > 0),
    )
  return { weeks, perWeek: avg(last), prevWeek: avg(prev), ef: efOf(last), efPrev: efOf(prev), dist: distribution(last), total: acts.length,
    decoupling: mean(last.filter((a) => (a.durationSec ?? 0) >= 3600 && a.decoupling != null).map((a) => a.decoupling as number)),
    // Laufen: jede Einheit zuerst auf Schritte pro Minute, manche Uhren zählen nur ein Bein
    cadence: mean(last.flatMap((a) => (a.cadence != null && a.cadence > 0 ? [sport === 'run' ? strideLength(1, a.cadence).spm : a.cadence] : []))),
  }
}

export interface Advice {
  tone: 'good' | 'tip' | 'warn'
  t: string
}

export function sportAdvice(s: SportStats, sport: SportId): Advice[] {
  const out: Advice[] = []
  if (sport === 'strength') {
    out.push(s.perWeek.n >= 2 ? { tone: 'good', t: `Mit ${s.perWeek.n.toFixed(1).replace('.', ',')} Einheiten pro Woche erreichst du die Empfehlung von zwei.` } : { tone: 'tip', t: 'Zwei Krafteinheiten pro Woche für alle großen Muskelgruppen wären ideal.' })
    return out
  }
  if (s.perWeek.n < 2) out.push({ tone: 'tip', t: 'Trainiere zuerst regelmäßiger, denn drei Einheiten pro Woche bringen mehr als eine lange.' })
  if (s.dist.model !== 'zu wenig Daten') {
    if (s.dist.low < 0.7) out.push({ tone: 'tip', t: `Nur ${Math.round(s.dist.low * 100)} % deiner Zeit sind locker, gut wären rund 80 %. Mach lockere Einheiten also wirklich locker.` })
    else if (s.dist.high < 0.05 && s.perWeek.n >= 3) out.push({ tone: 'tip', t: 'Deine Basis steht, jetzt hebt eine Intervall-Einheit pro Woche die VO₂max, zum Beispiel 4 × 4 Minuten hart.' })
    else out.push({ tone: 'good', t: `Locker und hart sind bei dir gut verteilt (${s.dist.model}).` })
  }
  if (s.ef != null && s.efPrev != null) {
    const d = (s.ef - s.efPrev) / s.efPrev
    if (d > 0.02) out.push({ tone: 'good', t: `Du leistest ${Math.round(d * 100)} % mehr pro Herzschlag als in den vier Wochen davor.` })
    else if (d < -0.03) out.push({ tone: 'warn', t: `Du leistest ${Math.round(-d * 100)} % weniger pro Herzschlag, das kann an Ermüdung, Hitze oder weniger Grundlage liegen.` })
  }
  if (s.decoupling != null) {
    if (s.decoupling < 5) out.push({ tone: 'good', t: `Dein Puls bleibt in langen Einheiten stabil (Entkopplung ${s.decoupling.toFixed(1).replace('.', ',')} %), die Grundlage passt.` })
    else out.push({ tone: 'tip', t: `Dein Puls driftet in langen Einheiten (Entkopplung ${s.decoupling.toFixed(1).replace('.', ',')} %), mehr lange lockere Einheiten bauen Grundlage auf.` })
  }
  // unter 2,5 h pro Woche ist ein Sprung nur der Wiedereinstieg (Grenze wie ACWR_MIN_WEEK)
  if (s.prevWeek.h > 0 && s.perWeek.h >= 2.5 && s.perWeek.h > s.prevWeek.h * 1.3) out.push({ tone: 'warn', t: 'Dein Umfang ist um über 30 % gestiegen, steigere langsamer, als Faustregel um etwa 10 % pro Woche.' })
  return out
}

/** Schritt-Empfehlung nach Alter (Paluch 2022) */
export function stepTarget(age: number | null): [number, number] {
  return age != null && age >= 60 ? [6000, 8000] : [8000, 10000]
}
