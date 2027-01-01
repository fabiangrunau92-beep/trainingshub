import { useState, type ReactNode } from 'react'
import { motion } from 'framer-motion'
import { ChevronRight } from 'lucide-react'
import { Sheet } from './Sheet'
import { useStandings, type DomainStanding } from '../api/queries'
import { tick } from '../lib/haptics'
import { useExtras } from '../store/extrasStore'
import { useUi } from '../store/uiStore'
import { LINE, MITER, alpha, colors, ui } from '../theme/tokens'
import { DOMAIN_LABEL, LEAGUE_COLORS, nextSteps, tierMin, tierNames, TIERS, type Domain } from '../utils/leagues'

const PINK = colors.recRed
/** Krank oder verletzt eingetragen: Ein Minus ist dann zu erwarten und wird nicht als Warnung gezeigt */
const useSparing = () => useExtras((s) => s.phase?.kind === 'sick' || s.phase?.kind === 'injured')

/** Stufen-Abzeichen: Schild, Winkel je Unterstufe, Stern ab Stufe 9, Kranz ab 11 */
export function TierBadge({ tier, size = 48, dim = false }: { tier: number; size?: number; dim?: boolean }) {
  const c = ui(LEAGUE_COLORS[tier])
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
        <span key={m.week} className="grid h-5 w-5 place-items-center rounded text-[12px] font-bold text-bg" style={{ background: m.result === 'S' ? colors.recGreen : m.result === 'U' ? colors.label : PINK }} title={`Woche bis ${m.week}`}>
          {m.result === 'S' ? '▲' : m.result === 'U' ? '●' : '▼'}
        </span>
      ))}
      <span className="ml-1 text-[12px] whitespace-nowrap text-label">{s.points} Pkt.</span>
    </div>
  )
}

/** Fortschritt innerhalb der Stufe (XP-Leiste) */
function TierBar({ v, color, h = 8 }: { v: number; color: string; h?: number }) {
  return (
    <div className="relative overflow-hidden rounded-sm bg-line" style={{ height: h }}>
      <motion.div className="absolute inset-y-0 left-0" style={{ background: `linear-gradient(90deg, ${alpha(color, 67)}, ${color})`, boxShadow: `0 0 10px ${color}` }} initial={{ width: 0 }} animate={{ width: `${Math.max(3, v * 10)}%` }} transition={{ duration: 0.9, ease: [0.22, 1, 0.36, 1] }} />
      {Array.from({ length: 9 }, (_, i) => (
        <div key={i} className="absolute inset-y-0 w-px bg-bg/60" style={{ left: `${(i + 1) * 10}%` }} />
      ))}
    </div>
  )
}

const f1 = (v: number) => v.toFixed(1).replace('.', ',')

/** Liga-Karte: tippen öffnet die Detailansicht */
export function LeagueCard({ d, big = false, figure }: { d: Domain; big?: boolean; figure?: ReactNode }) {
  const date = useUi((s) => s.date)
  const all = useStandings(date)
  const [open, setOpen] = useState(false)
  const spare = useSparing()
  const s = all?.[d]
  if (!s?.now) return null
  const n = s.now
  const c = ui(LEAGUE_COLORS[n.league])
  const delta = s.week ? n.score - s.week.score : null
  const names = tierNames(d)
  const toNext = n.league < TIERS - 1 ? tierMin(n.league + 1) - n.score : 0
  return (
    <>
      <button
        type="button"
        onClick={() => (tick(), setOpen(true))}
        className="card relative block w-full overflow-hidden p-3 text-left active:scale-[0.99]"
        style={{ background: `linear-gradient(135deg, ${alpha(c, 19)}, transparent 55%), var(--color-card)`, borderColor: alpha(c, 33) }}
        aria-label={`Rang ${DOMAIN_LABEL[d]}: ${n.name}, Details öffnen`}
      >
        <div className="flex items-center gap-3">
          <motion.div initial={{ scale: 0.7, rotate: -10 }} animate={{ scale: 1, rotate: 0 }} transition={{ type: 'spring', stiffness: 180, damping: 12 }} style={{ filter: `drop-shadow(0 0 10px ${alpha(c, 53)})` }}>
            {figure ?? <TierBadge tier={n.league} size={big ? 68 : 52} />}
          </motion.div>
          <div className="min-w-0 flex-1">
            <p className="text-[12px] font-bold tracking-[0.14em] uppercase" style={{ color: c }}>
              {figure ? '' : `${DOMAIN_LABEL[d]} · `}Stufe {n.league + 1}/{TIERS}
            </p>
            <p className={`${big ? 'text-lg' : 'truncate text-[15px]'} leading-tight font-extrabold`}>{n.name}</p>
            <div className="mt-0.5 flex items-center gap-2 text-xs">
              <span className="num">{f1(n.score)} Pkt.</span>
              {delta != null && Math.abs(delta) >= 0.1 && (
                <span className="num" style={{ color: delta > 0 ? colors.recGreen : spare ? colors.label : PINK }}>
                  {delta > 0 ? '▲' : '▼'} {f1(Math.abs(delta))}
                </span>
              )}
              {spare && d === 'fitness' ? <span className="text-label">Auskurieren geht vor</span> : n.zone !== 'mid' && !(spare && n.zone === 'down') && (
                <span className="rounded-sm px-1.5 py-px text-[12px] font-semibold" style={{ background: alpha(n.zone === 'up' ? colors.recGreen : PINK, 20), color: n.zone === 'up' ? colors.recGreen : PINK }}>
                  {n.zone === 'up' ? 'Nächste Stufe nah' : 'Stufe wackelt'}
                </span>
              )}
            </div>
          </div>
          <ChevronRight size={16} className="text-label" aria-hidden />
        </div>
        <div className="mt-2.5">
          <TierBar v={n.inLeague} color={c} />
          <div className="mt-1.5 flex flex-wrap items-center justify-between gap-x-2 gap-y-1">
            <Form s={s} />
            <span className="num ml-auto text-right text-[12px] text-label">{n.league < TIERS - 1 ? `noch ${f1(toNext)} bis ${names[n.league + 1]}` : 'höchste Stufe'}</span>
          </div>
        </div>
      </button>
      <Sheet open={open} onClose={() => setOpen(false)} title={`Rang · ${DOMAIN_LABEL[d]}`}>
        {open && <LeagueDetail s={s} />}
      </Sheet>
    </>
  )
}

/** Detailansicht: Abzeichen, XP, Verlauf, Werte wie Spieler-Attribute, Stufenleiter */
function LeagueDetail({ s }: { s: DomainStanding }) {
  const n = s.now!
  const c = ui(LEAGUE_COLORS[n.league])
  const names = tierNames(s.d)
  const hist = s.history
  const lo = Math.max(0, Math.min(...hist.map((h) => h.score), n.score) - 4)
  const hi = Math.min(100, Math.max(...hist.map((h) => h.score), n.score) + 4)
  const W = 300
  const H = 100
  const PW = W - 44
  const x = (i: number) => 4 + (i / Math.max(1, hist.length - 1)) * (PW - 8)
  const y = (v: number) => 6 + (H - 12) - ((v - lo) / (hi - lo || 1)) * (H - 12)
  const bands = Array.from({ length: TIERS }, (_, i) => ({ i, a: tierMin(i), b: i < TIERS - 1 ? tierMin(i + 1) : 100 })).filter((t) => t.b > lo && t.a < hi)
  const path = hist.map((h, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(h.score).toFixed(1)}`).join(' ')
  // größter Hebel = meiste noch fehlende Punkte
  const steps = nextSteps(n, s.d)
  const kind = useExtras((x) => x.phase?.kind)
  const spare = kind === 'sick' || kind === 'injured' ? kind : null
  const room = (p: (typeof n.parts)[number]) => (1 - Math.max(0, Math.min(1, p.v))) * p.w
  const weakest = [...n.parts].sort((a, b) => room(b) - room(a))[0]
  return (
    <div className="space-y-4">
      <div className="relative -mx-4 -mt-4 flex flex-col items-center overflow-hidden px-4 pt-6 pb-4" style={{ background: `radial-gradient(70% 90% at 50% 0%, ${alpha(c, 33)}, transparent 70%)` }}>
        <motion.div initial={{ scale: 0.4, rotate: -20, opacity: 0 }} animate={{ scale: 1, rotate: 0, opacity: 1 }} transition={{ type: 'spring', stiffness: 140, damping: 10 }} style={{ filter: `drop-shadow(0 0 18px ${c})` }}>
          <TierBadge tier={n.league} size={110} />
        </motion.div>
        <p className="mt-2 text-xl font-extrabold">{n.name}</p>
        <p className="text-xs text-label">
          Stufe {n.league + 1} von {TIERS} · <span className="num text-text">{f1(n.score)}</span> von 100 Punkten
        </p>
        <div className="mt-3 w-full">
          <TierBar v={n.inLeague} color={c} h={10} />
          <div className="mt-1 flex justify-between text-[12px] text-label">
            <span>{names[n.league]}</span>
            <span>{n.league < TIERS - 1 ? names[n.league + 1] : '★'}</span>
          </div>
        </div>
      </div>

      {hist.length > 2 && (
        <div>
          <p className="label mb-1.5">Verlauf 13 Wochen</p>
          <svg viewBox={`0 0 ${W} ${H + 14}`} className="w-full" aria-label="Punkteverlauf">
            {bands.map((t) => {
              const y1 = y(Math.min(hi, t.b))
              const y2 = y(Math.max(lo, t.a))
              return (
                <g key={t.i}>
                  <rect x={0} y={y1} width={PW} height={Math.max(0, y2 - y1)} fill={ui(LEAGUE_COLORS[t.i])} opacity={t.i === n.league ? 0.16 : t.i % 2 ? 0.05 : 0.09} />
                  {y2 - y1 >= 9 && (
                    <text x={PW + 6} y={(y1 + y2) / 2 + 3} fontSize="8.5" fontWeight={t.i === n.league ? 700 : 400} fill={t.i === n.league ? ui(LEAGUE_COLORS[t.i]) : 'var(--color-label)'}>
                      Stufe {t.i + 1}
                    </text>
                  )}
                </g>
              )
            })}
            <motion.path d={path} fill="none" stroke={c} strokeWidth={LINE} strokeLinejoin="miter" strokeMiterlimit={MITER} initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: 1 }} />
            <text x={2} y={H + 11} fontSize="8" fill="var(--color-label)">{hist[0].date.slice(8, 10)}.{hist[0].date.slice(5, 7)}.</text>
            <text x={PW - 2} y={H + 11} fontSize="8" textAnchor="end" fill="var(--color-label)">heute · {f1(n.score)} Pkt.</text>
          </svg>
        </div>
      )}

      <div>
        <p className="label mb-1.5">Deine Werte</p>
        <ul className="space-y-2">
          {n.parts.map((p) => (
            <li key={p.k} className="grid grid-cols-[1fr_auto] items-center gap-x-2">
              <span className="text-xs">{p.label}</span>
              <span className="num text-xs">{p.raw}</span>
              <div className="col-span-2 mt-0.5 flex gap-0.5">
                {Array.from({ length: 10 }, (_, i) => (
                  <div key={i} className="h-1.5 flex-1 rounded-[1px]" style={{ background: i < Math.round(Math.max(0, Math.min(1, p.v)) * 10) ? c : 'var(--color-line)' }} />
                ))}
              </div>
              <span className="col-span-2 text-[12px] text-label">Gewicht {Math.round(p.w * 100)} %</span>
            </li>
          ))}
        </ul>
      </div>

      {spare ? (
        <div className="rounded-lg border border-line p-3 text-[13px] leading-snug">Du hast {spare === 'sick' ? 'eine Krankheit' : 'eine Verletzung'} eingetragen. Ein Minus ist in dieser Zeit normal, das Aufholen hat Zeit.</div>
      ) : steps.length > 0 ? (
        <div className="rounded-lg border p-3 text-[13px] leading-snug" style={{ borderColor: alpha(c, 40), background: alpha(c, 8) }}>
          <p className="font-semibold">Das fehlt bis {names[n.league + 1]}</p>
          <p className="mt-0.5">{steps.join(' oder ')}, wenn alles andere gleich bleibt.</p>
          {(s.d === 'run' || steps.some((x) => x.startsWith('Laufen'))) && <p className="mt-1 text-label">Beim Laufen gilt weiter die Obergrenze deines Coaches, steigere also langsam.</p>}
        </div>
      ) : weakest && n.league < TIERS - 1 && (
        <div className="rounded-lg border p-3 text-xs leading-snug" style={{ borderColor: alpha(c, 40), background: alpha(c, 8) }}>
          <span className="font-semibold">So steigst du auf: </span>
          „{weakest.label}“ hat den größten Hebel – hier sind noch die meisten Punkte zu holen.
        </div>
      )}

      <div>
        <p className="label mb-1.5">Wochenform</p>
        <Form s={s} />
      </div>

      <div>
        <p className="label mb-1.5">Alle Stufen</p>
        <ol className="space-y-1">
          {names
            .map((nm, i) => ({ nm, i }))
            .reverse()
            .map(({ nm, i }) => (
              <li key={nm} className={`flex items-center gap-2 rounded-md px-2 py-1 text-xs ${i === n.league ? 'font-bold' : i > n.league ? 'text-label' : ''}`} style={i === n.league ? { background: alpha(c, 15) } : undefined}>
                <TierBadge tier={i} size={22} dim={i > n.league} />
                <span className="flex-1 truncate">{nm}</span>
                <span className="num text-[12px] text-label">ab {Math.round(tierMin(i))}</span>
                {i < n.league && <span className="text-[12px] text-rec-green">✓</span>}
              </li>
            ))}
        </ol>
        <p className="mt-2 text-[12px] text-label">Wertung aus 28 Tagen · Wochenform: ▲ besser (≥ +1), ● gleich, ▼ schlechter (≤ −1)</p>
      </div>
    </div>
  )
}

/** Übersicht aller Ligen (kompakt) */
export function LeagueTable() {
  const date = useUi((s) => s.date)
  const all = useStandings(date)
  const [open, setOpen] = useState<Domain | null>(null)
  const spare = useSparing()
  if (!all) return null
  const ds: Domain[] = ['run', 'ride', 'training', 'recovery', 'sleep']
  return (
    <div className="card p-3">
      <p className="label mb-2">Deine Bereiche</p>
      <Sheet open={!!open} onClose={() => setOpen(null)} title={open ? `Rang · ${DOMAIN_LABEL[open]}` : ''}>
        {open && all[open].now && <LeagueDetail s={all[open]} />}
      </Sheet>
      <ul className="space-y-1">
        {ds.map((d) => {
          const s = all[d]
          if (!s.now) return null
          const delta = s.week ? s.now.score - s.week.score : 0
          return (
            <li key={d}>
              <button type="button" onClick={() => (tick(), setOpen(d))} className="flex min-h-11 w-full items-center gap-2 rounded-md px-1 text-left active:bg-line/60">
              <TierBadge tier={s.now.league} size={26} />
              <div className="min-w-0 flex-1">
                <p className="text-[12px] text-label">{DOMAIN_LABEL[d]}</p>
                <p className="truncate text-xs font-semibold">{s.now.name}</p>
              </div>
              <span className="num text-xs">{Math.round(s.now.score)}</span>
              <span className="w-8 text-right text-[12px]" style={{ color: delta > 0.1 ? colors.recGreen : delta < -0.1 && !spare ? PINK : undefined }}>
                {delta > 0.1 ? '▲' : delta < -0.1 ? '▼' : '•'}
              </span>
              </button>
            </li>
          )
        })}
      </ul>
    </div>
  )
}

/** Wochenvergleich: letzte 10 Wochen je Bereich (▲ 3 · ● 1 · ▼ 0 Fortschrittspunkte) */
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
      <p className="label">Fortschritt der letzten 10 Wochen</p>
      <p className="mt-0.5 mb-2 text-[12px] leading-snug text-label">Jede Woche mit der davor verglichen: ▲ besser · ● gleich · ▼ schlechter</p>
      <table className="w-full text-xs">
        <thead>
          <tr className="text-[12px] text-label">
            <th className="w-5 text-left font-normal">#</th>
            <th className="text-left font-normal">Bereich</th>
            <th className="w-6 font-normal" title="besser">▲</th>
            <th className="w-6 font-normal" title="gleich">●</th>
            <th className="w-6 font-normal" title="schlechter">▼</th>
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
