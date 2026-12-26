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
  debtH?: number | null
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
      if (diff >= -0.25) L.push(`Letzte Nacht ${hm(f.sleepH)} h – Ziel erreicht.`, `${hm(f.sleepH)} h Schlaf, dein Ziel ist erreicht. Das ist die beste Grundlage für die Erholung.`)
      else L.push(`Letzte Nacht ${hm(f.sleepH)} h, also ${hm(-diff)} h unter deinem Ziel. Heute 30 min früher ins Bett gleicht das spürbar aus.`, `Dir fehlten ${hm(-diff)} h zum Ziel. Mehr Schlaf verbesserte in Studien Reaktionszeit und Stimmung.`)
    }
    if (debt >= 3) L.push(`Dein Schlafkonto der letzten 7 Nächte steht bei −${hm(debt)} h. Zu wenig Schlaf über mehrere Nächte bremst die Leistung. Mehrere frühe Abende verschieben die innere Uhr weniger als langes Ausschlafen.`)
    else if (debt >= 1) L.push(`Kleines Minus im Schlafkonto der letzten 7 Nächte (−${hm(debt)} h). Zwei Abende je 30 min früher gleichen es aus.`)
    else L.push('Dein Schlafkonto der letzten 7 Nächte ist ausgeglichen. Regelmäßige Zeiten halten es stabil.')
    return { themes: debt >= 2 ? ['night', 'rest', 'discipline'] : ['night', 'thanks', 'rest'], mood: night ? 'sleepy' : debt >= 2 ? 'tired' : 'calm', lines: L }
  }
  if (ctx === 'league' || ctx === 'fitness' || (ctx === 'home' && f.league && f.league.zone !== 'mid')) {
    const lg = f.league
    if (lg) {
      if (lg.zone === 'up') L.push(`${lg.domain}: oberer Bereich von „${lg.name}“. Bei konstanter Woche ist die nächste Stufe in Reichweite.`, `${lg.domain}: kurz vor der nächsten Stufe.`)
      else if (lg.zone === 'down') L.push(`${lg.domain}: unterer Bereich von „${lg.name}“. Regelmäßiges Training hebt den Wert wieder.`, `${lg.domain}: Der Wert liegt knapp über der unteren Grenze der Stufe.`)
      else L.push(`${lg.domain}: stabil in „${lg.name}“.${lg.delta != null ? ` ${lg.delta >= 0 ? '+' : '−'}${f1(Math.abs(lg.delta))} Punkte zur Vorwoche.` : ''}`)
      if (f.matchStreak) L.push(`Deine letzten Wochen: ${f.matchStreak.replace(/S/g, '▲').replace(/U/g, '●').replace(/N/g, '▼')}. ${/S{2,}$/.test(f.matchStreak) ? 'Anhaltend steigend.' : 'Regelmäßigkeit stabilisiert den Verlauf.'}`)
    }
    const up = lg?.zone === 'up' || (lg?.delta ?? 0) > 0
    return { themes: up ? ['joy', 'effort', 'thanks'] : ['patience', 'hope', 'humility'], mood: up ? 'cheer' : 'think', lines: L.length ? L : ['Noch zu wenig Daten für eine Einstufung.'] }
  }
  if (ctx === 'run' && (f.vdot != null || f.marathon)) {
    if (f.vdot != null) L.push(`Dein VDOT liegt bei ${f1(f.vdot)}. Jeder Punkt mehr ist rund 2 % schnellere Rennen.`)
    if (f.marathon) L.push(`Marathon-Prognose: ${f.marathon}. Die Zeit sinkt vor allem mit Umfang über lange, lockere Läufe.`)
    return { themes: ['patience', 'effort', 'discipline'], mood: 'happy', lines: L }
  }
  if (ctx === 'ride' && f.wkg != null) {
    L.push(`${f1(f.wkg)} W/kg an der Schwelle. Für +0,1 W/kg brauchst du rund ${Math.round((f.wkg > 0 ? 0.1 / f.wkg : 0) * 100)} % mehr FTP – oder etwas weniger Gewicht.`)
    if (f.ctl != null) L.push(`Fitness ${Math.round(f.ctl)}${f.ctlWeek != null ? `, ${f.ctlWeek >= 0 ? '+' : '−'}${f1(Math.abs(f.ctlWeek))} in 7 Tagen` : ''}. Mehr als +5 pro Woche ist auf Dauer zu viel.`)
    return { themes: ['effort', 'patience', 'discipline'], mood: 'happy', lines: L }
  }
  // Erholung / Training / Start
  if (rec != null) {
    if (rec >= 67) L.push(`Erholung ${Math.round(rec)} %. Dein Körper ist bereit, intensives Training ist möglich.`, `${Math.round(rec)} % Erholung, im grünen Bereich. Ein guter Tag für eine Einheit mit Qualität.`)
    else if (rec >= 34) L.push(`Erholung ${Math.round(rec)} %. Ein mittlerer Tag für lockeres bis moderates Training.`, `${Math.round(rec)} % Erholung, mittlerer Bereich. Grundlagentraining passt gut.`)
    else L.push(`Nur ${Math.round(rec)} % Erholung. Ruhe bringt heute mehr als intensives Training.`, `${Math.round(rec)} % Erholung, niedriger Bereich. Heute höchstens lockere Bewegung.`)
  }
  if (f.hrvDeltaPct != null && Math.abs(f.hrvDeltaPct) >= 5) L.push(`HRV ${f.hrvDeltaPct > 0 ? '+' : '−'}${Math.round(Math.abs(f.hrvDeltaPct))} % zu deinem 30-Tage-Schnitt. ${f.hrvDeltaPct > 0 ? 'Gutes Zeichen für Anpassung.' : 'Achte auf Schlaf, Stress und Flüssigkeit.'}`)
  if (f.rhrDelta != null && f.rhrDelta >= 3) L.push(`Ruhepuls +${Math.round(f.rhrDelta)} Schläge über normal – das kann ein Zeichen von Müdigkeit oder Infekt sein.`)
  if (f.acwr != null && (ctx === 'training' || ctx === 'home')) {
    if (f.acwr > 1.5) L.push(`Belastungsquote ${f1(f.acwr)}: Die letzten 7 Tage waren deutlich mehr als dein Schnitt. Das ist ein Warnsignal, keine Vorhersage. Umfang in den nächsten Tagen senken.`)
    else if (f.acwr < 0.8 && f.acwr > 0) L.push(`Belastungsquote ${f1(f.acwr)}: weniger als gewohnt. Gut zur Erholung, auf Dauer sinkt die Fitness.`)
    else if (f.acwr > 0) L.push(`Belastungsquote ${f1(f.acwr)} – im grünen Bereich (0,8–1,3): gleichmäßiger Aufbau.`)
  }
  const low = rec != null && rec < 34
  const high = rec != null && rec >= 67
  return {
    themes: low ? ['rest', 'humility', 'hope'] : high ? ['effort', 'joy', 'body'] : ['discipline', 'patience', 'body', 'thanks'],
    mood: low ? 'tired' : high ? 'cheer' : 'calm',
    lines: L.length ? L : ['Noch keine Werte für heute. Nach der nächsten Synchronisierung der Uhr folgt die Einordnung.'],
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
  const day = load<{ d: string; m: Record<string, number> }>(DAY, { d: '', m: {} })
  if (day.d !== date) {
    day.d = date
    day.m = {}
  }
  const key = ctx + slot
  let idx = day.m[key]
  if (idx == null || !WISDOM[idx] || !r.themes.includes(WISDOM[idx].th)) {
    const seen = new Set(load<number[]>(KEY, []))
    const pool = WISDOM.map((w, i) => ({ th: w.th, i })).filter((w) => r.themes.includes(w.th))
    const fresh = pool.filter((w) => !seen.has(w.i))
    idx = pick(fresh.length ? fresh : pool, seed).i
    seen.add(idx)
    save(KEY, seen.size >= WISDOM.length ? [idx] : [...seen])
    day.m[key] = idx
    save(DAY, day)
  }
  const w = WISDOM[idx]
  return { mood: r.mood, wisdom: { t: w.t, ref: w.ref }, analysis: pick(r.lines, Math.floor(seed / 3)) }
}
