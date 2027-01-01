/**
 * Lumo – der Datenforscher mit rosa Brille. Verbindet einen Gedanken (lumoWisdom) mit einer Analyse
 * aus den echten Daten. Auswahl: passendes Thema zur Lage, noch nicht gezeigte Sätze zuerst
 * (Verlauf in localStorage), tageweise stabil je Kontext.
 */
import { WISDOM, type Theme } from './lumoWisdom'

export type LumoMood = 'happy' | 'calm' | 'tired' | 'cheer' | 'sleepy' | 'think'
export type LumoContext = 'home' | 'sleep' | 'recovery' | 'training' | 'run' | 'ride' | 'league' | 'fitness'

export interface LumoFacts {
  recovery?: number | null
  hrvDeltaPct?: number | null
  rhrDelta?: number | null
  sleepH?: number | null
  sleepGoalH?: number | null
  /** null = in den letzten 7 Nächten nichts gemessen */
  debtH?: number | null
  /** gemessene Nächte der letzten 7 */
  nights?: number
  strain?: number | null
  readiness?: 'high' | 'normal' | 'reduced' | 'rest' | null
  acwr?: number | null
  ctl?: number | null
  ctlWeek?: number | null
  league?: { name: string; zone: 'up' | 'down' | 'mid'; delta: number | null; domain: string } | null
  matchStreak?: string | null
  vdot?: number | null
  marathon?: string | null
  wkg?: number | null
  hour?: number
}

export interface LumoLine {
  mood: LumoMood
  wisdom: { t: string; ref?: string }
  analysis: string
}

const f1 = (v: number) => v.toFixed(1).replace('.', ',')
const pick = <T,>(l: T[], seed: number) => l[((seed % l.length) + l.length) % l.length]
const hm = (h: number) => {
  const m = Math.round(h * 60)
  return `${Math.floor(m / 60)}:${String(m % 60).padStart(2, '0')}`
}

/** Lage → Themen + Stimmung + Analyse-Sätze (mehrere Varianten je Lage) */
function read(ctx: LumoContext, f: LumoFacts): { themes: Theme[]; mood: LumoMood; lines: string[] } {
  const L: string[] = []
  const rec = f.recovery
  const night = (f.hour ?? 12) >= 21 || (f.hour ?? 12) < 5
  if (ctx === 'sleep' || (ctx === 'home' && night)) {
    const debt = f.debtH ?? 0
    if (f.sleepH != null && f.sleepGoalH) {
      const diff = f.sleepH - f.sleepGoalH
      if (diff >= -0.25) L.push(`Du hast ${hm(f.sleepH)} h geschlafen und dein Ziel erreicht, dabei würde ich bleiben.`)
      else L.push(`Du hast ${hm(f.sleepH)} h geschlafen, das sind ${hm(-diff)} h weniger als dein Ziel.`)
    } else L.push('Die letzte Nacht ist noch nicht übertragen. Sobald sie da ist, steht hier, wie gut du geschlafen hast.')
    // auf der Schlafseite hat das Schlafkonto ein eigenes Thema
    if (ctx !== 'sleep') {
      if (debt >= 3) L.push(`Aus den letzten 7 Nächten fehlen dir ${hm(debt)} h Schlaf. Mehrere frühe Abende sind günstiger als einmal lange ausschlafen, denn sie verschieben die innere Uhr weniger.`)
      else if (debt >= 1) L.push(`Aus den letzten 7 Nächten fehlen dir nur ${hm(debt)} h Schlaf, das holst du mit etwas früheren Abenden schnell auf.`)
      else if (f.debtH != null && (f.nights ?? 7) >= 5) L.push('Dein Schlafkonto der letzten 7 Nächte ist ausgeglichen, regelmäßige Zeiten halten es stabil.')
    }
    return { themes: debt >= 2 ? ['night', 'rest', 'discipline'] : ['night', 'thanks', 'rest'], mood: night ? 'sleepy' : debt >= 2 ? 'tired' : 'calm', lines: L }
  }
  if (ctx === 'league' || ctx === 'fitness' || (ctx === 'home' && f.league && f.league.zone !== 'mid')) {
    const lg = f.league
    if (lg) {
      if (lg.zone === 'up') L.push(`Bei ${lg.domain} stehst du im oberen Bereich von „${lg.name}“, mit einer konstanten Woche ist die nächste Stufe in Reichweite.`)
      else if (lg.zone === 'down') L.push(`Bei ${lg.domain} stehst du im unteren Bereich von „${lg.name}“, regelmäßiges Training hebt den Wert wieder.`)
      else L.push(`Bei ${lg.domain} stehst du stabil in „${lg.name}“${lg.delta != null ? `, ${f1(Math.abs(lg.delta))} Punkte ${lg.delta >= 0 ? 'über' : 'unter'} der Vorwoche` : ''}.`)
      if (f.matchStreak) L.push(`Deine letzten Wochen: ${f.matchStreak.replace(/S/g, '▲').replace(/U/g, '●').replace(/N/g, '▼')}. ${/S{2,}$/.test(f.matchStreak) ? 'Anhaltend steigend.' : 'Regelmäßigkeit stabilisiert den Verlauf.'}`)
    }
    const up = lg?.zone === 'up' || (lg?.delta ?? 0) > 0
    return { themes: up ? ['joy', 'effort', 'thanks'] : ['patience', 'hope', 'humility'], mood: up ? 'cheer' : 'think', lines: L.length ? L : ['Noch zu wenig Daten für eine Einstufung.'] }
  }
  if (ctx === 'run' && (f.vdot != null || f.marathon)) {
    if (f.vdot != null) L.push(`Deine Laufleistung liegt bei einem VDOT von ${f1(f.vdot)}, und jeder Punkt mehr macht dich im Rennen rund 2 % schneller.`)
    if (f.marathon) L.push(`Für den Marathon rechne ich mit ${f.marathon}, schneller wirst du vor allem mit langen, lockeren Läufen.`)
    return { themes: ['patience', 'effort', 'discipline'], mood: 'happy', lines: L }
  }
  if (ctx === 'ride' && f.wkg != null) {
    L.push(`An der Schwelle leistest du ${f1(f.wkg)} W/kg, für 0,1 mehr brauchst du rund ${Math.round((f.wkg > 0 ? 0.1 / f.wkg : 0) * 100)} % mehr FTP oder etwas weniger Gewicht.`)
    if (f.ctl != null) L.push(`Deine Fitness liegt bei ${Math.round(f.ctl)}${f.ctlWeek != null ? `, das sind ${f1(Math.abs(f.ctlWeek))} Punkte ${f.ctlWeek >= 0 ? 'mehr' : 'weniger'} als vor einer Woche` : ''}. Mehr als 5 Punkte Zuwachs pro Woche sind auf Dauer zu viel.`)
    return { themes: ['effort', 'patience', 'discipline'], mood: 'happy', lines: L }
  }
  // Erholung / Training / Start
  if (rec != null) {
    if (rec >= 67) L.push(`Mit ${Math.round(rec)} % ist dein Erholungswert hoch. Fühlst du dich auch so, passt intensives Training.`)
    else if (rec >= 34) L.push(`Mit ${Math.round(rec)} % ist dein Erholungswert mittel, lockeres bis moderates Training passt gut.`)
    else L.push(`Mit ${Math.round(rec)} % ist dein Erholungswert niedrig, deshalb würde ich es heute ruhig angehen.`)
  }
  if (f.hrvDeltaPct != null && Math.abs(f.hrvDeltaPct) >= 5) L.push(`Deine HRV liegt ${Math.round(Math.abs(f.hrvDeltaPct))} % ${f.hrvDeltaPct > 0 ? 'über deinem Schnitt, das ist meist ein gutes Zeichen' : 'unter deinem Schnitt, ein einzelner Tag sagt aber wenig'}.`)
  if (f.rhrDelta != null && f.rhrDelta >= 3) L.push(`Dein Ruhepuls liegt ${Math.round(f.rhrDelta)} Schläge über normal, das kann zum Beispiel an Müdigkeit, Wärme oder einem Infekt liegen.`)
  if (f.acwr != null && (ctx === 'training' || ctx === 'home')) {
    if (f.acwr > 1.5) L.push(`In den letzten 7 Tagen hast du deutlich mehr trainiert als gewohnt (Quote ${f1(f.acwr)}), ein paar ruhigere Tage wären jetzt vorsichtiger.`)
    else if (f.acwr < 0.8 && f.acwr > 0) L.push(`Du trainierst gerade weniger als gewohnt (Quote ${f1(f.acwr)}), auf Dauer sinken damit deine Fitnesspunkte.`)
    else if (f.acwr > 0) L.push(`Du baust gleichmäßig auf, deine Belastungsquote liegt mit ${f1(f.acwr)} im grünen Bereich.`)
  }
  const low = rec != null && rec < 34
  const high = rec != null && rec >= 67
  return {
    themes: low ? ['rest', 'humility', 'hope'] : high ? ['effort', 'joy', 'body'] : ['discipline', 'patience', 'body', 'thanks'],
    mood: low ? 'tired' : high ? 'cheer' : 'calm',
    lines: L.length ? L : ['Von heute gibt es noch keine Werte, die Einordnung folgt, sobald deine Uhr sie überträgt.'],
  }
}

const KEY = 'fh-lumo-seen'
const DAY = 'fh-lumo-day'
const load = <T,>(k: string, d: T): T => {
  try {
    return (JSON.parse(localStorage.getItem(k) ?? 'null') as T) ?? d
  } catch {
    return d
  }
}
const save = (k: string, v: unknown) => {
  try {
    localStorage.setItem(k, JSON.stringify(v))
  } catch {
    /* voll/privat */
  }
}

const daySeed = (date: string, ctx: string) => {
  let h = 0
  for (const c of date + ctx) h = (h * 31 + c.charCodeAt(0)) | 0
  return Math.abs(h)
}

/** Lumos Satz für Kontext und Tag; `slot` (0,1,…) für mehrere Sätze am selben Tag. Gedanken wiederholen sich erst, wenn alle gezeigt wurden. */
export function lumoSay(ctx: LumoContext, f: LumoFacts, date: string, slot = 0): LumoLine {
  const r = read(ctx, f)
  const seed = daySeed(date, ctx) + slot * 7919
  // je Datum gemerkt: Zurückblättern ändert den Satz von heute nicht
  const all = load<Record<string, Record<string, number>>>(DAY, {})
  const day = typeof all[date] === 'object' ? all[date] : {}
  const key = ctx + slot
  let idx = day[key]
  if (idx == null || !WISDOM[idx] || !r.themes.includes(WISDOM[idx].th)) {
    const seen = new Set(load<number[]>(KEY, []))
    const pool = WISDOM.map((w, i) => ({ th: w.th, i })).filter((w) => r.themes.includes(w.th))
    const fresh = pool.filter((w) => !seen.has(w.i))
    idx = pick(fresh.length ? fresh : pool, seed).i
    seen.add(idx)
    save(KEY, seen.size >= WISDOM.length ? [idx] : [...seen])
    day[key] = idx
    const days = Object.entries(all).filter(([d]) => /^\d{4}-/.test(d) && d !== date).sort(([a], [b]) => a.localeCompare(b)).slice(-13)
    save(DAY, Object.fromEntries([...days, [date, day]]))
  }
  const w = WISDOM[idx]
  return { mood: r.mood, wisdom: { t: w.t, ref: w.ref }, analysis: pick(r.lines, Math.floor(seed / 3)) }
}
