/**
 * Analyse-Text zu einer Einheit (wie eine Trainer-Rückmeldung): nur aus echten Daten dieser Einheit
 * und deinen früheren Einheiten derselben Sportart. Nichts wird geschätzt, was fehlt, fällt weg.
 * Grundlagen: Zonen-Anteile (Seiler 2010), Efficiency Factor und Entkopplung (Friel: < 5 % = stabile
 * Ausdauer), Vergleich mit dem Schnitt der letzten Einheiten.
 */
import type { Activity } from './biometricsEngine'
import { addDaysIso } from './biometricsEngine'
import { SPORT_RE } from './sport'

export interface WorkoutStory {
  /** kurze Überschrift, z. B. „Ruhige Grundlage, effizienter als sonst“ */
  title: string
  /** 2–4 Sätze */
  lines: string[]
  tone: 'good' | 'ok' | 'warn'
  /** Anzahl Vergleichseinheiten */
  n: number
}

const sportOf = (t: string) => (SPORT_RE.run.test(t) ? 'run' : SPORT_RE.ride.test(t) ? 'ride' : SPORT_RE.strength.test(t) ? 'strength' : 'other')
const NAME: Record<string, [string, string]> = { run: ['Lauf', 'Läufe'], ride: ['Radfahrt', 'Radfahrten'], strength: ['Krafteinheit', 'Krafteinheiten'], other: ['Einheit', 'Einheiten'] }
const pct = (r: number) => `${Math.round(Math.abs(r) * 100)} %`
const pace = (mps: number) => {
  const s = Math.round(1000 / mps)
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')} /km`
}
const hm = (sec: number) => {
  const m = Math.round(sec / 60)
  return m < 60 ? `${m} Minuten` : `${Math.floor(m / 60)}:${String(m % 60).padStart(2, '0')} Stunden`
}
const mean = (v: number[]) => (v.length ? v.reduce((a, b) => a + b, 0) / v.length : null)

export function workoutStory(a: Activity, all: Activity[], n = 10): WorkoutStory | null {
  const sp = sportOf(a.type)
  const [one, many] = NAME[sp]
  const before = all.filter((x) => x.id !== a.id && sportOf(x.type) === sp && (sp !== 'other' || x.type === a.type) && x.start < a.start).sort((x, y) => (x.start < y.start ? 1 : -1))
  const prev = before.slice(0, n)
  const lines: string[] = []
  let tone: WorkoutStory['tone'] = 'ok'
  let kind = ''

  // 1. Art der Einheit aus den Zonen (Leistung bevorzugt, sonst Puls)
  const zs = (a.powerZoneSecs?.some((s) => s > 0) ? a.powerZoneSecs : a.hrIssue ? null : a.hrZoneSecs) ?? null
  const tot = zs ? zs.reduce((s, x) => s + x, 0) : 0
  // Krafttraining: Pulszonen sagen dort nichts über Grundlage oder Reiz
  if (sp === 'strength') kind = 'Krafttraining'
  else if (zs && tot > 300) {
    const low = (zs[0] + (zs[1] ?? 0)) / tot
    const high = zs.slice(3).reduce((s, x) => s + x, 0) / tot
    // Rad: hat Intervals mit einer unpassenden FTP gerechnet, zählt die geschätzte Schwelle des Tages
    const e = a.eftp && a.ftp && a.np && sp === 'ride' && Math.abs(a.ftp - a.eftp) / a.eftp >= 0.05 ? a.np / a.eftp : null
    if (e != null) {
      kind = e >= 0.88 ? 'Intensive Einheit' : e >= 0.75 ? 'Zügige Ausdauer' : 'Ruhige Grundlage'
      lines.push(`Gemessen an deiner geschätzten Schwelle von ${Math.round(a.eftp!)} W lag die Belastung bei ${Math.round(e * 100)} %. ${e >= 0.88 ? 'Das ist ein starker Reiz und braucht 1–2 Tage Erholung.' : e >= 0.75 ? 'Das ist zügig und ermüdet mehr als eine lockere Einheit.' : 'Das baut Grundlage auf, ohne viel Erholung zu brauchen.'}`)
    } else {
    if (high >= 0.2) kind = 'Intensive Einheit'
    else if (low >= 0.8) kind = 'Ruhige Grundlage'
    else kind = 'Zügige Ausdauer'
    lines.push(
      high >= 0.2
        ? `${Math.round(high * 100)} % der Zeit im harten Bereich (Zone 4 und höher): das setzt einen starken Reiz und braucht 1–2 Tage Erholung.`
        : low >= 0.8
          ? `${Math.round(low * 100)} % der Zeit locker (Zone 1–2): genau so baut man Grundlage auf, ohne viel Erholung zu brauchen.`
          : `Viel Zeit im mittleren Bereich (Zone 3). Das fühlt sich produktiv an, ermüdet aber mehr als lockere Einheiten.`,
    )
    }
  }

  // 2. Vergleich mit den letzten Einheiten derselben Sportart
  const m = (f: (x: Activity) => number | null | undefined) => mean(prev.map(f).filter((x): x is number => x != null && x > 0))
  const comp: string[] = []
  /** was sich wirklich vergleichen ließ */
  const seen: string[] = []
  let better = 0
  let worse = 0
  if (prev.length >= 3) {
    const dur = m((x) => x.durationSec)
    if (dur && a.durationSec) {
      seen.push('Dauer')
      const r = (a.durationSec - dur) / dur
      if (Math.abs(r) >= 0.2) comp.push(`${pct(r)} ${r > 0 ? 'länger' : 'kürzer'} als üblich`)
    }
    const ef = sp === 'strength' ? null : m((x) => (x.hrIssue ? null : x.ef))
    if (ef && a.ef && !a.hrIssue) {
      const r = (a.ef - ef) / ef
      if (Math.abs(r) >= 0.03) {
        comp.push(r > 0 ? `${pct(r)} mehr ${sp === 'run' ? 'Tempo' : 'Leistung'} pro Herzschlag` : `${pct(r)} weniger ${sp === 'run' ? 'Tempo' : 'Leistung'} pro Herzschlag`)
        if (r > 0) better++
        else worse++
      }
    }
    if (sp === 'run' && a.avgSpeed) {
      const s = m((x) => x.avgSpeed)
      if (s) {
        seen.push('Tempo')
        const r = (a.avgSpeed - s) / s
        if (Math.abs(r) >= 0.03) comp.push(`Tempo ${pace(a.avgSpeed)}, ${pct(r)} ${r > 0 ? 'schneller' : 'ruhiger'} als dein Schnitt`)
      }
    }
    if (sp === 'ride' && a.avgWatts) {
      const w = m((x) => x.avgWatts)
      if (w) {
        seen.push('Leistung')
        const r = (a.avgWatts - w) / w
        if (Math.abs(r) >= 0.04) comp.push(`Ø ${Math.round(a.avgWatts)} W, ${pct(r)} ${r > 0 ? 'mehr' : 'weniger'} als sonst`)
      }
    }
    if (a.avgHr && !a.hrIssue) {
      const h = m((x) => (x.hrIssue ? null : x.avgHr))
      if (h) seen.push('Puls')
      if (h && Math.abs(a.avgHr - h) >= 4) comp.push(`Puls im Schnitt ${Math.round(Math.abs(a.avgHr - h))} Schläge ${a.avgHr > h ? 'höher' : 'niedriger'}`)
    }
    if (comp.length) lines.push(`Im Vergleich zu deinen letzten ${prev.length} ${many}: ${comp.join(', ')}.`)
    else if (seen.length) lines.push(`Sehr ähnlich wie deine letzten ${prev.length} ${many}: ${seen.length > 1 ? `${seen.slice(0, -1).join(', ')} und ` : ''}${seen.at(-1)} im gewohnten Rahmen.`)
  } else {
    lines.push(`Erst ${prev.length === 0 ? 'keine' : prev.length} frühere ${prev.length === 1 ? one : many} zum Vergleich. Ab drei vergleicht der Datentrainer mit deinem Schnitt.`)
  }

  // 3. Bestwerte der letzten 90 Tage
  const since = addDaysIso(a.date, -90)
  const recent = before.filter((x) => x.date >= since)
  if (recent.length >= 4) {
    if (a.durationSec && recent.every((x) => x.durationSec != null && x.durationSec < a.durationSec!)) { lines.push(`Deine längste ${one} seit drei Monaten.`); better++ }
    else if (sp === 'run' && a.avgSpeed && a.distanceM) {
      const like = recent.filter((x) => x.distanceM && x.avgSpeed && Math.abs(x.distanceM - a.distanceM!) / a.distanceM! <= 0.25)
      if (like.length >= 3 && like.every((x) => (x.avgSpeed ?? 0) < a.avgSpeed!)) { lines.push(`Schnellster Lauf über diese Distanz seit drei Monaten.`); better++ }
    } else if (sp === 'ride' && a.np && (a.durationSec ?? 0) >= 1800) {
      const like = recent.filter((x) => x.np && (x.durationSec ?? 0) >= 1800)
      if (like.length >= 3 && like.every((x) => (x.np ?? 0) < a.np!)) {
        lines.push(`Höchste Normalized Power (${Math.round(a.np)} W) seit drei Monaten.`)
        better++
      }
    }
  }

  // 4. Ausdauer: Puls-Entkopplung bei langen Einheiten
  if (sp !== 'strength' && a.decoupling != null && !a.hrIssue && (a.durationSec ?? 0) >= 2700) {
    const d = a.decoupling
    if (d < 5) {
      lines.push(`Der Puls blieb über ${hm(a.durationSec!)} stabil (Entkopplung ${d.toFixed(1).replace('.', ',')} %): ein Zeichen für gute Ausdauer.`)
      better++
    } else if (d > 8) {
      lines.push(`Der Puls stieg im Verlauf deutlich (Entkopplung ${d.toFixed(1).replace('.', ',')} %). Häufige Gründe: Hitze, zu wenig getrunken oder müde gestartet.`)
      worse++
    }
  }

  if (a.hrIssue) lines.push('Das Pulssignal ist in dieser Einheit vermutlich abgebrochen, darum zählen hier nur Watt, Dauer und Load.')

  tone = better > worse ? 'good' : worse > better ? 'warn' : 'ok'
  const verdict = better > worse ? (better >= 2 ? 'starke Einheit' : 'besser als sonst') : worse > better ? 'etwas zäher als sonst' : 'im gewohnten Rahmen'
  const title = kind ? `${kind}, ${verdict}` : verdict.charAt(0).toUpperCase() + verdict.slice(1)
  return lines.length ? { title, lines: lines.slice(0, 4), tone, n: prev.length } : null
}
