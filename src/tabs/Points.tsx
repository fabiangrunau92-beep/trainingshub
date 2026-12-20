import { useMemo } from 'react'
import { motion } from 'framer-motion'
import { Flame, Lock, Swords, Trophy } from 'lucide-react'
import { isoDay } from '../api/intervals'
import { useIntervals } from '../api/queries'
import { Card } from '../components/Card'
import { useUi } from '../store/uiStore'
import { addDaysIso } from '../utils/biometricsEngine'
import { progress, RANKS, type Rank } from '../utils/rank'

const TIER = ['#8A94A6', '#6BC3D3', '#4CC38A', '#4E9FE0', '#A98BE8', '#E3B05F', '#E26A5E']
const de1 = (v: number) => v.toFixed(1).replace('.', ',')

/** Rang-Emblem: Schild mit Winkeln je Stufe, Glanz ab Elite */
export function Emblem({ r, size = 96, dim = false }: { r: Rank; size?: number; dim?: boolean }) {
  const c = TIER[r.id]
  const gid = `em${r.id}${size}`
  return (
    <svg width={size} height={size} viewBox="0 0 100 100" aria-hidden style={{ opacity: dim ? 0.35 : 1 }}>
      <defs>
        <linearGradient id={gid} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor={c} stopOpacity="0.95" />
          <stop offset="1" stopColor={c} stopOpacity="0.35" />
        </linearGradient>
      </defs>
      {r.id >= 5 && <circle cx="50" cy="50" r="47" fill="none" stroke={c} strokeOpacity="0.35" strokeWidth="2" strokeDasharray="4 5" />}
      <path d="M50 8 L84 20 V48 C84 70 68 84 50 92 C32 84 16 70 16 48 V20 Z" fill={`url(#${gid})`} stroke={c} strokeWidth="2.5" />
      <path d="M50 16 L76 25 V48 C76 65 64 76 50 83 C36 76 24 65 24 48 V25 Z" fill="none" stroke="#fff" strokeOpacity="0.25" strokeWidth="1.5" />
      {Array.from({ length: Math.min(r.id + 1, 4) }, (_, i) => (
        <path key={i} d={`M33 ${62 - i * 10} L50 ${52 - i * 10} L67 ${62 - i * 10}`} fill="none" stroke="#fff" strokeWidth="4.5" strokeLinecap="round" strokeLinejoin="round" />
      ))}
      {r.id >= 4 && <path d="M50 18 l3 6 6.5 .8 -4.8 4.4 1.3 6.4 -6-3.3 -6 3.3 1.3-6.4 -4.8-4.4 6.5-.8z" fill="#fff" />}
    </svg>
  )
}

/** Fitnesspunkte als Spiel: Status-Stufen aus CTL, Wochenziele, Serien */
export function Points() {
  const date = useUi((s) => s.date)
  const { data } = useIntervals()
  const end = isoDay(date)
  const p = useMemo(() => (data ? progress(data.wellness, data.activities, end) : null), [data, end])
  const load7 = useMemo(() => (data?.activities ?? []).filter((a) => a.date > addDaysIso(end, -7) && a.date <= end).reduce((s, a) => s + (a.load ?? 0), 0), [data, end])
  const ctl = data?.wellness.filter((w) => w.date <= end && w.ctl != null).at(-1)?.ctl ?? null
  if (!p || ctl == null) return <Card><p className="text-sm text-label">Keine Fitnesspunkte in Intervals.</p></Card>
  const c = TIER[p.rank.id]
  const quests = [
    { t: 'Punkte halten', goal: p.holdLoad, icon: Swords },
    { t: 'Aufsteigen (+2/Woche)', goal: p.gainLoad, icon: Trophy },
  ]
  const maxPath = Math.max(...p.path.map((x) => x.ctl), 1)
  return (
    <div className="space-y-3">
      <div className="relative overflow-hidden rounded-2xl border p-4" style={{ borderColor: `${c}66`, background: `radial-gradient(120% 90% at 85% 0%, ${c}33, transparent 60%), var(--color-card)` }}>
        <div className="flex items-center gap-4">
          <motion.div initial={{ scale: 0.6, rotate: -8, opacity: 0 }} animate={{ scale: 1, rotate: 0, opacity: 1 }} transition={{ type: 'spring', stiffness: 160, damping: 12 }}>
            <Emblem r={p.rank} size={104} />
          </motion.div>
          <div className="min-w-0 flex-1">
            <p className="text-[10px] font-bold tracking-[0.2em]" style={{ color: c }}>
              STUFE {p.rank.id + 1} / {RANKS.length}
            </p>
            <h2 className="text-xl leading-tight font-extrabold">{p.rank.name}</h2>
            <p className="text-xs text-label">{p.rank.motto}</p>
            <p className="num mt-1 text-2xl">
              {de1(ctl)} <span className="text-xs text-label">Punkte</span>
            </p>
          </div>
        </div>
        <div className="mt-3">
          <div className="h-3 overflow-hidden rounded-full bg-line">
            <motion.div className="h-full rounded-full" style={{ background: `linear-gradient(90deg, ${c}, #fff)`, boxShadow: `0 0 12px ${c}` }} initial={{ width: 0 }} animate={{ width: `${p.pct * 100}%` }} transition={{ duration: 1.1, ease: [0.22, 1, 0.36, 1] }} />
          </div>
          <div className="mt-1 flex justify-between text-[11px] text-label">
            <span>{p.rank.min}</span>
            <span>{p.next ? `noch ${de1(p.toNext ?? 0)} bis ${p.next.name}${p.etaWeeks ? ` · ~${p.etaWeeks} Wo.` : ''}` : 'Höchste Stufe'}</span>
            <span>{p.next?.min ?? '∞'}</span>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-3 gap-2">
        <div className="rounded-xl border border-line p-2 text-center">
          <Flame size={16} className="mx-auto" style={{ color: '#E3B05F' }} aria-hidden />
          <p className="num text-lg">{p.dayStreak}</p>
          <p className="text-[10px] text-label">Tage in Folge</p>
        </div>
        <div className="rounded-xl border border-line p-2 text-center">
          <Flame size={16} className="mx-auto" style={{ color: '#E26A5E' }} aria-hidden />
          <p className="num text-lg">{p.weekStreak}</p>
          <p className="text-[10px] text-label">Wochen ≥ 3 Einheiten</p>
        </div>
        <div className="rounded-xl border border-line p-2 text-center">
          <Trophy size={16} className="mx-auto" style={{ color: TIER[p.bestRank.id] }} aria-hidden />
          <p className="num text-lg">{de1(p.best)}</p>
          <p className="text-[10px] text-label">Höchste Form · {p.bestDate.slice(5, 7)}/{p.bestDate.slice(2, 4)}</p>
        </div>
      </div>

      <Card title="Wochen-Quests">
        <ul className="space-y-2.5">
          {quests.map((q) => {
            const done = Math.min(1, load7 / Math.max(1, q.goal))
            const I = q.icon
            return (
              <li key={q.t}>
                <div className="flex items-center justify-between text-xs">
                  <span className="flex items-center gap-1.5 font-semibold">
                    <I size={13} style={{ color: c }} aria-hidden /> {q.t}
                  </span>
                  <span className="num text-label">
                    {Math.round(load7)} / {q.goal} Last
                  </span>
                </div>
                <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-line">
                  <motion.div className="h-full rounded-full" style={{ background: done >= 1 ? '#4CC38A' : c }} initial={{ width: 0 }} animate={{ width: `${done * 100}%` }} transition={{ duration: 0.8 }} />
                </div>
              </li>
            )
          })}
        </ul>
        <p className="mt-2 text-[10px] text-label">Letzte 7 Tage · Intervals</p>
      </Card>

      <Card title="Aufstiegsweg">
        <div className={`flex h-24 items-end ${p.path.length > 14 ? 'gap-px' : 'gap-1'}`}>
          {p.path.map((x) => (
            <div key={x.date} className="flex flex-1 flex-col items-center gap-1">
              <div className="w-full rounded-t" style={{ height: `${Math.max(4, (x.ctl / maxPath) * 72)}px`, background: TIER[RANKS.findLast((r) => x.ctl >= r.min)?.id ?? 0] }} />
              <span className="text-[8px] text-label">{p.path.length > 14 ? (x.date.slice(5, 7) === '01' ? `'${x.date.slice(2, 4)}` : '') : x.date.slice(5, 7)}</span>
            </div>
          ))}
        </div>
      </Card>

      <Card title="Stufen">
        <ul className="space-y-1.5">
          {RANKS.map((r) => {
            const reached = ctl >= r.min
            const cur = r.id === p.rank.id
            return (
              <li key={r.id} className={`flex items-center gap-3 rounded-xl px-2 py-1 ${cur ? 'bg-line' : ''}`}>
                <Emblem r={r} size={34} dim={!reached} />
                <div className="flex-1">
                  <p className={`text-sm ${cur ? 'font-bold' : ''}`}>{r.name}</p>
                  <p className="text-[10px] text-label">ab {r.min} Punkten</p>
                </div>
                {!reached && <Lock size={13} className="text-label" aria-hidden />}
              </li>
            )
          })}
        </ul>
      </Card>
    </div>
  )
}
