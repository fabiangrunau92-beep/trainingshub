/**
 * Bestes Zeitfenster für draußen: freie Zeit zwischen Aufstehen, Dienst und Bettzeit, dazu Tageslicht und Regen.
 * Kein Trainingsplan, nur die Zeit. Sonnenauf- und -untergang nach der üblichen Sonnenaufgangsgleichung
 * (Meeus, Astronomical Algorithms; auf etwa 2 Minuten genau), Wetter stündlich von Open-Meteo.
 * Faustregeln (nicht belegt): 30 min nach dem Aufstehen, 60 min vor und 45 min nach dem Dienst, Ende 2 h vor der
 * Bettzeit; trocken = Regenrisiko unter 40 %, Wind unter 50 km/h; mindestens 45 min, Vorschlag höchstens 3 h.
 */
import { CALM_MIN, MIN_WINDOW } from './duty'
import { HOME_MIN, minOfDay, NAP_MIN, PREP_MIN, type Shift } from './shifts'
import { hourScore, sky, type Hour } from './weather'

export interface Slot {
  from: number
  to: number
}
/** Minuten seit 0 Uhr, die der Dienst samt Weg belegt (Nachtdienst: mit Vorschlaf bis zum Tagesende) */
export function dutyBlock(s: Shift): Slot {
  return s.kind === 'nacht' ? { from: minOfDay(s.start) - PREP_MIN - NAP_MIN, to: 1440 } : { from: minOfDay(s.start) - PREP_MIN, to: minOfDay(s.end) + HOME_MIN }
}

/** Freie Zeit eines Tages; `fromMin` = frühester Beginn (heute: jetzt) */
export function freeSlots(shifts: Shift | Shift[] | null, wakeMin: number, bedMin: number, fromMin = 0): Slot[] {
  const bed = ((bedMin % 1440) + 1440) % 1440
  // Bettzeit nach Mitternacht gehört noch zu diesem Abend
  const day: Slot = { from: Math.max(wakeMin + 30, fromMin), to: Math.min((bed < 720 ? bed + 1440 : bed) - CALM_MIN, 1439) }
  // geteilter Dienst: jeder Teil belegt seine eigene Zeit
  let list = [day]
  for (const s of shifts ? [shifts].flat() : []) {
    const b = dutyBlock(s)
    list = list.flatMap((x) => [{ from: x.from, to: Math.min(x.to, b.from) }, { from: Math.max(x.from, b.to), to: x.to }])
  }
  return list.filter((s) => s.to - s.from >= MIN_WINDOW)
}

const RAD = Math.PI / 180
const J2000 = Date.UTC(2000, 0, 1, 12)
/** Sonnenauf- und -untergang in Ortszeit des Geräts (Minuten); null bei Polartag und Polarnacht */
export function sunTimes(day: string, lat: number, lon: number): Slot | null {
  const n = Math.round((Date.parse(day + 'T12:00:00Z') - J2000) / 86400000) - lon / 360
  const M = (357.5291 + 0.98560028 * n) * RAD
  const L = M + (1.9148 * Math.sin(M) + 0.02 * Math.sin(2 * M) + 0.0003 * Math.sin(3 * M) + 180 + 102.9372) * RAD
  const noon = n + 0.0053 * Math.sin(M) - 0.0069 * Math.sin(2 * L)
  const sinD = Math.sin(L) * Math.sin(23.4397 * RAD)
  const cosH = (Math.sin(-0.833 * RAD) - Math.sin(lat * RAD) * sinD) / (Math.cos(lat * RAD) * Math.cos(Math.asin(sinD)))
  if (Math.abs(cosH) > 1) return null
  const h = Math.acos(cosH) / (2 * Math.PI)
  return { from: minOfDay(J2000 + (noon - h) * 86400000), to: minOfDay(J2000 + (noon + h) * 86400000) }
}

/** good = hell und trocken, dark = trocken, aber dunkel, wet = hell mit Regenrisiko, bad = dunkel und nass */
export type WindowKind = 'good' | 'dark' | 'wet' | 'bad'
export interface OutWindow extends Slot {
  kind: WindowKind
  /** ganze zusammenhängende Zeit, in der es genauso gut passt */
  span: Slot
  /** Mittel und Höchstwerte im Fenster; null ohne Wetterdaten */
  wx: { temp: number; rain: number; wind: number } | null
}

const STEP = 5
const MAX_LEN = 180
export const DRY = 40
const dry = (h: Hour) => h.rain < DRY && h.wind < 50 && sky(h.code, h.rain) !== 'storm'

/** Bestes Fenster des Tages. `hours` = Stunden dieses Tages, leer ohne Wetterdaten */
export function bestOutdoor(slots: Slot[], sun: Slot | null, hours: Hour[]): OutWindow | null {
  const by = new Map(hours.map((h) => [+h.t.slice(11, 13), h]))
  const at = (m: number) => by.get(Math.floor(m / 60))
  const light = (m: number) => !sun || (m >= sun.from && m + STEP <= sun.to)
  const isDry = (m: number) => { const h = at(m); return !h || dry(h) }
  const LEVELS: [WindowKind, (m: number) => boolean][] = [['good', (m) => light(m) && isDry(m)], ['dark', isDry], ['wet', light], ['bad', () => true]]
  const wxOf = (s: Slot) => {
    const l = [...by.values()].filter((h) => { const m = +h.t.slice(11, 13) * 60; return m < s.to && m + 60 > s.from })
    return l.length ? { l, temp: l.reduce((a, h) => a + h.temp, 0) / l.length, rain: Math.max(...l.map((h) => h.rain)), wind: Math.max(...l.map((h) => h.wind)) } : null
  }
  for (const [kind, ok] of LEVELS) {
    let best: { s: Slot; span: Slot; score: number } | null = null
    for (const slot of slots) {
      const spans: Slot[] = []
      for (let m = Math.ceil(slot.from / STEP) * STEP; m + STEP <= slot.to; m += STEP) {
        if (!ok(m)) continue
        const last = spans.at(-1)
        if (last?.to === m) last.to = m + STEP
        else spans.push({ from: m, to: m + STEP })
      }
      for (const span of spans) {
        const len = Math.min(MAX_LEN, span.to - span.from)
        if (len < MIN_WINDOW) continue
        // ohne Wetter gibt es keinen Grund, eine Stunde vorzuziehen: ganze Zeit nennen
        const cands = !by.size || len < MAX_LEN ? [{ ...span }] : [span.from, ...Array.from({ length: 96 }, (_, i) => i * 15)].filter((f) => f >= span.from && f + len <= span.to).map((from) => ({ from, to: from + len }))
        for (const s of cands) {
          const w = wxOf(s)
          const score = (w ? w.l.reduce((a, h) => a + hourScore(h), 0) / w.l.length : 1) * (0.6 + 0.4 * Math.min(1, (s.to - s.from) / 120))
          if (!best || score > best.score + 1e-9) best = { s, span, score }
        }
      }
    }
    if (best) {
      const w = wxOf(best.s)
      return { ...best.s, kind, span: best.span, wx: w && { temp: w.temp, rain: w.rain, wind: w.wind } }
    }
  }
  return null
}
