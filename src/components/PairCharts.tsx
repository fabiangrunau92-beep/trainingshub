import { useMemo, useState } from 'react'
import { useDaily, type DailyRow } from '../api/queries'
import { useUi } from '../store/uiStore'
import { colors, recoveryColor } from '../theme/tokens'
import { toBuckets, unitFor } from '../utils/buckets'
import { Card } from './Card'
import { HistoryChart, HistoryKey, type Serie } from './HistoryChart'
import { Segmented } from './Segmented'

const pct = (v: number) => `${Math.round(v)}`
const pctAxis = (v: number) => `${Math.round(v)} %`
const one = (v: number) => (Math.round(v * 10) / 10).toFixed(1).replace('.', ',')
const PCT = { lo: 0, hi: 100, ticks: [0, 33, 67, 100], fmt: pct, axis: pctAxis }

function usePair(range: number, get: (r: DailyRow) => number | null, get2: (r: DailyRow) => number | null) {
  const rows = useDaily(useUi((s) => s.date), range)
  return useMemo(() => {
    const u = unitFor(range, range)
    // mischt ein Schnitt zwei Uhren, zählt nur die jetzige; die Tageslast hängt nicht an der Uhr
    const era = rows.at(-1)?.era
    const day = (g: typeof get) => toBuckets(rows.map((r) => ({ date: r.date, v: g(r), old: g !== STRAIN && r.era !== era })), u, 'avg', true)
    // gleiche Zeiträume für beide Werte: vorn wird nur gekürzt, wenn beide leer sind
    const [a, b] = [day(get), day(get2)]
    const long = a.length >= b.length ? a : b
    const by = (l: typeof a) => { const m = new Map(l.map((x) => [x.from, x])); return { values: long.map((s) => m.get(s.from)?.v ?? null), old: long.map((s) => !!m.get(s.from)?.old) } }
    return { slots: long, a: by(a), b: by(b) }
  }, [rows, range, get, get2])
}

const REC = (r: DailyRow) => r.recovery
const SLEEP = (r: DailyRow) => r.sleepPct
const STRAIN = (r: DailyRow) => r.strain

/** Erholung als Säulen in ihrer Stufenfarbe, Schlafleistung als Linie darüber */
export function RecoverySleepCard() {
  const open = useUi((s) => s.openAnalysis)
  const { slots, a, b } = usePair(7, REC, SLEEP)
  if (a.values.filter((v) => v != null).length < 2) return null
  const series: Serie[] = [
    { label: 'Erholung', kind: 'bar', ...a, color: colors.recGreen, colorOf: recoveryColor, ...PCT },
    { label: 'Schlafleistung', kind: 'line', ...b, color: colors.sleep, ...PCT },
  ]
  return (
    <Card title="Erholung und Schlaf, 7 Tage" onClick={() => open('recovery')}>
      <HistoryKey series={series} />
      <HistoryChart slots={slots} series={series} height={190} label="Erholung als Säulen und Schlafleistung als Linie, letzte 7 Tage" />
    </Card>
  )
}

/** Tageslast und Erholung als zwei Linien; beide Skalen sind in Drittel geteilt (0/7/14/21 und 0/33/67/100 %) */
export function StrainRecoveryCard({ ranges }: { ranges?: boolean }) {
  const open = useUi((s) => s.openAnalysis)
  const [range, setRange] = useState(ranges ? 30 : 7)
  const { slots, a, b } = usePair(range, STRAIN, REC)
  if (a.values.filter((v) => v != null).length < 2) return null
  const series: Serie[] = [
    { label: 'Tageslast (links)', kind: 'line', ...a, color: colors.strain, fmt: one, axis: (v) => String(v), ticks: [0, 7, 14, 21], lo: 0, hi: 21 },
    { label: 'Erholung (rechts)', kind: 'line', ...b, color: colors.recGreen, ...PCT },
  ]
  return (
    <Card title={ranges ? 'Belastung und Erholung' : 'Belastung und Erholung, 7 Tage'} onClick={ranges ? undefined : () => open('strain')}>
      {ranges && <div className="mb-3 flex justify-end"><Segmented label="Zeitraum" value={range} onChange={setRange} options={[{ v: 7, t: '7 T' }, { v: 30, t: '30 T' }, { v: 90, t: '90 T' }, { v: 365, t: '1 J' }]} /></div>}
      <HistoryKey series={series} />
      <HistoryChart slots={slots} series={series} height={190} label="Tageslast und Erholung im Vergleich" />
      {range > 45 && <p className="mt-2 text-[12px] text-label">Jeder Punkt ist der Schnitt {range > 120 ? 'eines Monats' : 'einer Woche'}.</p>}
    </Card>
  )
}
