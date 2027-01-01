/** Warnung nach einer Einheit: Pulsmesser ausgefallen, Puls passt nicht zur Leistung oder fehlt ganz */
import { addDaysIso, type Activity } from './biometricsEngine'
import { hrFaulty } from './streamAnalysis'
import { wayOf } from './vo2train'

/** Sekunden ohne brauchbaren Puls und Länge der Aufzeichnung, je Einheit (native/vo2Sync) */
export type HrGaps = Record<string, [bad: number, sec: number]>
/** so weit zurück werden die Sekundenwerte auf Ausfälle geprüft */
export const GAP_DAYS = 14
const MIN_SEC = 15 * 60

export type HrFault = { kind: 'gap'; bad: number; sec: number } | { kind: 'low' } | { kind: 'none' }

/** Läufe und Radfahrten ab 15 Minuten */
export const hrExpected = (a: Activity) => !!wayOf(a.type) && (a.durationSec ?? 0) >= MIN_SEC

export function hrFault(a: Activity, gaps: HrGaps, all: Activity[]): HrFault | null {
  if (!hrExpected(a)) return null
  if (a.hrIssue) return { kind: 'low' }
  if (!a.avgHr) {
    // nur ungewöhnlich, wenn er in derselben Sportart sonst mit Puls aufzeichnet
    const before = all.filter((x) => x.start < a.start && hrExpected(x) && wayOf(x.type) === wayOf(a.type)).sort((x, y) => (x.start < y.start ? 1 : -1)).slice(0, 10)
    return before.length >= 3 && before.filter((x) => x.avgHr || x.hrIssue).length * 2 > before.length ? { kind: 'none' } : null
  }
  const g = gaps[a.id]
  return g && hrFaulty(g[0], g[1]) ? { kind: 'gap', bad: g[0], sec: g[1] } : null
}

export interface HrWarning { title: string; text: string }

/** Text zur letzten Einheit; null = Puls in Ordnung, noch nicht geprüft oder Einheit älter als eine Woche */
export function hrWarning(a: Activity, gaps: HrGaps, all: Activity[], day: string): HrWarning | null {
  const f = a.date > addDaysIso(day, -7) ? hrFault(a, gaps, all) : null
  if (!f) return null
  const min = (s: number) => Math.max(1, Math.round(s / 60))
  const title = f.kind === 'gap' ? 'Puls ausgefallen' : f.kind === 'low' ? 'Puls unplausibel' : 'Kein Puls aufgezeichnet'
  const what = f.kind === 'gap'
    ? `In ${min(f.bad)} von ${min(f.sec)} Minuten fehlte ein brauchbarer Puls.`
    : f.kind === 'low' ? 'Der Puls passt nicht zur Leistung dieser Einheit.' : 'In Intervals steht für diese Einheit kein Durchschnittspuls.'
  const from = addDaysIso(day, -GAP_DAYS)
  const recent = all.filter((x) => x.date > from && x.start <= a.start && hrExpected(x))
  const n = recent.filter((x) => hrFault(x, gaps, all)).length
  return {
    title,
    text: `${what} Für die VO₂max zählt sie deshalb nicht. ${n >= 2 ? `Betroffen sind ${n} von ${recent.length} Einheiten der letzten 2 Wochen. ` : ''}Prüfe vor dem nächsten Start Sitz, Batterie und Verbindung des Pulsmessers.`,
  }
}
