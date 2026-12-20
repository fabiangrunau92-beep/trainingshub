import { useMemo, useState } from 'react'
import { motion } from 'framer-motion'
import { Bike, Flame, Footprints, HeartPulse, Moon, Target, Trash2, Trophy } from 'lucide-react'
import { isoDay } from '../../api/intervals'
import { useDaily, useIntervals } from '../../api/queries'
import { tick } from '../../lib/haptics'
import { useExtras, type GoalKind } from '../../store/extrasStore'
import { useSettings } from '../../store/settingsStore'
import { useUi } from '../../store/uiStore'
import { colors } from '../../theme/tokens'
import { CHALLENGES, evalChallenge, type ChallengeDef } from '../../utils/challenges'
import { GOAL_LABEL, planGoal } from '../../utils/goal'
import { Card } from '../Card'
import { useCtl } from './hooks'
import { YearReviewButton } from './YearReview'

const f1 = (v: number) => v.toFixed(1).replace('.', ',')
const ST: Record<string, string> = { done: colors.recGreen, ok: colors.recGreen, behind: colors.recYellow, far: colors.recRed, steep: colors.recRed }

function GoalCard() {
  const date = useUi((s) => s.date)
  const goal = useExtras((s) => s.goal)
  const setGoal = useExtras((s) => s.setGoal)
  const { ctl, ctl14 } = useCtl(date)
  const [kind, setKind] = useState<GoalKind>('hm')
  const [when, setWhen] = useState('')
  const [title, setTitle] = useState('')
  const today = isoDay(date)
  if (!goal)
    return (
      <Card title="Saisonziel">
        <p className="mb-3 text-[13px] text-label">Lege ein Ziel fest – die App rechnet rückwärts, wie sich deine Fitness bis dahin entwickeln muss.</p>
        <div className="space-y-2">
          <select value={kind} onChange={(e) => setKind(e.target.value as GoalKind)} className="min-h-11 w-full rounded-md border border-line bg-bg px-3 text-sm" aria-label="Zielart">
            {(Object.keys(GOAL_LABEL) as GoalKind[]).map((k) => (
              <option key={k} value={k}>
                {GOAL_LABEL[k]}
              </option>
            ))}
          </select>
          <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Name, z. B. Stadtlauf" maxLength={40} className="min-h-11 w-full rounded-md border border-line bg-bg px-3 text-sm" aria-label="Name des Ziels" />
          <input type="date" value={when} min={today} onChange={(e) => setWhen(e.target.value)} className="min-h-11 w-full rounded-md border border-line bg-bg px-3 text-sm" aria-label="Datum" />
          <button type="button" disabled={!when} onClick={() => (tick(), setGoal({ kind, date: when, name: title.trim() || GOAL_LABEL[kind] }))} className="min-h-11 w-full rounded-md bg-text text-sm font-semibold text-bg disabled:opacity-40">
            Ziel festlegen
          </button>
        </div>
      </Card>
    )
  if (ctl == null) return null
  const p = planGoal(goal.kind, goal.date, today, ctl, ctl14)
  const c = ST[p.status]
  const pct = Math.min(1, ctl / p.target)
  const proj = Math.min(1, p.projected / p.target)
  return (
    <Card title="Saisonziel" action={<button type="button" onClick={() => setGoal(null)} className="grid h-9 w-9 place-items-center text-label" aria-label="Ziel löschen"><Trash2 size={15} /></button>}>
      <div className="flex items-center gap-3">
        <Target size={32} style={{ color: c }} aria-hidden />
        <div className="min-w-0">
          <p className="truncate text-lg leading-tight font-bold">{goal.name}</p>
          <p className="text-[13px] text-label">
            {goal.date.split('-').reverse().join('.')} · noch {Math.ceil(p.weeks)} Wochen
          </p>
        </div>
      </div>
      <div className="relative mt-4 h-3 rounded-sm bg-line">
        <div className="absolute inset-y-0 left-0 rounded-sm opacity-35" style={{ width: `${proj * 100}%`, background: c }} />
        <motion.div className="absolute inset-y-0 left-0 rounded-sm" style={{ background: c }} initial={{ width: 0 }} animate={{ width: `${pct * 100}%` }} transition={{ duration: 0.8 }} />
      </div>
      <div className="mt-1 flex justify-between text-xs text-label">
        <span>
          Fitness jetzt <span className="num text-text">{Math.round(ctl)}</span>
        </span>
        <span>
          Prognose <span className="num text-text">{Math.round(p.projected)}</span> · Ziel <span className="num text-text">{p.target}</span>
        </span>
      </div>
      <p className="mt-3 text-sm font-semibold" style={{ color: c }}>
        {p.text}
      </p>
      {p.status !== 'done' && p.status !== 'steep' && <p className="mt-1 text-xs text-label">Faustregel: +1 Fitnesspunkt pro Woche ≈ +7 Trainingslast pro Tag über deinem Schnitt. Aktuell +{f1(p.recent)}/Woche.</p>}
    </Card>
  )
}

const ICON: Record<ChallengeDef['icon'], typeof Moon> = { moon: Moon, run: Footprints, ride: Bike, flame: Flame, steps: Footprints, heart: HeartPulse }

function Challenges({ home = false }: { home?: boolean }) {
  const date = useUi((s) => s.date)
  const { data } = useIntervals()
  const rows = useDaily(date, 45)
  const active = useExtras((s) => s.challenges)
  const start = useExtras((s) => s.startChallenge)
  const stop = useExtras((s) => s.stopChallenge)
  const goal = useSettings((s) => s.manual.sleepGoalH) ?? 8
  const today = isoDay(date)
  const states = useMemo(() => active.flatMap((a) => {
        const def = CHALLENGES.find((c) => c.id === a.id)
        return def ? [{ a, s: evalChallenge(def, a.start, today, rows, data?.activities ?? [], goal) }] : []
      }), [active, today, rows, data, goal])
  const free = home ? [] : CHALLENGES.filter((c) => !active.some((a) => a.id === c.id))
  if (home && !states.length) return null
  return (
    <Card title="Herausforderungen">
      {states.length > 0 && (
        <ul className="mb-4 space-y-3">
          {states.map(({ a, s }) => {
            const I = ICON[s.def.icon]
            const c = s.done ? colors.recGreen : s.pct >= s.expected ? colors.strain : colors.recYellow
            return (
              <li key={a.id}>
                <div className="flex items-center gap-2">
                  <I size={18} style={{ color: c }} aria-hidden />
                  <span className="flex-1 text-sm font-semibold">{s.def.title}</span>
                  {s.done ? <Trophy size={16} className="text-rec-yellow" aria-label="geschafft" /> : <span className="text-xs text-label">{s.over ? 'beendet' : `noch ${s.daysLeft} T.`}</span>}
                  <button type="button" onClick={() => stop(a.id)} className="grid h-8 w-8 place-items-center text-label" aria-label={`${s.def.title} beenden`}>
                    <Trash2 size={14} />
                  </button>
                </div>
                <div className="relative mt-1.5 h-2.5 rounded-sm bg-line">
                  <div className="absolute top-[-3px] h-[16px] w-0.5 bg-label/70" style={{ left: `${s.expected * 100}%` }} title="Soll nach Zeit" />
                  <motion.div className="h-full rounded-sm" style={{ background: c }} initial={{ width: 0 }} animate={{ width: `${s.pct * 100}%` }} transition={{ duration: 0.8 }} />
                </div>
                <p className="mt-1 text-xs text-label">
                  <span className="num text-text">{s.def.unit === 'km' || s.def.unit === 'h' ? f1(s.value) : Math.round(s.value)}</span> / {s.def.goal} {s.def.unit} · Tag {s.dayIdx}/{s.def.days}
                  {!s.done && !s.over && (s.pct >= s.expected ? ' · im Soll' : ' · hinter dem Soll')}
                </p>
              </li>
            )
          })}
        </ul>
      )}
      {free.length > 0 && (
        <>
          <p className="label mb-2">Neue Herausforderung</p>
          <div className="grid grid-cols-2 gap-2">
            {free.map((c) => {
              const I = ICON[c.icon]
              return (
                <button key={c.id} type="button" onClick={() => (tick(), start(c.id, today))} className="flex min-h-16 flex-col items-start gap-1 rounded-md border border-dashed border-line p-2.5 text-left active:bg-line/60">
                  <span className="flex items-center gap-1.5 text-[13px] font-semibold">
                    <I size={14} aria-hidden /> {c.title}
                  </span>
                  <span className="text-xs leading-snug text-label">{c.desc}</span>
                </button>
              )
            })}
          </div>
        </>
      )}
    </Card>
  )
}

/** Startseite: nur laufende Herausforderungen */
export const ChallengesHome = () => <Challenges home />

/** Fitness → Ziele: Saisonziel, Herausforderungen, Jahresrückblick */
export function Goals() {
  return (
    <div className="space-y-3">
      <YearReviewButton />
      <GoalCard />
      <Challenges />
    </div>
  )
}
