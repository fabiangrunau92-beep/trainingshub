/**
 * Fahrplan für den Nachtdienst: feste Schritte aus Dienstbeginn und Dienstende.
 *
 * Belegt (Abstracts gelesen, 28.12.2026):
 * - Schlaf am Abend vor dem Dienst und Koffein halten nachts wacher (Schweitzer et al. 2006, Sleep 29:39; Labor und Praxis).
 * - Koffein senkt Fehler bei Schichtarbeit (Ker et al. 2010, Cochrane CD008508), stört aber noch 6 h später den Schlaf
 *   (Drake et al. 2013: 400 mg; Gardiner et al. 2023: 107 mg ≥ 8,8 h vorher).
 * - Kurzer Schlaf im Dienst hilft wenig, und erst ab etwa 30 min nach dem Aufwachen (Dutheil et al. 2020, Sleep zsaa109).
 * - Helles Licht: etwas weniger müde, Beweislage schwach; Sonnenbrille auf dem Heimweg ohne klare Wirkung
 *   (Slanger et al. 2016, Cochrane CD010641) → Licht vorsichtig formuliert, Sonnenbrille nicht empfohlen.
 * - Heimfahrt nach der Nacht: Beinahe-Unfälle bei 37,5 % der Fahrten, nach normalem Schlaf keine (Lee et al. 2016, PNAS; n = 16).
 * Planungswerte (nicht belegt): PREP_MIN, HOME_MIN, NAP_MIN, kein Vorschlaf, wenn der letzte Schlaf erst NAP_GAP_H her ist.
 */
import type { TrainWindow } from './duty'
import { HOME_MIN, NAP_MIN, nightPlan, PREP_MIN, type Shift } from './shifts'

const MIN = 60000
const H = 60 * MIN
export const COFFEE_H = 6
const NAP_GAP_H = 4

export type StepId = 'train' | 'nap' | 'start' | 'coffee' | 'break' | 'drive' | 'sleep'
export interface NightStep {
  id: StepId
  from: number
  /** null = Zeitpunkt statt Zeitraum */
  to: number | null
  title: string
  text: string
}

export function nightSteps(s: Shift, o: { needH: number; window?: TrainWindow | null; wokeAt?: number | null }): NightStep[] {
  const midnight = new Date(s.start).setHours(0, 0, 0, 0)
  const at = (min: number) => new Date(midnight).setHours(0, min, 0, 0)
  const out: NightStep[] = []
  const nap = s.start - (PREP_MIN + NAP_MIN) * MIN
  if (o.window) out.push({ id: 'train', from: at(o.window.from), to: at(o.window.to), title: 'Platz für Training', text: 'Halte es kürzer und lockerer als sonst, denn die Nacht kostet auch Kraft.' })
  if (o.wokeAt == null || nap - o.wokeAt >= NAP_GAP_H * H) out.push({ id: 'nap', from: nap, to: nap + NAP_MIN * MIN, title: 'Vorschlafen', text: 'Leg dich bis zu 90 Minuten hin, denn das hält dich nachts wacher.' })
  const coffee = s.end - COFFEE_H * H
  const early = coffee > s.start
  out.push({ id: 'start', from: s.start, to: null, title: 'Dienstbeginn', text: early ? 'Mach helles Licht an. Wenn du Kaffee trinkst, dann jetzt.' : 'Mach helles Licht an, das kann etwas wacher machen.' })
  if (early) out.push({ id: 'coffee', from: coffee, to: null, title: 'Letzter Kaffee', text: 'Danach würde er deinen Schlaf am Morgen stören. Reagierst du empfindlich, hör noch früher auf.' })
  const pause = early ? coffee + H : (s.start + s.end) / 2
  if (s.end - pause >= 2 * H) out.push({ id: 'break', from: pause, to: null, title: 'Kurz schlafen, wenn du darfst', text: 'Es hilft ein wenig. Bis du danach ganz wach bist, vergeht etwa eine halbe Stunde.' })
  out.push({ id: 'drive', from: s.end, to: null, title: 'Heimweg', text: 'Müde fahren ist nach der Nacht gefährlich. Fallen dir die Augen zu, schlaf erst kurz oder lass dich fahren.' })
  const bed = s.end + HOME_MIN * MIN
  out.push({ id: 'sleep', from: bed, to: bed + (nightPlan(s, o.needH).needMin + 15) * MIN, title: 'Schlafen', text: 'Geh gleich ins Bett und mach das Zimmer dunkel, kühl und leise.' })
  return out
}

/** Index des laufenden Schritts (−1 = noch vor dem ersten); ein Zeitpunkt gilt bis zum nächsten Schritt */
export const stepNow = (steps: NightStep[], now: number) => steps.findLastIndex((x) => x.from <= now)
