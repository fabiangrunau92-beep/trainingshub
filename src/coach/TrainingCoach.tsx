import { motion } from 'framer-motion'
import { ChevronRight } from 'lucide-react'
import { useMemo } from 'react'
import { isoDay } from '../api/intervals'
import { useDaily, useIntervals, useWellnessDay } from '../api/queries'
import { Card } from '../components/Card'
import { Ampel, ACWR_TEXT } from '../components/extras/Smart'
import { useAcwr } from '../components/extras/smartHooks'
import { useSuggestion } from '../components/extras/hooks'
import { LumoFace } from '../components/lumo/LumoFace'
import { de1, hm, typeDe } from '../lib/format'
import { tick } from '../lib/haptics'
import { useUi } from '../store/uiStore'
import { colors } from '../theme/tokens'
import { compareActivity } from '../utils/actCompare'
import { activityLoad, addDaysIso, strainFromLoad } from '../utils/biometricsEngine'
import { LEVEL_TONE } from './judge'
import { TONE_COLOR } from './RowTile'
import { useJudge } from './useCoach'

/** Training oben: animierte Kachel, das Trainerschaf als roter Faden (Ampel → Form → Woche → heute) */
export function TrainingCoach() {
  const date = useUi((s) => s.date)
  const a = useAcwr()
  const w = useWellnessDay(date)
  const rows = useDaily(date, 35)
  const sug = useSuggestion(date)
  const tsb = w?.ctl != null && w?.atl != null ? w.ctl - w.atl : null
  const jt = useJudge('tsb', tsb)
  const week = rows.slice(-7).reduce((s, r) => s + r.load, 0)
  const prev = rows.slice(0, -7)
  const avgWeek = prev.length >= 14 ? (prev.reduce((s, r) => s + r.load, 0) / prev.length) * 7 : null
  const wRel = avgWeek ? Math.round(((week - avgWeek) / avgWeek) * 100) : null
  const s1 = a ? `Belastungsampel ${ACWR_TEXT[a.zone]}.` : 'Noch zu wenig Training für die Ampel.'
  const s2 = wRel == null ? '' : Math.abs(wRel) < 10 ? ' Diese Woche trainierst du so viel wie sonst.' : wRel > 0 ? ` Diese Woche ${wRel} % mehr Last als üblich.` : ` Diese Woche ${-wRel} % weniger Last als üblich.`
  const s3 = tsb == null ? '' : tsb < -25 ? ' Du bist müde, Erholung zahlt sich jetzt aus.' : tsb > 5 ? ' Du bist frisch und kannst Gas geben.' : ' Deine Form liegt im Aufbaubereich.'
  const s4 = sug ? ` Heute: ${sug.title}${sug.minutes ? `, ${sug.minutes} Minuten` : ''}.` : ''
  const mood = a?.zone === 'danger' ? 'tired' : tsb != null && tsb > 5 ? 'cheer' : 'happy'
  const tone = jt ? TONE_COLOR[LEVEL_TONE[jt.level]] : colors.label
  return (
    <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.4 }} className="card relative overflow-hidden p-3.5" style={{ background: `linear-gradient(135deg, ${colors.strain}26, transparent 55%), var(--color-card)` }}>
      <motion.div className="pointer-events-none absolute -top-10 -right-10 h-40 w-40 rounded-full" style={{ background: `${colors.strain}22` }} animate={{ scale: [1, 1.15, 1] }} transition={{ duration: 5, repeat: Infinity, ease: 'easeInOut' }} />
      <div className="relative flex items-start gap-3">
        <div className="shrink-0">
          <LumoFace size={72} mood={mood} outfit="headband" scene="track" />
        </div>
        <div className="min-w-0 flex-1">
          <p className="label" style={{ color: colors.strain }}>
            Trainerschaf
          </p>
          <p className="mt-0.5 text-[14px] leading-snug">
            {s1}
            {s2}
            {s3}
            <span className="font-semibold">{s4}</span>
          </p>
        </div>
      </div>
      <div className="relative mt-3 grid grid-cols-3 gap-2 text-center">
        <div className="rounded-md border border-line px-1 py-1.5">
          <div className="flex justify-center">
            <Ampel zone={a?.zone ?? null} size={8} />
          </div>
          <p className="mt-1 text-[11px] text-label">Ampel</p>
        </div>
        <div className="rounded-md border border-line px-1 py-1.5">
          <p className="num text-base" style={{ color: tone }}>{tsb != null ? Math.round(tsb) : '–'}</p>
          <p className="text-[11px] text-label">Form</p>
        </div>
        <div className="rounded-md border border-line px-1 py-1.5">
          <p className="num text-base">{Math.round(week)}</p>
          <p className="text-[11px] text-label">Last 7 Tage</p>
        </div>
      </div>
    </motion.div>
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
            const cmp = compareActivity(a, all ?? [])
            const tone = cmp.items.some((i) => i.good === true) ? colors.recGreen : cmp.items.some((i) => i.good === false) ? colors.recRed : colors.label
            return (
              <li key={a.id}>
                <button type="button" onClick={() => (tick(), openWorkout(a.id))} className="flex w-full items-center gap-3 px-2 py-2.5 text-left active:bg-line/60">
                  <span className="num grid h-11 w-11 shrink-0 place-items-center rounded-md border-2 text-xs" style={{ borderColor: tone === colors.label ? colors.strain : tone }}>
                    {load != null ? de1(strainFromLoad(load)) : '–'}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[14px] font-semibold">{a.name || typeDe(a.type)}</span>
                    <span className="block truncate text-xs text-label">
                      {dayLabel(a.date, today)} · {typeDe(a.type)} · {hm(a.durationSec)} h{a.distanceM ? ` · ${de1(a.distanceM / 1000)} km` : ''}
                      {a.hrIssue ? ' · Puls unplausibel ⚠' : ''}
                    </span>
                    {cmp.headline && <span className="mt-0.5 block text-xs leading-snug" style={{ color: tone }}>{cmp.headline}</span>}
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
