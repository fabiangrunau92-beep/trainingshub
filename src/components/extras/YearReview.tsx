import { AnimatePresence, motion } from 'framer-motion'
import { ChevronLeft, ChevronRight, Sparkles } from 'lucide-react'
import { useMemo, useState } from 'react'
import { useDaily, useIntervals, useStandings } from '../../api/queries'
import { pick, poolOf } from '../../lib/verses'
import { useSettings } from '../../store/settingsStore'
import { colors } from '../../theme/tokens'
import { LEAGUE_COLORS } from '../../utils/leagues'
import { SPORT_RE } from '../../utils/sport'
import { LumoFace } from '../lumo/LumoFace'
import { Sheet } from '../Sheet'

const MON = ['Januar', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember']
const n0 = (v: number) => Math.round(v).toLocaleString('de-DE')
const f1 = (v: number) => v.toFixed(1).replace('.', ',')

interface Slide {
  k: string
  big: string
  unit?: string
  title: string
  sub?: string
  color: string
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
    const out: Slide[] = [
      { k: 'h', big: n0(hours), unit: 'Std.', title: 'in Bewegung', sub: `${acts.length} Einheiten an ${activeDays} Tagen`, color: colors.recGreen },
    ]
    if (runKm > 0) out.push({ k: 'run', big: n0(runKm), unit: 'km', title: 'gelaufen', sub: lRun?.distanceM ? `Längster Lauf: ${f1(lRun.distanceM / 1000)} km am ${lRun.date.slice(8, 10)}.${lRun.date.slice(5, 7)}.` : undefined, color: '#6BC3D3' })
    if (rideKm > 0) out.push({ k: 'ride', big: n0(rideKm), unit: 'km', title: 'geradelt', sub: lRide?.distanceM ? `Längste Fahrt: ${n0(lRide.distanceM / 1000)} km am ${lRide.date.slice(8, 10)}.${lRide.date.slice(5, 7)}.` : undefined, color: '#7D8CE8' })
    out.push({ k: 'm', big: MON[topM], title: 'dein aktivster Monat', sub: `${f1(byMonth[topM])} Std. Training`, color: '#E3B05F' })
    if (peak) out.push({ k: 'ctl', big: n0(peak.v), unit: 'Fitness', title: 'Höchststand des Jahres', sub: `erreicht am ${peak.d.slice(8, 10)}.${peak.d.slice(5, 7)}.`, color: colors.recGreen })
    if (sl.length >= 30) out.push({ k: 'sleep', big: f1(sl.reduce((s, v) => s + v, 0) / sl.length), unit: 'Std.', title: 'Schlaf pro Nacht', sub: `aus ${sl.length} gemessenen Nächten`, color: '#A98BE8' })
    const fit = st?.fitness.now
    if (fit && curYear) out.push({ k: 'lg', big: fit.name, title: 'Gesamtfitness heute', sub: `${n0(fit.score)} Punkte`, color: LEAGUE_COLORS[fit.league] ?? colors.recGreen })
    return out
  }, [data, rows, st, year, curYear])
}

function Story({ year, onClose }: { year: number; onClose: () => void }) {
  const slides = useYearSlides(year)
  const verses = useSettings((s) => s.verses)
  const [i, setI] = useState(0)
  const verse = useMemo(() => pick(poolOf('power'), `${year}-12-31`, 7), [year])
  const all = verses ? [...slides, { k: 'v', big: '', title: verse.t, sub: verse.ref, color: '#E9E4D4' }] : slides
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
      <div className="relative flex min-h-[340px] flex-col items-center justify-center overflow-hidden rounded-lg text-center" style={{ background: `radial-gradient(circle at 50% 30%, ${s.color}33, transparent 70%)` }}>
        <AnimatePresence mode="wait">
          <motion.div key={s.k} initial={{ opacity: 0, y: 24, scale: 0.96 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: -16 }} transition={{ duration: 0.4 }} className="px-4">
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
              </>
            )}
          </motion.div>
        </AnimatePresence>
        <button aria-label="Zurück" className="absolute inset-y-0 left-0 w-1/3" onClick={() => go(-1)} />
        <button aria-label="Weiter" className="absolute inset-y-0 right-0 w-2/3" onClick={() => (i === all.length - 1 ? onClose() : go(1))} />
      </div>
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
  const [today] = useState(() => new Date())
  const [open, setOpen] = useState(false)
  const [year, setYear] = useState(() => reviewYear(today))
  const thisYear = today.getFullYear()
  if (banner && !reviewSeason(today)) return null
  return (
    <>
      <button
        onClick={() => setOpen(true)}
        className="card flex w-full items-center gap-3 p-3 text-left"
        style={{ background: `linear-gradient(110deg, ${colors.card}, #2A2350)` }}
      >
        <LumoFace mood="happy" size={44} outfit="medal" extra="party" />
        <span className="flex-1">
          <span className="block text-sm font-semibold">Dein Jahr {year} in Bildern</span>
          <span className="block text-xs text-label">Stunden, Kilometer, Rekorde – zum Durchtippen</span>
        </span>
        <Sparkles size={20} color="#E3B05F" />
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
