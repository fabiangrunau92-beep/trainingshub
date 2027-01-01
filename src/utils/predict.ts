/**
 * Prognosen Laufen und Rad.
 * Laufen: VDOT-Äquivalenz (Daniels/Gilbert), Riegel (T2 = T1·(D2/D1)^1,06), Tanda 2011 für den Marathon
 *   (Pace s/km = 17,1 + 140·e^(−0,0053·km/Woche) + 0,55·Trainingspace).
 * Rad: Energiebilanz aus Leistung, Rollwiderstand, Luftwiderstand und Höhenmetern; dauerhafte Leistung
 *   je Dauer: IF(t) = 0,95 − 0,13·ln(t in h) (≈ 1 h → 95 % FTP, 4 h → 77 %).
 */
import { vdot } from './leagues'

/** Zeit (s) für Distanz bei gegebenem VDOT (Bisektion) */
export function timeForVdot(v: number, distM: number): number {
  let lo = 60
  let hi = 60 * 60 * 10
  for (let i = 0; i < 60; i++) {
    const mid = (lo + hi) / 2
    if (vdot(distM, mid) > v) lo = mid
    else hi = mid
  }
  return (lo + hi) / 2
}

export const riegel = (t1: number, d1: number, d2: number) => t1 * Math.pow(d2 / d1, 1.06)

/** Tanda 2011: Marathonzeit (s) aus km/Woche (Ø 8 Wochen) und Ø Trainingspace (s/km) */
export function tanda(kmWeek: number, paceSecKm: number): number {
  return (17.1 + 140 * Math.exp(-0.0053 * kmWeek) + 0.55 * paceSecKm) * 42.195
}

/** Schrittlänge (m) aus Geschwindigkeit (m/s) und Kadenz; Kadenz < 130 gilt als Einzelbein → ×2 */
export function strideLength(speed: number, cadence: number): { spm: number; m: number } {
  const spm = cadence < 130 ? cadence * 2 : cadence
  return { spm, m: speed / (spm / 60) }
}

/* --------------------------------- Rad --------------------------------- */

export interface RideParams {
  ftp: number
  riderKg: number
  bikeKg?: number
  cda?: number
  crr?: number
  rho?: number
  eff?: number
}

export const intensityFor = (hours: number) => Math.min(1.0, 0.95 - 0.13 * Math.log(Math.max(0.25, hours)))

/** Fahrzeit (s) für Distanz (m) mit Höhenmetern (m) */
export function rideTime(distM: number, climbM: number, p: RideParams): { sec: number; watts: number; kmh: number } {
  const m = p.riderKg + (p.bikeKg ?? 9)
  const g = 9.81
  const cda = p.cda ?? 0.32
  const crr = p.crr ?? 0.005
  const rho = p.rho ?? 1.2
  const eff = p.eff ?? 0.975
  let T = distM / 8
  let P = p.ftp * 0.8
  for (let k = 0; k < 8; k++) {
    P = p.ftp * intensityFor(T / 3600)
    // Energie = Roll + Luft + Hub; Luft mit Ø-Geschwindigkeit D/T
    let lo = distM / 25
    let hi = distM / 1
    const enough = (t: number) => P * eff * t >= crr * m * g * distM + 0.5 * rho * cda * (distM / t) ** 2 * distM + m * g * climbM
    // steiler Pass mit wenig Watt: langsamer als 3,6 km/h
    while (!enough(hi) && hi < distM * 20) hi *= 2
    for (let i = 0; i < 60; i++) {
      const t = (lo + hi) / 2
      if (enough(t)) hi = t
      else lo = t
    }
    T = (lo + hi) / 2
  }
  return { sec: T, watts: P, kmh: distM / T * 3.6 }
}

export const RIDES = [
  { k: 'tt40', label: '40 km Zeitfahren', d: 40000, h: 100, cda: 0.27 },
  { k: 'f100', label: '100 km flach', d: 100000, h: 100 },
  { k: 'h100', label: '100 km · 1.000 Hm', d: 100000, h: 1000 },
  { k: 'pass', label: 'Pass 12 km · 8 %', d: 12000, h: 960 },
  { k: 'l180', label: '180 km · 1.500 Hm', d: 180000, h: 1500 },
] as const

export const RUNS = [
  { k: '5k', label: '5 km', d: 5000 },
  { k: '10k', label: '10 km', d: 10000 },
  { k: 'hm', label: 'Halbmarathon', d: 21097.5 },
  { k: 'm', label: 'Marathon', d: 42195 },
] as const

export const clockS = (sec: number) => {
  sec = Math.round(sec)
  const h = Math.floor(sec / 3600)
  const m = Math.floor((sec % 3600) / 60)
  const s = sec % 60
  return h ? `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}` : `${m}:${String(s).padStart(2, '0')}`
}
export const paceS = (secPerKm: number) => {
  const s = Math.round(secPerKm)
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
}
