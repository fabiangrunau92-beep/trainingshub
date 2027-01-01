/**
 * Bericht: 1–2 Sätze je Wert (note) und gemeinsame Bausteine für den Coach (utils/coachReport).
 * Feste Regeln, keine KI. Der Text übersetzt die Zahlen, statt sie zu wiederholen, und sagt nur, was die Werte hergeben.
 * Schwellen: Schlaf ab 20 min unter dem Ziel, Fitness ab 7 Punkten pro Woche zu schnell (wie utils/insights),
 * Schritte ab 8.000 (Paluch 2022, Saint-Maurice 2020; lib/facts).
 */
import { dm, hmH, type Metric } from './report'

const NUM = ['null', 'eine', 'zwei', 'drei', 'vier', 'fünf', 'sechs', 'sieben', 'acht', 'neun', 'zehn', 'elf', 'zwölf']
export const word = (n: number) => NUM[n] ?? String(n)
export const STEPS_GOOD = 8000
const FAST_WEEK = 7
export const LACK_H = 1 / 3

const known = (m: Metric) => m.points.flatMap((p) => (p.v ? [p.v] : []))
const mean = (l: number[]) => l.reduce((a, b) => a + b, 0) / l.length
const sd = (l: number[]) => { const m = mean(l); return Math.sqrt(l.reduce((s, x) => s + (x - m) ** 2, 0) / l.length) }

/** Dauer in Worten auf Viertelstunden, z. B. „eine Dreiviertelstunde“ */
export function spoken(h: number): string {
  const q = Math.max(1, Math.round(h * 4))
  if (q < 4) return ['', 'eine Viertelstunde', 'eine halbe Stunde', 'eine Dreiviertelstunde'][q]
  if (q === 4) return 'eine Stunde'
  return q % 4 ? `über ${word(Math.floor(q / 4))} Stunde${q < 8 ? '' : 'n'}` : `${word(q / 4)} Stunden`
}

/** längste Reihe von Tagen ohne Training */
export function longestGap(m: Metric): number {
  let best = 0
  let run = 0
  for (const p of m.points) { run = p.v ? 0 : run + 1; best = Math.max(best, run) }
  return best
}
const perWeek = (m: Metric) => ((m.count ?? 0) / m.points.length) * 7
/** Veränderung der Fitness in den letzten 7 Tagen */
const lastWeek = (m: Metric) => { const k = m.points.findLastIndex((p) => p.v != null), a = m.points[k - 7]?.v; return a != null ? m.points[k].v! - a : 0 }
export const lack = (m: Metric) => (m.goal ?? 0) - mean(known(m))
export const missing = (h: number) => { const t = spoken(h); return `${t.endsWith('Stunden') ? 'fehlen' : 'fehlt'} dir ${t.startsWith('über') ? '' : 'etwa '}${t} zu deinem Ziel` }

/** 1–2 Sätze unter jedem Wert: was die Zahl bedeutet, ohne den Text oben zu wiederholen */
export function note(m: Metric): string {
  const l = known(m)
  switch (m.id) {
    case 'train': {
      if (!m.count) return 'In diesem Zeitraum ist keine Einheit aufgezeichnet.'
      const w = Math.round(perWeek(m))
      const gap = longestGap(m)
      return `${w < 1 ? 'Das ist weniger als eine Einheit pro Woche' : `Das ${w === 1 ? 'ist' : 'sind'} etwa ${word(w)} Einheit${w === 1 ? '' : 'en'} pro Woche`}, ${gap <= 3 ? 'und lange Pausen gab es dabei keine.' : `die längste Pause dauerte ${word(gap)} Tage.`}`
    }
    case 'ctl':
      return `So viel Training bist du gewohnt${
        lastWeek(m) > FAST_WEEK ? '. Der Wert steigt gerade sehr schnell, also gönn dir auch ruhige Tage.'
        : m.verdict === 'better' ? ', und es ist mehr als vor einem Monat.'
        : m.verdict === 'worse' ? '. Mit regelmäßigen Einheiten geht es wieder nach oben.'
        : m.verdict === 'same' ? ', und dieses Niveau hältst du gut.' : '.'}`
    case 'steps': {
      const v = mean(l)
      const km = Math.round((v * 0.7) / 1000)
      return `Das ${km === 1 ? 'ist rund ein Kilometer' : `sind rund ${km} Kilometer`} zu Fuß am Tag, ${v >= STEPS_GOOD ? 'laut Studien ein richtig guter Bereich für die Gesundheit.' : 'und bis etwa 8.000 Schritte lohnt sich laut Studien jedes bisschen mehr.'}`
    }
    case 'kcal': {
      const both = m.points.filter((p) => p.v && p.part != null)
      if (!both.length) return 'Das ist dein gesamter Verbrauch, also Grundbedarf und Bewegung zusammen.'
      const rest = 1 - both.reduce((s, p) => s + p.part!, 0) / both.reduce((s, p) => s + p.v!, 0)
      const top = both.reduce((a, b) => (b.part! > a.part! ? b : a))
      return `Rund ${Math.round(rest * 20) * 5} % davon braucht dein Körper schon in Ruhe, der Rest kommt vom Bewegen, am meisten am ${dm(top.date)}`
    }
    case 'sleep': {
      const d = lack(m)
      const a = d >= LACK_H ? `Pro Nacht ${missing(d)}` : d > -LACK_H ? 'Damit bist du ziemlich genau bei deinem Ziel' : 'Damit schläfst du sogar mehr, als du dir vorgenommen hast'
      if (l.length < 6) return `${a}.`
      if (sd(l) > 1) return `${a}. Deine Nächte sind aber sehr unterschiedlich lang, von ${hmH(Math.min(...l))} bis ${hmH(Math.max(...l))} Stunden.`
      return `${a}, ${d >= LACK_H ? 'dafür' : 'und'} sind deine Nächte recht gleichmäßig lang.`
    }
    case 'hrv':
      return `Eine höhere HRV als sonst ist meist ein gutes Zeichen${
        m.trend === 'up' ? ', und zuletzt ist deine gestiegen.' : m.trend === 'down' ? '. Zuletzt lag deine niedriger, deshalb sind ein paar ruhigere Tage die vorsichtige Wahl.' : m.trend === 'same' ? ', deine ist stabil geblieben.' : '. Für einen Trend braucht es noch ein paar Nächte.'}`
    case 'rhr':
      return `Ein niedrigerer Ruhepuls als sonst ist meist ein gutes Zeichen${
        m.trend === 'down' ? ', und zuletzt ist deiner gesunken.' : m.trend === 'up' ? '. Zuletzt lag deiner höher, dahinter können Müdigkeit, Stress, Wärme oder ein Infekt stecken.' : m.trend === 'same' ? ', deiner ist stabil geblieben.' : '. Für einen Trend braucht es noch ein paar Nächte.'}`
    case 'weight':
      return m.verdict === 'same' ? 'Dein Gewicht hält sich, kleine Sprünge von Tag zu Tag kommen meist vom Essen und Trinken.' : 'Achte hier auf den Schnitt, denn einzelne Tage schwanken durch Essen und Trinken.'
  }
}

type Sign = 'good' | 'bad' | 'calm' | null
/** Zeichen der Erholung: letzte Woche zuerst, sonst der Vergleich mit den 30 Tagen davor */
function sign(m: Metric | undefined, good: 'up' | 'down'): Sign {
  if (!m) return null
  if (m.trend === 'up' || m.trend === 'down') return m.trend === good ? 'good' : 'bad'
  if (m.verdict === 'better') return 'good'
  if (m.verdict === 'worse') return 'bad'
  return m.trend === 'same' || m.verdict === 'same' ? 'calm' : null
}

/** HRV und Ruhepuls nach Richtung: auffällig, gut, ruhig */
export function signs(hrv: Metric | undefined, rhr: Metric | undefined) {
  const s: [string, Sign][] = [['HRV', sign(hrv, 'up')], ['Ruhepuls', sign(rhr, 'down')]]
  const of = (k: Sign) => s.filter((n) => n[1] === k).map((n) => n[0])
  return { bad: of('bad'), good: of('good'), calm: of('calm') }
}
