import { useEffect, useMemo } from 'react'
import { isoDay } from '../../api/intervals'
import { useDaily, useIntervals } from '../../api/queries'
import { useTonight } from '../../lib/useTonight'
import { CH, configureBackground, replaceAll, type Planned } from '../../native/notify'
import { isNative } from '../../native/native'
import { useExtras } from '../../store/extrasStore'
import { useNotify } from '../../store/notifyStore'
import { useSettings } from '../../store/settingsStore'
import { CHALLENGES, evalChallenge } from '../../utils/challenges'
import { bedtime, toClock, toMin, usualWake } from '../../utils/sleepPlan'
import { localDay, nextFetchMin, wakeOn } from '../../utils/shifts'
import { dutyForm } from '../../utils/duty'
import { useShifts } from '../../store/shiftStore'
import { dayLimits, fmtLimit } from '../../utils/limits'
import { useAutoRest } from './hooks'

const at = (base: Date, dayOffset: number, min: number) => {
  const d = new Date(base)
  d.setHours(0, 0, 0, 0)
  d.setDate(d.getDate() + dayOffset)
  return new Date(d.getTime() + min * 60000)
}
const quiet = (min: number, from: string, to: string) => {
  const a = toMin(from)
  const b = toMin(to)
  return a > b ? min >= a || min < b : min >= a && min < b
}

/** plant alle lokalen Hinweise neu, sobald sich Daten oder Einstellungen ändern (nur in der App) */
export function NotifyScheduler() {
  const n = useNotify()
  const t = useTonight()
  const wake = useSettings((s) => s.wake)
  const key = useSettings((s) => s.apiKey)
  const athlete = useSettings((s) => s.athleteId)
  const sleepGoal = useSettings((s) => s.manual.sleepGoalH) ?? 8
  const { challenges, goals, phase } = useExtras()
  const { data } = useIntervals()
  const shifts = useShifts((s) => s.shifts)
  const [now] = useMemo(() => [new Date()], [])
  const rows = useDaily(now, 45)
  const auto = useAutoRest(now)
  const plan = useMemo<Planned[]>(() => {
    if (!n.on || !t) return []
    const out: Planned[] = []
    const debt = Math.max(0, -t.bank.balanceH)
    const sick = phase?.kind === 'sick' || phase?.kind === 'injured'
    for (let d = 0; d < 7; d++) {
      const day = at(now, d, 0)
      const wd = day.getDay()
      const usual = wake[wd] ? toMin(wake[wd]) : null
      // Morgen-Hinweis kommt aus dem Hintergrund-Abruf (mit echten Schlafwerten)
      // Bettzeit (für die Nacht vor dem Folgetag)
      if (n.kinds.bedtime) {
        const b = bedtime(wake, (wd + 1) % 7, t.targetH, d === 0 ? debt : Math.max(0, debt - d * (t.b.paybackMin / 60)))
        const m = ((b.bedMin - n.bedLead) % 1440 + 1440) % 1440
        out.push({ id: 200 + d, at: at(now, m < 720 ? d + 1 : d, m), title: `In ${n.bedLead} min ins Bett`, body: `Ideal um ${toClock(b.bedMin)}${b.paybackMin > 0 ? ` – baut ${b.paybackMin} min Schlafschuld ab` : ''}. Aufstehen ${toClock(b.wakeMin)}.`, channel: CH.sleep, url: 'fitnesshub://tab/sleep', action: 'snooze' })
      }
      // Ruhetag
      if (n.kinds.restday && d === 0 && auto?.rest) out.push({ id: 500 + d, at: at(now, d, (usual ?? 480) + 30), title: 'Ruhetag', body: 'Heute ist Ruhetag: Zeit für Gott und dich. Statt Training ein Gebetsspaziergang.', channel: CH.info, url: 'fitnesshub://open/morning' })
      // Herausforderungen 18 Uhr
      if (n.kinds.challenge && d === 0 && data && !auto?.rest) {
        const today = isoDay(now)
        for (const c of challenges) {
          const def = CHALLENGES.find((x) => x.id === c.id)
          if (!def) continue
          const s = evalChallenge(def, c.start, today, rows, data.activities, sleepGoal)
          if (!s.done && !s.over && s.pct < s.expected) out.push({ id: 400 + CHALLENGES.indexOf(def), at: at(now, 0, 18 * 60), title: def.title, body: `Hinter dem Soll: ${Math.round(s.pct * 100)} % geschafft, ${Math.round(s.expected * 100)} % wären es nach Plan. Noch ${s.daysLeft} Tage.`, channel: CH.train, url: 'fitnesshub://open/goals' })
        }
      }
    }
    // Tageslimit für morgen früh (Stand des letzten Abrufs, die Erholung kennt erst der Morgen)
    if (n.kinds.limit && data && !sick && phase?.kind !== 'rest') {
      const d = at(now, 1, 0)
      const lim = dayLimits(data.activities, isoDay(d), { pause: null, duty: dutyForm(shifts, isoDay(d)) })
      const usual = wakeOn(shifts, localDay(d.getTime()), wake[d.getDay()] ? toMin(wake[d.getDay()]) : 480, sleepGoal)
      if (lim.length) out.push({ id: 600, at: at(now, 1, usual + 30), title: 'Dein Limit heute', body: `${lim.map((l) => `${l.sport === 'run' ? 'Laufen' : 'Rad'} ${l.max > 0 ? `höchstens ${fmtLimit(l.max, l.unit)}` : 'heute Pause'}`).join(', ')}. Bei schlechter Erholung weniger.`, channel: CH.train, url: 'fitnesshub://tab/training' })
    }
    // lange Pause
    if (n.kinds.nudge && data && !sick) {
      const last = data.activities.reduce((m, a) => (a.date > m ? a.date : m), '')
      const days = last ? Math.floor((now.getTime() - Date.parse(last)) / 86400000) : 0
      if (days >= 2) out.push({ id: 700, at: at(now, days >= 3 ? 0 : 1, 17 * 60), title: 'Trainingspause', body: `Seit ${Math.max(3, days)} Tagen keine Einheit. 20 lockere Minuten reichen, um die Gewohnheit zu halten.`, channel: CH.train, url: 'fitnesshub://tab/training' })
    }
    // Wochenrückblick (nächster Sonntag 19 Uhr)
    if (n.kinds.weekly) {
      const off = (7 - now.getDay()) % 7
      out.push({ id: 300, at: at(now, off, 19 * 60), title: 'Dein Wochenrückblick', body: 'Wie lief die Woche? Rang, Schlaf und Training im Vergleich.', channel: CH.info, url: 'fitnesshub://tab/training' })
    }
    // Ziele montags
    if (n.kinds.goal && goals.length) {
      const off = (8 - now.getDay()) % 7 || 7
      const g = goals[0]
      const weeks = Math.ceil((Date.parse(g.date) - now.getTime()) / 604800000)
      if (weeks > 0) out.push({ id: 800, at: at(now, off, 7 * 60 + 30), title: g.name, body: `Noch ${weeks} Wochen. Tippe für dein Soll dieser Woche.`, channel: CH.train, url: 'fitnesshub://open/goals' })
    }
    return out.filter((x) => x.channel === CH.sleep || !quiet(x.at.getHours() * 60 + x.at.getMinutes(), n.quietFrom, n.quietTo))
  }, [n, t, wake, auto, challenges, goals, phase, data, rows, now, sleepGoal, shifts])

  useEffect(() => {
    if (!isNative()) return
    const id = setTimeout(() => {
      void replaceAll(plan, n.exact).catch(() => {})
      // Hintergrund: Morgen-Hinweis mit echten Werten, falls die App nicht geöffnet wird
      const morning = n.on && n.kinds.morning
      const fetchMin = nextFetchMin(shifts, new Date(), usualWake(wake), sleepGoal)
      // Abruf läuft immer (Daten für den nächsten Start), Hinweise nur wenn gewünscht
      void configureBackground(!!key, key, athlete, !morning ? [] : [
        { id: 'morning', nid: 150, path: 'wellness/today', need: ['sleepSecs'], fromHour: 5, toHour: Math.min(23, Math.max(13, Math.floor(fetchMin / 60) + 3)), once: 'day', channel: CH.morning, title: 'Guten Morgen', body: 'Schlaf {sleepSecs:hm} h · HRV {hrv} ms · Ruhepuls {restingHR} – tippe für deinen Morgen-Check.', url: 'fitnesshub://open/morning' },
      ], fetchMin)
    }, 1500)
    return () => clearTimeout(id)
  }, [plan, n.exact, n.on, n.kinds.morning, key, athlete, wake, shifts, sleepGoal])
  return null
}
