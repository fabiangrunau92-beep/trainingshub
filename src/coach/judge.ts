/**
 * Datentrainer: ordnet jeden Wert gegen die eigene Vergangenheit ein – komplett auf dem Gerät, ohne Internet.
 * Methode: Perzentil im eigenen Jahresverlauf (robust gegen Ausreißer), Abstand zum 30-Tage-Schnitt
 * und Trend (Schnitt 7 Tage gegen die 21 Tage davor). „Auffällig“ verlangt zusätzlich einen Abstand, der über die übliche Schwankung hinausgeht. Keine erfundenen Normen: Vergleich nur mit dir selbst.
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
  /** Sätze, die etwas Absolutes zusagen, richten sich nach dem Wert selbst: ab hier „mid“, ab hier „hi“ */
  abs?: [number, number]
  /** kleinster Abstand, der überhaupt etwas sagt (sonst 2 % des eigenen Schnitts); wie in der Erholung: Ruhepuls 1,5 Schläge, HRV 5 % */
  min?: number
  minRel?: number
}
/** „Auffällig“ erst ab so vielen üblichen Schwankungen Abstand */
const ODD = 1.5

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
const known = (l: (number | null | undefined)[]) => l.filter((x): x is number => x != null && Number.isFinite(x))

export const CHIP: Record<Level, string> = { top: 'Spitzenwert', good: 'Gut', normal: 'Normal', low: 'Unter Schnitt', bad: 'Auffällig', high: 'Höher als sonst', new: 'Im Aufbau' }

/** hist: ältere Werte (älteste zuerst), ohne den heutigen; bei Tagen ein Eintrag je Kalendertag, null = nicht gemessen; noun: was ein Wert ist (Tage, Wochen, Einheiten) */
export function judge(def: MetricDef, value: number | null | undefined, hist: (number | null | undefined)[], noun = 'Tage'): Judgement | null {
  if (value == null || !Number.isFinite(value)) return null
  const h = known(hist)
  if (h.length < 7) return { level: 'new', chip: CHIP.new, text: h.length ? `Bisher ${h.length === 1 ? 'gibt es einen Vergleichswert' : `gibt es ${h.length} Vergleichswerte`}, ab sieben ordne ich ihn ein.` : 'Sobald es sieben Vergleichswerte gibt, ordne ich ihn ein.', vs: null, pct: null, n: h.length }
  const below = h.filter((x) => x < value).length
  const same = h.filter((x) => x === value).length
  const pct = Math.min(99, Math.max(1, Math.round(((below + same / 2) / h.length) * 100)))
  const days = noun === 'Tage'
  // Zeitfenster nach Kalendertagen: Lücken dürfen keine alten Werte in die „letzten 30 Tage“ ziehen
  const cal = days ? hist : h
  const last30 = known(cal.slice(-30))
  const a30 = last30.length ? mean(last30) : value
  const diff = value - a30
  const rel = a30 !== 0 ? (diff / Math.abs(a30)) * 100 : Math.sign(diff) * 100
  const span = days && h.length >= 300 ? 'der Tage im letzten Jahr' : `der letzten ${h.length} ${noun}`
  // Trend: 7 Tage (inkl. heute) gegen die 21 davor
  const r7 = [...known(cal.slice(-6)), value]
  const p21 = known(cal.slice(-27, -6))
  const tr = p21.length >= 10 && r7.length >= 4 ? ((mean(r7) - mean(p21)) / Math.abs(mean(p21) || 1)) * 100 : 0
  // Nur bei Tagen: Wochen- und Einheitenwerte sind Schnitte über 4 Wochen, ihr Vergleich endet davor
  const trend = days && Math.abs(tr) >= 5 ? (tr > 0 ? ', zuletzt mit steigender Tendenz' : ', zuletzt mit fallender Tendenz') : ''
  const avg = days ? '30-Tage-Schnitt' : 'Schnitt'
  // Abstand zweier Prozentwerte sind Punkte, keine Prozent
  const unit = def.unit === '%' ? (fmt(Math.abs(diff), def.dec) === '1' ? 'Punkt' : 'Punkte') : def.unit
  const vs = last30.length < 3 ? null : Math.abs(rel) < 2 ? `wie dein ${avg}` : `${rel > 0 ? '+' : '−'}${fmt(Math.abs(diff), def.dec)}${unit ? ' ' + unit : ''} zum ${avg}`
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
  // der Rang allein reicht nicht: Bei sehr gleichmäßigen Werten ist schon ein Schlag mehr der schlechteste des Jahres
  const m = mean(h)
  const floor = def.min ?? Math.abs(m) * (def.minRel ?? 0.02)
  const off = def.better === 'up' ? m - value : value - m
  if (level === 'bad' && off < ODD * Math.max(floor, Math.sqrt(h.reduce((s, x) => s + (x - m) ** 2, 0) / (h.length - 1)))) level = 'low'
  const tiny = level === 'low' && off < floor
  if (tiny) level = 'normal'
  first = tiny ? `Der Wert liegt in deinem üblichen Bereich${trend}.` : score >= 50 ? `Der Wert ist besser als ${prep}${score} % ${span}${trend}.` : `Der Wert ist schwächer als ${prep}${100 - score} % ${span}${trend}.`
  const say = def.abs ? (value >= def.abs[1] ? def.say.hi : value >= def.abs[0] ? def.say.mid : def.say.lo) : level === 'top' || level === 'good' ? def.say.hi : level === 'normal' ? def.say.mid : def.say.lo
  return { level, chip: CHIP[level], text: `${first} ${say}`, vs, pct, n: h.length }
}

export const LEVEL_TONE: Record<Level, 'good' | 'ok' | 'warn' | 'bad' | 'info'> = { top: 'good', good: 'good', normal: 'ok', low: 'warn', bad: 'bad', high: 'warn', new: 'info' }
