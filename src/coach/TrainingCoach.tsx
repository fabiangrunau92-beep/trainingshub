import { motion } from 'framer-motion'
import { ChevronRight } from 'lucide-react'
import { useMemo } from 'react'
import { isoDay } from '../api/intervals'
import { useDaily, useIntervals, useWellnessDay } from '../api/queries'
import { Card } from '../components/Card'
import { ACWR_TEXT } from '../components/extras/Smart'
import { useAcwr } from '../components/extras/smartHooks'
import { useStop } from '../components/extras/hooks'
import { LimitsWithAmpel } from '../components/extras/LimitCard'
import { LumoFace } from '../components/lumo/LumoFace'
import { de1, hm, typeDe } from '../lib/format'
import { tick } from '../lib/haptics'
import { useUi } from '../store/uiStore'
import { alpha, colors } from '../theme/tokens'
import { workoutStory } from '../utils/workoutStory'
import { activityLoad, addDaysIso, strainFromLoad } from '../utils/biometricsEngine'
import { LEVEL_TONE } from './judge'
import { TONE_COLOR } from './RowTile'
import { useJudge } from './useCoach'
import { CoachList } from './CoachNote'

/** Training oben: animierte Kachel, der Datentrainer als roter Faden (Ampel → Form → Woche → heute) */
export function TrainingCoach() {
  const date = useUi((s) => s.date)
  const a = useAcwr()
  const w = useWellnessDay(date)
  const rows = useDaily(date, 35)
  const stop = useStop(date)
  const tsb = w?.ctl != null && w?.atl != null ? w.ctl - w.atl : null
  const week = rows.slice(-7).reduce((s, r) => s + r.load, 0)
  const prev = rows.slice(0, -7)
  const avgWeek = prev.length >= 14 ? (prev.reduce((s, r) => s + r.load, 0) / prev.length) * 7 : null
  const wRel = avgWeek ? Math.round(((week - avgWeek) / avgWeek) * 100) : null
  const s1 = a ? `Belastungsampel: ${ACWR_TEXT[a.zone]}.` : 'Noch zu wenig Training für die Ampel.'
  const s2 = wRel == null ? '' : Math.abs(wRel) < 10 ? ' Diese Woche trainierst du so viel wie sonst.' : wRel > 0 ? ` Diese Woche ${wRel} % mehr Last als üblich.` : ` Diese Woche ${-wRel} % weniger Last als üblich.`
  const s3 = stop ? ` ${stop}` : tsb == null ? '' : tsb < -25 ? ' Deine Ermüdung ist hoch, Erholung hat Vorrang.' : tsb > 5 ? ' Du bist frisch und belastbar.' : ' Deine Form liegt im Aufbaubereich.'
  const mood = a?.zone === 'danger' ? 'tired' : tsb != null && tsb > 5 ? 'cheer' : 'happy'
  return (
    <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.4 }} className="card relative overflow-hidden p-3.5" style={{ background: `linear-gradient(135deg, ${alpha(colors.strain, 15)}, transparent 55%), var(--color-card)` }}>
      <div className="relative flex items-start gap-3">
        <div className="say-face shrink-0">
          <LumoFace size={72} mood={mood} outfit="headband" scene="training" />
        </div>
        <div className="min-w-0 flex-1">
          <p className="label" style={{ color: colors.strain }}>
            Einordnung
          </p>
          <p className="say mt-0.5 text-[14px] leading-snug">
            {s1}
            {s2}
            {s3}
          </p>
        </div>
      </div>
      <div className="relative">
        <LimitsWithAmpel hideSamePause={!!stop} />
      </div>
    </motion.div>
  )
}

/** Fitness, Ermüdung und Form als drei Zahlen; Antippen öffnet die Analyse */
export function LoadCard() {
  const w = useWellnessDay(useUi((s) => s.date))
  const open = useUi((s) => s.openAnalysis)
  const tsb = w?.ctl != null && w?.atl != null ? w.ctl - w.atl : null
  const jt = useJudge('tsb', tsb)
  const n = (v: number | null | undefined) => (v == null ? '–' : String(Math.round(v)))
  const box = 'rounded-md bg-line/50 px-1 py-2 text-center'
  return (
    <Card title="Belastung">
      <div className="grid grid-cols-3 gap-2">
        <button type="button" onClick={() => (tick(), open('ctl'))} className={`${box} active:bg-line`}>
          <span className="num block text-xl">{n(w?.ctl)}</span>
          <span className="block text-xs text-label">Fitness</span>
        </button>
        <button type="button" onClick={() => (tick(), open('atl'))} className={`${box} active:bg-line`}>
          <span className="num block text-xl">{n(w?.atl)}</span>
          <span className="block text-xs text-label">Ermüdung</span>
        </button>
        <button type="button" onClick={() => (tick(), open('tsb'))} className={`${box} active:bg-line`}>
          <span className="num block text-xl" style={{ color: jt ? TONE_COLOR[LEVEL_TONE[jt.level]] : undefined }}>{n(tsb)}</span>
          <span className="block text-xs text-label">Form</span>
        </button>
      </div>
      <div className="mt-3 border-t border-line pt-2">
        <CoachList items={[{ k: 'ctl', v: w?.ctl, show: n(w?.ctl) }, { k: 'atl', v: w?.atl, show: n(w?.atl) }, { k: 'tsb', v: tsb, show: n(tsb) }]} />
      </div>
    </Card>
  )
}

const dayLabel = (d: string, today: string) => {
  if (d === today) return 'Heute'
  if (d === addDaysIso(today, -1)) return 'Gestern'
  const dt = new Date(d + 'T12:00:00')
  return `${['So', 'Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa'][dt.getDay()]} ${d.slice(8, 10)}.${d.slice(5, 7)}.`
}

/** Letzte Trainings als Feed (nicht nur der gewählte Tag), mit Fazit gegen ähnliche Einheiten. Antippen = Analyse. */
export function TrainingFeed({ n = 8 }: { n?: number }) {
  const openWorkout = useUi((s) => s.openWorkout)
  const date = useUi((s) => s.date)
  const all = useIntervals().data?.activities
  const today = isoDay(new Date())
  const end = isoDay(date)
  const list = useMemo(() => (all ?? []).filter((a) => a.date <= end).sort((x, y) => y.start.localeCompare(x.start)).slice(0, n), [all, end, n])
  return (
    <Card title="Letzte Trainings">
      {list.length === 0 ? (
        <p className="text-sm text-label">Noch keine Trainings.</p>
      ) : (
        <ul className="-mx-2 divide-y divide-line">
          {list.map((a) => {
            const load = activityLoad(a)
            const st = workoutStory(a, all ?? [])
            const tone = st?.tone === 'good' ? colors.recGreen : st?.tone === 'warn' ? colors.recYellow : colors.label
            return (
              <li key={a.id}>
                <button type="button" data-workout={a.type} onClick={() => (tick(), openWorkout(a.id))} className="flex w-full items-center gap-3 px-2 py-2.5 text-left active:bg-line/60">
                  <span className="num grid h-11 w-11 shrink-0 place-items-center rounded-md border-2 text-xs" style={{ borderColor: tone === colors.label ? colors.strain : tone }}>
                    {load != null ? de1(strainFromLoad(load)) : '–'}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[14px] font-semibold">{a.name || typeDe(a.type)}</span>
                    <span className="block text-xs leading-snug text-label">
                      {dayLabel(a.date, today)} · {typeDe(a.type)} · {hm(a.durationSec)} h{a.distanceM ? ` · ${de1(a.distanceM / 1000)} km` : ''}
                      {a.hrIssue ? ' · Puls unplausibel ⚠' : ''}
                    </span>
                    {st && <span className="mt-0.5 block text-xs leading-snug" style={{ color: tone === colors.label ? undefined : tone }}>{st.title}</span>}
                  </span>
                  <ChevronRight size={16} className="shrink-0 text-label" />
                </button>
              </li>
            )
          })}
        </ul>
      )}
    </Card>
  )
}
