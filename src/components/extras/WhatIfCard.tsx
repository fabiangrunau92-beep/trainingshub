import { useMemo, useState } from 'react'
import { isoDay } from '../../api/intervals'
import { useIntervals } from '../../api/queries'
import { useExtras } from '../../store/extrasStore'
import { useUi } from '../../store/uiStore'
import { LINE, alpha, colors } from '../../theme/tokens'
import { addDaysIso } from '../../utils/biometricsEngine'
import { BACK, jump, lastAt, project, WEEKS, whatIfBase, type WhatIfBase } from '../../utils/whatIf'
import { Card } from '../Card'
import { ChartBox } from '../ChartBox'

const STEP = 0.5
const round = (h: number) => Math.round(h / STEP) * STEP
/** 3,5 → 3:30 */
const clock = (h: number) => {
  const m = Math.round(h * 60)
  return `${Math.floor(m / 60)}:${String(m % 60).padStart(2, '0')}`
}

function Curve({ b, usual, then }: { b: WhatIfBase; usual: number[]; then: number[] }) {
  const all = [...b.past.filter((v): v is number => v != null), ...usual, ...then]
  const lo = Math.max(0, Math.min(...all) - 2)
  const hi = Math.max(...all, lo + 10) + 2
  const n = BACK + WEEKS
  const x = (i: number) => (i / n) * 100
  const y = (v: number) => (1 - (v - lo) / (hi - lo)) * 100
  const path = (vals: (number | null)[], from: number) => {
    let pen = false
    return vals.map((v, i) => (v == null ? ((pen = false), '') : `${pen ? 'L' : ((pen = true), 'M')}${x(from + i)} ${y(v)}`)).join('')
  }
  const line = { fill: 'none', strokeLinecap: 'round', strokeLinejoin: 'miter', strokeMiterlimit: 6, vectorEffect: 'non-scaling-stroke' } as const
  return (
    <div className="mt-4">
      <ChartBox h={112} label={`Fitnesspunkte: heute ${Math.round(b.ctl)}, in ${WEEKS} Wochen ${Math.round(then[WEEKS])}, weiter wie bisher ${Math.round(usual[WEEKS])}`}>
        <div className="relative h-full border-b border-line">
          <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="absolute inset-0 h-full w-full overflow-visible">
            <line x1={x(BACK)} x2={x(BACK)} y1={0} y2={100} stroke={colors.line} strokeWidth={1} vectorEffect="non-scaling-stroke" />
            <path d={`${path(then, BACK)}L100 100L${x(BACK)} 100Z`} fill={alpha(colors.strain2, 14)} />
            <path d={path(usual, BACK)} stroke={colors.label} strokeWidth={1.5} strokeDasharray="3 4" {...line} />
            <path d={path(b.past, 0)} stroke={colors.label} strokeWidth={LINE} {...line} />
            <path d={path(then, BACK)} stroke={colors.strain2} strokeWidth={2} {...line} />
          </svg>
          <span className="absolute size-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full" style={{ left: `${x(BACK)}%`, top: `${y(b.ctl)}%`, background: colors.text, boxShadow: '0 0 0 2px var(--color-card)' }} />
        </div>
      </ChartBox>
      <div className="relative mt-1 h-4 text-[12px] leading-tight text-label" aria-hidden>
        <span className="absolute left-0">vor {BACK} Wochen</span>
        <span className="absolute -translate-x-1/2" style={{ left: `${x(BACK)}%` }}>heute</span>
        <span className="absolute right-0">in {WEEKS} Wochen</span>
      </div>
    </div>
  )
}

/** Trainingszeit verschieben und sehen, was das für die Fitnesspunkte bedeutet (Rechnung, kein Plan) */
export function WhatIfCard() {
  const date = useUi((s) => s.date)
  const { data } = useIntervals()
  const phase = useExtras((s) => s.phase?.kind)
  const day = isoDay(date)
  const b = useMemo(() => (data ? whatIfBase(data.activities, data.wellness, day) : null), [data, day])
  const [pick, setPick] = useState<number | null>(null)
  // bei Krankheit oder Verletzung geht es nicht um mehr Training
  if (!b || !data || phase === 'sick' || phase === 'injured') return null
  const max = Math.max(8, Math.ceil(b.hours * 2))
  const hours = pick ?? Math.min(max, round(b.hours) + 1)
  const then = project(b, hours)
  const usual = project(b, b.hours)
  const end = Math.round(then[WEEKS])
  const diff = end - Math.round(b.ctl)
  const more = diff > 0 ? jump(b, hours) : null
  const last = diff > 0 ? lastAt(data.wellness, end, day) : null
  const soon = diff > 0 && data.wellness.some((w) => w.date > addDaysIso(day, -14) && w.date <= day && (w.ctl ?? 0) >= end)
  const when = last && new Date(last + 'T12:00:00').toLocaleDateString('de-DE', { month: 'long', year: 'numeric' })
  const text =
    diff > 0
      ? soon
        ? 'So viele Punkte hattest du in den letzten zwei Wochen schon.'
        : when
        ? `So viele Punkte hattest du zuletzt im ${when}.`
        : 'So viele Punkte hattest du noch nie.'
      : diff === 0
        ? 'Damit hältst du deinen Stand.'
        : 'Damit verlierst du nach und nach Punkte, denn du trainierst weniger, als dein Stand braucht.'
  return (
    <div data-whatif>
      <Card title="Was wäre, wenn …" info={<p>Gerechnet mit deiner üblichen Belastung von {Math.round(b.perHour)} Punkten je Stunde, ohne Krafttraining. Die Punkte zeigen, wie viel du trainierst, nicht wie schnell du wirst.</p>}>
        <label className="block">
          <span className="flex items-baseline justify-between gap-3">
            <span className="text-[15px] leading-snug">… du jede Woche so lange trainierst?</span>
            <span className="num shrink-0 text-xl">{clock(hours)} h</span>
          </span>
          <input type="range" min={0} max={max} step={STEP} value={hours} onChange={(e) => setPick(Number(e.target.value))} aria-valuetext={`${clock(hours)} Stunden pro Woche`} className="mt-1 h-10 w-full" style={{ accentColor: colors.strain2 }} />
        </label>
        <p className="flex justify-between gap-3 text-[12px] text-label">
          <span>zuletzt <span className="num text-text">{clock(b.hours)} h</span></span>
          <span>zum Halten <span className="num text-text">{clock(b.hold)} h</span></span>
        </p>
        <div className="mt-4 flex items-end justify-between gap-3">
          <p>
            <span className="num text-4xl leading-none" style={{ color: colors.strain2 }}>{end}</span>
            <span className="ml-2 text-[13px] text-label">Fitnesspunkte</span>
          </p>
          <p className="text-right text-[12px] leading-snug text-label">
            heute <span className="num text-text">{Math.round(b.ctl)}</span>
            <br />
            wie bisher <span className="num text-text">{Math.round(usual[WEEKS])}</span>
          </p>
        </div>
        <Curve b={b} usual={usual} then={then} />
        <p className="mt-3 text-[15px] leading-relaxed">{text}</p>
        {more != null && <p className="mt-1 text-[15px] leading-relaxed">Das sind aber {more} % mehr Stunden als zuletzt, steigere dich deshalb lieber über mehrere Wochen dorthin.</p>}
      </Card>
    </div>
  )
}
