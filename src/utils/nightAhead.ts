/** Kommende Nacht nach Dienstplan: eine Rechnung für Schlafseite, Widgets und Mitteilungen */
import { addDaysIso } from './biometricsEngine'
import { HOME_MIN, nightEndingOn, nightPlan, shiftOn, wakeForShift, wakeOn, type NightPlan, type Shift } from './shifts'
import { bedtime, LATENCY_MIN, toClock, usualWake, type Bedtime } from './sleepPlan'

export interface ShiftPlan {
  shifts: Shift[]
  granted: boolean | null
  /** Zeitraum, den der Kalender abdeckt */
  from: string | null
  to: string | null
}

export function nightAhead(day: string, wake: string[], sh: ShiftPlan, targetH: number, debtH: number): { b: Bedtime; night: NightPlan | null; known: boolean; today: Shift | null; next: Shift | null } {
  const tomorrow = addDaysIso(day, 1)
  const wd = new Date(tomorrow + 'T12:00:00Z').getUTCDay()
  // Dienste aus dem Kalender: Weckzeit nach Dienstbeginn, freie Tage ohne Dienst, Nachtdienst = Tagschlaf
  const known = !!sh.granted && !!sh.from && !!sh.to && tomorrow >= sh.from && tomorrow <= sh.to
  const today = shiftOn(sh.shifts, day)
  const next = shiftOn(sh.shifts, tomorrow)
  if (today?.kind === 'nacht') {
    const night = nightPlan(today, targetH)
    return { b: { wakeMin: night.wakeMin, free: false, bedMin: night.bedMin, latestMin: night.bedMin, needMin: night.needMin, paybackMin: 0, sleepInMin: 0 }, night, known, today, next }
  }
  let w = wake
  if (known) {
    w = [...wake]
    const wm = next ? wakeForShift(next, usualWake(wake)) : null
    w[wd] = wm != null ? toClock(wm) : ''
  }
  return { b: bedtime(w, wd, targetH, debtH), night: null, known, today, next }
}

/** Zeitpunkt aus dem Tagschlaf nach einem Nachtdienst herausschieben: 30 min nach dem Aufstehen */
export function afterDaySleep(shifts: Shift[], at: Date, day: string, needH: number): Date {
  const n = nightEndingOn(shifts, day)
  if (!n) return at
  const wake = new Date(n.end)
  // ab Dienstende gerechnet, damit auch ein Schlaf bis nach Mitternacht stimmt
  wake.setMinutes(wake.getMinutes() + HOME_MIN + nightPlan(n, needH).needMin + LATENCY_MIN, 0, 0)
  return at.getTime() >= n.start && at < wake ? new Date(wake.getTime() + 30 * 60000) : at
}

/**
 * Darf der Morgen-Check von selbst aufgehen? Nicht kurz nach Mitternacht, bevor du geschlafen hast, und nach einem
 * Nachtdienst erst nach dem Tagschlaf. Sonst wäre er schon weggetippt, wenn die Werte da sind.
 */
export function morningOpen(shifts: Shift[], day: string, min: number, usualWakeMin: number, needH: number, slept: boolean): boolean {
  const wake = wakeOn(shifts, day, usualWakeMin, needH)
  const from = nightEndingOn(shifts, day) ? wake : 4 * 60
  return min < Math.max(14 * 60, wake + 240) && (slept || min >= from)
}
