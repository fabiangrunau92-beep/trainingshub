import { useToday } from '../../lib/clock'
import { AnimatePresence, motion } from 'framer-motion'
import { ChevronLeft, ChevronRight, Sparkles } from 'lucide-react'
import { useMemo, useState } from 'react'
import { useDaily, useIntervals, useStandings } from '../../api/queries'
import { wisdomFor } from '../../lib/lumoWisdom'
import { useSettings } from '../../store/settingsStore'
import { alpha, colors, ui } from '../../theme/tokens'
import { LEAGUE_COLORS } from '../../utils/leagues'
import { SPORT_RE } from '../../utils/sport'
import { LumoFace } from '../lumo/LumoFace'
import { Sheet } from '../Sheet'
import { ShareButton } from './ShareStudio'

const MON = ['Januar', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember']
const n0 = (v: number) => Math.round(v).toLocaleString('de-DE')
const f1 = (v: number) => v.toFixed(1).replace('.', ',')

type Viz =
  | { kind: 'bars'; v: number[]; labels: string[]; hi?: number }
  /** `n` = so viele Punkte hätte das volle Jahr, damit die Monate darunter stimmen */
  | { kind: 'line'; v: (number | null)[]; n: number; peak?: number }
  | { kind: 'donut'; parts: { l: string; v: number; c: string }[] }
  | { kind: 'heat'; v: number[] }
  | { kind: 'peaks'; n: number }

interface Slide {
  k: string
  big: string
  unit?: string
  title: string
  sub?: string
  color: string
  viz?: Viz
}

const MON3 = ['J', 'F', 'M', 'A', 'M', 'J', 'J', 'A', 'S', 'O', 'N', 'D']
const WD = ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So']

function VizArt({ v, color }: { v: Viz; color: string }) {
  if (v.kind === 'bars') {
    const max = Math.max(...v.v, 1)
    return (
      <div className="mx-auto mt-5 flex h-24 w-full max-w-xs items-end gap-1">
        {v.v.map((x, i) => (
          <div key={i} className="flex flex-1 flex-col items-center gap-1">
            <motion.div initial={{ height: 0 }} animate={{ height: `${Math.max(3, (x / max) * 80)}px` }} transition={{ delay: 0.2 + i * 0.04, duration: 0.5 }} className="w-full rounded-t-[3px]" style={{ background: color, opacity: i === v.hi ? 1 : 0.35 }} />
            <span className={`text-[12px] ${i === v.hi ? 'font-bold text-text' : 'text-label'}`}>{v.labels[i]}</span>
          </div>
        ))}
      </div>
    )
  }
  if (v.kind === 'line') {
    const vals = v.v.map((x) => x ?? NaN)
    const ok = vals.filter((x) => !Number.isNaN(x))
    if (ok.length < 2) return null
    const lo = Math.min(...ok)
    const hi = Math.max(...ok)
    const W = 300
    const H = 90
    const pts = vals.map((x, i) => (Number.isNaN(x) ? null : [(i / (v.n - 1)) * W, H - ((x - lo) / Math.max(1, hi - lo)) * (H - 10) - 5] as const)).filter((p): p is readonly [number, number] => p != null)
    const d = pts.map((p, i) => `${i ? 'L' : 'M'}${p[0].toFixed(1)} ${p[1].toFixed(1)}`).join(' ')
    const pk = v.peak != null ? pts.reduce((m, p) => (p[1] < m[1] ? p : m), pts[0]) : null
    return (
      <svg viewBox={`0 0 ${W} ${H + 14}`} className="mx-auto mt-5 w-full max-w-xs" aria-hidden>
        <motion.path d={`${d} L${pts.at(-1)![0].toFixed(1)} ${H} L${pts[0][0].toFixed(1)} ${H}Z`} fill={color} opacity={0.15} />
        <motion.path d={d} stroke={color} strokeWidth="2.5" fill="none" initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: 1.2 }} />
        {pk && <circle cx={pk[0]} cy={pk[1]} r="5" fill={color} stroke={colors.card} strokeWidth="2" />}
        {MON3.map((m, i) => (
          <text key={i} x={(i + 0.5) * (W / 12)} y={H + 12} fontSize="9" textAnchor="middle" fill="currentColor" opacity="0.5">{m}</text>
        ))}
      </svg>
    )
  }
  if (v.kind === 'donut') {
    const sum = v.parts.reduce((s, p) => s + p.v, 0) || 1
    let acc = 0
    return (
      <div className="mt-5 flex items-center justify-center gap-4">
        <svg viewBox="0 0 42 42" width="110" height="110" aria-hidden className="-rotate-90">
          {v.parts.map((p) => {
            const len = (p.v / sum) * 100
            const el = <circle key={p.l} cx="21" cy="21" r="15.9" fill="none" stroke={p.c} strokeWidth="6" strokeDasharray={`${len} ${100 - len}`} strokeDashoffset={-acc} />
            acc += len
            return el
          })}
        </svg>
        <ul className="space-y-1 text-left text-[13px]">
          {v.parts.map((p) => (
            <li key={p.l} className="flex items-center gap-2">
              <span className="size-2.5 rounded-[2px]" style={{ background: p.c }} />
              {p.l} <span className="num text-label">{Math.round((p.v / sum) * 100)} %</span>
            </li>
          ))}
        </ul>
      </div>
    )
  }
  if (v.kind === 'heat') {
    const max = Math.max(...v.v, 1)
    return (
      <div className="mx-auto mt-5 grid w-full max-w-xs grid-flow-col grid-rows-7 gap-[2px]" style={{ gridTemplateColumns: `repeat(${Math.ceil(v.v.length / 7)}, 1fr)` }} aria-hidden>
        {v.v.map((x, i) => (
          <span key={i} className="aspect-square rounded-[1.5px]" style={{ background: x > 0 ? color : 'var(--color-line)', opacity: x > 0 ? 0.3 + 0.7 * (x / max) : 0.5 }} />
        ))}
      </div>
    )
  }
  const n = Math.min(12, Math.max(1, Math.round(v.n)))
  return (
    <svg viewBox="0 0 300 90" className="mx-auto mt-5 w-full max-w-xs" aria-hidden>
      {Array.from({ length: n }, (_, i) => {
        const x = (i / n) * 300
        const w = 300 / n
        return <motion.path key={i} d={`M${x} 90 L${x + w / 2} 18 L${x + w} 90Z`} fill={color} opacity={0.35 + (i % 2) * 0.25} initial={{ scaleY: 0 }} animate={{ scaleY: 1 }} transition={{ delay: i * 0.08 }} style={{ transformOrigin: `${x + w / 2}px 90px`, transformBox: 'view-box' }} />
      })}
      <path d="M0 90 H300" stroke="currentColor" opacity="0.3" />
    </svg>
  )
}

/** Jahresrückblick: Kennzahlen eines Kalenderjahres (nur echte Daten, leere Werte werden ausgelassen) */
function useYearSlides(year: number): Slide[] {
  const { data } = useIntervals()
  const [ref] = useState(() => {
    const e = new Date(`${year}-12-31T12:00:00`)
    const n = new Date()
    return e > n ? n : e
  })
  const [curYear] = useState(() => year === new Date().getFullYear())
  const rows = useDaily(ref, 366)
  const st = useStandings(ref)
  return useMemo(() => {
    if (!data) return []
    const y = String(year)
    const acts = data.activities.filter((a) => a.date.startsWith(y))
    if (!acts.length) return []
    const yr = rows.filter((r) => r.date.startsWith(y))
    const hours = acts.reduce((s, a) => s + (a.durationSec ?? 0), 0) / 3600
    const km = (re: RegExp) => acts.filter((a) => re.test(a.type)).reduce((s, a) => s + (a.distanceM ?? 0), 0) / 1000
    const kmMonth = (re: RegExp) => {
      const m = new Array(12).fill(0)
      for (const a of acts) if (re.test(a.type)) m[+a.date.slice(5, 7) - 1] += (a.distanceM ?? 0) / 1000
      return m
    }
    const runKm = km(SPORT_RE.run)
    const rideKm = km(SPORT_RE.ride)
    const byMonth = new Array(12).fill(0)
    for (const a of acts) byMonth[Number(a.date.slice(5, 7)) - 1] += (a.durationSec ?? 0) / 3600
    const topM = byMonth.indexOf(Math.max(...byMonth))
    const longest = (re: RegExp) => acts.filter((a) => re.test(a.type)).sort((a, b) => (b.distanceM ?? 0) - (a.distanceM ?? 0))[0]
    const lRun = longest(SPORT_RE.run)
    const lRide = longest(SPORT_RE.ride)
    const peak = yr.reduce<{ v: number; d: string } | null>((m, r) => (r.ctl != null && (!m || r.ctl > m.v) ? { v: r.ctl, d: r.date } : m), null)
    const sl = yr.map((r) => r.sleepH).filter((v): v is number => v != null && v > 0)
    const activeDays = new Set(acts.map((a) => a.date)).size
    // Tage-Raster (wie ein Kalender): Stunden je Tag ab erstem Montag
    const start = new Date(`${y}-01-01T12:00:00Z`)
    const shift = (start.getUTCDay() + 6) % 7
    const heat = new Array(shift + 366).fill(0)
    for (const a of acts) {
      const d = Math.round((Date.parse(a.date + 'T12:00:00Z') - start.getTime()) / 86400000)
      heat[shift + d] += (a.durationSec ?? 0) / 3600
    }
    const out: Slide[] = [
      { k: 'h', big: n0(hours), unit: 'Std.', title: 'in Bewegung', sub: `${acts.length} Einheiten an ${activeDays} Tagen`, color: colors.recGreen, viz: { kind: 'heat', v: heat.slice(0, Math.ceil(heat.length / 7) * 7) } },
    ]
    if (runKm > 0) out.push({ k: 'run', big: n0(runKm), unit: 'km', title: 'gelaufen', sub: lRun?.distanceM ? `Längster Lauf: ${f1(lRun.distanceM / 1000)} km am ${lRun.date.slice(8, 10)}.${lRun.date.slice(5, 7)}.` : undefined, color: colors.strain2, viz: { kind: 'bars', v: kmMonth(SPORT_RE.run), labels: MON3, hi: new Date().getMonth() } })
    if (rideKm > 0) out.push({ k: 'ride', big: n0(rideKm), unit: 'km', title: 'geradelt', sub: lRide?.distanceM ? `Längste Fahrt: ${n0(lRide.distanceM / 1000)} km am ${lRide.date.slice(8, 10)}.${lRide.date.slice(5, 7)}.` : undefined, color: colors.indigo, viz: { kind: 'bars', v: kmMonth(SPORT_RE.ride), labels: MON3, hi: new Date().getMonth() } })
    out.push({ k: 'm', big: MON[topM], title: 'dein aktivster Monat', sub: `${f1(byMonth[topM])} Std. Training`, color: colors.recYellow, viz: { kind: 'bars', v: byMonth, labels: MON3, hi: topM } })
    const mix = [
      { l: 'Laufen', re: SPORT_RE.run, c: colors.strain2 },
      { l: 'Radfahren', re: SPORT_RE.ride, c: colors.indigo },
      { l: 'Kraft', re: SPORT_RE.strength, c: colors.recRed },
    ].map((x) => ({ l: x.l, c: x.c, v: acts.filter((a) => x.re.test(a.type)).reduce((s, a) => s + (a.durationSec ?? 0) / 3600, 0) }))
    // kleine Anteile zählen bei Sonstiges mit, damit die Summe stimmt
    const big = mix.filter((x) => x.v > 0.5)
    const other = hours - big.reduce((s, x) => s + x.v, 0)
    const parts = [...big, { l: 'Sonstiges', c: colors.label, v: other }].filter((x) => x.v / hours >= 0.005)
    if (parts.length >= 2) {
      const top = [...parts].sort((a, b) => b.v - a.v)[0]
      out.push({ k: 'mix', big: `${Math.round((top.v / hours) * 100)} %`, title: `${top.l} war dein Ding`, sub: 'Anteil an deinen Trainingsstunden', color: top.c, viz: { kind: 'donut', parts } })
    }
    const byWd = new Array(7).fill(0)
    for (const a of acts) byWd[(new Date(a.date + 'T12:00:00Z').getUTCDay() + 6) % 7] += 1
    const topWd = byWd.indexOf(Math.max(...byWd))
    out.push({ k: 'wd', big: ['Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag', 'Sonntag'][topWd], title: 'dein Trainingstag', sub: `${byWd[topWd]} Einheiten an diesem Wochentag`, color: colors.recGreen, viz: { kind: 'bars', v: byWd, labels: WD, hi: topWd } })
    const hm = acts.reduce((s, a) => s + (a.elevationM ?? 0), 0)
    if (hm >= 3000) out.push({ k: 'hm', big: n0(hm), unit: 'Hm', title: 'bergauf', sub: `${f1(hm / 2962)}× auf die Zugspitze (ab Meereshöhe)`, color: colors.violet, viz: { kind: 'peaks', n: hm / 2962 } })
    const days = [...new Set(acts.map((a) => a.date))].sort()
    let best = 0
    let cur = 0
    for (let i = 0; i < days.length; i++) {
      cur = i && Date.parse(days[i]) - Date.parse(days[i - 1]) === 86400000 ? cur + 1 : 1
      best = Math.max(best, cur)
    }
    if (best >= 3) out.push({ k: 'streak', big: String(best), unit: 'Tage', title: 'längste Serie am Stück', sub: 'jeden Tag mindestens eine Einheit', color: colors.recYellow })
    if (peak) out.push({ k: 'ctl', big: n0(peak.v), unit: 'Fitness', title: 'Höchststand des Jahres', sub: `erreicht am ${peak.d.slice(8, 10)}.${peak.d.slice(5, 7)}.`, color: colors.recGreen, viz: { kind: 'line', n: 122, v: yr.filter((_, i) => i % 3 === 0).map((r) => r.ctl), peak: peak.v } })
    if (sl.length >= 30) {
      const sm = new Array(12).fill(0)
      const sn = new Array(12).fill(0)
      for (const r of yr) if (r.sleepH) (sm[+r.date.slice(5, 7) - 1] += r.sleepH, sn[+r.date.slice(5, 7) - 1]++)
      const avgM = sm.map((s, i) => (sn[i] ? s / sn[i] : 0))
      out.push({ k: 'sleep', big: f1(sl.reduce((s, v) => s + v, 0) / sl.length), unit: 'Std.', title: 'Schlaf pro Nacht', sub: `aus ${sl.length} gemessenen Nächten`, color: colors.violet, viz: { kind: 'bars', v: avgM, labels: MON3, hi: avgM.indexOf(Math.max(...avgM)) } })
    }
    const fit = st?.fitness.now
    if (fit && curYear) out.push({ k: 'lg', big: fit.name, title: 'Gesamtfitness heute', sub: `${n0(fit.score)} Punkte`, color: ui(LEAGUE_COLORS[fit.league]) ?? colors.recGreen })
    return out
  }, [data, rows, st, year, curYear])
}

function Story({ year, onClose }: { year: number; onClose: () => void }) {
  const slides = useYearSlides(year)
  const verses = useSettings((s) => s.verses)
  const [i, setI] = useState(0)
  const verse = useMemo(() => wisdomFor(`${year}-12-31`, ['thanks', 'hope']), [year])
  const all = verses ? [...slides, { k: 'v', big: '', title: verse.t, sub: `frei nach ${verse.ref}`, color: colors.text }] : slides
  if (!slides.length) return <p className="p-4 text-sm text-label">Für {year} liegen noch keine Aktivitäten vor.</p>
  const s = all[Math.min(i, all.length - 1)]
  const go = (d: number) => setI((v) => Math.max(0, Math.min(all.length - 1, v + d)))
  return (
    <div className="p-4">
      <div className="mb-4 flex gap-1">
        {all.map((x, j) => (
          <span key={x.k} className="h-1 flex-1 rounded-sm" style={{ background: j <= i ? s.color : colors.line }} />
        ))}
      </div>
      <div className="relative flex min-h-[420px] flex-col items-center justify-center overflow-hidden rounded-lg text-center" style={{ background: `radial-gradient(circle at 50% 30%, ${alpha(s.color, 20)}, transparent 70%)` }}>
        <AnimatePresence mode="wait">
          <motion.div key={s.k} initial={{ opacity: 0, y: 24, scale: 0.96 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: -16 }} transition={{ duration: 0.4 }} className="w-full px-4">
            {s.k === 'v' ? (
              <>
                <LumoFace mood="happy" size={72} outfit="medal" extra="scarf" />
                <p className="mt-4 text-lg leading-snug italic">„{s.title}“</p>
                <p className="mt-2 text-sm text-label">{s.sub} · Vers deines Jahres</p>
              </>
            ) : (
              <>
                <p className="text-sm text-label">{year}</p>
                <p className="mt-2 text-5xl font-bold tabular-nums" style={{ color: s.color }}>
                  {s.big}
                  {s.unit && <span className="ml-2 text-xl font-semibold text-label">{s.unit}</span>}
                </p>
                <p className="mt-2 text-lg font-semibold">{s.title}</p>
                {s.sub && <p className="mt-1 text-sm text-label">{s.sub}</p>}
                {s.viz && <VizArt v={s.viz} color={s.color} />}
              </>
            )}
          </motion.div>
        </AnimatePresence>
        <button aria-label="Zurück" className="absolute inset-y-0 left-0 w-1/3" onClick={() => go(-1)} />
        <button aria-label="Weiter" className="absolute inset-y-0 right-0 w-2/3" onClick={() => (i === all.length - 1 ? onClose() : go(1))} />
      </div>
      {s.k !== 'v' && (
        <div className="mt-3 flex justify-center">
          <ShareButton label="Diese Karte teilen" make={() => ({ kicker: `Mein Jahr ${year}`, big: s.big, unit: s.unit, title: s.title, sub: s.sub, color: s.color, bars: s.viz?.kind === 'bars' ? s.viz.v : undefined, outfit: 'medal', extra: 'party', seed: `${year}${s.k}` })} />
        </div>
      )}
      <div className="mt-3 flex items-center justify-between text-sm text-label">
        <button className="flex min-h-11 items-center gap-1 disabled:opacity-30" disabled={i === 0} onClick={() => go(-1)}>
          <ChevronLeft size={18} /> Zurück
        </button>
        <span className="tabular-nums">
          {i + 1}/{all.length}
        </span>
        <button className="flex min-h-11 items-center gap-1" onClick={() => (i === all.length - 1 ? onClose() : go(1))}>
          {i === all.length - 1 ? 'Fertig' : 'Weiter'} <ChevronRight size={18} />
        </button>
      </div>
    </div>
  )
}

/** Jahr, das gerade rückblickend Sinn ergibt: ab 1.12. das laufende, sonst das vorige */
function reviewYear(d: Date): number {
  return d.getMonth() === 11 ? d.getFullYear() : d.getFullYear() - 1
}

/** Zwischen 20.12. und 7.1. als Banner auf der Startseite */
const reviewSeason = (d: Date) => (d.getMonth() === 11 && d.getDate() >= 20) || (d.getMonth() === 0 && d.getDate() <= 7)

export function YearReviewButton({ banner = false }: { banner?: boolean }) {
  const today = useToday()
  const [open, setOpen] = useState(false)
  const [year, setYear] = useState(() => reviewYear(today))
  const thisYear = today.getFullYear()
  if (banner && !reviewSeason(today)) return null
  return (
    <>
      <button
        onClick={() => setOpen(true)}
        className="card flex w-full items-center gap-3 p-3 text-left"
        style={{ background: `linear-gradient(110deg, ${colors.card}, color-mix(in srgb, ${colors.violet} 22%, ${colors.card}))` }}
      >
        <LumoFace mood="happy" size={44} outfit="medal" extra="party" />
        <span className="flex-1">
          <span className="block text-sm font-semibold">Dein Jahr {year} in Bildern</span>
          <span className="block text-xs text-label">Stunden, Kilometer, Rekorde – zum Durchtippen</span>
        </span>
        <Sparkles size={20} color={colors.recYellow} />
      </button>
      <Sheet open={open} onClose={() => setOpen(false)} title={`Jahresrückblick ${year}`}>
        <div className="flex gap-1 px-4 pt-3">
          {[thisYear, thisYear - 1, thisYear - 2].map((y) => (
            <button key={y} onClick={() => setYear(y)} className={`min-h-9 rounded-md px-3 text-sm ${y === year ? 'bg-line font-semibold' : 'text-label'}`}>
              {y}
            </button>
          ))}
        </div>
        {open && <Story key={year} year={year} onClose={() => setOpen(false)} />}
      </Sheet>
    </>
  )
}
