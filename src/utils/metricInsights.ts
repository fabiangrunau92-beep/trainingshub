/**
 * Ausführliche Einordnung eines Tageswerts: was am Vortag und in der Nacht anders war, wie sich der Wert entwickelt
 * und was nach ähnlichen Tagen folgte. Alles aus den eigenen Daten, Zusammenhänge sind keine Ursachen.
 */
import type { DailyRow } from '../api/queries'
import type { MetricDef } from '../lib/metricDefs'
import { activityLoad, type Activity } from './biometricsEngine'
import type { More } from './details'
import { alignEras, isDevice, mixed } from './eras'
import type { Tone } from './workoutInsights'

export interface Point {
  id: string
  title: string
  value: string
  text: string
  tone: Tone
  /** Zahlen und Rechenweg, erscheint beim Aufklappen */
  more?: More
}

const d0 = (v: number) => Math.round(v).toLocaleString('de-DE')
const d1 = (v: number) => (Math.round(v * 10) / 10).toLocaleString('de-DE', { minimumFractionDigits: 1, maximumFractionDigits: 1 })
const hmH = (h: number) => { const m = Math.round(h * 60); return `${Math.floor(m / 60)}:${String(m % 60).padStart(2, '0')}` }
const nn = (v: (number | null | undefined)[]) => v.filter((x): x is number => x != null && Number.isFinite(x))
const mean = (l: number[]) => (l.length ? l.reduce((a, b) => a + b, 0) / l.length : null)
const sd = (l: number[]) => { const m = mean(l) ?? 0; return l.length > 1 ? Math.sqrt(l.reduce((a, x) => a + (x - m) ** 2, 0) / (l.length - 1)) : 0 }
const short = (iso: string) => `${iso.slice(8, 10)}.${iso.slice(5, 7)}.`

const BODY = ['recovery', 'hrv', 'rhr', 'sleepScore', 'avgSleepingHR', 'respiration', 'spO2']
const SLEEP = ['sleepH', 'sleepPct', 'sleepScore']

/** Was am Vortag und in der Nacht vom Üblichen abwich (nur Abweichungen, höchstens 4) */
export function reasonsFor(id: string, rows: DailyRow[], acts: Activity[]): Point[] {
  if (!BODY.includes(id) && !SLEEP.includes(id)) return []
  const out: Point[] = []
  const t = rows.at(-1)
  const y = rows.at(-2)
  if (!t || !y) return out
  const base = rows.slice(-32, -2)
  // Training am Vortag gegen die eigenen Trainingstage
  const loads = base.map((r) => r.load).filter((x) => x > 0)
  const ml = mean(loads)
  if (y.load > 0 && ml && loads.length >= 4) {
    const r = y.load / ml
    if (r >= 1.3) out.push({ id: 'load', title: 'Training am Vortag', value: `Last ${d0(y.load)}`, tone: 'warn', text: `${d0((r - 1) * 100)} % mehr als an deinen üblichen Trainingstagen. Das kann Puls und HRV für ein bis zwei Tage belasten.` })
    else out.push({ id: 'load', title: 'Training am Vortag', value: `Last ${d0(y.load)}`, tone: 'ok', text: 'Eine übliche oder leichtere Belastung, sie sollte kaum nachwirken.' })
  } else if (y.load === 0) out.push({ id: 'load', title: 'Training am Vortag', value: 'keins', tone: 'good', text: 'Gestern war kein Training eingetragen.' })
  const late = acts.filter((a) => a.date === y.date && a.start.length >= 16).map((a) => ({ a, end: +a.start.slice(11, 13) * 60 + +a.start.slice(14, 16) + (a.durationSec ?? 0) / 60 })).find((x) => x.end >= 20 * 60 && (x.a.load ?? 0) >= 15)
  if (late) out.push({ id: 'late', title: 'Spätes Training', value: `bis ${Math.floor(Math.round(late.end) / 60) % 24}:${String(Math.round(late.end) % 60).padStart(2, '0')} Uhr`, tone: 'warn', text: 'Endet eine Einheit am Abend, bleiben Puls und Körpertemperatur in der ersten Nachthälfte oft erhöht.' })
  if (!SLEEP.includes(id)) {
    const m = mean(nn(base.map((r) => r.sleepH)))
    if (t.sleepH != null && m) {
      const d = t.sleepH - m
      const n = Math.abs(d) < 0.4
      out.push({ id: 'sleep', title: 'Schlaf', value: `${hmH(t.sleepH)} h`, tone: n ? 'ok' : d > 0 ? 'good' : 'warn', text: n ? `So lang wie üblich (Schnitt ${hmH(m)} h).` : `${d0(Math.abs(d) * 60)} Minuten ${d > 0 ? 'mehr' : 'weniger'} als üblich (Schnitt ${hmH(m)} h). ${d > 0 ? 'Das ist meist günstig.' : 'Nach kurzen Nächten können HRV und Ruhepuls schlechter sein.'}` })
    }
  }
  if (t.tsb != null && Math.abs(t.tsb) >= 8) out.push({ id: 'tsb', title: 'Form der letzten Tage', value: `${t.tsb > 0 ? '+' : '−'}${Math.abs(t.tsb)}`, tone: t.tsb > 0 ? 'good' : t.tsb < -20 ? 'warn' : 'ok', text: t.tsb > 0 ? 'Zuletzt hast du weniger trainiert, als du gewohnt bist. Rechnerisch bist du ausgeruht.' : 'Zuletzt hast du mehr trainiert, als du gewohnt bist. Etwas Müdigkeit ist damit normal.' })
  const st = mean(nn(base.map((r) => r.steps)))
  if (y.steps != null && st && y.steps >= st * 1.5) out.push({ id: 'steps', title: 'Schritte am Vortag', value: d0(y.steps), tone: 'ok', text: `Deutlich mehr als deine üblichen ${d0(st)}. Auch ein langer Tag auf den Beinen belastet.` })
  return out.slice(0, 4)
}

/** Entwicklung, Schwankung, Folgen: deutliche Aussagen zum Wert */
export function metricPoints(def: MetricDef, rows: DailyRow[], acts: Activity[]): Point[] {
  const out: Point[] = []
  const id = def.id
  const u = def.unit ? ` ${def.unit}` : ''
  const f = (v: number) => `${def.fmt(v)}${u}`
  const vals = rows.map((r) => def.get(r))
  const win = (from: number, to: number) => nn(vals.slice(Math.max(0, vals.length - from), vals.length - to))
  const last = vals.at(-1) ?? null
  const good = (d: number): Tone => (def.better == null ? 'info' : d > 0 === (def.better === 'up') ? 'good' : 'warn')
  const sums = def.agg === 'sum'

  // Uhrenwechsel im Zeitraum: Zahlen zeigen, aber nicht als besser oder schlechter werten
  const dev = isDevice(id)
  const swap = (l: DailyRow[]) => dev && mixed(l, (r) => def.get(r))

  // 1. Entwicklung: 7 Tage gegen die 28 davor, 28 gegen 28
  const a = win(7, 0)
  const b = win(35, 7)
  if (!sums && a.length >= 4 && b.length >= 7 && !swap(rows.slice(-35))) {
    const x = mean(a)!
    const y = mean(b)!
    const s = sd(b) || Math.abs(y) * 0.02
    const z = (x - y) / s
    const small = Math.abs(z) < 0.5 || def.fmt(x) === def.fmt(y)
    out.push({ id: 'dev', title: 'Entwicklung', value: small ? 'stabil' : `${x > y ? '+' : '−'}${def.fmt(Math.abs(x - y))}${u}`, tone: small ? 'ok' : good(x - y), text: small ? `Dein Schnitt der letzten 7 Tage (${f(x)}) liegt auf dem Niveau der vier Wochen davor (${f(y)}).` : `Letzte 7 Tage im Schnitt ${f(x)}, in den vier Wochen davor ${f(y)}. ${Math.abs(z) >= 1 ? 'Das ist mehr als deine übliche Schwankung, also eine echte Veränderung.' : 'Die Veränderung liegt noch im Bereich deiner üblichen Schwankung.'}` })
  }
  // 2. Vorjahr
  const yr = nn(vals.slice(0, 28))
  const m28 = win(28, 0)
  if (!sums && rows.length >= 360 && yr.length >= 10 && m28.length >= 10) {
    const x = mean(m28)!
    const y = mean(yr)!
    const same = def.fmt(x) === def.fmt(y)
    const old = swap([...rows.slice(0, 28), ...rows.slice(-28)])
    out.push({ id: 'year', title: 'Vor einem Jahr', value: f(y), tone: old ? 'info' : same ? 'ok' : good(x - y), text: old ? `Damals mit einer anderen Uhr gemessen. Heute liegt dein Vier-Wochen-Schnitt bei ${f(x)}, der Unterschied kann auch an der Uhr liegen.` : same ? 'Du stehst heute genau dort, wo du vor einem Jahr warst.' : `Heute liegt dein Vier-Wochen-Schnitt bei ${f(x)}, also ${f(Math.abs(x - y))} ${x > y ? 'höher' : 'niedriger'}.` })
  }
  // 3. Schwankung
  const eraNow = rows.at(-1)?.era
  const own28 = dev ? nn(rows.slice(-28).filter((r) => r.era === eraNow).map((r) => def.get(r))) : m28
  if (['hrv', 'rhr', 'sleepH', 'recovery'].includes(id) && own28.length >= 10) {
    const s = sd(own28)
    const m = mean(own28)!
    const lim = id === 'rhr' ? 0.05 : id === 'sleepH' ? 0.12 : id === 'hrv' ? 0.15 : 0.25
    const wide = s / m > lim
    out.push({ id: 'sd', title: 'Schwankung', value: `±${def.fmt(s)}${u}`, tone: wide ? 'warn' : 'good', text: `An den meisten Tagen liegst du zwischen ${f(m - s)} und ${f(m + s)}. ${wide ? 'Das ist recht unruhig. Gleichmäßiger Schlaf und verteilte Belastung machen die Werte ruhiger.' : 'Das ist eine übliche Schwankung, erst größere Abweichungen sagen etwas aus.'}` })
  }
  // 4. Was nach ähnlichen Tagen folgte
  if (['recovery', 'hrv', 'rhr', 'sleepH', 'sleepPct'].includes(id) && last != null) {
    // frühere Uhren auf das heutige Niveau verschoben, damit auch alte Tage zählen
    const vals = alignEras(rows, [id as keyof DailyRow]).map((r) => def.get(r))
    const all = nn(vals.slice(0, -1))
    const tol = sd(all) * 0.4
    if (all.length >= 20 && tol > 0) {
      const nx: number[] = []
      for (let i = 0; i < vals.length - 2; i++) if (vals[i] != null && Math.abs(vals[i]! - last) <= tol && vals[i + 1] != null) nx.push(vals[i + 1]!)
      if (nx.length >= 6) {
        const m = mean(nx)!
        const d = m - last
        const home = (mean(all)! - last) * d > 0
        out.push({ id: 'next', title: 'Nach ähnlichen Tagen', value: `meist ${f(m)}`, tone: 'info', text: `An ${nx.length} früheren Tagen hattest du einen ähnlichen Wert. Am Tag darauf lag er im Schnitt bei ${f(m)}. ${Math.abs(d) < tol / 2 ? 'Er blieb also etwa gleich.' : `Er ${d > 0 ? 'stieg' : 'sank'} meist${home ? ' wieder in Richtung deines Normalwerts' : ' weiter'}.`}` })
      }
    }
  }
  // 5. Eigene Aussagen je Wert
  const t = rows.at(-1)
  if (id === 'ctl' || id === 'atl' || id === 'load' || id === 'strain') {
    const l7 = rows.slice(-7).reduce((s, r) => s + r.load, 0)
    const c = t?.ctl
    if (c != null && c > 0 && (id === 'ctl' || id === 'load')) {
      const hold = c * 7
      const r = l7 / hold
      out.push({ id: 'hold', title: 'Last pro Woche zum Halten', value: d0(hold), tone: r >= 0.9 ? 'good' : r >= 0.6 ? 'ok' : 'warn', text: `So viel hält deine Fitness auf dem jetzigen Stand. In den letzten 7 Tagen waren es ${d0(l7)}. ${r >= 1.1 ? 'Deine Fitness steigt damit.' : r >= 0.9 ? 'Du hältst sie damit.' : 'Sie sinkt damit langsam.'}` })
      if (id === 'ctl') out.push({ id: 'pause', title: 'Eine Woche Pause', value: `−${d1(c * (1 - Math.exp(-7 / 42)))}`, tone: 'info', text: `Ohne Training läge deine Fitness in sieben Tagen bei ${d0(c * Math.exp(-7 / 42))}. Eine Pause kostet also weniger, als man denkt.` })
    }
    const tau = id === 'atl' ? 7 : 42
    if ((id === 'ctl' || id === 'atl') && t) {
      const top = acts
        .filter((x) => x.load && x.date <= t.date && x.date > rows[Math.max(0, rows.length - tau - 1)].date)
        .map((x) => ({ x, c: (x.load! / tau) * Math.exp(-(Date.parse(t.date) - Date.parse(x.date)) / 864e5 / tau) }))
        .sort((p, q) => q.c - p.c)
        .slice(0, 3)
      if (top.length) out.push({ id: 'top', title: 'Größter Beitrag', value: `+${d1(top[0].c)}`, tone: 'info', text: `Am meisten wirken gerade: ${top.map((q) => `${q.x.name || q.x.type} vom ${short(q.x.date)} (${d1(q.c)})`).join(', ')}.` })
    }
    if (id === 'load' || id === 'strain') {
      const w = [1, 2, 3, 4].map((k) => rows.slice(-7 * (k + 1), -7 * k).reduce((s, r) => s + r.load, 0))
      const m = mean(w) ?? 0
      if (m > 0) {
        const r = (l7 - m) / m
        out.push({ id: 'week', title: 'Last der letzten 7 Tage', value: d0(l7), tone: r > 0.3 ? 'warn' : 'ok', text: `In den vier Wochen davor waren es im Schnitt ${d0(m)} pro Woche. ${Math.abs(r) < 0.1 ? 'Du trainierst gleichmäßig.' : `Das sind ${d0(Math.abs(r) * 100)} % ${r > 0 ? 'mehr' : 'weniger'}.${r > 0.3 ? ' Ein so schneller Anstieg braucht genug Schlaf und ruhige Tage.' : ''}`}` })
      }
    }
  }
  if (id === 'tsb' && last != null)
    out.push({ id: 'zone', title: 'Bereich', value: last > 20 ? 'sehr ausgeruht' : last > 5 ? 'frisch' : last >= -10 ? 'neutral' : last >= -30 ? 'Aufbau' : 'sehr tief', tone: last < -30 ? 'warn' : last <= 20 ? 'good' : 'ok', text: last > 20 ? 'Über +20 baust du Fitness ab, weil du viel weniger trainierst als gewohnt.' : last > 5 ? 'Zwischen +5 und +20 bist du rechnerisch ausgeruht, das passt für Wettkampf oder Test.' : last >= -10 ? 'Zwischen −10 und +5 hältst du deine Fitness.' : last >= -30 ? 'Zwischen −30 und −10 steigen die Fitnesspunkte. Nach der üblichen Faustregel ist das der Aufbaubereich.' : 'Unter −30 trainierst du viel mehr als gewohnt. Nach der üblichen Faustregel sind dann ruhige Tage sinnvoll.' })
  if (id === 'eftp' && last != null) {
    const kg = nn(rows.map((r) => r.weight)).at(-1)
    const hi = Math.max(...nn(vals))
    if (kg) out.push({ id: 'wkg', title: 'Pro Kilo Körpergewicht', value: `${(last / kg).toFixed(2).replace('.', ',')} W/kg`, tone: 'info', text: `Bei ${d1(kg)} kg. Zehn Watt mehr brächten ${(10 / kg).toFixed(2).replace('.', ',')} W/kg, ein Kilo weniger ${(last / (kg - 1) - last / kg).toFixed(2).replace('.', ',')} W/kg.` })
    out.push({ id: 'peak', title: 'Hoch der letzten 12 Monate', value: `${d0(hi)} W`, tone: last >= hi * 0.98 ? 'good' : 'ok', text: last >= hi * 0.98 ? 'Du bist auf deinem Jahreshoch.' : `Es fehlen ${d0(hi - last)} W. Der Wert steigt nur, wenn du in einer Einheit einige Minuten nah an dein Limit gehst.` })
  }
  if (id === 'steps') {
    const w = win(7, 0)
    if (w.length >= 4) {
      const n = w.filter((x) => x >= 8000).length
      out.push({ id: 'goal', title: 'Tage ab 8.000 Schritten', value: `${n} von ${w.length}`, tone: n >= w.length * 0.6 ? 'good' : 'ok', text: 'Ab etwa 8.000 Schritten am Tag ist der gesundheitliche Nutzen großenteils erreicht, mehr bringt nur noch wenig dazu.' })
    }
  }
  if (id === 'sleepH') {
    const w = win(14, 0)
    if (w.length >= 7) {
      const n = w.filter((x) => x < 7).length
      out.push({ id: 'short', title: 'Nächte unter 7 Stunden', value: `${n} von ${w.length}`, tone: n <= w.length * 0.25 ? 'good' : n <= w.length / 2 ? 'ok' : 'warn', text: n > w.length / 2 ? 'Mehr als die Hälfte der letzten zwei Wochen war kurz. 30 Minuten früher ins Bett wäre ein guter erster Schritt.' : 'Empfohlen sind für Erwachsene 7 bis 9 Stunden.' })
    }
  }
  if (id === 'weight') {
    const w = rows.slice(-42).map((r, i) => [i, r.weight] as const).filter((p): p is readonly [number, number] => p[1] != null)
    if (w.length >= 5 && w.at(-1)![0] - w[0][0] >= 14) {
      const mx = mean(w.map((p) => p[0]))!
      const my = mean(w.map((p) => p[1]))!
      const k = (w.reduce((s, p) => s + (p[0] - mx) * (p[1] - my), 0) / w.reduce((s, p) => s + (p[0] - mx) ** 2, 0)) * 7
      const flat = Math.abs(k) < 0.1
      out.push({ id: 'trend', title: 'Trend pro Woche', value: flat ? 'stabil' : `${k > 0 ? '+' : '−'}${d1(Math.abs(k))} kg`, tone: Math.abs(k) > 0.9 ? 'warn' : 'info', text: flat ? 'Dein Gewicht hält sich über die letzten Wochen. Einzelne Tage schwanken durch Wasser und Salz um bis zu 2 kg.' : `Gerechnet über ${w.length} Messungen der letzten sechs Wochen. ${Math.abs(k) > 0.9 ? 'Das ist schnell. Bei Abnahme gehen dann leicht auch Muskeln verloren.' : 'Ein moderates Tempo.'}` })
    }
  }
  return out
}

/** Auswertung der letzten 28 Tage je Seite */
/** Je Seite mindestens 6 Tage und Unterschied größer als das Doppelte seines Standardfehlers? Sonst kann er Zufall sein. */
const MIN_DAYS = 6
export const clear = (a: number[], b: number[], min = MIN_DAYS) => a.length >= min && b.length >= min && Math.abs(mean(a)! - mean(b)!) > 2 * Math.sqrt(sd(a) ** 2 / a.length + sd(b) ** 2 / b.length)

export function monthTraining(rows: DailyRow[], acts: Activity[], end: string, hoursOf: (h: number) => string = (h) => `${hmH(h)} h`): Point[] {
  const out: Point[] = []
  const day = (n: number) => rows.at(-1 - n)?.date ?? ''
  const cur = acts.filter((a) => a.date > day(28) && a.date <= end && (a.durationSec ?? 0) >= 600)
  const prev = acts.filter((a) => a.date > day(56) && a.date <= day(28) && (a.durationSec ?? 0) >= 600)
  if (rows.length < 57 || (!cur.length && !prev.length)) return out
  const h = (l: Activity[]) => l.reduce((s, a) => s + (a.durationSec ?? 0), 0) / 3600
  const x = h(cur)
  const y = h(prev)
  const r = y > 0 ? (x - y) / y : null
  out.push({ id: 'vol', title: 'Umfang', value: hoursOf(x), tone: r == null || Math.abs(r) < 0.15 ? 'ok' : r > 0.5 ? 'warn' : r > 0 ? 'good' : 'warn', text: `Du hast in vier Wochen ${cur.length === 1 ? 'eine Einheit' : `${cur.length} Einheiten`} trainiert${r == null ? ', in den vier Wochen davor keine.' : Math.abs(r) < 0.15 ? `, etwa so viel wie in den vier Wochen davor (${hoursOf(y)}).` : `, das sind ${d0(Math.abs(r) * 100)} % ${r > 0 ? 'mehr' : 'weniger'} Zeit als in den vier Wochen davor (${hoursOf(y)}).`}` })
  const days = [...new Set(cur.map((a) => a.date))].sort()
  let gap = 0
  const marks = [day(28), ...days, end]
  for (let i = 1; i < marks.length; i++) gap = Math.max(gap, Math.round((Date.parse(marks[i]) - Date.parse(marks[i - 1])) / 864e5) - (i === marks.length - 1 ? 0 : 1))
  if (days.length) out.push({ id: 'reg', title: 'Regelmäßigkeit', value: `${days.length} aktive Tage`, tone: gap <= 4 ? 'good' : gap <= 8 ? 'ok' : 'warn', text: gap <= 4 ? (gap ? `Deine längste Pause dauerte nur ${gap === 1 ? 'einen Tag' : `${gap} Tage`}, du trainierst also regelmäßig.` : 'Du hast keinen Tag Pause gemacht.') : `Deine längste Pause dauerte ${gap} Tage. Zwei Einheiten pro Woche mit gewohnter Intensität reichen oft, um die Ausdauer in solchen Phasen zu halten.` })
  const c1 = rows.at(-1)?.ctl
  const c0 = rows.at(-29)?.ctl
  if (c1 != null && c0 != null) {
    const d = c1 - c0
    // ab 10 % Unterschied hat sich der Stand verändert, mindestens 1 Punkt
    const lim = Math.max(1, c0 * 0.1)
    out.push({ id: 'ctl', title: 'Fitness', value: `${d0(c0)} → ${d0(c1)}`, tone: d >= lim ? 'good' : d <= -lim ? 'warn' : 'ok', text: d >= lim ? 'Dein Training der letzten vier Wochen hat die Fitness gehoben.' : d <= -lim ? `Du hast weniger trainiert, als du gewohnt warst. Rund ${d0(c1 * 7)} Lastpunkte pro Woche würden den Stand halten.` : 'Du hältst deinen Stand.' })
  }
  const lastRun = acts.filter((a) => /Run$/i.test(a.type) && a.date <= end && (a.durationSec ?? 0) >= 600).map((a) => a.date).sort().at(-1)
  if (lastRun) {
    const n = Math.round((Date.parse(end) - Date.parse(lastRun)) / 864e5)
    if (n >= 21 && n <= 200) out.push({ id: 'run', title: 'Letzter Lauf', value: `vor ${n} Tagen`, tone: 'warn', text: 'Radfahren erhält die Ausdauer, aber nicht die Belastbarkeit von Sehnen und Knochen. Beim Wiedereinstieg kurz und locker beginnen, auch wenn sich der Puls leicht anfühlt.' })
  }
  const top = [...cur].sort((p, q) => (activityLoad(q) ?? 0) - (activityLoad(p) ?? 0))[0]
  const topLoad = top && activityLoad(top)
  if (topLoad && cur.length >= 3) {
    const tot = cur.reduce((s, a) => s + (activityLoad(a) ?? 0), 0)
    out.push({ id: 'top', title: 'Härteste Einheit', value: `Last ${d0(topLoad)}`, tone: 'info', text: `Das war „${top.name || top.type}“ am ${short(top.date)} mit ${d0((topLoad / tot) * 100)} % deiner Last aus vier Wochen.` })
  }
  return out
}

export function monthSleep(rows: DailyRow[], goalH: number): Point[] {
  const out: Point[] = []
  const cur = rows.slice(-28)
  const s = nn(cur.map((r) => r.sleepH))
  const p = mixed(rows.slice(-56), (r) => r.sleepH) ? [] : nn(rows.slice(-56, -28).map((r) => r.sleepH))
  if (s.length < 7) return out
  const m = mean(s)!
  const pm = p.length >= 7 ? mean(p) : null
  out.push({ id: 'avg', title: 'Schnitt pro Nacht', value: `${hmH(m)} h`, tone: m >= goalH - 0.25 ? 'good' : m >= goalH - 1 ? 'ok' : 'warn', text: `Aus ${s.length} gemessenen Nächten ergibt sich, dass ${m >= goalH - 0.25 ? 'du dein Schlafziel erreichst' : `dir pro Nacht ${d0((goalH - m) * 60)} Minuten zu deinem Ziel von ${hmH(goalH)} h fehlen`}.${pm ? ` In den vier Wochen davor waren es im Schnitt ${hmH(pm)} h.` : ''}` })
  const dev = sd(s)
  out.push({ id: 'reg', title: 'Gleichmäßigkeit', value: `±${d0(dev * 60)} min`, tone: dev <= 0.75 ? 'good' : dev <= 1.1 ? 'ok' : 'warn', text: dev <= 0.75 ? 'Deine Nächte sind ähnlich lang, und das ist günstig für die innere Uhr.' : 'Deine Nächte sind unterschiedlich lang. Bei wechselnden Diensten ist das kaum zu vermeiden, an freien Tagen hilft eine ähnliche Bettzeit.' })
  const best = [...cur].filter((r) => r.sleepH != null).sort((a, b) => b.sleepH! - a.sleepH!)
  if (best.length >= 7) out.push({ id: 'span', title: 'Kürzeste und längste Nacht', value: `${hmH(best.at(-1)!.sleepH!)} bis ${hmH(best[0].sleepH!)} h`, tone: 'info', text: `Am kürzesten hast du in der Nacht zum ${short(best.at(-1)!.date)} geschlafen, am längsten in der Nacht zum ${short(best[0].date)}` })
  // Wirkung auf die HRV: längere gegen kürzere Hälfte der Nächte
  const pr = alignEras(rows.slice(-90), ['sleepH', 'hrv']).filter((r) => r.sleepH != null && r.hrv != null).sort((a, b) => a.sleepH! - b.sleepH!)
  if (pr.length >= 12) {
    const k = pr.length >> 1
    const lows = pr.slice(0, k).map((r) => r.hrv!)
    const highs = pr.slice(-k).map((r) => r.hrv!)
    const lo = mean(lows)!
    const hi = mean(highs)!
    const d = hi - lo
    const small = Math.abs(d) < 0.05 * lo || !clear(lows, highs)
    out.push({ id: 'hrv', title: 'Schlaf und HRV', value: `${d0(lo)} und ${d0(hi)} ms`, tone: 'info', text: small ? 'Nach deinen kürzeren und längeren Nächten unterscheidet sich die HRV nicht eindeutig. Andere Einflüsse wie Training und Stress spielen ebenfalls mit.' : d > 0 ? `Nach deinen längeren Nächten liegt die HRV ${d0(d)} ms höher als nach den kürzeren. Ob der Schlaf der Grund ist, bleibt offen.` : `Nach deinen längeren Nächten liegt die HRV ${d0(-d)} ms niedriger. Ein möglicher Grund: Nach anstrengenden Tagen schläft man oft länger.` })
  }
  return out
}

export function monthRecovery(rows: DailyRow[]): Point[] {
  const out: Point[] = []
  const cur = rows.slice(-28)
  const rec = nn(cur.map((r) => r.recovery))
  if (rec.length >= 7) {
    const g = rec.filter((x) => x >= 67).length
    const b = rec.filter((x) => x < 34).length
    out.push({ id: 'days', title: 'Grüne Tage', value: `${g} von ${rec.length}`, tone: g >= rec.length / 2 ? 'good' : b > rec.length / 4 ? 'warn' : 'ok', text: `Dazu kommen ${rec.length - g - b} gelbe und ${b} ${b === 1 ? 'roter Tag' : 'rote Tage'}, im Schnitt lag die Erholung bei ${d0(mean(rec)!)} %. ${g >= rec.length / 2 ? 'Mindestens die Hälfte der Tage war grün.' : b > rec.length / 4 ? 'Viele rote Tage sind ein Zeichen, Schlaf und Belastung zu prüfen.' : 'Das ist eine durchschnittliche Phase.'}` })
  }
  const cmp = (k: 'hrv' | 'rhr', title: string, unit: string, up: boolean) => {
    const x = nn(rows.slice(-7).map((r) => r[k]))
    if (mixed(rows.slice(-35), (r) => r[k])) return
    const y = nn(rows.slice(-35, -7).map((r) => r[k]))
    if (x.length < 4 || y.length < 5) return
    const a = mean(x)!
    const b = mean(y)!
    const d = a - b
    const small = Math.abs(d) < Math.max(sd(y) * 0.5, 0.8)
    out.push({ id: k, title, value: `${d0(b)} → ${d0(a)} ${unit}`, tone: small ? 'ok' : d > 0 === up ? 'good' : 'warn', text: small ? 'In den letzten 7 Tagen hat sich gegenüber den vier Wochen davor nichts Deutliches verändert.' : `Der Wert war in den letzten 7 Tagen ${d > 0 ? 'höher' : 'niedriger'} als in den vier Wochen davor, das spricht für ${d > 0 === up ? 'ein gutes Zeichen' : 'mehr Belastung, wenig Schlaf oder Stress'}.` })
  }
  cmp('hrv', 'HRV', 'ms', true)
  cmp('rhr', 'Ruhepuls', 'bpm', false)
  // Morgen nach Training gegen Morgen nach Ruhetag
  const l = alignEras(rows.slice(-90), ['hrv'])
  const after: number[] = []
  const rest: number[] = []
  for (let i = 1; i < l.length; i++) if (l[i].hrv != null) (l[i - 1].load >= 15 ? after : rest).push(l[i].hrv!)
  if (after.length >= 4 && rest.length >= 4) {
    const a = mean(after)!
    const b = mean(rest)!
    const p = ((a - b) / b) * 100
    const sure = clear(after, rest)
    out.push({ id: 'react', title: 'Reaktion auf Training', value: `${d0(b)} → ${d0(a)} ms`, tone: !sure ? 'ok' : p <= -10 ? 'warn' : p >= -3 ? 'good' : 'ok', text: `Am Morgen nach Trainingstagen liegt deine HRV im Schnitt bei ${d0(a)} ms, nach ruhigen Tagen bei ${d0(b)} ms (${after.length} und ${rest.length} Tage aus den letzten 90). ${Math.min(after.length, rest.length) < MIN_DAYS ? 'Für eine klare Aussage braucht es noch mehr Tage.' : !sure ? 'Der Unterschied liegt im Bereich der normalen Schwankung.' : p <= -10 ? 'Training wirkt bei dir deutlich nach, ein ruhiger Tag dazwischen lohnt sich.' : p >= -3 ? 'Du steckst dein Training derzeit gut weg.' : 'Ein kleiner Rückgang ist normal.'}` })
  }
  return out
}
