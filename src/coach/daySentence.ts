import type { DayMetrics } from '../utils/biometricsEngine'
import type { Suggestion } from '../utils/suggest'
import { KIND_LABEL, minOfDay, type Shift } from '../utils/shifts'
import { toClock } from '../utils/sleepPlan'

/**
 * Lumos Tagessatz: Lage → Grund → was tun, dazu ein christlicher Gedanke in eigenen Worten.
 * Grund = stärkster Einflussfaktor der Erholung (gewichteter z-Wert aus dem Tagesrechner).
 */
export function daySentence(m: DayMetrics | null, s: Suggestion | null, thought: { t: string; ref: string } | null, shift?: { afterNight: Shift | null; today: Shift | null }, late = false): { lage: string; grund: string | null; tun: string | null; gedanke: string | null } {
  const r = m?.recovery
  const lage = r == null ? 'Heute fehlen mir noch Erholungsdaten von deiner Uhr.' : r >= 67 ? `Du bist gut erholt (${r} %).` : r >= 34 ? `Du bist mittelmäßig erholt (${r} %).` : `Dein Körper ist heute müde (${r} %).`
  const top = [...(m?.factors ?? [])].sort((a, b) => Math.abs(b.contribution) - Math.abs(a.contribution))[0]
  const NAME: Record<string, string> = { hrv: 'deine HRV', rhr: 'dein Ruhepuls', sleep: 'dein Schlaf' }
  let grund = top && Math.abs(top.z) >= 0.3 ? `Am meisten ${top.z > 0 ? 'hilft' : 'bremst'} gerade ${NAME[top.key] ?? top.label}.` : null
  // Nachtdienst: niedrige Werte richtig einordnen (innere Uhr verschoben, keine Überlastung)
  if (shift?.afterNight && r != null && r < 67) grund = 'Das liegt vor allem am Nachtdienst: Schlaf gegen die innere Uhr senkt die HRV und hebt den Ruhepuls.'
  let tun = s ? (s.kind === 'rest' ? `Heute: ${s.title}, ${s.intensity}.` : `Mein Vorschlag: ${s.title}, ${s.minutes} Minuten, ${s.intensity}.`) : null
  const d = shift?.today
  if (d && d.kind !== 'nacht' && tun) tun += ` ${KIND_LABEL[d.kind]} bis ${toClock(minOfDay(d.end))}${s?.kind === 'rest' ? '.' : d.kind === 'spaet' ? ' – Training am besten vorher.' : ' – Training am besten danach.'}`
  if (d?.kind === 'nacht') tun = `${tun ? tun + ' ' : ''}Heute Nacht Dienst ab ${toClock(minOfDay(d.start))}: vorher hinlegen.`
  // ab 20 Uhr kein Vorschlag mehr zum Training
  if (late && d?.kind !== 'nacht') tun = 'Lass den Abend ruhig ausklingen, der Schlaf entscheidet über morgen mit.'
  else if (s?.provisional) tun = tun ? `${tun} (Werte von heute fehlen noch)` : null
  const gedanke = thought ? thought.t : null
  return { lage, grund, tun, gedanke }
}
