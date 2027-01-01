/**
 * Schritte je Stunde als kurzer Text für ein eigenes Feld in Intervals.icu: 24 × 4 Hexadezimalziffern (Stunde 0–23),
 * „----“ = keine. Die Zepp-Brücke auf dem anderen Handy schreibt sie (Rules.encodeSteps), denn Zepp selbst
 * meldet Intervals am laufenden Tag oft nur den Stand vom Morgen.
 */
export const STEP_FIELD = 'FhSchritte'

/** null = kein gültiger Eintrag */
export function decodeSteps(s: unknown): (number | null)[] | null {
  if (typeof s !== 'string' || !/^(?:[0-9a-f]{4}|-{4}){24}$/.test(s)) return null
  const l = Array.from({ length: 24 }, (_, h) => {
    const v = parseInt(s.slice(h * 4, h * 4 + 4), 16)
    return v > 0 && v <= 30000 ? v : null
  })
  return l.some((v) => v != null) ? l : null
}

/** Schritte des Tages: der höhere Wert gilt, weil beide Stände nur wachsen und einer von beiden nachhängt */
export function daySteps(zepp: number | null, field: unknown): number | null {
  const own = decodeSteps(field)?.reduce<number>((a, b) => a + (b ?? 0), 0) ?? null
  return own == null ? zepp : Math.max(zepp ?? 0, own)
}
