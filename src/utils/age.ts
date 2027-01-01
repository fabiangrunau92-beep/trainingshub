export interface Birth {
  birthYear: number | null
  /** YYYY-MM-DD aus Intervals */
  birthDate?: string | null
}

/**
 * Alter in vollen Jahren am Tag `day`. Mit Geburtsdatum genau; ist nur das Jahr bekannt, zählt die Differenz der Jahre.
 * Ein selbst eingetragenes Jahr hat Vorrang.
 */
export function ageOn(day: string, manualYear: number | null | undefined, prof: Birth | null | undefined): number | null {
  const year = manualYear ?? prof?.birthYear ?? null
  if (!year) return null
  const bd = prof?.birthDate
  const before = bd && Number(bd.slice(0, 4)) === year && day.slice(5) < bd.slice(5) ? 1 : 0
  return Number(day.slice(0, 4)) - year - before
}
