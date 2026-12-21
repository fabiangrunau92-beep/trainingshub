import type { DayMetrics } from '../utils/biometricsEngine'
import type { Suggestion } from '../utils/suggest'

/**
 * Lumos Tagessatz: Lage → Grund → was tun, dazu ein christlicher Gedanke in eigenen Worten.
 * Grund = stärkster Einflussfaktor der Erholung (gewichteter z-Wert aus dem Tagesrechner).
 */
export function daySentence(m: DayMetrics | null, s: Suggestion | null, thought: { t: string; ref: string } | null): { lage: string; grund: string | null; tun: string | null; gedanke: string | null } {
  const r = m?.recovery
  const lage = r == null ? 'Heute fehlen mir noch Erholungsdaten von deiner Uhr.' : r >= 67 ? `Du bist gut erholt (${r} %).` : r >= 34 ? `Du bist mittelmäßig erholt (${r} %).` : `Dein Körper ist heute müde (${r} %).`
  const top = [...(m?.factors ?? [])].sort((a, b) => Math.abs(b.contribution) - Math.abs(a.contribution))[0]
  const NAME: Record<string, string> = { hrv: 'deine HRV', rhr: 'dein Ruhepuls', sleep: 'dein Schlaf' }
  const grund = top && Math.abs(top.z) >= 0.3 ? `Am meisten ${top.z > 0 ? 'hilft' : 'bremst'} gerade ${NAME[top.key] ?? top.label}.` : null
  const tun = s ? (s.kind === 'rest' ? `Heute: ${s.title}, ${s.intensity}.` : `Mein Vorschlag: ${s.title}, ${s.minutes} Minuten, ${s.intensity}.`) : null
  const gedanke = thought ? thought.t : null
  return { lage, grund, tun, gedanke }
}
