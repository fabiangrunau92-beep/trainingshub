/**
 * Muster-Detektor: robuste, verständliche Zusammenhänge aus bis zu 1 Jahr Daten.
 * Jedes Muster braucht ≥ 8 Fälle je Gruppe, einen spürbaren Unterschied und mehr als 2 Standardfehler Abstand.
 * Werte früherer Uhren zählen mit, auf das Niveau der jetzigen verschoben (utils/eras).
 */
import type { DailyRow } from '../api/queries'
import type { Activity } from './biometricsEngine'
import { alignEras } from './eras'
import { clear } from './metricInsights'

export interface Pattern {
  key: string
  text: string
  tone: 'good' | 'warn' | 'info'
  n: number
}

const mean = (v: number[]) => v.reduce((a, b) => a + b, 0) / v.length
const WD = ['Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag', 'Sonntag']
const hm = (h: number) => `${Math.round(Math.abs(h) * 60)} min`

export function patterns(raw: DailyRow[], acts: Activity[]): Pattern[] {
  const rows = alignEras(raw, ['hrv', 'rhr', 'sleepH', 'recovery'])
  const out: Pattern[] = []
  const by = new Map(rows.map((r, i) => [r.date, i]))
  // 1) spätes Training → Schlaf der Nacht danach (Schlaf wird am Folgetag gebucht)
  const late = new Set(acts.filter((a) => +a.start.slice(11, 13) >= 19).map((a) => a.date))
  const early = new Set(acts.filter((a) => +a.start.slice(11, 13) < 17).map((a) => a.date))
  const nextSleep = (dates: Set<string>) =>
    [...dates]
      .map((d) => by.get(d))
      .filter((i): i is number => i != null && i + 1 < rows.length)
      .map((i) => rows[i + 1].sleepH)
      .filter((x): x is number => x != null)
  const sl = nextSleep(late)
  const se = nextSleep(new Set([...early].filter((d) => !late.has(d))))
  if (sl.length >= 8 && se.length >= 8) {
    const d = mean(sl) - mean(se)
    if (Math.abs(d) >= 0.2 && clear(sl, se)) out.push({ key: 'late', n: sl.length, tone: d < 0 ? 'warn' : 'info', text: d < 0 ? `Training ab 19 Uhr kostet dich im Schnitt ${hm(d)} Schlaf.` : `Abendtraining stört deinen Schlaf nicht (+${hm(d)}).` })
  }
  // 2) kurze Nacht → HRV und Ruhepuls am Morgen. Nicht die Erholung: darin steckt der Schlaf schon selbst.
  const night = (k: 'hrv' | 'rhr', ok: (h: number) => boolean) => rows.filter((r) => r.sleepH != null && ok(r.sleepH) && r[k] != null).map((r) => r[k]!)
  for (const k of ['hrv', 'rhr'] as const) {
    const shortN = night(k, (h) => h < 6.5)
    const longN = night(k, (h) => h >= 7.5)
    if (shortN.length < 8 || longN.length < 8 || !clear(shortN, longN)) continue
    const d = mean(longN) - mean(shortN)
    if (k === 'hrv' ? d >= 2 : d <= -1)
      out.push({ key: `sleep-${k}`, n: shortN.length, tone: 'info', text: k === 'hrv' ? `Nach Nächten ab 7,5 h ist deine HRV im Schnitt ${Math.round(d)} ms höher als unter 6,5 h.` : `Nach Nächten ab 7,5 h ist dein Ruhepuls im Schnitt ${Math.round(-d) === 1 ? '1 Schlag' : `${Math.round(-d)} Schläge`} niedriger als unter 6,5 h.` })
  }
  // 3) harte Tage → HRV 1 und 2 Tage später
  const loads = rows.map((r) => r.load).filter((l) => l > 0).sort((a, b) => a - b)
  if (loads.length >= 20) {
    const hard = loads[Math.floor(loads.length * 0.75)]
    const hrvAll = rows.map((r) => r.hrv).filter((x): x is number => x != null)
    const hrvBase = hrvAll.length ? mean(hrvAll) : 0
    for (const lag of [1, 2]) {
      const v = rows.flatMap((r, i) => (r.load >= hard && i + lag < rows.length && rows[i + lag].hrv != null ? [rows[i + lag].hrv!] : []))
      if (v.length >= 8 && hrvBase && clear(v, hrvAll)) {
        const p = ((mean(v) - hrvBase) / hrvBase) * 100
        if (p <= -4) out.push({ key: 'hard' + lag, n: v.length, tone: 'warn', text: `${lag === 1 ? 'Am Tag' : '2 Tage'} nach harten Einheiten liegt deine HRV ${Math.round(-p)} % unter dem Schnitt.` })
      }
    }
  }
  // 4) Wochentag mit der schlechtesten Erholung
  const wd: number[][] = Array.from({ length: 7 }, () => [])
  for (const r of rows) if (r.recovery != null) wd[(new Date(r.date + 'T12:00:00Z').getUTCDay() + 6) % 7].push(r.recovery)
  const avgAll = mean(wd.flat().length ? wd.flat() : [0])
  const wdm = wd.map((l) => (l.length >= 6 ? mean(l) : null))
  const worst = wdm.reduce<number | null>((m, v, i) => (v != null && (m == null || v < wdm[m]!) ? i : m), null)
  if (worst != null && avgAll - wdm[worst]! >= 6 && clear(wd[worst], wd.flatMap((l, i) => (i === worst ? [] : l)))) out.push({ key: 'wd', n: wd[worst].length, tone: 'info', text: `${WD[worst]}s ist deine Erholung am niedrigsten (${Math.round(wdm[worst]!)} % statt Ø ${Math.round(avgAll)} %).` })
  // 5) Wochenende vs. Werktag Schlaf
  const we = rows.filter((r) => [6, 0].includes(new Date(r.date + 'T12:00:00Z').getUTCDay()) && r.sleepH != null).map((r) => r.sleepH!)
  const wk = rows.filter((r) => ![6, 0].includes(new Date(r.date + 'T12:00:00Z').getUTCDay()) && r.sleepH != null).map((r) => r.sleepH!)
  if (we.length >= 8 && wk.length >= 20) {
    const d = mean(we) - mean(wk)
    if (d >= 0.75 && clear(we, wk)) out.push({ key: 'we', n: we.length, tone: 'warn', text: `Am Wochenende schläfst du ${hm(d)} länger – mögliches Zeichen für zu wenig Schlaf unter der Woche.` })
  }
  return out
}
