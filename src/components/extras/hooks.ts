import { useClockNow } from '../../lib/clock'
import { useQuery } from '@tanstack/react-query'
import { useMemo } from 'react'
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
import { whyDay } from '../../coach/voice'
import { useCoachNow } from '../../coach/coachNow'
import type { WeekPlan } from '../../coach/weekPlan'
import { forecast, sky, type Sky } from '../../utils/weather'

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
    const pause = phase === 'sick' ? 'Du bist krank, deshalb heute kein Sport.' : phase === 'rest' ? 'Du hast eine Ruhephase eingestellt.' : auto?.rest ? auto.why : null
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
  if (!l.length || !l.every((x) => x.state === 'pause' || x.state === 'done' || x.state === 'over')) return null
  return l.find((x) => x.state === 'over') ? 'Du bist über deinem Tageslimit.' : l.some((x) => x.state === 'done') ? 'Dein Tageslimit ist erreicht.' : l[0].why
}

/** Datenqualität eines Tages (was fehlt, wie alt ist der Abruf) */
export function useDataStatus(date: Date): DataStatus | null {
  const { data } = useIntervals()
  const day = isoDay(date)
  const now = useClockNow()
  return useMemo(() => (data ? dataStatus(data.wellness, data.activities, day, data.fetchedAt, Date.now(), day === isoDay(now)) : null), [data, day, now])
}

/** Trainingsvorschlag für ein Datum, mit höchstens drei Gründen */
export function useSuggestion(date: Date): Suggestion | null {
  const old = useSuggestionCore(date)
  const day = isoDay(date)
  // heute kommt der Vorschlag aus dem Wochenplan des Coaches, damit beide nie Verschiedenes sagen
  const w = useCoachNow((s) => (s.now?.w.from === day ? s.now.w : null))
  const core = useMemo(() => (w ? fromPlan(w, old) : old), [w, old])
  const limits = useLimits(date)
  // der Vorschlag darf nie über dem Tageslimit liegen
  const s = useMemo(() => (core ? capSuggestion(core, limits.find((l) => l.sport === core.sport) ?? null) : null), [core, limits])
  const st = useDataStatus(date)
  const m = useDayMetrics(date)
  const rows = useDaily(date, 3)
  const shifts = useShifts((x) => x.shifts)
  const auto = useAutoRest(date)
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
      shiftToday: today ? `Heute hast du ${KIND_LABEL[today.kind]} von ${toClock(minOfDay(today.start))} bis ${toClock(minOfDay(today.end))} Uhr.` : null,
    })
    return { ...s, reasons: s.capped || w ? [s.why, ...r.filter((x) => x !== s.why && !s.why.includes(x))].slice(0, 3) : r, provisional: !!st?.provisional }
  }, [s, st, m, rows, shifts, auto, day, w])
}

/** Tag 0 des Wochenplans als Vorschlag; bei Krankheit, Ruhephase und Ruhetag bleiben die bisherigen Texte */
function fromPlan(w: WeekPlan, old: Suggestion | null): Suggestion | null {
  const d = w.days[0]
  if (['sick', 'vacation', 'restrule'].includes(d.why) && old?.kind === 'rest') return old
  if (d.done) return { kind: 'rest', sport: null, title: 'Training geschafft', minutes: 0, intensity: 'Erholen', why: 'Für heute steht nichts mehr an.', steps: '' }
  if (d.kind === 'rest') return { kind: 'rest', sport: null, title: 'Ruhetag', minutes: 0, intensity: 'frei', why: whyDay(d, w), steps: '' }
  const sport = d.sport === 'strength' ? null : d.sport
  return { kind: d.kind === 'long' ? 'endurance' : d.kind === 'strength' ? 'easy' : d.kind, sport, title: d.title, minutes: d.minutes, intensity: d.intensity, why: whyDay(d, w), steps: d.steps }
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
    if (phase === 'sick') return { kind: 'rest', sport: null, title: 'Gesund werden', minutes: 0, intensity: 'Ruhe', why: 'Du bist krank – heute kein Training. Trinken, schlafen und nach Fieber mindestens 48 h fieberfrei abwarten, dann locker einsteigen.', steps: '' }
    if (phase === 'rest') return { kind: 'rest', sport: null, title: 'Ruhephase', minutes: 0, intensity: 'Ruhe', why: 'Bewusst nichts leisten – auch das ist Training.', steps: '' }
    if (phase === 'vacation') return { kind: 'rest', sport: null, title: 'Urlaub', minutes: 0, intensity: 'nach Lust', why: 'Du hast Urlaub, da gibt es kein Soll. Wenn du Lust hast, beweg dich nach Gefühl.', steps: '' }
    if (phase === 'injured') return { kind: 'easy', sport: null, title: 'Alternativtraining', minutes: 30, intensity: 'Zone 1–2, schmerzfrei', why: 'Verletzt: nur was die Stelle nicht belastet (z. B. Rad statt Laufen, Oberkörper, Mobilität).', steps: '' }
    if (auto?.rest) return { kind: 'rest', sport: null, title: 'Gebetsspaziergang', minutes: 30, intensity: 'ganz locker, ohne Uhr', why: `Ruhetag. ${auto.why}`, steps: '' }
    return suggest({ level: rd?.level ?? null, score: rd?.score ?? null, tsb: last?.tsb ?? null, ctl: last?.ctl ?? null, sport: runs + rides === 0 ? null : rides > runs ? 'ride' : 'run', hardDaysAgo })
  }, [data, rows, rd, day, auto, phase])
}

/** Stündliche Vorhersage für heute und morgen am gewählten Ort */
export function useForecast() {
  const place = useExtras((s) => s.place)
  return useQuery({
    queryKey: ['weather', place?.lat, place?.lon],
    queryFn: ({ signal }) => forecast(place!.lat, place!.lon, signal),
    enabled: !!place,
    staleTime: 3600000,
    retry: 1,
  })
}

/** Wetter jetzt (aktuelle Stunde) */
export function useNowWeather(): { temp: number; rain: number; wind: number; sky: Sky; place: string } | null {
  const place = useExtras((s) => s.place)
  const q = useForecast()
  const now = useClockNow()
  const hourIso = `${isoDay(now)}T${String(now.getHours()).padStart(2, '0')}:00`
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
