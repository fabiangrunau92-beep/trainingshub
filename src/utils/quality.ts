/**
 * Herkunft und Datenqualität je Metrik.
 * I = direkt aus Intervals.icu · B = aus Rohdaten berechnet · S = eigenes Modell (Schätzung) · NA = nicht verfügbar
 */
export type Source = 'I' | 'B' | 'S' | 'NA'
export type Quality = 'high' | 'medium' | 'limited' | 'insufficient'

export interface QualityInfo {
  level: Quality
  /** Gründe in Klartext, warum die Qualität eingeschränkt ist */
  reasons: string[]
}

export const SOURCE_LABEL: Record<Source, string> = {
  I: 'Intervals.icu',
  B: 'Berechnet aus Messwerten',
  S: 'Eigenes Modell (Schätzung)',
  NA: 'Nicht verfügbar',
}

export const QUALITY_LABEL: Record<Quality, string> = {
  high: 'Hoch',
  medium: 'Mittel',
  limited: 'Eingeschränkt',
  insufficient: 'Zu wenig Daten',
}

const ORDER: Quality[] = ['high', 'medium', 'limited', 'insufficient']

/** schlechteste von mehreren Stufen */
export const worst = (...q: Quality[]): Quality => ORDER[Math.max(0, ...q.map((x) => ORDER.indexOf(x)))]

/** Qualität einer persönlichen Baseline nach Anzahl Messtage (30-Tage-Fenster) */
export function baselineQuality(n: number | null | undefined): Quality {
  if (!n || n < 3) return 'insufficient'
  if (n < 14) return 'limited'
  if (n < 21) return 'medium'
  return 'high'
}

export function qualityInfo(parts: [Quality, string | null][]): QualityInfo {
  const level = worst(...parts.map(([q]) => q))
  return { level, reasons: parts.filter(([q, r]) => q !== 'high' && r).map(([, r]) => r as string) }
}
