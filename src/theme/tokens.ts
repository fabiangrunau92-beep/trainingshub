// Farben auch für SVG/Recharts, wo keine Tailwind-Klassen greifen
export const colors = {
  bg: 'var(--color-bg)',
  card: 'var(--color-card)',
  line: 'var(--color-line)',
  text: 'var(--color-text)',
  label: 'var(--color-label)',
  recGreen: '#4CC38A',
  recYellow: '#E3B05F',
  recRed: '#E26A5E',
  strain: '#4E9FE0',
  strain2: '#6BC3D3',
  sleep: '#9BB5DA',
  sleep2: '#FFFFFF',
} as const

export const easeOutExpo = [0.22, 1, 0.36, 1] as const

/** Erholungsfarbe nach Zone: 67–100 grün, 34–66 gelb, 0–33 rot */
export function recoveryColor(pct: number): string {
  if (pct >= 67) return colors.recGreen
  if (pct >= 34) return colors.recYellow
  return colors.recRed
}
