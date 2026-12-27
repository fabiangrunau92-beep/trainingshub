/**
 * Ähnliche frühere Tage aus bis zu drei Jahren: gleiche Lage am Morgen (HRV, Ruhepuls, Schlaf, Training der Tage davor, Dienst).
 * Beschreibt nur, was an diesen Tagen folgte. Gezählt, keine Vorhersage.
 */
import type { DailyRow } from '../api/queries'
import { bodyScore, dev, sd } from './bigQuestions'
import { addDaysIso } from './biometricsEngine'
import { mean } from './feelModel'

export interface SimilarDay {
  day: string
  load: number
  /** HRV und Ruhepuls am nächsten Morgen gegen diesen Morgen: 1 besser, 0 gleich, −1 schlechter, null ohne Messung */
  next: 1 | 0 | -1 | null
  /** Tagesmittel des getippten Gefühls */
  feel: number | null
}
export interface Similar {
  /** wonach verglichen wurde */
  by: string[]
  list: SimilarDay[]
  text: string
}

export const MAX_DIST = 0.75
export const MIN_SIMILAR = 3
const MAX_N = 8
/** Veränderung ab einer halben üblichen Schwankung */
const STEP = 0.5
const NAMES = ['HRV', 'Ruhepuls', 'Schlaf', 'Training am Vortag', 'Training der letzten 7 Tage']

/** rows: aufsteigend, lückenlos bis heute; duty: Dienstart eines Tages, null = unbekannt */
export function similarDays(rows: DailyRow[], today: string, duty: (d: string) => string | null, feel: Map<string, number>): Similar | null {
  const h = dev(rows, (r) => r.hrv, 1), p = dev(rows, (r) => r.rhr, 1), s = dev(rows, (r) => r.sleepH, 1), body = bodyScore(rows)
  const load = new Map(rows.map((r) => [r.date, r.load]))
  const l1 = (d: string) => load.get(addDaysIso(d, -1)) ?? null
  const l7 = (d: string) => { const l = [1, 2, 3, 4, 5, 6, 7].map((k) => load.get(addDaysIso(d, -k))); return l.some((x) => x == null) ? null : l.reduce<number>((a, b) => a + b!, 0) }
  const s1 = sd(rows.map((r) => r.load)) || 1
  const all7 = rows.map((r) => l7(r.date)).filter((x): x is number => x != null)
  const s7 = (all7.length > 1 && sd(all7)) || 1
  const vec = (d: string) => [h.get(d) ?? null, p.get(d) ?? null, s.get(d) ?? null, l1(d) == null ? null : l1(d)! / s1, l7(d) == null ? null : l7(d)! / s7]
  const now = vec(today)
  // ohne Messwert von heute Morgen wäre nur das Training gleich
  if (now[0] == null && now[1] == null && now[2] == null) return null
  const use = now.flatMap((v, k) => (v == null ? [] : [k]))
  const kind = duty(today)
  const last = addDaysIso(today, -2)
  const find = (same: boolean) => rows.filter((r) => r.date < last).flatMap((r) => {
    const v = vec(r.date)
    if (use.some((k) => v[k] == null)) return []
    const k2 = duty(r.date)
    if (same && kind && k2 && kind !== k2) return []
    return [{ r, d: Math.sqrt(mean(use.map((k) => (v[k]! - now[k]!) ** 2))) }]
  }).filter((x) => x.d <= MAX_DIST).sort((a, b) => a.d - b.d).slice(0, MAX_N)
  // zu wenige mit demselben Dienst: ohne Dienst suchen, die Liste nennt dann „Dienst“ nicht
  const strict = find(true), withDuty = !!kind && strict.length >= MIN_SIMILAR
  const near = withDuty || !kind ? strict : find(false)
  const list = near.map(({ r }): SimilarDay => {
    const a = body.get(r.date), b = body.get(addDaysIso(r.date, 1))
    const c = a == null || b == null ? null : b - a
    return { day: r.date, load: r.load, next: c == null ? null : c >= STEP ? 1 : c <= -STEP ? -1 : 0, feel: feel.get(r.date) ?? null }
  }).sort((a, b) => b.day.localeCompare(a.day))
  const by = [...use.map((k) => NAMES[k]), ...(withDuty ? ['Dienst'] : [])]
  if (list.length < MIN_SIMILAR) return { by, list, text: list.length ? `Nur ${list.length === 1 ? 'ein früherer Tag war' : 'zwei frühere Tage waren'} deinem heutigen ähnlich. Ab ${MIN_SIMILAR} fasse ich zusammen, was danach kam.` : 'Einen Tag wie heute gab es in deinen Daten noch nicht.' }
  const say = (l: SimilarDay[]) => { const m = l.filter((x) => x.next != null), n = (v: number) => m.filter((x) => x.next === v).length; return { m: m.length, up: n(1), down: n(-1) } }
  const all = say(list), rest = say(list.filter((x) => x.load < 20)), train = say(list.filter((x) => x.load >= 20))
  const out = [`${list.length} frühere Tage waren deinem heutigen ähnlich.`]
  if (all.m >= MIN_SIMILAR) out.push(`Am Morgen danach waren HRV und Ruhepuls ${all.up}-mal besser und ${all.down}-mal schlechter, gemessen an ${all.m}.`)
  if (rest.m >= MIN_SIMILAR && train.m >= MIN_SIMILAR) out.push(`Mit Training: ${train.up} von ${train.m} besser. Ohne Training: ${rest.up} von ${rest.m}.`)
  const f = list.map((x) => x.feel).filter((x): x is number => x != null)
  if (f.length >= MIN_SIMILAR) out.push(`Du hast dich dabei an ${f.filter((x) => x <= 2.5).length} von ${f.length} Tagen müde oder erschöpft gefühlt.`)
  return { by, list, text: out.join(' ') }
}
