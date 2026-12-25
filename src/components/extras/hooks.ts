import { useQuery } from '@tanstack/react-query'
import { useMemo, useState } from 'react'
import { isoDay } from '../../api/intervals'
import { useBody, useDaily, useDayMetrics, useIntervals, useReadiness } from '../../api/queries'
import { dataStatus, type DataStatus } from '../../utils/dataStatus'
import { reasons } from '../../utils/reasons'
import { KIND_LABEL, minOfDay, shiftOn, wakeOn } from '../../utils/shifts'
import { toClock, usualWake } from '../../utils/sleepPlan'
import { useSettings } from '../../store/settingsStore'
import { useExtras } from '../../store/extrasStore'
import { SPORT_RE } from '../../utils/sport'
import { useShifts } from '../../store/shiftStore'
import { nightEndingOn } from '../../utils/shifts'
import { autoRest, closedDays, ewmaAcwr, isTrainDay } from '../../utils/science'
import { dayLimits, type Limit } from '../../utils/limits'
import { dutyForm, trainWindow, type TrainWindow } from '../../utils/duty'
import { useTonight } from '../../lib/useTonight'
import { capSuggestion, suggest, type Suggestion } from '../../utils/suggest'
import { bestWindow, forecast, sky, type Sky } from '../../utils/weather'

/** Automatischer Ruhetag aus Ampel, Form, Bereitschaft und Trainingstagen am Stück */
export function useAutoRest(date: Date): { rest: boolean; why: string; streak: number } | null {
  const rd = useReadiness(date)
  const rows = useDaily(date, 60)
  const shifts = useShifts((s) => s.shifts)
  const day = isoDay(date)
  return useMemo(() => {
    if (!rows.length) return null
    const daily = rows.map((r) => r.load)
    const a = ewmaAcwr(closedDays(rows, isoDay(new Date())))
    const afterNight = nightEndingOn(shifts, day) != null
    return autoRest({ daily, zone: a?.zone ?? null, tsb: rows.at(-1)?.tsb ?? null, readiness: rd?.score ?? null, level: rd?.level ?? null, afterNight })
  }, [rows, rd, shifts, day])
}

/** Obergrenzen je Sportart für ein Datum (utils/limits) */
export function useLimits(date: Date): Limit[] {
  const { data } = useIntervals()
  const auto = useAutoRest(date)
  const rd = useReadiness(date)
  const rows = useDaily(date, 60)
  const phase = useExtras((s) => s.phase?.kind)
  const shifts = useShifts((s) => s.shifts)
  const day = isoDay(date)
  return useMemo(() => {
    if (!data) return []
    const pause = phase === 'sick' ? 'Du bist krank: heute kein Sport.' : phase === 'rest' ? 'Du hast eine Ruhephase eingestellt.' : auto?.rest ? auto.why : null
    return dayLimits(data.activities, day, { pause, injured: phase === 'injured', reduced: rd?.level === 'reduced', zone: ewmaAcwr(closedDays(rows, isoDay(new Date())))?.zone, duty: dutyForm(shifts, day) })
  }, [data, auto, rd, rows, phase, day, shifts])
}

/** Freies Zeitfenster für Training an einem Diensttag; null ohne Dienst oder ohne Platz */
export function useTrainWindow(date: Date): TrainWindow | null {
  const shifts = useShifts((s) => s.shifts)
  const wake = useSettings((s) => s.wake)
  const t = useTonight()
  const day = isoDay(date)
  return useMemo(() => {
    const s = shiftOn(shifts, day)
    return s && t ? trainWindow(s, wakeOn(shifts, day, usualWake(wake), t.targetH), t.b.bedMin) : null
  }, [shifts, wake, t, day])
}

/** Sind alle Tageslimits auf Pause oder überschritten? Dann kein Aufruf zu mehr Last; Rückgabe = Grund */
export function useStop(date: Date): string | null {
  const l = useLimits(date)
  if (!l.length || !l.every((x) => x.state === 'pause' || x.state === 'over')) return null
  return l.find((x) => x.state === 'over') ? 'Du bist über deinem Tageslimit.' : l[0].why
}

/** Datenqualität eines Tages (was fehlt, wie alt ist der Abruf) */
export function useDataStatus(date: Date): DataStatus | null {
  const { data } = useIntervals()
  const day = isoDay(date)
  const [now] = useState(() => Date.now())
  return useMemo(() => (data ? dataStatus(data.wellness, data.activities, day, data.fetchedAt, Date.now(), day === isoDay(new Date(now))) : null), [data, day, now])
}

/** Trainingsvorschlag für ein Datum, mit höchstens drei Gründen */
export function useSuggestion(date: Date): Suggestion | null {
  const core = useSuggestionCore(date)
  const limits = useLimits(date)
  // der Vorschlag darf nie über dem Tageslimit liegen
  const s = useMemo(() => (core ? capSuggestion(core, limits.find((l) => l.sport === core.sport) ?? null) : null), [core, limits])
  const st = useDataStatus(date)
  const m = useDayMetrics(date)
  const rows = useDaily(date, 3)
  const shifts = useShifts((x) => x.shifts)
  const auto = useAutoRest(date)
  const day = isoDay(date)
  return useMemo(() => {
    if (!s) return null
    const last = rows.at(-1)
    const today = shiftOn(shifts, day)
    const r = reasons({
      provisional: !!st?.provisional,
      missing: st?.missing ?? [],
      restWhy: auto?.rest ? auto.why : null,
      hrvZ: m?.hrvZ ?? null,
      rhrZ: m?.rhrZ ?? null,
      sleepH: m?.sleepSecs != null ? m.sleepSecs / 3600 : null,
      needH: m?.need.totalH ?? null,
      tsb: last?.tsb ?? null,
      hardDaysAgo: null,
      afterNight: nightEndingOn(shifts, day) != null,
      shiftToday: today ? `Heute ${KIND_LABEL[today.kind]} ${toClock(minOfDay(today.start))}–${toClock(minOfDay(today.end))}.` : null,
    })
    return { ...s, reasons: s.capped ? [s.why, ...r].slice(0, 3) : r, provisional: !!st?.provisional }
  }, [s, st, m, rows, shifts, auto, day])
}

function useSuggestionCore(date: Date): Suggestion | null {
  const auto = useAutoRest(date)
  const rd = useReadiness(date)
  const rows = useDaily(date, 28)
  const { data } = useIntervals()
  const phase = useExtras((s) => s.phase?.kind)
  const day = isoDay(date)
  return useMemo(() => {
    if (!data) return null
    const last = rows.at(-1)
    const acts = data.activities.filter((a) => a.date > rows[0]?.date && a.date <= day)
    const runs = acts.filter((a) => SPORT_RE.run.test(a.type)).length
    const rides = acts.filter((a) => SPORT_RE.ride.test(a.type)).length
    const loads = rows.map((r) => r.load).filter(isTrainDay).sort((a, b) => a - b)
    const hard = loads.length ? loads[Math.floor(loads.length * 0.75)] : Infinity
    let hardDaysAgo: number | null = null
    for (let i = rows.length - 2; i >= 0; i--)
      if (rows[i].load >= hard) {
        hardDaysAgo = rows.length - 1 - i
        break
      }
    if (phase === 'sick') return { kind: 'rest', sport: null, title: 'Gesund werden', minutes: 0, intensity: 'Ruhe', why: 'Du bist krank – heute kein Training. Trinken, schlafen, nach 24 h fieberfrei locker wieder einsteigen.', steps: '' }
    if (phase === 'rest') return { kind: 'rest', sport: null, title: 'Ruhephase', minutes: 0, intensity: 'Ruhe', why: 'Bewusst nichts leisten – auch das ist Training.', steps: '' }
    if (phase === 'injured') return { kind: 'easy', sport: null, title: 'Alternativtraining', minutes: 30, intensity: 'Zone 1–2, schmerzfrei', why: 'Verletzt: nur was die Stelle nicht belastet (z. B. Rad statt Laufen, Oberkörper, Mobilität).', steps: '' }
    if (auto?.rest) return { kind: 'rest', sport: null, title: 'Gebetsspaziergang', minutes: 30, intensity: 'ganz locker, ohne Uhr', why: `Ruhetag. ${auto.why}`, steps: '' }
    return suggest({ level: rd?.level ?? null, score: rd?.score ?? null, tsb: last?.tsb ?? null, ctl: last?.ctl ?? null, sport: runs + rides === 0 ? null : rides > runs ? 'ride' : 'run', hardDaysAgo })
  }, [data, rows, rd, day, auto, phase])
}

/** Wetter + bestes Fenster heute/morgen */
export function useWeather() {
  const place = useExtras((s) => s.place)
  const q = useQuery({
    queryKey: ['weather', place?.lat, place?.lon],
    queryFn: ({ signal }) => forecast(place!.lat, place!.lon, signal),
    enabled: !!place,
    staleTime: 3600000,
    retry: 1,
  })
  return useMemo(() => {
    if (!q.data) return null
    const now = new Date()
    const nowIso = `${isoDay(now)}T${String(now.getHours() + 1).padStart(2, '0')}:00`
    const today = bestWindow(q.data, nowIso)
    const tomorrowIso = `${isoDay(new Date(now.getTime() + 86400000))}T00:00`
    const tomorrow = bestWindow(q.data, tomorrowIso)
    const w = today && today.start.t.slice(0, 10) === isoDay(now) && today.score >= (tomorrow?.score ?? 0) - 0.05 ? today : tomorrow
    return w ? { ...w, day: w.start.t.slice(0, 10) === isoDay(now) ? 'Heute' : 'Morgen', place: place!.name } : null
  }, [q.data, place])
}

/** Wetter jetzt (aktuelle Stunde) */
export function useNowWeather(): { temp: number; rain: number; wind: number; sky: Sky; place: string } | null {
  const place = useExtras((s) => s.place)
  const q = useQuery({
    queryKey: ['weather', place?.lat, place?.lon],
    queryFn: ({ signal }) => forecast(place!.lat, place!.lon, signal),
    enabled: !!place,
    staleTime: 3600000,
    retry: 1,
  })
  const [hourIso] = useState(() => {
    const n = new Date()
    return `${isoDay(n)}T${String(n.getHours()).padStart(2, '0')}:00`
  })
  return useMemo(() => {
    const h = q.data?.find((x) => x.t === hourIso)
    return h && place ? { temp: h.temp, rain: h.rain, wind: h.wind, sky: sky(h.code, h.rain), place: place.name } : null
  }, [q.data, hourIso, place])
}

/** Fitness-Werte für den Zielplaner */
export function useCtl(date: Date): { ctl: number | null; ctl14: number | null } {
  const rows = useDaily(date, 15)
  const b = useBody(date)
  return { ctl: rows.at(-1)?.ctl ?? b?.ctl ?? null, ctl14: rows[0]?.ctl ?? null }
}
