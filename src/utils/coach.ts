import type { DayMetrics } from './biometricsEngine'

const f1 = (v: number) => v.toFixed(1).replace('.', ',')

export interface CoachTip {
  title: string
  text: string
}

/** Regelbasierter Tagestipp aus Recovery, Strain und Schlaf */
export function coachTip(m: DayMetrics | null, isToday: boolean, stop: string | null = null): CoachTip {
  if (!m) return { title: 'Keine Daten', text: 'Verbinde Intervals.icu, damit Erholung, Schlaf und Belastung berechnet werden.' }
  if (m.status === 'nodata') return { title: 'Keine Morgenwerte', text: 'Für diesen Tag fehlen HRV und Ruhepuls. Uhr synchronisieren oder Wellness in Intervals.icu prüfen.' }
  if (m.status === 'baseline')
    return { title: 'Baseline im Aufbau', text: 'Noch zu wenig Vortage für deinen Normalbereich. Ab 3 Tagen gibt es einen ersten Erholungswert, ab 14 Tagen ist er stabil.' }

  // Tageslimit erreicht oder Pause: keine Aufforderung zu mehr Last
  if (stop && m.zone !== 'red') return { title: 'Für heute genug', text: `Erholung ${m.recovery} %. ${stop}` }
  const [lo, hi] = m.target!
  const rest = m.strain >= lo
  const sleepLine =
    m.sleepPct != null && m.sleepPct < 85 ? ` Schlaf war mit ${m.sleepPct} % knapp, heute Abend etwa ${f1(m.need.totalH)} h einplanen.` : ''
  const done = isToday && rest ? ` Mit ${f1(m.strain)} bist du schon im Zielbereich.` : ''

  if (m.zone === 'green')
    return { title: `Bereit für Belastung`, text: `Erholung ${m.recovery} %. Ziel-Tageslast ${f1(lo)}–${f1(hi)}: guter Tag für Intervalle oder eine lange Einheit.${done}${sleepLine}` }
  if (m.zone === 'yellow')
    return { title: `Moderat trainieren`, text: `Erholung ${m.recovery} %. Ziel-Tageslast ${f1(lo)}–${f1(hi)}: Grundlage oder Technik, harte Intervalle eher verschieben.${done}${sleepLine}` }
  return { title: `Erholung priorisieren`, text: `Erholung ${m.recovery} %. Ziel-Tageslast unter ${f1(hi)}: lockere Bewegung, Mobilität, früh schlafen.${sleepLine}` }
}
