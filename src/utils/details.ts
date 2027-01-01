/**
 * Hintergrund zu jeder Aussage der Analysen: die Zahlen dahinter und wie gerechnet wird.
 * Nur vorhandene Werte; fehlt etwas, entfällt die Zeile. Erscheint erst beim Aufklappen.
 */
import type { DailyRow } from '../api/queries'
import type { MetricDef } from '../lib/metricDefs'
import { activityLoad, type Activity } from './biometricsEngine'
import { clear, type Point } from './metricInsights'
import { isDevice } from './eras'
import { curveOf } from './perfProfile'
import type { Part } from './streamAnalysis'
import { cadenceOf, ftpGap, isFoot, isRide, paceOf, peers, type Finding, type InsightInput } from './workoutInsights'

export interface More {
  rows?: [string, string][]
  /** Verlauf, ältester Wert zuerst */
  hist?: number[]
  note?: string
}

const d0 = (v: number) => (Math.round(v) || 0).toLocaleString('de-DE')
const d1 = (v: number) => (Math.round(v * 10) / 10).toLocaleString('de-DE', { minimumFractionDigits: 1, maximumFractionDigits: 1 })
const d2 = (v: number) => v.toFixed(2).replace('.', ',')
const mmss = (sec: number) => { const s = Math.round(sec); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}` }
const hmS = (sec: number) => { const m = Math.round(sec / 60); return `${Math.floor(m / 60)}:${String(m % 60).padStart(2, '0')} h` }
const nn = (v: (number | null | undefined)[]) => v.filter((x): x is number => x != null && Number.isFinite(x))
const mean = (l: number[]) => (l.length ? l.reduce((a, b) => a + b, 0) / l.length : null)
const sd = (l: number[]) => { const m = mean(l) ?? 0; return l.length > 1 ? Math.sqrt(l.reduce((a, x) => a + (x - m) ** 2, 0) / (l.length - 1)) : 0 }
const short = (iso: string) => `${iso.slice(8, 10)}.${iso.slice(5, 7)}.`
const row = (k: string, v: number | null | undefined, f: (v: number) => string): [string, string][] => (v == null || !Number.isFinite(v) ? [] : [[k, f(v)]])
/** leere Angaben nicht aufklappbar machen */
const pack = (m: More): More | undefined => (m.rows?.length || m.note || (m.hist?.length ?? 0) >= 4 ? { ...m, hist: (m.hist?.length ?? 0) >= 4 ? m.hist : undefined } : undefined)

const Q = ['1. Viertel', '2. Viertel', '3. Viertel', '4. Viertel']
const perQuarter = (q: Part[] | null | undefined, f: (p: Part) => string | null): [string, string][] => (q ?? []).flatMap((p, i) => { const v = f(p); return v ? [[Q[i], v] as [string, string]] : [] })

/** Hintergrund zu einer Aussage über eine Einheit */
export function workoutMore(f: Finding, i: InsightInput): More | undefined {
  const { a, all, detail: d, stream: s, day, next } = i
  const prev = peers(a, all, 10)
  const ride = isRide(a.type)
  const foot = isFoot(a.type)
  const dur = a.durationSec ?? 0
  const load = activityLoad(a)
  const hist = (g: (x: Activity) => number | null | undefined) => [...nn(prev.map(g)).filter((x) => x > 0)].reverse().concat(nn([g(a)]))
  const avgPrev = (g: (x: Activity) => number | null | undefined) => mean(nn(prev.map(g)).filter((x) => x > 0))
  const out = (p: Part) => (ride && p.w ? `${d0(p.w)} W` : p.v ? (foot ? `${paceOf(p.v)} /km` : `${d1(p.v * 3.6)} km/h`) : null)
  switch (f.id) {
    case 'load': {
      const l90 = all.filter((x) => x.start <= a.start && Date.parse(a.date) - Date.parse(x.date) <= 90 * 864e5).map((x) => activityLoad(x)).filter((x): x is number => x != null && x > 0)
      const rank = load != null ? 1 + l90.filter((x) => x > load).length : null
      return pack({
        rows: [
          ...(load && dur ? row('Last pro Stunde', load / (dur / 3600), d0) : []),
          ...(load ? row('Zuwachs Fitness', load / 42, (v) => `+${d1(v)}`) : []),
          ...(load ? row('Zuwachs Ermüdung', load / 7, (v) => `+${d1(v)}`) : []),
          ...(rank && l90.length >= 5 ? [['Rang in 90 Tagen', `${rank} von ${l90.length}`] as [string, string]] : []),
          ...row('Schnitt zuletzt', avgPrev(activityLoad), d0),
        ],
        hist: hist(activityLoad),
        note: 'Die Last verbindet Dauer und Intensität: Eine Stunde genau an deiner Schwelle ergibt 100. Fitness verteilt sie rechnerisch auf 42 Tage, Ermüdung auf 7.',
      })
    }
    case 'ftp': {
      const g = ftpGap(a, a.eftp ?? d?.eftp)
      const thr = g?.eftp ?? a.ftp
      const over = thr && s ? s.wBins.reduce((x, n, k) => x + n * Math.min(1, Math.max(0, (k * 10 + 10 - thr) / 10)), 0) : null
      return pack({
        rows: [
          ...row('Gewichtete Leistung', a.np, (v) => `${d0(v)} W`),
          ...row('FTP in Intervals', a.ftp, (v) => `${d0(v)} W`),
          ...row('Geschätzte Schwelle', g?.eftp, (v) => `${d0(v)} W`),
          ...(over ? row('Zeit über der Schwelle', over, (v) => `etwa ${d0(v / 60)} min`) : []),
          ...row('Schnitt zuletzt', avgPrev((x) => x.np), (v) => `${d0(v)} W`),
        ],
        hist: hist((x) => x.np),
        note: 'Gewichtete Leistung im Verhältnis zur Schwelle. Bis 75 % ist es ruhig, bis 90 % zügig, ab 95 % hart, über 105 % nur kurz durchzuhalten.',
      })
    }
    case 'systems':
      return pack({
        rows: [...row('Ausdauer', d?.ssAerobic, d1), ...row('Harte Antritte', d?.ssGlyco, d1), ...row('Sprints', d?.ssNeuro, d1), ...row('Summe', d?.strainScore, d1)],
        note: 'Intervals teilt die Belastung danach auf, wie weit und wie lange du über deiner Schwelle warst.',
      })
    case 'wbal':
      return pack({
        rows: [...row('Gesamte Reserve', d?.wPrimeKj, (v) => `${d1(v)} kJ`), ...row('Tiefster Punkt verbraucht', d?.wbalDropKj, (v) => `${d1(v)} kJ`), ...row('Arbeit über der Schwelle', d?.workAboveFtpKj, (v) => `${d1(v)} kJ`)],
        note: 'Die Reserve leert sich nur über der Schwelle und füllt sich darunter wieder.',
      })
    case 'watts':
      return pack({
        rows: [...row('Gewichtet', a.np, (v) => `${d0(v)} W`), ...row('Geleistete Arbeit', d?.workKj, (v) => `${d0(v)} kJ`), ...row('Schnitt zuletzt', avgPrev((x) => x.avgWatts), (v) => `${d0(v)} W`), ...row('Höchster Schnitt zuletzt', Math.max(...nn(prev.map((x) => x.avgWatts)), -Infinity), (v) => `${d0(v)} W`)],
        hist: hist((x) => x.avgWatts),
      })
    case 'pace':
      return pack({
        rows: [...row('Auf flach gerechnet', d?.gap, (v) => `${paceOf(v)} /km`), ...row('Schnellster Moment', d?.maxSpeed, (v) => `${paceOf(v)} /km`), ...row('Schnitt zuletzt', avgPrev((x) => x.avgSpeed), (v) => `${paceOf(v)} /km`), ...row('Höhenmeter', a.elevationM, (v) => `${d0(v)} m`)],
        hist: hist((x) => x.avgSpeed),
        note: 'Verlauf: höher bedeutet schneller.',
      })
    case 'halves':
      return pack({ rows: (s?.halves ?? []).flatMap((p): [string, string][] => { const o = out(p); return o ? [[p.label, `${o}${p.hr && !a.hrIssue ? ` · ${d0(p.hr)} bpm` : ''}`]] : [] }), note: 'Verglichen werden zwei gleich lange Hälften. Bei Einheiten ab 25 Minuten zählen die ersten fünf Minuten nicht mit.' })
    case 'vi':
      return pack({
        rows: [...row('Schnitt', a.avgWatts, (v) => `${d0(v)} W`), ...row('Gewichtet', a.np, (v) => `${d0(v)} W`), ...(s?.cv != null ? row('Schwankung in 30 Sekunden', s.cv * 100, (v) => `±${d0(v)} %`) : [])],
        note: 'Je weiter die gewichtete Leistung über dem Schnitt liegt, desto unruhiger war die Fahrt. Bis 5 % gilt als gleichmäßig.',
      })
    case 'split': {
      const l = (s?.parts ?? []).filter((p) => p.v && !p.label.endsWith('*') && !p.label.startsWith('ab')).sort((x, y) => y.v! - x.v!)
      return pack({ rows: l.slice(0, 5).map((p) => [`Kilometer ${p.label}`, `${paceOf(p.v!)} /km${p.hr && !a.hrIssue ? ` · ${d0(p.hr)} bpm` : ''}`]), note: l.length > 5 ? 'Die fünf schnellsten Kilometer. Alle Kilometer stehen unter Verlauf.' : undefined })
    }
    case 'ivl': {
      const w = (d?.intervals ?? []).filter((x) => x.work && x.sec >= 20).slice(0, 12)
      return pack({ rows: w.map((x, k) => [`${k + 1}. Wiederholung · ${mmss(x.sec)}`, [ride ? (x.watts ? `${d0(x.watts)} W` : null) : x.speed ? `${paceOf(x.speed)} /km` : null, x.hr ? `${d0(x.hr)} bpm` : null].filter(Boolean).join(' · ') || '–']) })
    }
    case 'best':
      return pack({ rows: bestRows(i).map((b) => [b.label, b.top ? `${b.show} · ${d0(b.share! * 100)} %` : b.show]), note: 'In Prozent deiner Bestwerte der letzten 90 Tage. 100 % ist gleichauf.' })
    case 'hrbad':
      return pack({ rows: [...(s?.hrBadSec ? row('Ohne brauchbares Signal', s.hrBadSec, (v) => `${mmss(v)} min`) : []), ...(s?.hrAvg ? [['Verwertbarer Anteil', `${d0(s.hrShare * 100)} %`] as [string, string]] : []), ...row('Schnitt laut Intervals', a.avgHr, (v) => `${d0(v)} bpm`), ...row('Schnitt ohne Aussetzer', s?.hrAvg, (v) => `${d0(v)} bpm`)], note: 'Als Aussetzer zählt ein Puls unter 40 oder ein plötzlicher Abfall, während du weiter Leistung bringst.' })
    case 'hravg':
      return pack({
        rows: [...row('Höchster Puls', s?.hrMax ?? a.maxHr, (v) => `${d0(v)} bpm`), ...row('Schwellenpuls', d?.lthr, (v) => `${d0(v)} bpm`), ...row('Schnitt zuletzt', avgPrev((x) => (x.hrIssue ? null : x.avgHr)), (v) => `${d0(v)} bpm`), ...perQuarter(s?.quarters, (p) => (p.hr ? `${d0(p.hr)} bpm` : null))],
        hist: hist((x) => (x.hrIssue ? null : x.avgHr)),
        note: 'Am Schwellenpuls kannst du etwa eine Stunde durchhalten. Wärme und zu wenig Trinken heben den Puls bei gleicher Leistung.',
      })
    case 'drift': {
      const h = s?.halves
      return pack({
        rows: (h ?? []).flatMap((p, k) => { const o = out(p); return o && p.hr ? [[`${k + 1}. Hälfte`, `${o} · ${d0(p.hr)} bpm`] as [string, string]] : [] }),
        hist: hist((x) => (x.hrIssue || x.decoupling == null || x.decoupling <= 0 ? null : x.decoupling)),
        note: `Verglichen wird, wie viel ${ride ? 'Leistung' : 'Tempo'} du je Herzschlag in beiden Hälften geschafft hast.`,
      })
    }
    case 'hrr':
      return pack({ rows: [...row('Puls am Höhepunkt', d?.hrrFrom, (v) => `${d0(v)} bpm`), ...(d?.hrrFrom && d.hrr ? row('Eine Minute später', d.hrrFrom - d.hrr, (v) => `${d0(v)} bpm`) : [])], note: 'Der schnelle Abfall in der ersten Minute hängt vor allem mit dem Vagusnerv zusammen. Vergleichbar ist er nur, wenn du nach der Belastung wirklich locker machst.' })
    case 'ef':
      return pack({ rows: [...row('Diese Einheit', a.ef, d2), ...row('Schnitt zuletzt', avgPrev((x) => (x.hrIssue ? null : x.ef)), d2)], hist: hist((x) => (x.hrIssue ? null : x.ef)), note: `${ride ? 'Gewichtete Leistung geteilt durch Puls' : 'Meter pro Minute geteilt durch Puls'}. Steigt der Wert über Wochen bei ähnlichen Einheiten, wächst deine Ausdauer.` })
    case 'cad':
      return pack({
        rows: [...perQuarter(s?.quarters, (p) => (p.cad ? `${d0(cadenceOf(a, p.cad)!)} /min` : null)), ...row('Schnitt zuletzt', avgPrev((x) => cadenceOf(x)), (v) => `${d0(v)} /min`)],
        hist: hist((x) => cadenceOf(x)),
        note: ride ? 'Unter 70 arbeiten vor allem die Muskeln, über 85 mehr das Herz-Kreislauf-System. Einen für alle richtigen Wert gibt es nicht.' : 'Die Frequenz steigt mit dem Tempo. Sinkt sie gegen Ende bei gleichem Tempo, können müde Beine der Grund sein.',
      })
    case 'kcal': {
      const carb = d?.carbsUsed && a.kcal ? Math.min(100, ((d.carbsUsed * 4) / a.kcal) * 100) : null
      return pack({ rows: [...(a.distanceM ? row('Pro Kilometer', a.kcal! / (a.distanceM / 1000), (v) => `${d0(v)} kcal`) : []), ...row('Aus Kohlenhydraten', carb, (v) => `${d0(v)} %`), ...row('Aus Fett', carb == null ? null : 100 - carb, (v) => `${d0(v)} %`), ...row('Schnitt zuletzt', avgPrev((x) => x.kcal), (v) => `${d0(v)} kcal`)], note: 'Je ruhiger die Einheit, desto größer der Anteil aus Fett. Für das Gewicht zählt am Ende die gesamte Energiebilanz.' })
    }
    case 'state':
      return pack({ rows: morning(day), note: 'Werte vom Morgen der Einheit. Die Form ist Fitness minus Ermüdung vom Vorabend.' })
    case 'weather':
      return pack({ rows: [...row('Gefühlt', d?.feelsLike, (v) => `${d0(v)} °C`), ...(d?.windMps != null ? row('Wind', d.windMps * 3.6, (v) => `${d0(v)} km/h`) : []), ...row('Gegenwind', d?.headwindPct, (v) => `${d0(v)} % der Strecke`), ...(d?.rainMm ? row('Regen', d.rainMm, (v) => `${d1(v)} mm`) : [])], note: 'Am leichtesten fällt Ausdauer bei etwa 5 bis 15 °C.' })
    case 'wind': {
      const w = i.wind
      if (!w) return undefined
      const t = (x: number) => { const r = Math.round(Math.abs(x) / 10) * 10; return `${r === 0 ? '' : x > 0 ? '+' : '−'}${Math.floor(r / 60)}:${String(r % 60).padStart(2, '0')} min` }
      return pack({
        rows: [['Spanne', `${t(w.lo)} bis ${t(w.hi)}`], ...row('Gegenwind', w.head, (v) => `${d0(v)} % der Strecke`)],
        note: 'Das ist eine Schätzung. Der Wetterdienst nennt den Wind in 10 m Höhe, zwischen Häusern und Bäumen kommt davon bei dir nur ein Teil an. Die App rechnet mit einem Viertel, die Spanne reicht von einem Zehntel bis zu zwei Fünfteln. Auf freiem Feld kann der Wind mehr ausmachen.',
      })
    }
    case 'after': {
      const x = morning(day)
      const y = new Map(morning(next))
      return pack({ rows: x.flatMap(([k, v]) => (y.has(k) ? [[k, `${v} → ${y.get(k)}`] as [string, string]] : [])), note: 'Links der Morgen vor der Einheit, rechts der Morgen danach.' })
    }
  }
  return undefined
}

const morning = (m: InsightInput['day']): [string, string][] =>
  m ? [...row('Erholung', m.recovery, (v) => `${d0(v)} %`), ...row('HRV', m.hrv, (v) => `${d0(v)} ms`), ...row('Ruhepuls', m.restingHR, (v) => `${d0(v)} bpm`), ...row('Schlaf', m.sleepSecs, hmS)] : []

export interface BestRow { label: string; show: string; top: string | null; share: number | null }

/** Bestwerte der Einheit gegen die letzten 90 Tage */
export function bestRows(i: Pick<InsightInput, 'a' | 'stream' | 'power' | 'pace'>): BestRow[] {
  const { a, stream: s } = i
  if (!s) return []
  if (isRide(a.type)) {
    const c = curveOf(i.power, 'd90')
    const L: Record<number, string> = { 5: '5 Sekunden', 60: '1 Minute', 300: '5 Minuten', 1200: '20 Minuten' }
    return s.best.map((b) => { const k = c ? c.secs.indexOf(b.sec) : -1; const t = k >= 0 ? c!.watts[k] : null; return { label: L[b.sec], show: `${d0(b.w)} W`, top: t ? `${d0(t)} W` : null, share: t ? b.w / t : null } })
  }
  if (!/Run/.test(a.type)) return []
  const c = curveOf(i.pace, 'd90')
  return s.bestRun.map((b) => { const k = c ? c.distance.findIndex((m) => Math.abs(m - b.m) / b.m < 0.01) : -1; const t = k >= 0 ? c!.secs[k] : null; return { label: b.m >= 1000 ? `${b.m / 1000} km` : `${b.m} m`, show: `${mmss(b.sec)} min`, top: t ? `${mmss(t)} min` : null, share: t ? t / b.sec : null } })
}

/* ------------------------------ Tageswerte ------------------------------ */

/** Hintergrund zu einer Aussage über einen Tageswert */
export function metricMore(p: Point, def: MetricDef, rows: DailyRow[]): More | undefined {
  const f = (v: number) => `${def.fmt(v)}${def.unit ? ` ${def.unit}` : ''}`
  const vals = rows.map((r) => def.get(r))
  /** zwölf Mittel über je 30 Tage, das letzte endet mit dem letzten Tag */
  const blocks = () => Array.from({ length: 12 }, (_, k) => { const end = vals.length - (11 - k) * 30; return end > 0 ? mean(nn(vals.slice(Math.max(0, end - 30), end))) : null }).filter((x): x is number => x != null)
  const win = (n: number, skip = 0) => nn(vals.slice(Math.max(0, vals.length - n - skip), vals.length - skip))
  const avg = (n: number, skip = 0) => { const l = win(n, skip); return l.length >= Math.min(4, n) ? mean(l) : null }
  const day = (g: (r: DailyRow) => number | null, k: number) => { const r = rows.at(-1 - k); return r ? g(r) : null }
  const week = (g: (r: DailyRow) => number | null, fm: (v: number) => string, from: number) => Array.from({ length: 7 }, (_, k) => 6 - k + from).flatMap((k) => { const r = rows.at(-1 - k); const v = r ? g(r) : null; return r && v != null ? [[short(r.date), fm(v)] as [string, string]] : [] })
  switch (p.id) {
    case 'dev':
      return pack({ rows: [...row('Letzte 7 Tage', avg(7), f), ...row('Woche davor', avg(7, 7), f), ...row('Letzte 28 Tage', avg(28), f), ...row('28 Tage davor', avg(28, 28), f), ...row('Letzte 90 Tage', avg(90), f)], note: 'Als echte Veränderung gilt ein Abstand, der größer ist als deine übliche Schwankung von Tag zu Tag.' })
    case 'year':
      return pack({ rows: [...row('Niedrigster Wert im Jahr', Math.min(...nn(vals), Infinity), f), ...row('Mittel im Jahr', mean(nn(vals)), f), ...row('Höchster Wert im Jahr', Math.max(...nn(vals), -Infinity), f)], hist: blocks(), note: 'Verlauf: Mittel über je 30 Tage, rechts die letzten 30.' })
    case 'sd': {
      // wie in der Aussage oben nur Werte der jetzigen Uhr
      const era = rows.at(-1)?.era
      const own = (n: number) => nn(rows.slice(-n).filter((r) => !isDevice(def.id) || r.era === era).map((r) => def.get(r)))
      const s7 = own(7).length >= 5 ? sd(own(7)) : null
      return pack({ rows: [...row('Schwankung 7 Tage', s7, (v) => `±${f(v)}`), ...row('Schwankung 28 Tage', sd(own(28)), (v) => `±${f(v)}`), ...row('Niedrigster Wert', Math.min(...own(28)), f), ...row('Höchster Wert', Math.max(...own(28)), f)], note: 'Rund zwei von drei Tagen liegen innerhalb der Schwankung. Ein einzelner Tag darin sagt wenig aus.' })
    }
    case 'next':
      return pack({ rows: [...row('Dein Mittel', mean(nn(vals)), f), ...row('Üblicher Abstand von Tag zu Tag', mean(vals.flatMap((v, i) => (i && v != null && vals[i - 1] != null ? [Math.abs(v - vals[i - 1]!)] : []))), f)], note: 'Eine Beobachtung aus deinen Tagen, keine Vorhersage. Schlaf und Belastung der nächsten Nacht entscheiden mit.' })
    case 'load':
      return pack({ rows: week((r) => r.load, d0, 1), note: 'Last der sieben Tage vor diesem Wert.' })
    case 'sleep':
      return pack({ rows: week((r) => r.sleepH, (v) => `${hmS(v * 3600)}`, 0), note: 'Schlafdauer der letzten sieben Nächte.' })
    case 'steps':
      return pack({ rows: week((r) => r.steps, d0, 1) })
    case 'late':
      return { note: 'Wer spät hart trainiert, schläft oft später ein. In einer Studie mit 14.689 Menschen war ab vier Stunden Abstand kein Nachteil mehr messbar.' }
    case 'tsb':
    case 'zone':
      return pack({
        rows: p.id === 'zone' ? [['über +20', 'sehr ausgeruht'], ['+5 bis +20', 'frisch'], ['−10 bis +5', 'neutral'], ['−30 bis −10', 'Aufbau'], ['unter −30', 'überlastet']] : [...row('Fitness', day((r) => r.ctl, 0), d1), ...row('Ermüdung', day((r) => r.atl, 0), d1)],
        note: 'Form ist Fitness (42 Tage) minus Ermüdung (7 Tage).',
      })
    case 'hold':
    case 'week':
      return pack({ rows: [0, 1, 2, 3, 4].flatMap((k) => { const l = rows.slice(rows.length - 7 * (k + 1), rows.length - 7 * k); return l.length === 7 ? [[k ? `${short(l[0].date)} bis ${short(l[6].date)}` : 'Letzte 7 Tage', d0(l.reduce((s, r) => s + r.load, 0))] as [string, string]] : [] }), note: 'Summe der Last je sieben Tage.' })
    case 'pause': {
      const c = rows.at(-1)?.ctl
      return c ? { rows: [3, 7, 14, 28].map((n) => [`Nach ${n} Tagen`, d1(c * Math.exp(-n / 42))]), note: 'Rechnung ohne jedes Training. Wer früher wieder beginnt, holt den Rest schnell auf.' } : undefined
    }
    case 'goal':
      return pack({ rows: week((r) => r.steps, d0, 0) })
    case 'short':
      return pack({ rows: week((r) => r.sleepH, (v) => hmS(v * 3600), 0) })
    case 'trend':
      return pack({ rows: [...row('Letzte 7 Tage', avg(7), f), ...row('Letzte 28 Tage', avg(28), f), ...row('Letzte 90 Tage', avg(90), f)], hist: nn(vals.slice(-42)) })
    case 'peak': {
      const l = nn(vals)
      return pack({ rows: [...row('Tief im Jahr', Math.min(...l, Infinity), f), ...row('Hoch im Jahr', Math.max(...l, -Infinity), f)], hist: blocks() })
    }
  }
  return undefined
}

/** Wochenwerte hinter der 4-Wochen-Auswertung */
export function monthMore(p: Point, page: 'training' | 'sleep' | 'recovery', rows: DailyRow[], acts: Activity[]): More | undefined {
  const weeks = [3, 2, 1, 0].flatMap((k) => { const l = rows.slice(rows.length - 7 * (k + 1), rows.length - 7 * k); return l.length === 7 ? [{ t: `${short(l[0].date)} bis ${short(l[6].date)}`, from: l[0].date, to: l[6].date, l }] : [] })
  const per = (f: (w: (typeof weeks)[number]) => string | null): [string, string][] => weeks.flatMap((w) => { const v = f(w); return v ? [[w.t, v] as [string, string]] : [] })
  const avg = (g: (r: DailyRow) => number | null, fm: (v: number) => string) => per((w) => { const m = mean(nn(w.l.map(g))); return m == null ? null : fm(m) })
  const inWeek = (w: (typeof weeks)[number]) => acts.filter((a) => a.date >= w.from && a.date <= w.to && (a.durationSec ?? 0) >= 600)
  if (page === 'training') {
    if (p.id === 'vol') return pack({ rows: per((w) => { const l = inWeek(w); return l.length ? `${hmS(l.reduce((s, a) => s + (a.durationSec ?? 0), 0))} · ${l.length} ${l.length === 1 ? 'Einheit' : 'Einheiten'}` : 'keine Einheit' }) })
    if (p.id === 'reg') return pack({ rows: per((w) => { const n = new Set(inWeek(w).map((a) => a.date)).size; return `${n} ${n === 1 ? 'Tag' : 'Tage'}` }) })
    if (p.id === 'ctl') return pack({ rows: per((w) => { const c = w.l[6].ctl; return c == null ? null : `${d1(c)} · Last ${d0(w.l.reduce((s, r) => s + r.load, 0))}` }), note: 'Fitness am Ende der Woche und Last der Woche.' })
    if (p.id === 'top') {
      const l = acts.filter((a) => weeks.length && a.date >= weeks[0].from && a.date <= weeks.at(-1)!.to && (a.durationSec ?? 0) >= 600 && activityLoad(a)).sort((x, y) => activityLoad(y)! - activityLoad(x)!).slice(0, 5)
      return pack({ rows: l.map((a) => [`${short(a.date)} ${a.name || a.type}`, `Last ${d0(activityLoad(a)!)}`]) })
    }
    return undefined
  }
  if (page === 'sleep') {
    if (p.id === 'avg') return pack({ rows: avg((r) => r.sleepH, (v) => hmS(v * 3600)) })
    if (p.id === 'reg') return pack({ rows: per((w) => { const l = nn(w.l.map((r) => r.sleepH)); return l.length >= 3 ? `${hmS(Math.min(...l) * 3600)} bis ${hmS(Math.max(...l) * 3600)}` : null }), note: 'Kürzeste und längste Nacht je Woche.' })
    if (p.id === 'span') return pack({ rows: rows.slice(-28).filter((r) => r.sleepH != null).sort((x, y) => x.sleepH! - y.sleepH!).slice(0, 5).map((r) => [short(r.date), hmS(r.sleepH! * 3600)]), note: 'Deine fünf kürzesten Nächte.' })
    if (p.id === 'hrv') return { note: 'Links die kürzere, rechts die längere Hälfte deiner Nächte aus 90 Tagen. Ein Unterschied zählt erst, wenn er größer ist als die übliche Schwankung.' }
    return undefined
  }
  if (p.id === 'days') return pack({ rows: avg((r) => r.recovery, (v) => `${d0(v)} %`), note: 'Mittlere Erholung je Woche.' })
  if (p.id === 'hrv') return pack({ rows: avg((r) => r.hrv, (v) => `${d0(v)} ms`) })
  if (p.id === 'rhr') return pack({ rows: avg((r) => r.rhr, (v) => `${d0(v)} bpm`) })
  if (p.id === 'react') return { note: 'Gezählt werden Tage ab Last 15. Ein Unterschied zählt erst ab sechs Tagen je Seite und wenn er größer ist als die übliche Schwankung.' }
  return undefined
}

/* -------------------------------- Muster -------------------------------- */

export interface Pattern {
  id: string
  title: string
  text: string
  bars?: { label: string; v: number; mark?: boolean; show: string }[]
  rows?: [string, string][]
}

const MON = ['Jan', 'Feb', 'Mär', 'Apr', 'Mai', 'Jun', 'Jul', 'Aug', 'Sep', 'Okt', 'Nov', 'Dez']
const AFTER = ['hrv', 'rhr', 'recovery', 'sleepH', 'sleepScore']

/** Verteilung, Monate, Tage nach dem Training, höchste und niedrigste Tage */
export function metricPatterns(def: MetricDef, rows: DailyRow[]): Pattern[] {
  const out: Pattern[] = []
  const f = (v: number) => `${def.fmt(v)}${def.unit ? ` ${def.unit}` : ''}`
  // Summenwerte: Tage ohne Training gehören nicht in Verteilung und Rangliste
  const has = rows.map((r) => ({ d: r.date, v: def.get(r) })).filter((x): x is { d: string; v: number } => x.v != null && (def.id !== 'load' && def.id !== 'strain' ? true : x.v > 0))
  const vs = has.map((x) => x.v)
  const last = has.at(-1)?.v ?? null
  if (vs.length >= 10) {
    const lo = Math.min(...vs)
    const hi = Math.max(...vs)
    const n = Math.min(8, Math.max(4, Math.round(Math.sqrt(vs.length))))
    const step = (hi - lo) / n
    if (step > 0) {
      const bin = (v: number) => Math.min(n - 1, Math.floor((v - lo) / step))
      const c = new Array<number>(n).fill(0)
      for (const v of vs) c[bin(v)]++
      const s = [...vs].sort((x, y) => x - y)
      const at = (q: number) => s[Math.round(q * (s.length - 1))]
      out.push({ id: 'dist', title: 'Verteilung', text: `Die Hälfte deiner Tage liegt zwischen ${f(at(0.25))} und ${f(at(0.75))}.`, bars: c.map((v, k) => ({ label: `um ${f(lo + step * (k + 0.5))}`, v, mark: last != null && bin(last) === k, show: `${v} ${v === 1 ? 'Tag' : 'Tage'}` })) })
    }
  }
  const by = new Map<string, number[]>()
  for (const x of def.agg === 'sum' ? rows.flatMap((r) => { const v = def.get(r); return v == null ? [] : [{ d: r.date, v }] }) : has) by.set(x.d.slice(0, 7), [...(by.get(x.d.slice(0, 7)) ?? []), x.v])
  const months = [...by].filter(([, l]) => l.length >= 5).slice(-12).map(([k, l]) => ({ k, v: def.agg === 'sum' ? l.reduce((a, b) => a + b, 0) : mean(l)! }))
  if (months.length >= 3) {
    const name = (k: string) => `${MON[+k.slice(5) - 1]} ${k.slice(2, 4)}`
    const hi = months.reduce((x, y) => (y.v > x.v ? y : x))
    const lo = months.reduce((x, y) => (y.v < x.v ? y : x))
    out.push({ id: 'months', title: 'Nach Monaten', text: `Am höchsten im ${name(hi.k)} (${f(hi.v)}), am niedrigsten im ${name(lo.k)} (${f(lo.v)}).`, bars: months.map((m, i) => ({ label: MON[+m.k.slice(5) - 1], v: m.v, mark: i === months.length - 1, show: f(m.v) })) })
  }
  if (AFTER.includes(def.id)) {
    const res = [1, 2, 3].flatMap((k) => {
      const l: number[] = []
      // nur Tage, an denen dazwischen kein weiteres Training lag
      for (let i = 0; i + k < rows.length; i++) if (rows[i].load >= 15 && rows.slice(i + 1, i + k).every((r) => r.load < 15)) { const v = def.get(rows[i + k]); if (v != null) l.push(v) }
      return l.length >= 4 ? [{ k, l, m: mean(l)! }] : []
    })
    const all = mean(vs)
    if (res.length && all != null && vs.length >= 10) {
      const x = res[0]
      // gegen die Tage, an denen der Vortag ohne Training war (gleiche Regel wie in der 4-Wochen-Auswertung)
      const rest = nn(rows.map((r, i) => (i && rows[i - 1].load < 15 ? def.get(r) : null)))
      const sure = clear(x.l, rest)
      out.push({
        id: 'after',
        title: 'Tage nach dem Training',
        text: x.k !== 1 ? `Dein Mittel über alle Tage ist ${f(all)}.` : sure ? `Am Morgen danach liegst du bei ${f(x.m)}, dein Mittel über alle Tage ist ${f(all)}.` : x.l.length < 6 ? `Bisher ${x.l.length} Tage, für eine klare Aussage braucht es noch mehr.` : `Am Morgen danach kein klarer Unterschied zu deinem Mittel von ${f(all)}.`,
        rows: res.map((r) => [r.k === 1 ? 'Am Morgen danach' : `${r.k} Tage danach`, `${f(r.m)} · ${r.l.length} Tage`]),
      })
    }
  }
  if (has.length >= 12) {
    const s = [...has].sort((x, y) => y.v - x.v)
    // Umfeld der Tage: Last am Vortag und Schlaf
    const idx = new Map(rows.map((r, i) => [r.date, i]))
    const ctx = (d: string) => { const i = idx.get(d)!; const p: string[] = []; if (i > 0 && !['load', 'strain', 'ctl', 'atl', 'tsb'].includes(def.id)) p.push(rows[i - 1].load > 0 ? `Vortag Last ${d0(rows[i - 1].load)}` : 'Vortag frei'); return p.length ? ` · ${p[0]}` : '' }
    out.push({ id: 'extreme', title: 'Höchste und niedrigste Tage', text: `Höchster Wert ${f(s[0].v)} am ${short(s[0].d)}${s[0].d.slice(0, 4)}, niedrigster ${f(s.at(-1)!.v)} am ${short(s.at(-1)!.d)}${s.at(-1)!.d.slice(0, 4)}.`, rows: [...s.slice(0, 3), ...s.slice(-3)].map((x) => [`${short(x.d)}${x.d.slice(2, 4)}`, `${f(x.v)}${ctx(x.d)}`]) })
  }
  return out
}
