import { useState } from 'react'
import { motion } from 'framer-motion'
import { ChevronDown } from 'lucide-react'
import { useStandings, type DomainStanding } from '../api/queries'
import { tick } from '../lib/haptics'
import { useUi } from '../store/uiStore'
import { colors } from '../theme/tokens'
import { DOMAIN_LABEL, LEAGUE_COLORS, tierMin, tierNames, TIERS, type Domain } from '../utils/leagues'

const PINK = '#E86FA8'

/** Stufen-Abzeichen: Schild, Winkel je Unterstufe, Stern ab Stufe 9, Kranz ab 11 */
export function TierBadge({ tier, size = 48, dim = false }: { tier: number; size?: number; dim?: boolean }) {
  const c = LEAGUE_COLORS[tier]
  const chev = (tier % 3) + 1
  return (
    <svg width={size} height={size} viewBox="0 0 100 100" aria-hidden style={{ opacity: dim ? 0.3 : 1 }}>
      <defs>
        <linearGradient id={`tb${tier}`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor={c} />
          <stop offset="1" stopColor={c} stopOpacity="0.45" />
        </linearGradient>
      </defs>
      {tier >= 10 && <circle cx="50" cy="50" r="47" fill="none" stroke={c} strokeOpacity="0.5" strokeWidth="2" strokeDasharray="3 5" />}
      <path d="M50 8 L84 20 V48 C84 70 68 84 50 92 C32 84 16 70 16 48 V20 Z" fill={`url(#tb${tier})`} stroke={c} strokeWidth="3" />
      {/* Stufengruppe: 1–3 Balken oben */}
      {Array.from({ length: Math.floor(tier / 3) + 1 }, (_, i) => (
        <rect key={i} x={33 + i * 9} y="24" width="6" height="10" rx="2" fill="#fff" opacity="0.85" />
      ))}
      {Array.from({ length: chev }, (_, i) => (
        <path key={i} d={`M33 ${70 - i * 11} L50 ${59 - i * 11} L67 ${70 - i * 11}`} fill="none" stroke="#fff" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" />
      ))}
    </svg>
  )
}

function Form({ s }: { s: DomainStanding }) {
  const last = s.matches.slice(-5)
  if (!last.length) return null
  return (
    <div className="flex items-center gap-1">
      {last.map((m) => (
        <span key={m.week} className="grid h-5 w-5 place-items-center rounded text-[9px] font-bold text-bg" style={{ background: m.result === 'S' ? colors.recGreen : m.result === 'U' ? '#9AA2AE' : PINK }} title={`Woche bis ${m.week}`}>
          {m.result}
        </span>
      ))}
      <span className="ml-1 text-[10px] text-label">{s.points} Pkt.</span>
    </div>
  )
}

/** Fortschritt innerhalb der Stufe mit Ab-/Aufstiegszone */
function TierBar({ v, color }: { v: number; color: string }) {
  return (
    <div className="relative h-2 rounded-full bg-line">
      <div className="absolute inset-y-0 left-0 w-[20%] rounded-l-full" style={{ background: PINK, opacity: 0.25 }} />
      <div className="absolute inset-y-0 right-0 w-[20%] rounded-r-full" style={{ background: colors.recGreen, opacity: 0.25 }} />
      <motion.div className="absolute inset-y-0 left-0 rounded-full" style={{ background: color }} initial={{ width: 0 }} animate={{ width: `${Math.max(3, v * 10)}%` }} transition={{ duration: 0.9 }} />
    </div>
  )
}

/** Liga-Karte eines Bereichs (aufklappbar: Bausteine + Stufenleiter) */
export function LeagueCard({ d, big = false }: { d: Domain; big?: boolean }) {
  const date = useUi((s) => s.date)
  const all = useStandings(date)
  const [open, setOpen] = useState(false)
  const s = all?.[d]
  if (!s?.now) return null
  const n = s.now
  const c = LEAGUE_COLORS[n.league]
  const delta = s.week ? n.score - s.week.score : null
  const names = tierNames(d)
  return (
    <div className="card overflow-hidden" style={{ background: `radial-gradient(120% 100% at 100% 0%, ${c}22, transparent 60%), var(--color-card)` }}>
      <button type="button" onClick={() => (tick(), setOpen(!open))} className="flex w-full items-center gap-3 p-3 text-left" aria-expanded={open}>
        <TierBadge tier={n.league} size={big ? 64 : 48} />
        <div className="min-w-0 flex-1">
          <p className="text-[10px] font-bold tracking-[0.14em] text-label uppercase">Liga · {DOMAIN_LABEL[d]}</p>
          <p className={`${big ? 'text-lg' : 'text-[15px]'} leading-tight font-bold`}>{n.name}</p>
          <div className="mt-1 flex items-center gap-2 text-[11px]">
            <span className="num">{n.score.toFixed(1).replace('.', ',')}</span>
            {delta != null && Math.abs(delta) >= 0.1 && (
              <span style={{ color: delta > 0 ? colors.recGreen : PINK }}>
                {delta > 0 ? '▲' : '▼'} {Math.abs(delta).toFixed(1).replace('.', ',')}
              </span>
            )}
            {n.zone !== 'mid' && <span className="rounded px-1.5 py-px text-[9px] font-semibold" style={{ background: (n.zone === 'up' ? colors.recGreen : PINK) + '33', color: n.zone === 'up' ? colors.recGreen : PINK }}>{n.zone === 'up' ? 'Aufstieg nah' : 'Abstiegszone'}</span>}
          </div>
        </div>
        <ChevronDown size={16} className={`text-label transition-transform ${open ? 'rotate-180' : ''}`} aria-hidden />
      </button>
      <div className="px-3 pb-3">
        <TierBar v={n.inLeague} color={c} />
        <div className="mt-1.5 flex items-center justify-between">
          <Form s={s} />
          <span className="text-[10px] text-label">{n.league < TIERS - 1 ? `nächste: ${names[n.league + 1]}` : 'höchste Stufe'}</span>
        </div>
      </div>
      {open && (
        <div className="space-y-3 border-t border-line px-3 py-3">
          <ul className="space-y-1.5">
            {n.parts.map((p) => (
              <li key={p.k}>
                <div className="flex justify-between text-[11px]">
                  <span className="text-label">{p.label}</span>
                  <span className="num">{p.raw}</span>
                </div>
                <div className="mt-0.5 h-1 rounded-full bg-line">
                  <div className="h-full rounded-full" style={{ width: `${Math.max(2, Math.min(1, Math.max(0, p.v)) * 100)}%`, background: c }} />
                </div>
              </li>
            ))}
          </ul>
          <ol className="grid grid-cols-2 gap-x-3 gap-y-1">
            {names.map((nm, i) => (
              <li key={nm} className={`flex items-center gap-1.5 rounded-md px-1 text-[10px] ${i === n.league ? 'bg-line font-bold' : i > n.league ? 'text-label' : ''}`}>
                <TierBadge tier={i} size={16} dim={i > n.league} />
                <span className="truncate">{nm}</span>
                <span className="ml-auto text-label">{Math.round(tierMin(i))}</span>
              </li>
            ))}
          </ol>
          <p className="text-[10px] text-label">Wertung aus 28 Tagen · Spieltag = Woche gegen Vorwoche (S ≥ +1, N ≤ −1)</p>
        </div>
      )}
    </div>
  )
}

/** Übersicht aller Ligen (kompakt) */
export function LeagueTable() {
  const date = useUi((s) => s.date)
  const all = useStandings(date)
  if (!all) return null
  const ds: Domain[] = ['run', 'ride', 'training', 'recovery', 'sleep']
  return (
    <div className="card p-3">
      <p className="label mb-2">Alle Ligen</p>
      <ul className="space-y-1.5">
        {ds.map((d) => {
          const s = all[d]
          if (!s.now) return null
          const delta = s.week ? s.now.score - s.week.score : 0
          return (
            <li key={d} className="flex items-center gap-2">
              <TierBadge tier={s.now.league} size={26} />
              <div className="min-w-0 flex-1">
                <p className="text-[10px] text-label">{DOMAIN_LABEL[d]}</p>
                <p className="truncate text-xs font-semibold">{s.now.name}</p>
              </div>
              <span className="num text-xs">{Math.round(s.now.score)}</span>
              <span className="w-8 text-right text-[10px]" style={{ color: delta > 0.1 ? colors.recGreen : delta < -0.1 ? PINK : undefined }}>
                {delta > 0.1 ? '▲' : delta < -0.1 ? '▼' : '•'}
              </span>
            </li>
          )
        })}
      </ul>
    </div>
  )
}

/** Saisontabelle: Spieltage der letzten 10 Wochen je Bereich (S 3 · U 1 · N 0) */
export function SeasonTable() {
  const date = useUi((s) => s.date)
  const all = useStandings(date)
  if (!all) return null
  const rows = (['fitness', 'run', 'ride', 'training', 'recovery', 'sleep'] as Domain[])
    .map((d) => all[d])
    .filter((s) => s.now && s.matches.length)
    .map((s) => ({ s, w: s.matches.filter((m) => m.result === 'S').length, u: s.matches.filter((m) => m.result === 'U').length, n: s.matches.filter((m) => m.result === 'N').length }))
    .sort((a, b) => b.s.points - a.s.points || b.w - a.w)
  if (!rows.length) return null
  return (
    <div className="card p-3">
      <div className="mb-2 flex items-baseline justify-between">
        <p className="label">Saisontabelle</p>
        <p className="text-[10px] text-label">10 Spieltage · Woche gegen Vorwoche</p>
      </div>
      <table className="w-full text-xs">
        <thead>
          <tr className="text-[10px] text-label">
            <th className="w-5 text-left font-normal">#</th>
            <th className="text-left font-normal">Bereich</th>
            <th className="w-6 font-normal">S</th>
            <th className="w-6 font-normal">U</th>
            <th className="w-6 font-normal">N</th>
            <th className="w-8 text-right font-normal">Pkt</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={r.s.d} className={i === 0 ? 'font-semibold' : ''}>
              <td className="num py-1 text-label">{i + 1}</td>
              <td className="py-1">
                <span className="inline-flex items-center gap-1.5">
                  <TierBadge tier={r.s.now!.league} size={16} />
                  {DOMAIN_LABEL[r.s.d]}
                </span>
              </td>
              <td className="num text-center">{r.w}</td>
              <td className="num text-center">{r.u}</td>
              <td className="num text-center">{r.n}</td>
              <td className="num text-right">{r.s.points}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
