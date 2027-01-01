import { morningOpen } from '../../utils/nightAhead'
import { usualWake } from '../../utils/sleepPlan'
import { useShifts } from '../../store/shiftStore'
import { useClockNow } from '../../lib/clock'
import { useEffect, useState } from 'react'
import { isoDay } from '../../api/intervals'
import { useDayMetrics, useReadiness } from '../../api/queries'
import { EVENING, MORNING } from '../../lib/faith'
import { useLumoLook } from '../lumo/useLook'
import { useExtras } from '../../store/extrasStore'
import { onOpenUi } from '../../native/bus'
import { useSettings } from '../../store/settingsStore'
import { alpha, colors, recoveryColor } from '../../theme/tokens'
import { LEVEL_LABEL } from '../../utils/readiness'
import { LumoFace } from '../lumo/LumoFace'
import { useLumo } from '../lumo/useLumo'
import { Sheet } from '../Sheet'
import { LimitCard } from './LimitCard'
import { FeelAsk, FeelResult, useFeelOpen } from './FeelDataCard'
import { useAutoRest } from './hooks'
import { OutdoorCard } from './OutdoorCard'
import { MorningLearned, QuizGate } from './MorningQuiz'
import { useHome } from '../../store/homeStore'

const hm = (h: number) => {
  const m = Math.round(h * 60)
  return `${Math.floor(m / 60)}:${String(m % 60).padStart(2, '0')}`
}

/** Ruhetag-Karte: erscheint, wenn die App heute Ruhe empfiehlt */
export function SabbathCard() {
  const now = useClockNow()
  const auto = useAutoRest(now)
  if (!auto?.rest) return null
  const evening = now.getHours() >= 17
  return (
    <div className="card relative overflow-hidden px-3.5 py-3" style={{ background: `linear-gradient(135deg, ${alpha(colors.recYellow, 15)}, transparent 60%), var(--color-card)` }}>
      <p className="label" style={{ color: colors.recYellow }}>
        Ruhetag
      </p>
      <p className="mt-1 text-lg font-bold">Heute darfst du ruhen.</p>
      <p className="mt-1 text-sm text-label">{auto.why}</p>
      <p className="mt-2 font-serif text-[14px] leading-snug italic text-text/90">{(evening ? EVENING : MORNING).split('. ').slice(0, 2).join('. ')}.</p>
      <p className="mt-1 text-xs text-label">Luthers {evening ? 'Abend' : 'Morgen'}segen</p>
    </div>
  )
}

/** Morgen-Check: beim ersten Öffnen am Tag (bis 14 Uhr) – erst das Gefühl und passende Fragen, dann Bereitschaft, Schlaf, Limit, Zeitfenster */
export function MorningBrief() {
  const today = useClockNow()
  const shifts = useShifts((s) => s.shifts)
  const wake = useSettings((s) => s.wake)
  const day = isoDay(today)
  const seen = useExtras((s) => s.briefSeen)
  const setSeen = useExtras((s) => s.setBriefSeen)
  const enabled = useExtras((s) => s.brief)
  const name = useSettings((s) => s.manual.name)
  const goal = useSettings((s) => s.manual.sleepGoalH)
  const lumoOn = useSettings((s) => s.lumo)
  const m = useDayMetrics(today)
  const rd = useReadiness(today)
  const l = useLumo('home', 0, today)
  const [open, setOpen] = useState(false)
  const [skip, setSkip] = useState<string | null>(null)
  const ask = useFeelOpen(today) && skip !== day
  const checkin = useHome((s) => s.prefs.checkin)
  const [quiz, setQuiz] = useState(false)
  useEffect(() => onOpenUi('morning', () => setOpen(true)), [])
  useEffect(() => {
    if (enabled && seen !== day && m && morningOpen(shifts, day, today.getHours() * 60 + today.getMinutes(), usualWake(wake), goal ?? 8, m.sleepSecs != null)) {
      const t = setTimeout(() => setOpen(true), 900)
      return () => clearTimeout(t)
    }
  }, [enabled, seen, day, m, today, shifts, wake, goal])
  // Solange die Frage offen ist, bleiben die Werte dahinter unlesbar
  const veil = open && (ask || quiz)
  useEffect(() => {
    document.documentElement.toggleAttribute('data-veil', veil)
    return () => document.documentElement.removeAttribute('data-veil')
  }, [veil])
  const close = () => {
    setOpen(false)
    setSeen(day)
  }
  const look = useLumoLook('home')
  const sleepH = m?.sleepSecs != null ? m.sleepSecs / 3600 : null
  const target = goal ?? m?.need.totalH ?? null
  return (
    <Sheet open={open} onClose={close} title={`Guten Morgen${name ? ', ' + name : ''}`}>
      {ask ? (
        <div className="space-y-2.5">
          <FeelAsk inSheet />
          <button type="button" onClick={() => setSkip(day)} className="min-h-11 w-full rounded-md border border-line text-sm text-label">
            Überspringen
          </button>
        </div>
      ) : (
      <QuizGate key={day} today={today} on={checkin} veil={setQuiz}>
      <div className="space-y-2.5">
        <div className="flex items-center gap-3">
          {lumoOn && <LumoFace mood={l?.mood ?? 'happy'} size={72} outfit={look.outfit} extra={look.extra} />}
          <p className="text-[14px] leading-snug">{l?.analysis ?? 'Die Werte von heute werden noch geladen.'}</p>
        </div>
        <FeelResult date={today} inSheet />
        <MorningLearned day={day} />
        <div className="grid grid-cols-2 gap-2">
          <div className="rounded-lg border border-line p-3">
            <p className="label">Bereitschaft</p>
            <p className="num text-3xl" style={{ color: rd ? recoveryColor(rd.score) : undefined }}>
              {rd ? rd.score : '–'}
              <span className="text-sm font-medium text-label">/100</span>
            </p>
            <p className="text-xs text-label">{rd ? LEVEL_LABEL[rd.level] : 'keine Daten'}</p>
          </div>
          <div className="rounded-lg border border-line p-3">
            <p className="label">Schlaf</p>
            <p className="num text-3xl">{sleepH != null ? hm(sleepH) : '–'}</p>
            <p className="text-xs text-label">{sleepH != null && target ? (sleepH >= target - 0.25 ? 'Ziel erreicht' : `${hm(target - sleepH)} h unter Ziel`) : 'keine Daten'}</p>
          </div>
        </div>
        <LimitCard inSheet on={today} />
        <OutdoorCard inSheet on={today} />
        <button type="button" onClick={close} className="min-h-12 w-full rounded-md bg-text font-semibold text-bg">
          Weiter
        </button>
      </div>
      </QuizGate>
      )}
    </Sheet>
  )
}
