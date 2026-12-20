/**
 * Regelbasierte Hinweise aus Zusammenhängen (keine Diagnose).
 * Jede Regel nennt ihre Bedingung im Text, damit sie nachvollziehbar bleibt.
 */
import type { DayMetrics, WellnessDay } from './biometricsEngine'

export type InsightTone = 'warn' | 'good' | 'info'

export interface Insight {
  id: string
  tone: InsightTone
  title: string
  text: string
}

const num = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v)

/**
 * @param series DayMetrics der letzten Tage, ältester zuerst, letzter = heute
 * @param wellness Wellness-Tage (für CTL/ATL/Ramp Rate)
 */
export function insights(series: DayMetrics[], wellness: WellnessDay[]): Insight[] {
  const out: Insight[] = []
  const today = series.at(-1)
  if (!today) return out
  const wBy = new Map(wellness.map((w) => [w.date, w]))
  const w0 = wBy.get(today.date)
  const w3 = series.length >= 4 ? wBy.get(series[series.length - 4].date) : undefined
  const atlUp = num(w0?.atl) && num(w3?.atl) && w0.atl - w3.atl >= 3

  if (today.hrvTrend?.status === 'below') {
    out.push({
      id: 'hrv-load',
      tone: 'warn',
      title: atlUp ? 'HRV sinkt, Belastung steigt' : 'HRV unter deinem Normalbereich',
      text: atlUp
        ? 'Dein 7-Tage-Schnitt der HRV liegt unter deinem persönlichen Normalbereich, und die Ermüdung (ATL) ist in 3 Tagen gestiegen. Eine lockere Einheit könnte heute sinnvoller sein als eine weitere harte.'
        : 'Dein 7-Tage-Schnitt der HRV liegt unter deinem persönlichen Normalbereich. Achte auf Schlaf und halte die Intensität eher moderat, bis er sich erholt.',
    })
  }

  const last3 = series.slice(-3)
  if (last3.length === 3 && last3.every((d) => num(d.sleepPct) && d.sleepPct < 85)) {
    out.push({
      id: 'sleep-short',
      tone: 'warn',
      title: 'Drei Nächte unter deinem Schlafbedarf',
      text: 'Du hast drei Nächte in Folge weniger als 85 % deines Bedarfs geschlafen. Die Schlafschuld drückt die Erholung; früher ins Bett zu gehen bringt am meisten.',
    })
  }

  if (last3.length === 3 && last3.every((d) => num(d.rhrZ) && d.rhrZ <= -1)) {
    out.push({
      id: 'rhr-up',
      tone: 'warn',
      title: 'Ruhepuls erhöht',
      text: 'Dein Ruhepuls liegt seit drei Tagen deutlich (mehr als 1 Standardabweichung) über deinem 30-Tage-Normal. Das kann an Belastung, Stress, Alkohol oder einem beginnenden Infekt liegen.',
    })
  }

  if (num(w0?.rampRate) && w0.rampRate > 7) {
    out.push({
      id: 'ramp',
      tone: 'info',
      title: 'Fitness steigt sehr schnell',
      text: `Deine Fitness (CTL) steigt um ${w0.rampRate.toFixed(1).replace('.', ',')} pro Woche. Über etwa 7 pro Woche wird es für viele schwer, die Erholung mitzuhalten.`,
    })
  }

  const w7 = series.length >= 8 ? wBy.get(series[series.length - 8].date) : undefined
  if (num(w0?.ctl) && num(w7?.ctl) && w0.ctl > w7.ctl && today.hrvTrend && today.hrvTrend.status !== 'below' && !out.some((i) => i.tone === 'warn')) {
    out.push({
      id: 'fit-up',
      tone: 'good',
      title: 'Fitness steigt, Erholung hält mit',
      text: 'Deine Fitness ist in den letzten 7 Tagen gestiegen, und die HRV bleibt in deinem Normalbereich. Die Belastung passt gerade gut zu dir.',
    })
  }
  return out
}
