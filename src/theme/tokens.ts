// Farben auch für SVG/Recharts, wo keine Tailwind-Klassen greifen
export const colors = {
  bg: '#000000',
  card: '#121316',
  line: '#22252A',
  text: '#FFFFFF',
  label: '#8E929B',
  recGreen: '#16E066',
  recYellow: '#F5A623',
  recRed: '#FF3B30',
  strain: '#00A3FF',
  strain2: '#00E5FF',
  sleep: '#8ECAE6',
  sleep2: '#FFFFFF',
} as const

export const easeOutExpo = [0.22, 1, 0.36, 1] as const

/** Erholungsfarbe nach Zone: 67–100 grün, 34–66 gelb, 0–33 rot */
export function recoveryColor(pct: number): string {
  if (pct >= 67) return colors.recGreen
  if (pct >= 34) return colors.recYellow
  return colors.recRed
}
