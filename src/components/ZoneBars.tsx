import { colors, fadeX, ui } from '../theme/tokens'
import { motion } from 'framer-motion'
import { hm } from '../lib/format'

/** Farbverlauf für beliebig viele Zonen (grau → blau → grün → gelb → orange → rot → violett) */
const PALETTE = [ui('#8E929B'), colors.strain, colors.recGreen, ui('#D8C46E'), colors.recYellow, colors.recRed, colors.violet]
const zoneColor = (i: number, n: number) => PALETTE[Math.round((i / Math.max(1, n - 1)) * (Math.min(n, PALETTE.length) - 1))] ?? PALETTE[PALETTE.length - 1]

/** Intervals-Zonennamen (englisch) → deutsch */
const DE: Record<string, string> = {
  recovery: 'Regeneration',
  'active recovery': 'Aktive Erholung',
  aerobic: 'Aerob',
  endurance: 'Grundlage',
  tempo: 'Tempo',
  'sweet spot': 'Sweet Spot',
  subthreshold: 'Unter Schwelle',
  threshold: 'Schwelle',
  superthreshold: 'Über Schwelle',
  'aerobic capacity': 'Aerobe Kapazität',
  'vo2 max': 'VO₂max',
  vo2max: 'VO₂max',
  anaerobic: 'Anaerob',
  'anaerobic capacity': 'Anaerobe Kapazität',
  neuromuscular: 'Neuromuskulär',
  'neuromuscular power': 'Neuromuskulär',
}
const de = (n: string | undefined) => (n ? (DE[n.trim().toLowerCase()] ?? n) : '')

interface Props {
  secs: number[] | null
  /** Obergrenzen je Zone (bpm oder % FTP) aus Intervals.icu */
  bounds?: number[] | null
  names?: string[] | null
  unit?: 'bpm' | '%'
  /** für Watt-Angaben bei Leistungszonen */
  ftp?: number | null
}

function range(i: number, b: number[], unit: 'bpm' | '%', ftp?: number | null): string {
  const lo = i === 0 ? 0 : b[i - 1] + (unit === 'bpm' ? 1 : 0)
  const hi = b[i]
  const last = i === b.length - 1 || hi >= 900
  const f = (v: number) => (unit === '%' && ftp ? `${Math.round((v / 100) * ftp)} W` : unit === '%' ? `${v} %` : `${v}`)
  if (i === 0) return `${unit === 'bpm' ? '≤' : '<'} ${f(hi)}${unit === 'bpm' ? ' bpm' : ''}`
  if (last) return `> ${f(b[i - 1])}${unit === 'bpm' ? ' bpm' : ''}`
  return `${f(lo)}–${f(hi)}${unit === 'bpm' ? ' bpm' : ''}`
}

/** Zeit je Trainingszone – Anzahl, Namen und Grenzen wie in Intervals.icu */
export function ZoneBars({ secs, bounds, names, unit = 'bpm', ftp }: Props) {
  if (!secs?.some((s) => s > 0)) return <p className="text-sm text-label">Keine Zonendaten.</p>
  const n = Math.max(secs.length, bounds?.length ?? 0)
  const z = Array.from({ length: n }, (_, i) => secs[i] ?? 0)
  const total = z.reduce((a, b) => a + b, 0)
  return (
    <ul className="space-y-2">
      {z.map((s, i) => {
        const p = total ? (s / total) * 100 : 0
        return (
          <li key={i} className="text-xs">
            <div className="mb-0.5 flex items-baseline justify-between gap-2">
              <span className="truncate">
                <span className="num mr-1.5" style={{ color: zoneColor(i, n) }}>Z{i + 1}</span>
                <span className="text-text/85">{de(names?.[i])}</span>
                {bounds && i < bounds.length ? <span className="ml-1.5 text-[12px] text-label">{range(i, bounds, unit, ftp)}</span> : null}
              </span>
              <span className="num shrink-0">
                {hm(s)} <span className="font-normal text-label">· {Math.round(p)} %</span>
              </span>
            </div>
            <span className="block h-2 overflow-hidden rounded-full bg-line">
              <motion.span className="tone block h-full rounded-full" style={{ background: fadeX(zoneColor(i, n)) }} initial={{ width: 0 }} animate={{ width: `${p}%` }} transition={{ duration: 0.8, delay: i * 0.04 }} />
            </span>
          </li>
        )
      })}
    </ul>
  )
}

/** Alle Zonen in einem Streifen: zeigt auf einen Blick, wo die Zeit lag */
export function ZoneStrip({ secs }: { secs: number[] | null }) {
  const total = secs?.reduce((a, b) => a + b, 0) ?? 0
  if (!secs || !total) return null
  return (
    <div className="mb-3 flex h-3.5 gap-0.5 overflow-hidden rounded-full" aria-hidden>
      {secs.map((s, i) => s / total >= 0.01 && <span key={i} className="tone h-full first:rounded-l-full last:rounded-r-full" style={{ width: `${(s / total) * 100}%`, background: zoneColor(i, secs.length) }} />)}
    </div>
  )
}
