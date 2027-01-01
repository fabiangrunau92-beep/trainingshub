/**
 * Datentrainer: ordnet jeden Wert gegen die eigene Vergangenheit ein – komplett auf dem Gerät, ohne Internet.
 * Methode: Perzentil im eigenen Jahresverlauf (robust gegen Ausreißer), Abstand zum 30-Tage-Schnitt
 * und Trend (Schnitt 7 Tage gegen die 21 Tage davor). Keine erfundenen Normen: Vergleich nur mit dir selbst.
 */
export type Better = 'up' | 'down' | 'mid'
export type Level = 'top' | 'good' | 'normal' | 'low' | 'bad' | 'high' | 'new'

export interface MetricDef {
  key: string
  label: string
  unit: string
  better: Better
  dec: number
  /** Ein Satz je Lage: gut/stark, normal, schwach (bei 'mid': hoch, normal, niedrig) */
  say: { hi: string; mid: string; lo: string }
}

export interface Judgement {
  level: Level
  chip: string
  /** 1. Satz: Einordnung im eigenen Verlauf, 2. Satz: was es bedeutet / was tun */
  text: string
  /** Abstand zum Schnitt als Zahl, steht neben dem Wert statt im Text */
  vs: string | null
  pct: number | null
  n: number
}

const fmt = (v: number, dec: number) => (Math.round(v * 10 ** dec) / 10 ** dec).toLocaleString('de-DE', { minimumFractionDigits: dec, maximumFractionDigits: dec })
const mean = (l: number[]) => l.reduce((a, b) => a + b, 0) / l.length

export const CHIP: Record<Level, string> = { top: 'Spitzenwert', good: 'Gut', normal: 'Normal', low: 'Unter Schnitt', bad: 'Auffällig', high: 'Höher als sonst', new: 'Im Aufbau' }

/** hist: ältere Werte (älteste zuerst), ohne den heutigen; noun: was ein Wert ist (Tage, Wochen, Einheiten) */
export function judge(def: MetricDef, value: number | null | undefined, hist: (number | null | undefined)[], noun = 'Tage'): Judgement | null {
  if (value == null || !Number.isFinite(value)) return null
  const h = hist.filter((x): x is number => x != null && Number.isFinite(x))
  if (h.length < 7) return { level: 'new', chip: CHIP.new, text: h.length ? `Bisher ${h.length === 1 ? 'gibt es einen Vergleichswert' : `gibt es ${h.length} Vergleichswerte`}, ab sieben ordne ich ihn ein.` : 'Sobald es sieben Vergleichswerte gibt, ordne ich ihn ein.', vs: null, pct: null, n: h.length }
  const below = h.filter((x) => x < value).length
  const same = h.filter((x) => x === value).length
  const pct = Math.min(99, Math.max(1, Math.round(((below + same / 2) / h.length) * 100)))
  const last30 = h.slice(-30)
  const a30 = mean(last30)
  const diff = value - a30
  const rel = a30 !== 0 ? (diff / Math.abs(a30)) * 100 : 0
  const days = noun === 'Tage'
  const span = days && h.length >= 300 ? 'der Tage im letzten Jahr' : `der letzten ${h.length} ${noun}`
  // Trend: 7 Tage (inkl. heute) gegen die 21 davor
  const r7 = [...h.slice(-6), value]
  const p21 = h.slice(-27, -6)
  const tr = p21.length >= 10 ? ((mean(r7) - mean(p21)) / Math.abs(mean(p21) || 1)) * 100 : 0
  // Nur bei Tagen: Wochen- und Einheitenwerte sind Schnitte über 4 Wochen, ihr Vergleich endet davor
  const trend = days && Math.abs(tr) >= 5 ? (tr > 0 ? ', zuletzt mit steigender Tendenz' : ', zuletzt mit fallender Tendenz') : ''
  const avg = days ? '30-Tage-Schnitt' : 'Schnitt'
  // Abstand zweier Prozentwerte sind Punkte, keine Prozent
  const unit = def.unit === '%' ? (fmt(Math.abs(diff), def.dec) === '1' ? 'Punkt' : 'Punkte') : def.unit
  const vs = Math.abs(rel) < 2 ? `wie dein ${avg}` : `${rel > 0 ? '+' : '−'}${fmt(Math.abs(diff), def.dec)}${unit ? ' ' + unit : ''} zum ${avg}`
  const prep = days ? 'an ' : 'in '
  let level: Level
  let first: string
  if (def.better === 'mid') {
    // „Normal“ hieße beim Gewicht auch „Normalgewicht“; das sagt erst die Einordnung nach Größe
    level = pct >= 85 ? 'high' : pct <= 15 ? 'low' : 'normal'
    first = level === 'normal' ? `Der Wert liegt in deinem üblichen Bereich${trend}.` : level === 'high' ? `Der Wert ist höher als ${prep}${pct} % ${span}${trend}.` : `Der Wert ist niedriger als ${prep}${100 - pct} % ${span}${trend}.`
    const say = level === 'high' ? def.say.hi : level === 'low' ? def.say.lo : def.say.mid
    return { level, chip: level === 'low' ? 'Niedriger als sonst' : def.key === 'weight' && level === 'normal' ? 'Wie sonst' : CHIP[level], text: `${first} ${say}`, vs, pct, n: h.length }
  }
  const score = def.better === 'up' ? pct : 100 - pct
  level = score >= 90 ? 'top' : score >= 65 ? 'good' : score >= 35 ? 'normal' : score >= 12 ? 'low' : 'bad'
  first = score >= 50 ? `Der Wert ist besser als ${prep}${score} % ${span}${trend}.` : `Der Wert ist schwächer als ${prep}${100 - score} % ${span}${trend}.`
  const say = level === 'top' || level === 'good' ? def.say.hi : level === 'normal' ? def.say.mid : def.say.lo
  return { level, chip: CHIP[level], text: `${first} ${say}`, vs, pct, n: h.length }
}

export const LEVEL_TONE: Record<Level, 'good' | 'ok' | 'warn' | 'bad' | 'info'> = { top: 'good', good: 'good', normal: 'ok', low: 'warn', bad: 'bad', high: 'warn', new: 'info' }
