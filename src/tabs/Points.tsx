import { useMemo } from 'react'
import { motion } from 'framer-motion'
import { Flame, Lock, Swords, Trophy } from 'lucide-react'
import { isoDay } from '../api/intervals'
import { useIntervals, useLeague } from '../api/queries'
import { colors } from '../theme/tokens'
import { Card } from '../components/Card'
import { VerseLine } from '../components/Faith'
import { useUi } from '../store/uiStore'
import { addDaysIso } from '../utils/biometricsEngine'
import { band, LEAGUES, progress, type Rank } from '../utils/rank'

const LEAGUE_HINT = ['unter 2,0 W/kg', 'ab 2,0 W/kg · Fitness 15', 'ab 2,6 W/kg · Fitness 30', 'ab 3,2 W/kg · Fitness 50', 'ab 3,8 W/kg · Fitness 70', 'ab 4,4 W/kg · Fitness 90', 'ab 5,0 W/kg · Fitness 120']

/** Stadion-Silhouette mit Flutlicht */
function Stadium({ color }: { color: string }) {
  return (
    <svg className="pointer-events-none absolute inset-x-0 bottom-0 opacity-25" width="100%" height="70" viewBox="0 0 400 70" preserveAspectRatio="none" aria-hidden>
      <path d="M0 70 L0 40 Q200 10 400 40 L400 70Z" fill={color} opacity="0.5" />
      <path d="M20 70 L20 50 Q200 26 380 50 L380 70Z" fill={color} opacity="0.6" />
      {[30, 370].map((x) => (
        <g key={x}>
          <line x1={x} y1="70" x2={x} y2="8" stroke={color} strokeWidth="2" />
          <rect x={x - 9} y="4" width="18" height="7" rx="2" fill="#fff" />
          <path d={`M${x - 9} 11 L${x - 40} 70 L${x + 40} 70 L${x + 9} 11Z`} fill="#fff" opacity="0.08" />
        </g>
      ))}
    </svg>
  )
}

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

/** Liga: Einschätzung der aktuellen Fitness, dazu Wochenziele, Serien, Verlauf */
export function Points() {
  const date = useUi((s) => s.date)
  const { data } = useIntervals()
  const end = isoDay(date)
  const p = useMemo(() => (data ? progress(data.wellness, data.activities, end) : null), [data, end])
  const lg = useLeague(date)
  const load7 = useMemo(() => (data?.activities ?? []).filter((a) => a.date > addDaysIso(end, -7) && a.date <= end).reduce((s, a) => s + (a.load ?? 0), 0), [data, end])
  const ctl = data?.wellness.filter((w) => w.date <= end && w.ctl != null).at(-1)?.ctl ?? null
  if (!p || ctl == null) return <Card><p className="text-sm text-label">Keine Fitnesspunkte in Intervals.</p></Card>
  const L = lg.now
  const lid = L?.league ?? p.rank.id
  const c = TIER[lid]
  const emb: Rank = { id: lid, name: L?.name ?? p.rank.name, min: 0, motto: '' }
  const trend = L && lg.before ? L.score - lg.before.score : null
  const quests = [
    { t: 'Fitness halten', goal: p.holdLoad, icon: Swords },
    { t: 'Fitness steigern (+2/Woche)', goal: p.gainLoad, icon: Trophy },
  ]
  const maxPath = Math.max(...p.path.map((x) => x.ctl), 1)
  return (
    <div className="space-y-3">
      <div className="relative overflow-hidden rounded-2xl border p-4" style={{ borderColor: `${c}66`, background: `radial-gradient(120% 90% at 85% 0%, ${c}33, transparent 60%), var(--color-card)` }}>
        <Stadium color={c} />
        <div className="relative flex items-center gap-4">
          <motion.div initial={{ scale: 0.6, rotate: -8, opacity: 0 }} animate={{ scale: 1, rotate: 0, opacity: 1 }} transition={{ type: 'spring', stiffness: 160, damping: 12 }}>
            <Emblem r={emb} size={104} />
          </motion.div>
          <div className="min-w-0 flex-1">
            <p className="text-[10px] font-bold tracking-[0.2em]" style={{ color: c }}>
              DEINE LIGA
            </p>
            <h2 className="text-xl leading-tight font-extrabold">{emb.name}</h2>
            {L && (
              <p className="num mt-1 text-2xl">
                {(L.score * 100).toFixed(0)} <span className="text-xs text-label">Wertung</span>
                {trend != null && Math.abs(trend) >= 0.01 && (
                  <span className="ml-2 text-xs" style={{ color: trend > 0 ? colors.recGreen : colors.recRed }}>
                    {trend > 0 ? '▲' : '▼'} {Math.abs(Math.round(trend * 100))} in 4 Wo.
                  </span>
                )}
              </p>
            )}
          </div>
        </div>
        {L && (
          <div className="relative mt-3">
            <div className="h-3 overflow-hidden rounded-full bg-line">
              <motion.div className="h-full rounded-full" style={{ background: `linear-gradient(90deg, ${c}, #fff)`, boxShadow: `0 0 12px ${c}` }} initial={{ width: 0 }} animate={{ width: `${L.pct * 100}%` }} transition={{ duration: 1.1, ease: [0.22, 1, 0.36, 1] }} />
            </div>
            <p className="mt-1 text-right text-[11px] text-label">{L.next ? `noch ${Math.ceil((1 - L.pct) * 100)} bis ${L.next}` : 'Höchste Liga'}</p>
          </div>
        )}
      </div>

      {L && (
        <Card title="So wirst du eingestuft">
          <ul className="space-y-2">
            {L.markers.map((mk) => (
              <li key={mk.k}>
                <div className="flex justify-between text-xs">
                  <span>{mk.name}</span>
                  <span className="num">
                    {mk.k === 'wkg' ? mk.value.toFixed(2).replace('.', ',') : mk.value.toFixed(0)} · <span style={{ color: TIER[Math.floor(Math.min(6.99, mk.score))] }}>{LEAGUES[Math.floor(Math.min(6.99, mk.score))]}</span>
                  </span>
                </div>
                <div className="relative mt-1 h-1.5 rounded-full bg-line">
                  <div className="h-full rounded-full" style={{ width: `${(mk.score / 7) * 100}%`, background: TIER[Math.floor(Math.min(6.99, mk.score))] }} />
                </div>
              </li>
            ))}
          </ul>
          <p className="mt-2 text-[10px] text-label">eFTP, Gewicht, Fitness{lg.measuredVo2 ? ', VO₂max' : ''} · Intervals</p>
        </Card>
      )}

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

      <Card title="Fitnessverlauf">
        <div className={`flex h-24 items-end ${p.path.length > 14 ? 'gap-px' : 'gap-1'}`}>
          {p.path.map((x) => (
            <div key={x.date} className="flex flex-1 flex-col items-center gap-1">
              <div className="w-full rounded-t" style={{ height: `${Math.max(4, (x.ctl / maxPath) * 72)}px`, background: TIER[Math.floor(Math.min(6.99, band(x.ctl, [0, 15, 30, 50, 70, 90, 120, 160])))] }} />
              <span className="text-[8px] text-label">{p.path.length > 14 ? (x.date.slice(5, 7) === '01' ? `'${x.date.slice(2, 4)}` : '') : x.date.slice(5, 7)}</span>
            </div>
          ))}
        </div>
      </Card>

      <VerseLine t="Laufet nun also, daß ihr es ergreifet!" r="1. Korinther 9,24" />
      <Card title="Ligen">
        <ul className="space-y-1.5">
          {LEAGUES.map((name, id) => {
            const cur = id === lid
            const r: Rank = { id, name, min: 0, motto: '' }
            return (
              <li key={name} className={`flex items-center gap-3 rounded-xl px-2 py-1 ${cur ? 'bg-line' : ''}`}>
                <Emblem r={r} size={34} dim={id > lid} />
                <div className="flex-1">
                  <p className={`text-sm ${cur ? 'font-bold' : ''}`}>{name}</p>
                  <p className="text-[10px] text-label">{LEAGUE_HINT[id]}</p>
                </div>
                {id > lid && <Lock size={13} className="text-label" aria-hidden />}
              </li>
            )
          })}
        </ul>
      </Card>
    </div>
  )
}
