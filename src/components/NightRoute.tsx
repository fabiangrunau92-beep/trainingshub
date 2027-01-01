import { useMemo } from 'react'
import { BedDouble, Briefcase, CarFront, Check, Coffee, Dumbbell, Moon, type LucideIcon } from 'lucide-react'
import { hm } from '../lib/format'
import { useSettings } from '../store/settingsStore'
import { useShifts } from '../store/shiftStore'
import { colors } from '../theme/tokens'
import { trainWindow } from '../utils/duty'
import { nightSteps, stepNow, type NightStep, type StepId } from '../utils/nightSteps'
import { HOME_MIN, KIND_LABEL, minOfDay, nightEndingOn, nightPlan, wakeOn, type Shift } from '../utils/shifts'
import { toClock, usualWake } from '../utils/sleepPlan'
import { Card } from './Card'
import { useNow } from './feel/useFeel'

const LOOK: Record<StepId, { icon: LucideIcon; color: string }> = {
  train: { icon: Dumbbell, color: colors.strain2 },
  nap: { icon: Moon, color: colors.sleep },
  start: { icon: Briefcase, color: colors.text },
  coffee: { icon: Coffee, color: colors.recYellow },
  break: { icon: Moon, color: colors.sleep },
  drive: { icon: CarFront, color: colors.recRed },
  sleep: { icon: BedDouble, color: colors.recGreen },
}

/** laufender Nachtdienst bis zur Bettzeit, auch nach Mitternacht */
export function useRunningNight(): Shift | null {
  const shifts = useShifts((s) => s.shifts)
  const now = useNow()
  return useMemo(() => shifts.find((s) => s.kind === 'nacht' && s.start <= now && now < s.end + HOME_MIN * 60000) ?? null, [shifts, now])
}

const clock = (ms: number) => toClock(minOfDay(ms))

function Step({ s, state, last }: { s: NightStep; state: 'done' | 'now' | 'next'; last: boolean }) {
  const { icon: Icon, color } = LOOK[s.id]
  const done = state === 'done'
  const now = state === 'now'
  return (
    <li className="flex gap-3" aria-current={now ? 'step' : undefined}>
      <div className="flex flex-col items-center">
        <span className="grid size-9 shrink-0 place-items-center rounded-full border-2" style={{ borderColor: done ? colors.line : color, background: now ? color : 'transparent', color: now ? colors.bg : done ? colors.label : color }}>
          {done ? <Check size={16} aria-label="vorbei" /> : <Icon size={16} aria-hidden />}
        </span>
        {!last && <span className="w-0.5 flex-1 bg-line" />}
      </div>
      <div className={`min-w-0 flex-1 ${last ? '' : 'pb-4'}`}>
        <p className={`num text-[15px] leading-tight ${done ? 'text-label' : ''}`}>
          {clock(s.from)}
          {s.to != null && ` bis ${clock(s.to)}`}
          {now && <span className="ml-2 text-[12px] font-semibold" style={{ color }}>jetzt</span>}
        </p>
        <p className={`text-[14px] leading-snug font-semibold ${done ? 'text-label' : ''}`}>{s.title}</p>
        {!done && <p className="mt-0.5 text-[13px] leading-snug text-label">{s.text}</p>}
      </div>
    </li>
  )
}

/** Fahrplan rund um einen Nachtdienst: Training, Vorschlafen, Kaffee, Heimweg, Schlaf (utils/nightSteps) */
export function NightRoute({ s, needH }: { s: Shift; needH: number }) {
  const shifts = useShifts((x) => x.shifts)
  const wake = useSettings((x) => x.wake)
  const now = useNow()
  const steps = useMemo(() => {
    const woke = wakeOn(shifts, s.day, usualWake(wake), needH)
    const after = nightEndingOn(shifts, s.day) != null
    return nightSteps(s, { needH, window: trainWindow(s, woke, nightPlan(s, needH).bedMin), wokeAt: after ? new Date(s.start).setHours(0, woke, 0, 0) : null })
  }, [shifts, wake, s, needH])
  const i = stepNow(steps, now)
  const end = steps[steps.length - 1]
  return (
    <div data-nightroute>
      <Card title="Fahrplan für die Nacht" to="bed">
        <p className="-mt-1 mb-4 text-[15px] leading-normal">
          Dein {KIND_LABEL[s.kind]} geht von {clock(s.start)} bis {clock(s.end)} Uhr. Danach brauchst du {hm(nightPlan(s, needH).needMin * 60)} h Schlaf.
        </p>
        <ol>
          {steps.map((x, k) => (
            <Step key={x.id} s={x} last={x === end} state={k < i || (k === i && x.to != null && now >= x.to) ? 'done' : k === i ? 'now' : 'next'} />
          ))}
        </ol>
      </Card>
    </div>
  )
}
