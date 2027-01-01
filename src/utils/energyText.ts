/** Sätze zur Energiekurve: höchstens drei, der wichtigste Grund zuerst */
import type { EnergyDay } from '../lib/useEnergyDay'
import { hardestHour } from './energyDay'
import { toClock } from './sleepPlan'

const at = (t: number) => toClock(Math.round(t / 5) * 5)
export const hourLabel = (t: number) => `${(t / 60) % 24}–${(t / 60 + 1) % 24 || 24}`

type D = Pick<EnergyDay, 'points' | 'now' | 'value' | 'parts' | 'hours' | 'tired' | 'data'>

function cause(d: D): string | null {
  const h = hardestHour(d.hours)
  if (h) {
    const from = (h.t / 60) % 24
    const z = h.tension
    if (z && z.z >= 1) return `Außerhalb des Trainings hat dich die Stunde von ${from} bis ${from + 1} Uhr nach dieser Schätzung am meisten gekostet, denn dein Puls lag mit ${Math.round(z.hr)} um ${Math.round(z.hr - z.expect)} Schläge höher, als deine Schritte erklären${h.stressed ? ', und du hast dich gestresst gefühlt' : ''}.`
    return `In der Stunde von ${from} bis ${from + 1} Uhr hast du „Gestresst“ eingetragen, deshalb fällt die Kurve dort stärker.`
  }
  const l = ([['dein Training', -d.parts.train], ['deine Schritte', -d.parts.steps], ['die wachen Stunden', -d.parts.awake]] as [string, number][]).sort((a, b) => b[1] - a[1])
  if (l[0][1] < 3) return null
  return `Am meisten gekostet ${l[0][0].startsWith('dein ') ? 'hat dich' : 'haben dich'} bisher ${l[0][0]} mit ${Math.round(l[0][1])} Punkten, danach ${l[1][0]} mit ${Math.round(l[1][1])}.`
}

export function energyText(d: D): string[] {
  const first = d.points[0]
  const last = d.points[d.points.length - 1]
  const a = Math.round(first.v)
  const z = Math.round(last.v)
  const out: string[] = []
  const more = d.now != null && d.now < last.t - 30
  const way = (v: number) => (v < a ? `von ${a} auf ${v} % gesunken` : v > a ? `von ${a} auf ${v} % gestiegen` : `bei ${a} % geblieben`)
  if (more) out.push(`Seit ${at(first.t)} Uhr ist der Akku ${way(d.value)}, bis zur Bettzeit um ${at(last.t)} Uhr sind es ohne weiteres Training noch etwa ${z} %.`)
  else out.push(`Zwischen ${at(first.t)} und ${at(last.t)} Uhr ist der Akku ${way(z)}.`)
  const c = cause(d)
  if (c) out.push(d.now == null ? c.replace(' bisher', '') : c)
  if (d.tired) {
    const past = d.now == null || d.now > d.tired[0]
    const span = d.tired[1] < last.t ? `zwischen etwa ${at(d.tired[0])} und ${at(d.tired[1])} Uhr` : `ab etwa ${at(d.tired[0])} Uhr`
    out.push(`Nach dem Schlafmodell ${past ? 'warst' : 'wirst'} du ${span} wahrscheinlich deutlich müde${past ? '' : ', plane dort eher Pausen als schwere Aufgaben'}.`)
  }
  return out
}

/** was der Kurve an diesem Tag fehlt; null = alles da */
export function dataGap(d: D): string | null {
  if (!d.data.steps && !d.data.hr) return 'Für diesen Tag gibt es keine Werte je Stunde aus Health Connect. Die Schritte sind deshalb gleichmäßig über den Tag verteilt.'
  if (!d.data.hr) return 'Der Puls je Stunde fehlt für diesen Tag, deshalb kann die App Anspannung hier nicht erkennen.'
  if (!d.data.ready) return `Die App lernt noch, welcher Puls bei dir zu wie viel Bewegung gehört (${d.data.learned} von 60 Stunden). Danach zählt auch ein erhöhter Puls ohne Bewegung mit.`
  return null
}
