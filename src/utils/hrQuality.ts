import type { Activity } from './biometricsEngine'

/**
 * Puls-Ausreißer: Brustgurt/Uhr verliert das Signal (z. B. Zwift-Fahrten mit Ø 93 bpm bei 184 W).
 * Erkennung nur mit Wattmessung, weil Watt die unabhängige Bezugsgröße ist:
 * 1) Efficiency Factor (NP ÷ Ø-Puls, Allen & Coggan) > 1,35 × eigener Median derselben Sportart
 * 2) ≥ 85 % der Pulszeit in Z1, obwohl die Intensität (IF) ≥ 0,60 ist (Watt sagt Z2/Z3)
 * Betroffene Aktivitäten behalten Watt und Load; pulsbasierte Werte (Ø/Max-Puls, EF, TRIMP, HF-Zonen,
 * Entkopplung) werden aus allen Trends genommen und nur als Rohwert in der Einheit gezeigt.
 */
export const EF_FACTOR = 1.35
const MIN_SEC = 15 * 60
const group = (t: string) => (/Ride/.test(t) ? 'ride' : /Run/.test(t) ? 'run' : t)

const efOf = (a: Activity) => {
  const hr = a.avgHr
  if (!hr || hr < 40) return null
  const w = a.np ?? a.avgWatts
  return a.ef ?? (w ? w / hr : null)
}

const median = (l: number[]) => {
  const s = [...l].sort((x, y) => x - y)
  const m = s.length >> 1
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2
}

export function hrIssueOf(a: Activity, baseEf: number | null): string | null {
  if (a.avgHr && a.avgHr < 40 && (a.durationSec ?? 0) >= MIN_SEC) return `Ein Puls von ${Math.round(a.avgHr)} im Schnitt ist beim Training nicht plausibel`
  if (!a.avgHr || !(a.np ?? a.avgWatts) || (a.durationSec ?? 0) < MIN_SEC) return null
  const ef = efOf(a)
  if (ef != null && baseEf != null && ef > EF_FACTOR * baseEf) return `Puls zu niedrig für die Leistung (EF ${ef.toFixed(2).replace('.', ',')} statt üblich ${baseEf.toFixed(2).replace('.', ',')})`
  const z = a.hrZoneSecs
  const tot = z?.reduce((x, y) => x + y, 0) ?? 0
  if (z && tot > 0 && z[0] / tot >= 0.85 && (a.intensity ?? 0) >= 60) return 'Fast nur Zone 1 beim Puls, die Watt zeigen aber Zone 2–3'
  return null
}

/** Lauf: Intervals liefert ohne Wattmesser keine Effizienz → Meter pro Herzschlag (immer dieselbe Einheit, auch mit Laufwatt) */
export function withRunEf(list: Activity[]): Activity[] {
  return list.map((a) => (/Run/.test(a.type) ? { ...a, ef: !a.hrIssue && a.avgSpeed && a.avgHr && a.avgHr > 80 ? (a.avgSpeed * 60) / a.avgHr : null } : a))
}

export function markHrIssues(list: Activity[]): Activity[] {
  const by = new Map<string, number[]>()
  for (const a of list) {
    if ((a.durationSec ?? 0) < MIN_SEC) continue
    const ef = efOf(a)
    if (ef == null) continue
    const g = group(a.type)
    by.set(g, [...(by.get(g) ?? []), ef])
  }
  const base = new Map<string, number>()
  for (const [g, l] of by) if (l.length >= 8) base.set(g, median(l))
  return list.map((a) => {
    // Puls fehlt oder ist in Intervals ausgeblendet: Effizienz und Entkopplung stammen dann noch vom ungültigen Signal
    if (!a.avgHr) return a.ef == null && a.decoupling == null ? a : { ...a, ef: null, decoupling: null }
    const why = hrIssueOf(a, base.get(group(a.type)) ?? null)
    if (!why) return a
    return {
      ...a,
      hrIssue: why,
      hrRaw: { avgHr: a.avgHr, maxHr: a.maxHr, ef: a.ef ?? null },
      avgHr: null,
      maxHr: null,
      ef: null,
      trimp: null,
      hrZoneSecs: null,
      decoupling: null,
    }
  })
}
