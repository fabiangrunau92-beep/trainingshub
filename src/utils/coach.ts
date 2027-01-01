import type { DayMetrics } from './biometricsEngine'

const f1 = (v: number) => v.toFixed(1).replace('.', ',')

export interface CoachTip {
  title: string
  text: string
}

/** Regelbasierter Tagestipp aus Recovery, Strain und Schlaf */
export function coachTip(m: DayMetrics | null, isToday: boolean, stop: string | null = null, late = false): CoachTip {
  if (!m) return { title: 'Keine Daten', text: 'Verbinde Intervals.icu, damit Erholung, Schlaf und Belastung berechnet werden.' }
  if (m.status === 'nodata') return { title: 'Keine Morgenwerte', text: 'Für diesen Tag fehlen HRV und Ruhepuls. Uhr synchronisieren oder Wellness in Intervals.icu prüfen.' }
  if (m.status === 'baseline' && m.quality.recovery.reasons[0]?.startsWith('Neue Uhr'))
    return { title: 'Neue Uhr lernt dich kennen', text: 'Jede Uhr misst HRV und Ruhepuls etwas anders. Nach 3 Tagen mit dieser Uhr gibt es wieder einen Erholungswert, ab 14 Tagen wird er verlässlicher.' }
  if (m.status === 'baseline')
    return { title: 'Baseline im Aufbau', text: 'Noch zu wenig Vortage für deinen Normalbereich. Ab 3 Tagen gibt es einen ersten Erholungswert, ab 14 Tagen wird er verlässlicher.' }

  // Tageslimit erreicht oder Pause: keine Aufforderung zu mehr Last
  if (stop && m.zone !== 'red') return { title: 'Für heute genug', text: `Erholung ${m.recovery} %. ${stop}` }
  // ab 20 Uhr gehört der Rat zur Nacht, nicht mehr zum Training
  if (late && isToday) return { title: m.zone === 'green' ? 'Hoher Erholungswert' : m.zone === 'yellow' ? 'Ruhig ausklingen lassen' : 'Schlaf geht jetzt vor', text: `Erholung ${m.recovery} %. Eine lange Nacht ist jetzt sinnvoller als Training, etwa ${f1(m.need.totalH)} h sind dein Bedarf.` }
  const [lo, hi] = m.target!
  const rest = m.strain >= lo
  // über dem Zielbereich, auch durch andere Sportarten: nichts mehr draufsetzen
  if (isToday && m.strain > hi) return { title: 'Für heute genug', text: `Erholung ${m.recovery} %. Mit ${f1(m.strain)} liegst du schon über deinem Ziel von ${f1(hi)}. Der Rest des Tages darf ruhig bleiben.` }
  const sleepLine =
    m.sleepPct != null && m.sleepPct < 85 ? ` Schlaf war mit ${m.sleepPct} % knapp, heute Abend etwa ${f1(m.need.totalH)} h einplanen.` : ''
  const done = isToday && rest ? ` Mit ${f1(m.strain)} bist du schon im Zielbereich.` : ''

  if (m.zone === 'green')
    return { title: `Bereit für Belastung`, text: `Erholung ${m.recovery} %. Ziel-Tageslast ${f1(lo)}–${f1(hi)}: fühlst du dich gut, passen Intervalle oder eine lange Einheit.${done}${sleepLine}` }
  if (m.zone === 'yellow')
    return { title: `Moderat trainieren`, text: `Erholung ${m.recovery} %. Ziel-Tageslast ${f1(lo)}–${f1(hi)}: Grundlage oder Technik, harte Intervalle eher verschieben.${done}${sleepLine}` }
  return { title: `Erholung priorisieren`, text: `Erholung ${m.recovery} %. Ziel-Tageslast unter ${f1(hi)}: lockere Bewegung, Mobilität, früh schlafen.${sleepLine}` }
}
