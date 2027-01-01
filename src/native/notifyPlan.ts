/** Welche Hinweise stehen in den nächsten 7 Tagen an? Reine Rechnung, geplant wird in NotifyScheduler */
import { isoDay, type IntervalsData } from '../api/intervals'
import type { DailyRow } from '../api/queries'
import type { useExtras } from '../store/extrasStore'
import type { useNotify } from '../store/notifyStore'
import { CHALLENGES, evalChallenge } from '../utils/challenges'
import { dutyForm } from '../utils/duty'
import { dayLimits, fmtLimit } from '../utils/limits'
import { afterDaySleep, nightAhead, type ShiftPlan } from '../utils/nightAhead'
import { wakeOn } from '../utils/shifts'
import { toClock, toMin } from '../utils/sleepPlan'
import { coachNotice } from '../coach/notice'
import type { Picture } from '../coach/coachEngine'
import type { WeekPlan } from '../coach/weekPlan'
import { CH, type Planned } from './notify'

type Extras = ReturnType<typeof useExtras.getState>
export interface PlanInput {
  now: Date
  n: Pick<ReturnType<typeof useNotify.getState>, 'on' | 'kinds' | 'bedLead' | 'quietFrom' | 'quietTo'>
  /** Schlafplan für heute; null = noch keine Daten */
  t: { balanceH: number; paybackMin: number; targetH: number } | null
  wake: string[]
  sh: ShiftPlan
  sleepGoal: number
  data: IntervalsData | null
  rows: DailyRow[]
  /** heute empfiehlt die App Ruhe */
  rest: boolean
  challenges: Extras['challenges']
  goals: Extras['goals']
  phase: Extras['phase']
  /** Coach: Beobachtungen von heute und der Plan für morgen */
  coach?: { p: Picture; w: WeekPlan } | null
  told?: Record<string, string>
}

const at = (base: Date, dayOffset: number, min: number) => {
  const d = new Date(base)
  d.setHours(0, 0, 0, 0)
  d.setDate(d.getDate() + dayOffset)
  // Uhrzeit setzen statt Minuten addieren: stimmt auch am Tag der Zeitumstellung
  d.setHours(0, min)
  return d
}
/** nächster Wochentag (0 = So) zu dieser Uhrzeit, der noch bevorsteht */
const nextOn = (now: Date, wd: number, min: number) => {
  const d = at(now, (wd - now.getDay() + 7) % 7, min)
  return d > now ? d : at(d, 7, min)
}
const quiet = (min: number, from: string, to: string) => {
  const a = toMin(from)
  const b = toMin(to)
  return a > b ? min >= a || min < b : min >= a && min < b
}

export function planNotices({ now, n, t, wake, sh, sleepGoal, data, rows, rest, challenges, goals, phase, coach, told }: PlanInput): Planned[] {
  if (!n.on || !t) return []
  const out: Planned[] = []
  const debt = Math.max(0, -t.balanceH)
  const shifts = sh.shifts
  /** Aufstehzeit eines Tages nach Dienstplan */
  const upAt = (d: Date) => wakeOn(shifts, isoDay(d), wake[d.getDay()] ? toMin(wake[d.getDay()]) : 480, sleepGoal)
  const sick = phase?.kind === 'sick' || phase?.kind === 'injured'
  // krank, verletzt, Urlaub oder Ruhephase: nicht an Training oder Ziele erinnern
  const off = sick || phase?.kind === 'vacation' || phase?.kind === 'rest'
  // kurz nach Mitternacht gehört die Bettzeit noch zum Vortag
  const early = now.getHours() < 4
  for (let d = early ? -1 : 0; d < 7; d++) {
    const day = at(now, d, 0)
    // Morgen-Hinweis kommt aus dem Hintergrund-Abruf (mit echten Schlafwerten)
    // Bettzeit für die kommende Nacht, nach dem Dienst am Folgetag; vor einem Nachtdienst gibt es abends keine
    if (n.kinds.bedtime) {
      const { b, night } = nightAhead(isoDay(day), wake, sh, t.targetH, Math.max(0, debt - Math.max(0, d) * (t.paybackMin / 60)))
      // bedMin zählt ab 0 Uhr des Tages nach der Nacht, abends also negativ
      if (!night) out.push({ id: 200 + d, at: at(now, d + 1, b.bedMin - n.bedLead), title: `In ${n.bedLead} min ins Bett`, body: `Ideal um ${toClock(b.bedMin)}${b.paybackMin > 0 ? ` – baut ${b.paybackMin} min Schlafschuld ab` : ''}. Aufstehen ${toClock(b.wakeMin)}.`, channel: CH.sleep, url: 'fitnesshub://tab/sleep', action: 'snooze' })
    }
    // Ruhetag
    if (n.kinds.restday && d === 0 && rest) out.push({ id: 500 + d, at: at(now, d, upAt(day) + 30), title: 'Ruhetag', body: 'Heute ist Ruhetag: Zeit für Gott und dich. Statt Training ein Gebetsspaziergang.', channel: CH.info, url: 'fitnesshub://open/morning' })
    // Herausforderungen 18 Uhr
    if (n.kinds.challenge && d === 0 && data && !rest && !off) {
      const today = isoDay(now)
      for (const c of challenges) {
        const def = CHALLENGES.find((x) => x.id === c.id)
        if (!def) continue
        const s = evalChallenge(def, c.start, today, rows, data.activities, sleepGoal)
        if (!s.done && !s.over && s.pct < s.expected) out.push({ id: 400 + CHALLENGES.indexOf(def), at: at(now, 0, 18 * 60), title: def.title, body: `Hinter dem Soll: ${Math.round(s.pct * 100)} % geschafft, ${Math.round(s.expected * 100)} % wären es nach Plan. Noch ${s.daysLeft} ${s.daysLeft === 1 ? 'Tag' : 'Tage'}.`, channel: CH.train, url: 'fitnesshub://open/goals' })
      }
    }
  }
  // Tageslimit für den nächsten Morgen, kurz nach Mitternacht also für heute (Stand des letzten Abrufs, die Erholung kennt erst der Morgen)
  if (n.kinds.limit && data && !sick && phase?.kind !== 'rest') {
    const off = early ? 0 : 1
    const d = at(now, off, 0)
    const lim = dayLimits(data.activities, isoDay(d), { pause: null, duty: dutyForm(shifts, isoDay(d)) })
    if (lim.length) out.push({ id: 600, at: at(now, off, upAt(d) + 30), title: 'Dein Limit heute', body: `${lim.map((l) => `${l.sport === 'run' ? 'Laufen' : 'Rad'} ${l.max > 0 ? `höchstens ${fmtLimit(l.max, l.unit)}` : 'heute Pause'}`).join(', ')}. Bei schlechter Erholung weniger.`, channel: CH.train, url: 'fitnesshub://tab/training' })
  }
  // Coach: höchstens ein Hinweis, am nächsten Morgen. Wer die App vorher öffnet, liest es dort, der Hinweis rückt dann weiter oder entfällt
  if (n.kinds.coach && coach && !sick && !early) {
    const d = at(now, 1, 0), c = coachNotice(coach.p, coach.w, told ?? {}, isoDay(d))
    if (c) out.push({ id: 900 + c.nr, at: at(now, 1, upAt(d) + 45), title: c.title, body: c.body, channel: CH.train, url: 'fitnesshub://open/coach' })
  }
  // lange Pause
  if (n.kinds.nudge && data && !off) {
    const last = data.activities.reduce((m, a) => (a.date > m ? a.date : m), '')
    const days = last ? Math.round((Date.parse(isoDay(now)) - Date.parse(last)) / 86400000) : 0
    if (days >= 2) out.push({ id: 700, at: at(now, days >= 3 ? 0 : 1, 17 * 60), title: 'Trainingspause', body: `Seit ${Math.max(3, days)} Tagen keine Einheit. 20 lockere Minuten reichen, um die Gewohnheit zu halten.`, channel: CH.train, url: 'fitnesshub://tab/training' })
  }
  // Wochenrückblick (nächster Sonntag 19 Uhr)
  if (n.kinds.weekly) out.push({ id: 300, at: nextOn(now, 0, 19 * 60), title: 'Dein Wochenrückblick', body: 'Wie lief die Woche? Rang, Schlaf und Training im Vergleich.', channel: CH.info, url: 'fitnesshub://tab/training' })
  // Ziele montags
  const mon = nextOn(now, 1, 7 * 60 + 30)
  const g = goals.filter((x) => x.date > isoDay(mon)).sort((a, b) => a.date.localeCompare(b.date))[0]
  if (n.kinds.goal && g) {
    const weeks = Math.ceil((Date.parse(g.date) - mon.getTime()) / 604800000)
    if (weeks > 0) out.push({ id: 800, at: mon, title: g.name, body: `Noch ${weeks} ${weeks === 1 ? 'Woche' : 'Wochen'}. Tippe für dein Soll dieser Woche.`, channel: CH.train, url: 'fitnesshub://open/goals' })
  }
  // nichts in den Tagschlaf nach einem Nachtdienst legen
  return out
    .map((x) => (x.channel === CH.sleep ? x : { ...x, at: afterDaySleep(shifts, x.at, isoDay(x.at), sleepGoal) }))
    .filter((x) => x.channel === CH.sleep || !quiet(x.at.getHours() * 60 + x.at.getMinutes(), n.quietFrom, n.quietTo))
}
