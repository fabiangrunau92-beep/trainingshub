import { useMinute } from '../lib/clock'
import { BedDouble, Check, Dumbbell, HeartPulse, Moon } from 'lucide-react'
import { useDayActivities, useDayMetrics } from '../api/queries'
import { useSuggestion } from '../components/extras/hooks'
import { de1, hm } from '../lib/format'
import { tick } from '../lib/haptics'
import { useTonight } from '../lib/useTonight'
import { isTodaySelected, useUi } from '../store/uiStore'
import { colors, recoveryColor } from '../theme/tokens'
import { toClock } from '../utils/sleepPlan'

/** Bettzeit im laufenden Tag; nach Mitternacht oder nach dem Nachtdienst liegt sie erst morgen */
const bedOf = (min: number) => { const x = ((min % 1440) + 1440) % 1440; return x < 720 ? x + 1440 : x }

/** Heute-Leiste: Schlaf → Erholung → Training → Abend. Die aktuelle Phase leuchtet, erledigte bekommen einen Haken. */
export function TodayBar() {
  const date = useUi((s) => s.date)
  const setTab = useUi((s) => s.setTab)
  const openAnalysis = useUi((s) => s.openAnalysis)
  const m = useDayMetrics(date)
  const acts = useDayActivities(date)
  const sug = useSuggestion(date)
  const t = useTonight()
  const clock = new Date(useMinute())
  const hour = clock.getHours()
  const today = isTodaySelected(date)
  const now = !today ? -1 : hour < 9 ? 1 : hour < 18 ? 2 : 3
  const trained = acts.length > 0
  const steps = [
    { I: Moon, t: 'Schlaf', v: m?.sleepSecs ? `${hm(m.sleepSecs)} h` : '–', done: m?.sleepSecs != null, c: colors.sleep, go: () => openAnalysis('sleepPct') },
    { I: HeartPulse, t: 'Erholung', v: m?.recovery != null ? `${m.recovery} %` : '–', done: m?.recovery != null, c: m?.recovery != null ? recoveryColor(m.recovery) : colors.label, go: () => openAnalysis('recovery') },
    { I: Dumbbell, t: 'Training', v: trained ? `Tageslast ${de1(m?.strain ?? 0)}` : sug ? sug.title : '–', done: trained, c: colors.strain, go: () => setTab('strain') },
    { I: BedDouble, t: 'Abend', v: t ? `Bett ${toClock(t.b.bedMin)}` : '–', done: today && t != null && hour * 60 + clock.getMinutes() >= bedOf(t.b.bedMin), c: colors.sleep, go: () => setTab('sleep') },
  ]
  return (
    <div className="card px-2 py-2.5">
      <div className="grid grid-cols-4 gap-1">
        {steps.map((s, i) => {
          const active = i === now
          return (
            <button key={s.t} type="button" onClick={() => (tick(), s.go())} className="relative flex min-w-0 flex-col items-center gap-1 rounded-md px-0.5 py-1 text-center active:bg-line/50">
              {i > 0 && <span className="absolute top-[22px] -left-1/2 h-0.5 w-full" style={{ background: steps[i - 1].done ? steps[i - 1].c : colors.line, opacity: 0.6 }} aria-hidden />}
              <span
                className="relative z-[1] grid h-9 w-9 place-items-center rounded-full border-2"
                style={{ borderColor: s.done || active ? s.c : colors.line, background: active ? `color-mix(in srgb, ${s.c} 22%, var(--color-card))` : 'var(--color-card)', color: s.done || active ? s.c : colors.label }}
              >
                {s.done && !active ? <Check size={16} /> : <s.I size={16} />}
              </span>
              <span className={`text-[12px] ${active ? 'font-bold text-text' : 'text-label'}`}>{s.t}</span>
              <span className="w-full text-[12px] leading-tight font-semibold break-words">{s.v}</span>
            </button>
          )
        })}
      </div>
    </div>
  )
}
