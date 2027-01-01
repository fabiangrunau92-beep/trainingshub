import { useDaily } from '../api/queries'
import { useUi } from '../store/uiStore'
import { colors } from '../theme/tokens'
import { lnCv, slopePerWeek } from '../utils/hrv'
import { Card } from './Card'

const f1 = (v: number) => v.toFixed(1).replace('.', ',')
const sign = (v: number) => (Math.abs(v) < 0.05 ? '±' : v > 0 ? '+' : '−')

/** Körperanalyse: HRV-Stabilität (CV), Trends HRV/Ruhepuls/Gewicht über 4 Wochen, Kopplung Last → HRV */
export function BodyAnalysis() {
  const date = useUi((s) => s.date)
  const all = useDaily(date, 35)
  // HRV und Ruhepuls nur aus derselben Messreihe: Ein Uhrenwechsel ist kein Trend
  const era = all.at(-1)?.era
  const rows = all.map((r) => (r.era === era ? r : { ...r, hrv: null, rhr: null }))
  if (rows.length < 14) return null
  const last7 = rows.slice(-7)
  const prev = rows.slice(-35, -7)
  const cv = lnCv(last7.map((r) => r.hrv))
  const cvPrev = lnCv(prev.map((r) => r.hrv))
  const r28 = rows.slice(-28)
  const hrvS = slopePerWeek(r28.map((r) => r.hrv))
  const rhrS = slopePerWeek(r28.map((r) => r.rhr))
  const wS = slopePerWeek(r28.map((r) => r.weight))
  // Kopplung: Ø HRV am Tag nach harten (Last ≥ 1,5 × Median) vs. nach lockeren Tagen
  const loads = rows.map((r) => r.load).filter((l) => l > 0).sort((a, b) => a - b)
  const med = loads.length ? loads[Math.floor(loads.length / 2)] : 0
  const after = (hard: boolean) => {
    const v = rows.slice(1).filter((_, i) => (hard ? rows[i].load >= med * 1.5 && med > 0 : rows[i].load < med * 0.5)).map((r) => r.hrv).filter((x): x is number => x != null)
    return v.length >= 3 ? v.reduce((a, b) => a + b, 0) / v.length : null
  }
  const hHard = after(true)
  const hEasy = after(false)
  const items: { k: string; n: string; u: string; sub?: string; good: boolean | null }[] = []
  if (cv != null) items.push({ k: 'HRV-Stabilität (CV 7 T.)', n: f1(cv), u: '%', sub: cvPrev != null ? `vorher ${f1(cvPrev)} %` : undefined, good: cvPrev != null ? cv <= cvPrev : null })
  if (hrvS != null) items.push({ k: 'HRV-Trend 4 Wochen', n: `${sign(hrvS)}${f1(Math.abs(hrvS))}`, u: 'ms/Wo.', good: hrvS >= 0 })
  if (rhrS != null) items.push({ k: 'Ruhepuls-Trend 4 Wochen', n: `${sign(rhrS)}${f1(Math.abs(rhrS))}`, u: 'bpm/Wo.', good: rhrS <= 0 })
  if (wS != null) items.push({ k: 'Gewicht 4 Wochen', n: `${sign(wS)}${f1(Math.abs(wS))}`, u: 'kg/Wo.', good: null })
  if (hHard != null && hEasy != null) items.push({ k: 'HRV nach harten Tagen', n: `${sign(hHard - hEasy)}${Math.round(Math.abs(hHard - hEasy))}`, u: 'ms', sub: 'gegenüber lockeren Tagen', good: hHard >= hEasy * 0.95 })
  if (!items.length) return null
  return (
    <Card title="Körperanalyse">
      <ul className="divide-y divide-line">
        {items.map((i) => {
          const c = i.good == null ? undefined : i.good ? colors.recGreen : colors.recYellow
          return (
            <li key={i.k} className="grid grid-cols-[1fr_auto_52px] items-baseline gap-x-1.5 py-1.5">
              <span className="text-[13px] text-label">
                {i.k}
                {i.sub && <span className="block text-[12px]">{i.sub}</span>}
              </span>
              <span className="num text-right text-sm" style={{ color: c }}>
                {i.n}
              </span>
              <span className="text-[12px] text-label">{i.u}</span>
            </li>
          )
        })}
      </ul>
      <p className="mt-2 text-[12px] text-label">Berechnet aus Intervals</p>
    </Card>
  )
}
