/**
 * Begründung einer Empfehlung: höchstens drei Gründe, direkt aus deinen Daten, stärkster zuerst.
 * Jeder Grund nennt den Wert und den Vergleich mit dir selbst (persönlicher Normalbereich, Bedarf, Form).
 */
export interface ReasonInput {
  provisional: boolean
  missing: string[]
  restWhy?: string | null
  /** z-Werte gegen deinen 30-Tage-Normalbereich (+ = besser als normal) */
  hrvZ: number | null
  rhrZ: number | null
  sleepH: number | null
  needH: number | null
  tsb: number | null
  hardDaysAgo: number | null
  afterNight: boolean
  shiftToday: string | null
}

/** Stärke der Abweichung in Worten statt Statistik */
const deg = (z: number) => (Math.abs(z) >= 1.5 ? 'deutlich ' : Math.abs(z) < 1 ? 'leicht ' : '')
const hm = (h: number) => {
  const m = Math.round(Math.abs(h) * 60)
  return `${Math.floor(m / 60)}:${String(m % 60).padStart(2, '0')}`
}

export function reasons(o: ReasonInput): string[] {
  const out: [number, string][] = []
  if (o.provisional) out.push([10, `Vorläufig: Von heute fehlen noch ${o.missing.join(', ')}. Deine Uhr hat noch nicht an Intervals übertragen.`])
  if (o.afterNight) out.push([9, 'Nachtdienst hinter dir: Der Körper schläft gegen seine innere Uhr.'])
  if (o.restWhy) out.push([8, o.restWhy])
  if (o.hrvZ != null && Math.abs(o.hrvZ) >= 0.5) out.push([6 + Math.min(2, Math.abs(o.hrvZ)), `HRV ${deg(o.hrvZ)}${o.hrvZ > 0 ? 'über' : 'unter'} deinem Normalbereich.`])
  if (o.rhrZ != null && Math.abs(o.rhrZ) >= 0.5) out.push([5 + Math.min(2, Math.abs(o.rhrZ)), `Ruhepuls ${deg(o.rhrZ)}${o.rhrZ > 0 ? 'niedriger' : 'höher'} als bei dir üblich.`])
  if (o.sleepH != null && o.needH != null && Math.abs(o.sleepH - o.needH) >= 0.5)
    out.push([5 + Math.min(2, Math.abs(o.sleepH - o.needH) / 1.5), `Schlaf ${hm(o.sleepH)} h, ${o.sleepH < o.needH ? `${hm(o.needH - o.sleepH)} h unter` : `${hm(o.sleepH - o.needH)} h über`} deinem Bedarf.`])
  if (o.tsb != null && (o.tsb < -15 || o.tsb > 10)) out.push([4 + Math.min(2, Math.abs(o.tsb) / 20), `Form ${Math.round(o.tsb)}: ${o.tsb < 0 ? 'Ermüdung aus den letzten Tagen ist hoch.' : 'du bist ausgeruht.'}`])
  if (o.hardDaysAgo != null && o.hardDaysAgo < 2) out.push([4.5, o.hardDaysAgo === 0 ? 'Heute schon hart trainiert.' : 'Gestern eine harte Einheit.'])
  if (o.shiftToday) out.push([3, o.shiftToday])
  return out
    .sort((a, b) => b[0] - a[0])
    .slice(0, 3)
    .map(([, t]) => t)
}
