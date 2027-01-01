import { listDe } from './dataStatus'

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
  if (o.provisional) out.push([10, `Von heute ${o.missing.length === 1 ? 'fehlt' : 'fehlen'} noch ${listDe(o.missing)}, weil deine Uhr noch nicht an Intervals übertragen hat.`])
  if (o.afterNight) out.push([9, 'Du hast einen Nachtdienst hinter dir und gegen deine innere Uhr geschlafen.'])
  if (o.restWhy) out.push([8, o.restWhy])
  if (o.hrvZ != null && Math.abs(o.hrvZ) >= 0.5) out.push([6 + Math.min(2, Math.abs(o.hrvZ)), `Deine HRV ist ${deg(o.hrvZ)}${o.hrvZ > 0 ? 'höher' : 'niedriger'} als sonst.`])
  if (o.rhrZ != null && Math.abs(o.rhrZ) >= 0.5) out.push([5 + Math.min(2, Math.abs(o.rhrZ)), `Dein Ruhepuls ist ${deg(o.rhrZ)}${o.rhrZ > 0 ? 'niedriger' : 'höher'} als sonst.`])
  if (o.sleepH != null && o.needH != null && Math.abs(o.sleepH - o.needH) >= 0.5)
    out.push([5 + Math.min(2, Math.abs(o.sleepH - o.needH) / 1.5), `Du hast ${hm(o.sleepH)} h geschlafen, das sind ${o.sleepH < o.needH ? `${hm(o.needH - o.sleepH)} h weniger` : `${hm(o.sleepH - o.needH)} h mehr`}, als du brauchst.`])
  if (o.tsb != null && (o.tsb < -15 || o.tsb > 10)) out.push([4 + Math.min(2, Math.abs(o.tsb) / 20), o.tsb < 0 ? `Rechnerisch bist du von den letzten Tagen noch müde (Form −${Math.abs(Math.round(o.tsb))}).` : `Rechnerisch bist du vom Training ausgeruht (Form +${Math.round(o.tsb)}).`])
  if (o.hardDaysAgo != null && o.hardDaysAgo < 2) out.push([4.5, o.hardDaysAgo === 0 ? 'Heute hast du schon hart trainiert.' : 'Gestern hattest du eine harte Einheit.'])
  if (o.shiftToday) out.push([3, o.shiftToday])
  return out
    .sort((a, b) => b[0] - a[0])
    .slice(0, 3)
    .map(([, t]) => t)
}
