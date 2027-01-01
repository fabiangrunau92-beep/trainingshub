import { useToday } from '../../lib/clock'
import { useState } from 'react'
import { CalendarPlus, Check } from 'lucide-react'
import { isoDay, postWorkout } from '../../api/intervals'
import { tick } from '../../lib/haptics'
import { useSettings } from '../../store/settingsStore'
import { useUi } from '../../store/uiStore'
import { alpha, colors } from '../../theme/tokens'
import type { Suggestion } from '../../utils/suggest'
import { useSuggestion } from './hooks'

const TONE: Record<Suggestion['kind'], string> = { rest: colors.sleep, easy: colors.recGreen, endurance: colors.recGreen, tempo: colors.recYellow, intervals: colors.recRed }
const SPORT: Record<string, string> = { run: 'Run', ride: 'Ride' }

/** Trainingsvorschlag mit Eintrag in den Intervals-Kalender (zweistufig bestätigt) */
export function SuggestionCard({ inSheet = false }: { inSheet?: boolean }) {
  const date = useUi((s) => s.date)
  const notify = useUi((s) => s.notify)
  const s = useSuggestion(date)
  const day = isoDay(date)
  // der Stand gehört zu einem Tag, sonst stünde morgen noch „Eingetragen“
  const [st, setSt] = useState<{ day: string; v: 'idle' | 'confirm' | 'busy' | 'done' }>({ day, v: 'idle' })
  const step = st.day === day ? st.v : 'idle'
  const setStep = (v: typeof st.v) => setSt((x) => (v === 'confirm' || v === 'busy' || x.day === day ? { day, v } : x))
  const todayIso = isoDay(useToday())
  if (!s) return null
  const c = TONE[s.kind]
  const canPlan = s.kind !== 'rest' && s.sport != null && day >= todayIso
  const plan = async () => {
    if (step === 'idle') return (tick(), setStep('confirm'))
    if (step !== 'confirm') return
    setStep('busy')
    try {
      const { apiKey, athleteId } = useSettings.getState()
      await postWorkout(apiKey, athleteId, { date: day, name: s.title, type: SPORT[s.sport!], description: `${s.why}\n\n${s.steps}`, movingSec: s.minutes * 60 })
      setStep('done')
      notify('In Intervals eingetragen')
    } catch {
      setStep('idle')
      notify('Eintragen fehlgeschlagen')
    }
  }
  return (
    <div className={inSheet ? 'rounded-lg border p-3' : 'card p-4'} style={{ borderColor: alpha(c, 40), background: `linear-gradient(135deg, ${alpha(c, 12)}, transparent 60%)${inSheet ? '' : ', var(--color-card)'}` }}>
      <p className="label" style={{ color: c }}>
        Vorschlag für heute
      </p>
      <p className="mt-1 text-lg leading-tight font-bold">{s.title}</p>
      <p className="mt-0.5 text-sm">
        {s.minutes > 0 && <span className="num">{s.minutes} min · </span>}
        {s.intensity}
      </p>
      {s.reasons && s.reasons.length > 0 ? (
        <ul className="mt-1.5 space-y-0.5 text-[13px] leading-snug text-label">
          {s.reasons.map((r) => (
            <li key={r} className="flex gap-1.5">
              <span aria-hidden style={{ color: c }}>•</span>
              <span className={r.startsWith('Von heute fehlen') ? 'text-text' : undefined}>{r}</span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-1.5 text-[13px] leading-snug text-label">{s.why}</p>
      )}
      {canPlan && (
        <button
          type="button"
          onClick={plan}
          disabled={step === 'busy' || step === 'done'}
          className="mt-3 flex min-h-11 w-full items-center justify-center gap-2 rounded-md text-sm font-semibold disabled:opacity-70"
          style={{ background: step === 'confirm' ? c : 'var(--color-line)', color: step === 'confirm' ? 'var(--color-bg)' : undefined }}
        >
          {step === 'done' ? <Check size={16} /> : <CalendarPlus size={16} />}
          {step === 'idle' ? 'In Intervals-Kalender legen' : step === 'confirm' ? 'Tippen zum Bestätigen' : step === 'busy' ? 'Wird eingetragen …' : 'Eingetragen'}
        </button>
      )}
    </div>
  )
}
