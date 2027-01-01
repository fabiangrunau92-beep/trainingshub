import { useMemo, useState } from 'react'
import { motion } from 'framer-motion'
import { Bike, Flame, Footprints, HeartPulse, Moon, Trash2, Trophy } from 'lucide-react'
import { isoDay } from '../../api/intervals'
import { useBody, useDaily, useIntervals } from '../../api/queries'
import { useToday } from '../../lib/clock'
import { tick } from '../../lib/haptics'
import { useExtras, type Goal, type GoalKind } from '../../store/extrasStore'
import { useSettings } from '../../store/settingsStore'
import { useUi } from '../../store/uiStore'
import { alpha, colors } from '../../theme/tokens'
import { CHALLENGES, evalChallenge, type ChallengeDef } from '../../utils/challenges'
import { ctlAtStart, GOAL_GROUPS, GOAL_LABEL, isEvent, planGoal, planVolume, planWeight } from '../../utils/goal'
import { lastWeight } from '../../utils/fitness'
import { parseNum, within } from '../../utils/num'
import { SPORT_RE } from '../../utils/sport'
import { Card } from '../Card'
import { useCtl } from './hooks'

const f1 = (v: number) => v.toFixed(1).replace('.', ',')
const ST: Record<string, string> = { done: colors.recGreen, ok: colors.recGreen, behind: colors.recYellow, far: colors.recRed, steep: colors.recRed, taper: colors.strain, over: colors.label }

function GoalForm({ onDone }: { onDone: () => void }) {
  const add = useExtras((s) => s.addGoal)
  const [kind, setKind] = useState<GoalKind>('m')
  const [when, setWhen] = useState('')
  const [title, setTitle] = useState('')
  const [km, setKm] = useState('')
  const [kg, setKg] = useState('')
  // ein neues Ziel beginnt heute, auch wenn gerade ein anderer Tag angezeigt wird
  const today = isoDay(useToday())
  const kgV = parseNum(kg)
  const needKm = kind === 'ultra' || kind === 'rideUltra' || kind === 'kmRun' || kind === 'kmRide'
  const ok = when >= today && (!needKm || +km > 0) && (kind !== 'weight' || within(kgV, [30, 250]))
  return (
    <div className="space-y-2">
      <div className="space-y-1.5">
        {GOAL_GROUPS.map(([g, ks]) => (
          <div key={g}>
            <p className="label mb-1">{g}</p>
            <div className="flex flex-wrap gap-1">
              {ks.map((k) => (
                <button key={k} type="button" onClick={() => (tick(), setKind(k))} className={`min-h-9 rounded-md border px-2.5 text-xs font-semibold ${kind === k ? 'border-text bg-text text-bg' : 'border-line text-label'}`}>
                  {GOAL_LABEL[k]}
                </button>
              ))}
            </div>
          </div>
        ))}
      </div>
      {needKm && (
        <input inputMode="numeric" value={km} onChange={(e) => setKm(e.target.value.replace(/[^0-9]/g, ''))} placeholder={kind === 'ultra' ? 'Distanz in km, z. B. 100' : kind === 'rideUltra' ? 'Distanz in km, z. B. 300' : 'Kilometer, z. B. 5000'} className="min-h-11 w-full rounded-md border border-line bg-bg px-3 text-sm" aria-label="Kilometer" />
      )}
      {kind === 'weight' && <input inputMode="decimal" value={kg} onChange={(e) => setKg(e.target.value)} placeholder="Zielgewicht in kg" className="min-h-11 w-full rounded-md border border-line bg-bg px-3 text-sm" aria-label="Zielgewicht" />}
      <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Name, z. B. Rennsteiglauf" maxLength={40} className="min-h-11 w-full rounded-md border border-line bg-bg px-3 text-sm" aria-label="Name des Ziels" />
      <label className="block text-xs text-label">
        {isEvent(kind) ? 'Datum des Events' : 'bis wann'}
        <input type="date" value={when} min={today} onChange={(e) => setWhen(e.target.value)} className="mt-1 min-h-11 w-full rounded-md border border-line bg-bg px-3 text-sm text-text" aria-label="Datum" />
      </label>
      <button
        type="button"
        disabled={!ok}
        onClick={() => {
          tick()
          add({ kind, date: when, name: title.trim() || (needKm ? `${GOAL_LABEL[kind].replace(' bis …', '')} ${km} km` : GOAL_LABEL[kind]), km: needKm ? +km : undefined, kg: kind === 'weight' ? (kgV ?? undefined) : undefined, start: today })
          onDone()
        }}
        className="min-h-11 w-full rounded-md bg-text text-sm font-semibold text-bg disabled:opacity-40"
      >
        Ziel hinzufügen
      </button>
    </div>
  )
}

function Progress({ pct, proj, c }: { pct: number; proj?: number; c: string }) {
  return (
    <div className="relative mt-2 h-2.5 rounded-sm bg-line">
      {proj != null && <div className="absolute inset-y-0 left-0 rounded-sm opacity-35" style={{ width: `${Math.min(1, proj) * 100}%`, background: c }} />}
      <motion.div className="absolute inset-y-0 left-0 rounded-sm" style={{ background: c }} initial={{ width: 0 }} animate={{ width: `${Math.min(1, pct) * 100}%` }} transition={{ duration: 0.8 }} />
    </div>
  )
}

function GoalItem({ g }: { g: Goal }) {
  const date = useUi((s) => s.date)
  const remove = useExtras((s) => s.removeGoal)
  const { ctl, ctl14 } = useCtl(date)
  const { data } = useIntervals()
  const b = useBody(date)
  const today = isoDay(date)
  const days = Math.max(0, Math.ceil((Date.parse(g.date) - Date.parse(today)) / 86400000))
  let body: React.ReactNode = null
  let c: string = colors.recGreen
  if (isEvent(g.kind) && ctl != null) {
    const ctl0 = g.start && data ? ctlAtStart(data.wellness, g.start) : null
    const p = planGoal(g.kind, g.date, today, ctl, ctl14, g.km, ctl0)
    c = ST[p.status]
    body = (
      <>
        <Progress pct={ctl / p.target} proj={p.status === 'over' ? undefined : p.projected / p.target} c={c} />
        <div className="mt-1 flex justify-between text-xs text-label">
          <span>Fitness <span className="num text-text">{Math.round(ctl)}</span></span>
          <span>{p.status !== 'over' && p.status !== 'taper' && <>Prognose <span className="num text-text">{Math.round(p.projected)}</span> · </>}Ziel <span className="num text-text">{p.target}</span></span>
        </div>
        <p className="mt-1.5 text-[13px] font-semibold" style={{ color: c }}>{p.text}</p>
      </>
    )
  } else if ((g.kind === 'kmRun' || g.kind === 'kmRide') && data && g.km) {
    const re = g.kind === 'kmRun' ? SPORT_RE.run : SPORT_RE.ride
    const start = g.start ?? today
    const acts = data.activities.filter((a) => re.test(a.type))
    const done = acts.filter((a) => a.date >= start && a.date <= (g.date < today ? g.date : today)).reduce((s, a) => s + (a.distanceM ?? 0), 0) / 1000
    const from28 = new Date(Date.parse(today) - 27 * 86400000).toISOString().slice(0, 10)
    const last28 = acts.filter((a) => a.date >= from28 && a.date <= today).reduce((s, a) => s + (a.distanceM ?? 0), 0) / 1000
    const p = planVolume(g.km, g.date, today, done, last28)
    c = ST[p.status]
    body = (
      <>
        <Progress pct={done / g.km} c={c} />
        <div className="mt-1 flex justify-between text-xs text-label">
          <span><span className="num text-text">{Math.round(done).toLocaleString('de-DE')}</span> / {g.km.toLocaleString('de-DE')} km</span>
          <span>seit {start.split('-').reverse().join('.')}</span>
        </div>
        <p className="mt-1.5 text-[13px] font-semibold" style={{ color: c }}>{p.text}</p>
      </>
    )
  } else if (g.kind === 'weight' && g.kg && b?.weight) {
    const p = planWeight(b.weight, g.kg, g.date, today, g.start && data ? lastWeight(data.wellness, g.start) : null)
    c = p.safe ? colors.recGreen : colors.recYellow
    body = (
      <>
        <div className="mt-2 flex items-baseline gap-2">
          <span className="num text-xl">{f1(b.weight)}</span>
          <span className="text-xs text-label">→ {f1(g.kg)} kg</span>
        </div>
        <p className="mt-1 text-[13px] font-semibold" style={{ color: c }}>{p.text}</p>
      </>
    )
  }
  return (
    <li className="rounded-md border border-line p-3">
      <div className="flex items-start gap-2.5">
        <div className="grid h-11 w-11 shrink-0 place-items-center rounded-md" style={{ background: alpha(c, 13), color: c }}>
          <span className="num text-base leading-none">{days}</span>
          <span className="text-[12px] leading-none">Tage</span>
        </div>
        <div className="min-w-0 flex-1">
          <p className="truncate text-[15px] leading-tight font-bold">{g.name}</p>
          <p className="text-xs text-label">
            {GOAL_LABEL[g.kind].replace(' bis …', '')} · {g.date.split('-').reverse().join('.')}
          </p>
        </div>
        <button type="button" onClick={() => g.id && remove(g.id)} className="grid h-9 w-9 place-items-center text-label" aria-label="Ziel löschen">
          <Trash2 size={15} />
        </button>
      </div>
      {body}
    </li>
  )
}

function GoalCard() {
  const goals = useExtras((s) => s.goals)
  const [adding, setAdding] = useState(false)
  return (
    <Card title="Ziele" action={!adding ? <button type="button" onClick={() => setAdding(true)} className="text-xs font-semibold text-strain">+ Ziel</button> : undefined}>
      {goals.length === 0 && !adding && <p className="text-[13px] leading-snug text-label">Marathon, Ultra, Rad-Kilometer oder Zielgewicht – die App rechnet rückwärts, was bis dahin nötig ist.</p>}
      {goals.length > 0 && (
        <ul className="mb-3 space-y-2">
          {goals.map((g) => (
            <GoalItem key={g.id ?? g.name} g={g} />
          ))}
        </ul>
      )}
      {adding ? <GoalForm onDone={() => setAdding(false)} /> : null}
    </Card>
  )
}

const ICON: Record<ChallengeDef['icon'], typeof Moon> = { moon: Moon, run: Footprints, ride: Bike, flame: Flame, steps: Footprints, heart: HeartPulse }

function Challenges({ home = false }: { home?: boolean }) {
  const date = useUi((s) => s.date)
  const { data } = useIntervals()
  const active = useExtras((s) => s.challenges)
  // ab dem Start der ältesten Herausforderung, sonst verlieren beendete ihr Ergebnis
  const first = active.reduce<string | null>((m, a) => (!m || a.start < m ? a.start : m), null)
  const span = first ? Math.ceil((Date.parse(isoDay(date)) - Date.parse(first)) / 86400000) + 1 : 0
  const rows = useDaily(date, Math.min(730, Math.max(45, span)))
  const realToday = isoDay(useToday())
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
                <button key={c.id} type="button" onClick={() => (tick(), start(c.id, realToday))} className="flex min-h-16 flex-col items-start gap-1 rounded-md border border-dashed border-line p-2.5 text-left active:bg-line/60">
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

/** Fitness → Stand: Ziele mit Datum, Herausforderungen unter „Mehr dazu“ */
export const Goals = ({ part }: { part: 'goals' | 'challenges' }) => (part === 'goals' ? <GoalCard /> : <Challenges />)
