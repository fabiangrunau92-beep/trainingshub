import { colors } from '../../theme/tokens'
/**
 * Werte direkt vom Handy (Health Connect), die Intervals nicht liefert oder später liefert:
 * Sauerstoff, Atemfrequenz, niedrigster Puls, Schritte, dazu HRV/Ruhepuls als Gegenprobe.
 * Atemfrequenz steigt vor Infekten oft um ≥ 1 Atemzug/min (Miller et al. 2020, PLoS ONE 15(12):e0243693; kleine Studie eines Herstellers, nur ein Hinweis).
 */
import { useMemo } from 'react'
import { isoDay } from '../../api/intervals'
import { useDaily } from '../../api/queries'
import type { HcDay } from '../../native/health'
import { addDaysIso } from '../../utils/biometricsEngine'
import { useHealth } from '../../store/healthStore'
import { useUi } from '../../store/uiStore'
import { Card } from '../Card'

const mean = (v: number[]) => (v.length ? v.reduce((a, b) => a + b, 0) / v.length : null)
const f1 = (v: number) => v.toFixed(1).replace('.', ',')

export interface HcView {
  day: HcDay | null
  base: Partial<Record<keyof HcDay, number>>
  respUp: number | null
  spo2Low: boolean
}

/** Health-Connect-Werte für ein Datum + 14-Tage-Schnitt davor */
export function useHc(date: Date): HcView | null {
  const daily = useHealth((s) => s.daily)
  const enabled = useHealth((s) => s.enabled)
  const day = isoDay(date)
  return useMemo(() => {
    if (!enabled || !Object.keys(daily).length) return null
    const prev = Object.entries(daily)
      .filter(([d]) => d < day && d >= addDaysIso(day, -14))
      .map(([, v]) => v)
    const base: HcView['base'] = {}
    for (const k of ['steps', 'floors', 'rhr', 'hrv', 'spo2', 'resp', 'hrMin'] as const) {
      const m = mean(prev.map((x) => x[k]).filter((x): x is number => x != null))
      if (m != null) base[k] = m
    }
    const d = daily[day] ?? null
    const respUp = d?.resp != null && base.resp != null && prev.filter((x) => x.resp != null).length >= 5 ? d.resp - base.resp : null
    return { day: d, base, respUp, spo2Low: d?.spo2 != null && d.spo2 < 94 }
  }, [daily, enabled, day])
}

/** Gibt es in den letzten 30 Tagen überhaupt Etagen? */
export function useHasFloors(): boolean {
  return useDaily(useUi((s) => s.date), 30).some((r) => r.floors != null)
}

export function HcCard() {
  const date = useUi((s) => s.date)
  const v = useHc(date)
  if (!v || !v.day) return null
  const d = v.day
  const rows: [string, string, string | null, string?][] = [
    ['Sauerstoff', d.spo2 != null ? `${Math.round(d.spo2)} %` : '–', v.base.spo2 != null ? `Ø ${Math.round(v.base.spo2)} %` : null, v.spo2Low ? colors.recRed : undefined],
    ['Atemfrequenz', d.resp != null ? `${f1(d.resp)} /min` : '–', v.base.resp != null ? `Ø ${f1(v.base.resp)}` : null, v.respUp != null && v.respUp >= 1 ? colors.recYellow : undefined],
    ['Niedrigster Puls', d.hrMin != null ? `${Math.round(d.hrMin)} bpm` : '–', v.base.hrMin != null ? `Ø ${Math.round(v.base.hrMin)}` : null],
    ['Schritte', d.steps != null ? Math.round(d.steps).toLocaleString('de-DE') : '–', v.base.steps != null ? `Ø ${Math.round(v.base.steps).toLocaleString('de-DE')}` : null],
    ['Etagen', d.floors != null ? `${Math.round(d.floors)}` : '–', v.base.floors != null ? `Ø ${Math.round(v.base.floors)}` : null],
    ['HRV (Uhr)', d.hrv != null ? `${Math.round(d.hrv)} ms` : '–', v.base.hrv != null ? `Ø ${Math.round(v.base.hrv)}` : null],
    ['Ruhepuls (Uhr)', d.rhr != null ? `${Math.round(d.rhr)} bpm` : '–', v.base.rhr != null ? `Ø ${Math.round(v.base.rhr)}` : null],
  ]
  const hint = v.respUp != null && v.respUp >= 1 ? `Atemfrequenz ${f1(v.respUp)} über deinem Schnitt. Das kann an einem Infekt liegen, aber auch an der Messung. Heute lieber locker.` : v.spo2Low ? 'Sauerstoff in der Nacht unter 94 %. In der Höhe oder bei Erkältung möglich, Uhren messen das ungenau. Bleibt es so, ärztlich abklären.' : null
  return (
    <Card title="Vom Handy · Health Connect">
      {hint && <p className="mb-3 rounded-md bg-rec-yellow/15 p-2.5 text-sm text-rec-yellow">{hint}</p>}
      <div className="grid grid-cols-2 gap-x-4 gap-y-3 sm:grid-cols-3">
        {rows
          .filter(([, val]) => val !== '–')
          .map(([k, val, b, c]) => (
            <div key={k}>
              <p className="label">{k}</p>
              <p className="num text-lg" style={c ? { color: c } : undefined}>
                {val}
              </p>
              {b && <p className="text-xs text-label">{b} in 14 Tagen</p>}
            </div>
          ))}
      </div>
    </Card>
  )
}
