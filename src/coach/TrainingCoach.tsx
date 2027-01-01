import { motion } from 'framer-motion'
import { ChevronRight } from 'lucide-react'
import { useMemo } from 'react'
import { isoDay } from '../api/intervals'
import { useIntervals, useWellnessDay } from '../api/queries'
import { Card } from '../components/Card'
import { useAcwr } from '../components/extras/smartHooks'
import { useStop } from '../components/extras/hooks'
import { LimitsWithAmpel } from '../components/extras/LimitCard'
import { LumoFace } from '../components/lumo/LumoFace'
import { useLumoLook } from '../components/lumo/useLook'
import { de1, hm, typeDe } from '../lib/format'
import { tick } from '../lib/haptics'
import { useUi } from '../store/uiStore'
import { alpha, colors } from '../theme/tokens'
import { workoutStory } from '../utils/workoutStory'
import { activityLoad, addDaysIso, strainFromLoad } from '../utils/biometricsEngine'

/** Training oben: animierte Kachel, der Datentrainer als roter Faden (Ampel → Form → Woche → heute) */
export function TrainingCoach() {
  const date = useUi((s) => s.date)
  const look = useLumoLook('training')
  const a = useAcwr()
  const w = useWellnessDay(date)
  const stop = useStop(date)
  const tsb = w?.ctl != null && w?.atl != null ? w.ctl - w.atl : null
  // dieselbe Rechnung wie bei der Belastungsquote, damit sich die Texte der Seite nicht widersprechen
  const wRel = a?.weekRel != null ? Math.round(a.weekRel * 100) : null
  const s2 = wRel == null ? 'Für einen Vergleich gibt es noch zu wenig Training.' : Math.abs(wRel) < 10 ? 'In den letzten 7 Tagen hast du so viel trainiert wie sonst' : `In den letzten 7 Tagen hast du ${Math.abs(wRel)} % ${wRel > 0 ? 'mehr' : 'weniger'} trainiert als sonst`
  const s3 = tsb == null ? '' : tsb < -25 ? 'bist rechnerisch stark ermüdet, ein paar ruhige Tage wären sinnvoll' : tsb > 5 ? 'bist rechnerisch ausgeruht' : 'bist rechnerisch weder müde noch besonders ausgeruht'
  const say = `${s2}${wRel == null ? (s3 ? ` Du ${s3}.` : '') : s3 ? ` und ${s3}.` : '.'}${stop ? ` ${stop}` : ''}`
  const mood = a?.zone === 'danger' ? 'tired' : tsb != null && tsb > 5 ? 'cheer' : 'happy'
  return (
    <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.4 }} className="card relative overflow-hidden px-3.5 py-3" style={{ background: `linear-gradient(135deg, ${alpha(colors.strain, 15)}, transparent 55%), var(--color-card)` }}>
      <div className="relative flex items-center gap-3">
        <div className="say-face shrink-0">
          <LumoFace size={72} mood={mood} outfit="headband" scene={look.scene ?? 'training'} />
        </div>
        <div className="min-w-0 flex-1">
          <p className="say text-[14px] leading-snug">
            {say}
          </p>
        </div>
      </div>
      <div className="relative">
        <LimitsWithAmpel hideSamePause={!!stop} />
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
