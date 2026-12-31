/**
 * Schwelle (eFTP), die zur heutigen Form passt.
 * Intervals senkt seine Schätzung nach einem alten Bestwert nur sehr langsam. Wer Monate weniger trainiert,
 * behält deshalb eine zu hohe Schwelle, und W/kg, Fahrzeiten und Intensität stimmen nicht mehr.
 * Regel (eigene): Gab es in den letzten 42 Tagen eine nachweislich harte Fahrt (≥ 10 min mit Puls über der Schwelle)
 * und liegt der beste Wert aus allen Fahrten dieser Zeit mindestens 5 % unter der Schätzung, gilt der beste Wert.
 * Ohne harte Fahrt sagt ein niedriger Wert nichts aus, dann bleibt die Schätzung von Intervals stehen.
 */
import { addDaysIso, type Activity, type WellnessDay } from './biometricsEngine'

export const FTP_DAYS = 42
export const FTP_HARD_SEC = 600
export const FTP_GAP = 0.05
/** Zone 5 und höher beginnt bei Intervals an der Pulsschwelle */
const ABOVE = 4

/** Zeit über der Pulsschwelle; Pulsaussetzer senken sie nur, deshalb ist sie auch dann ein Beleg */
export const hardSec = (a: Activity) => a.hrZoneSecs?.slice(ABOVE).reduce((s, x) => s + x, 0) ?? 0

/** Schwelle an jedem Tag: `fit(tag, schätzung)` */
export function ftpFitter(acts: Activity[]): (day: string, est: number) => number {
  const rides = acts.filter((a) => /Ride/.test(a.type) && ((a.pmFtp ?? 0) > 50 || hardSec(a) >= FTP_HARD_SEC))
  const memo = new Map<string, number | null>()
  const at = (day: string) => {
    if (!memo.has(day)) {
      const from = addDaysIso(day, -FTP_DAYS)
      let best = 0
      let hard = false
      for (let i = rides.length - 1; i >= 0; i--) {
        const a = rides[i]
        if (a.date > day || a.date <= from) continue
        best = Math.max(best, a.pmFtp ?? 0)
        hard ||= hardSec(a) >= FTP_HARD_SEC
      }
      memo.set(day, hard && best > 0 ? best : null)
    }
    return memo.get(day)!
  }
  return (day, est) => {
    const v = at(day)
    return v != null && v <= est * (1 - FTP_GAP) ? v : est
  }
}

/** eFTP in Tageswerten und Einheiten auf die aktuelle Form setzen */
export function fitFtp(wellness: WellnessDay[], acts: Activity[]): { wellness: WellnessDay[]; activities: Activity[] } {
  const fit = ftpFitter(acts)
  const swap = <T extends { date: string; eftp?: number | null }>(x: T): T => {
    if (!x.eftp) return x
    const v = fit(x.date, x.eftp)
    return v === x.eftp ? x : { ...x, eftp: v }
  }
  return { wellness: wellness.map(swap), activities: acts.map(swap) }
}
