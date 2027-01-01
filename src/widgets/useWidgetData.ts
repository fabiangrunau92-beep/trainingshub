import { useClockNow } from '../lib/clock'
import { useMemo } from 'react'
import { isoDay } from '../api/intervals'
import { useBody, useDayMetrics, useHealthspan, useIntervals, useReadiness, useStandings, useSeries, useWellnessDay } from '../api/queries'
import { useLumo } from '../components/lumo/useLumo'
import type { Domain } from '../utils/leagues'
import { useTonight } from '../lib/useTonight'
import { useSettings } from '../store/settingsStore'
import { records } from '../utils/records'
import { deltaIfBed, toClock } from '../utils/sleepPlan'
import type { WidgetData, WLeague } from './catalog'
import { useAcwr } from '../components/extras/smartHooks'
import { useAutoRest, useSuggestion } from '../components/extras/hooks'
import { useFeelNow } from '../components/feel/useFeel'
import { FEEL_T, type FeelId } from '../utils/feelModel'
import { useHc } from '../components/extras/HcCard'

const WD = ['So', 'Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa']

/** Zeichenfläche kennt keine Design-Variablen */
const FEEL_HEX: Record<FeelId, string> = { power: '#6BC3D3', good: '#4CC38A', normal: '#9BB5DA', tired: '#E3B05F', exhausted: '#E86FA8', stressed: '#8E6FC4' }

const avg = (v: (number | null)[]) => {
  const l = v.filter((x): x is number => x != null)
  return l.length ? l.reduce((a, b) => a + b, 0) / l.length : null
}

/** alle Daten für die Widgets – immer für heute */
export function useWidgetData(): WidgetData | null {
  const date = useClockNow()
  const day = isoDay(date)
  const { data } = useIntervals()
  const m = useDayMetrics(date)
  const body = useBody(date)
  // dasselbe Fitness-Alter wie in der App (ein Modell)
  const hs = useHealthspan(date)
  const rd = useReadiness(date)
  const st = useStandings(date)
  const lumo = useLumo('home', 0, date)
  const s7 = useSeries(date, 7)
  const w = useWellnessDay(date)
  const t = useTonight(date)
  const sug = useSuggestion(date)
  const rest = useAutoRest(date)
  const hc = useHc(date)
  const stepGoal = useSettings((s) => s.manual.stepGoal) ?? 10000
  const acwr = useAcwr(date)
  const fn = useFeelNow()
  return useMemo(() => {
    if (!data) return null
    const leagues: Partial<Record<Domain, WLeague>> = {}
    if (st)
      for (const [k, v] of Object.entries(st) as [Domain, (typeof st)[Domain]][]) {
        if (!v.now) continue
        leagues[k] = { name: v.now.name, score: v.now.score, tier: v.now.league, inLeague: v.now.inLeague, zone: v.now.zone, form: v.matches.map((x) => x.result), points: v.points, delta: v.week ? v.now.score - v.week.score : null }
      }
    const dow = (date.getDay() + 6) % 7
    const wk = s7.slice(-(dow + 1))
    let bed: WidgetData['bed'] = null
    if (t) {
      const cells = Array.from({ length: 20 }, (_, i) => {
        const d = deltaIfBed(t.b, (20 * 60 + i * 15) % 1440)
        return d >= -0.01 ? '#4CC38A' : '#E86FA8' + (d < -1.5 ? 'FF' : d < -0.75 ? 'BB' : '77')
      })
      const bm = t.b.bedMin < 720 ? t.b.bedMin + 1440 : t.b.bedMin
      bed = { bed: toClock(t.b.bedMin), wake: toClock(t.b.wakeMin), free: t.b.free, cells, mark: bm >= 1200 && bm <= 1500 ? (bm - 1200) / 300 : null }
    }
    const ctl = data.wellness.filter((x) => x.date <= day).slice(-42).map((x) => x.ctl)
    return {
      date: day,
      acwr: acwr ? { ratio: acwr.ratio, zone: acwr.zone } : null,
      hour: date.getHours(),
      m,
      readiness: rd,
      energy: body?.energy ?? null,
      points: body?.points ? { points: body.points.points, week: body.points.week } : null,
      fitAge: hs ? { fitnessAge: hs.fitnessAge, delta: -hs.ageDelta } : null,
      weight: body?.weight ?? null,
      steps: Math.max(w?.steps ?? 0, hc?.day?.steps ?? 0) || null,
      stepGoal,
      leagues,
      lumo: lumo ? { t: lumo.analysis, analysis: lumo.analysis, happy: lumo.mood === 'happy' || lumo.mood === 'cheer' } : null,
      records: records(data.activities, data.wellness),
      bank: t?.bank ?? null,
      bed,
      time: `${String(new Date().getHours()).padStart(2, '0')}:${String(new Date().getMinutes()).padStart(2, '0')}`,
      feel: fn && (() => {
        const id = fn.tap?.k ?? fn.e.id
        return { t: FEEL_T[id], color: FEEL_HEX[id], own: !!fn.tap, why: fn.e.parts[0] ? `${fn.e.parts[0].t}.` : null, tip: fn.tips[0]?.t ?? null }
      })(),
      days: Array.from({ length: 7 }, (_, i) => WD[(date.getDay() + 1 + i) % 7]),
      plan: sug ? { title: sug.title, minutes: sug.minutes, rest: sug.kind === 'rest' || !!rest?.rest, why: rest?.rest ? rest.why : sug.why, intensity: sug.intensity } : null,
      sleep7: s7.map((x) => (x.sleepSecs != null ? x.sleepSecs / 3600 : null)),
      hrv7: s7.map((x) => x.hrv),
      rhr7: s7.map((x) => x.restingHR),
      strain7: s7.map((x) => x.strain),
      rec7: s7.map((x) => x.recovery),
      ctl42: ctl,
      week: { rec: avg(wk.map((x) => x.recovery)), strain: wk.reduce((a, x) => a + x.strain, 0), sleepH: avg(wk.map((x) => (x.sleepSecs != null ? x.sleepSecs / 3600 : null))), active: wk.filter((x) => x.trainStrain > 0).length },
    }
  }, [data, day, date, m, body, rd, st, lumo, s7, w, t, sug, rest, hc, stepGoal, acwr, hs, fn])
}
