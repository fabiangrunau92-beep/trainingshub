/** Auswertung der Schritte: Summen, Ziel, Serie, Rekord und grobe Strecke */
export interface StepDay {
  date: string
  v: number | null
}
export interface StepStats {
  /** Schnitt der abgeschlossenen Tage */
  avg7: number | null
  avg30: number | null
  /** Anteil der letzten 30 abgeschlossenen Tage mit Ziel, 0–1 */
  hit: number | null
  hitN: number
  n30: number
  /** Tage in Folge mit Ziel; der laufende Tag zählt mit, sobald er es schafft, und bricht sonst nichts ab */
  streak: number
  best: { date: string; v: number } | null
  sums: { week: number; month: number; year: number }
}

const mean = (l: number[]) => (l.length ? l.reduce((a, b) => a + b, 0) / l.length : null)

/** `days` älteste zuerst und lückenlos, der letzte ist der gewählte Tag; `open` = er läuft noch */
export function stepStats(days: StepDay[], goal: number, open: boolean, weekStart: string): StepStats {
  const done = open ? days.slice(0, -1) : days
  const vals = (l: StepDay[]) => l.flatMap((d) => (d.v == null ? [] : [d.v]))
  const m = vals(done.slice(-30))
  const end = days.at(-1)?.date ?? ''
  let streak = 0
  for (let i = days.length - 1; i >= 0; i--) {
    const v = days[i].v
    if (v != null && v >= goal) streak++
    else if (!(open && i === days.length - 1)) break
  }
  const sum = (from: string) => days.reduce((s, d) => s + (d.date >= from ? (d.v ?? 0) : 0), 0)
  const hitN = m.filter((v) => v >= goal).length
  return {
    avg7: mean(vals(done.slice(-7))),
    avg30: mean(m),
    hit: m.length ? hitN / m.length : null,
    hitN,
    n30: m.length,
    streak,
    best: days.reduce<StepStats['best']>((b, d) => (d.v != null && d.v > 0 && (!b || d.v > b.v) ? { date: d.date, v: d.v } : b), null),
    sums: { week: sum(weekStart), month: sum(`${end.slice(0, 7)}-01`), year: sum(`${end.slice(0, 4)}-01-01`) },
  }
}

/** Grobe Strecke in km: Schrittlänge beim Gehen etwa 41,4 % der Körpergröße (Faustregel, keine Messung) */
export const stepKm = (steps: number, heightCm: number | null | undefined) => (heightCm ? (steps * heightCm * 0.414) / 100000 : null)
