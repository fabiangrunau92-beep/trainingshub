// Farben auch für SVG/Recharts, wo keine Tailwind-Klassen greifen.
// Alles Variablen: die Werte je Design stehen in index.css ([data-theme=…]).
export const colors = {
  bg: 'var(--color-bg)',
  card: 'var(--color-card)',
  line: 'var(--color-line)',
  text: 'var(--color-text)',
  label: 'var(--color-label)',
  recGreen: 'var(--color-rec-green)',
  recYellow: 'var(--color-rec-yellow)',
  /** Schein und Coach-Reiter: im Dunkeln Pink, sonst Gelb */
  glow: 'var(--glow)',
  recRed: 'var(--color-rec-red)',
  strain: 'var(--color-strain)',
  strain2: 'var(--color-strain-2)',
  sleep: 'var(--color-sleep)',
  violet: 'var(--color-violet)',
  indigo: 'var(--color-indigo)',
  danger: 'var(--color-danger)',
} as const

/** Maße aller Diagramme (Fabian 31.12.: Linien einen Tick feiner). LINE_S = Vergleichslinie */
export const LINE = 1.6
export const LINE_S = 1.25
/** scharfe Spitzen: erst bei sehr engen Zacken kappen. Linien haben keine Punkte (Fabian 01.01.) */
export const MITER = 24

/** Farbe mit Deckkraft in Prozent; geht mit Hex und mit Variablen */
export const alpha = (c: string, pct: number) => `color-mix(in srgb, ${c} ${pct}%, transparent)`

/** feste Farbe (z. B. Rangfarben) auf hellen Designs abdunkeln, damit sie lesbar bleibt */
export const ui = (hex: string) => `color-mix(in oklab, ${hex} var(--keep), black)`

/** Farbe, die zum Anfang hin weicher wird: für liegende und stehende Balken */
export const fadeX = (c: string) => `linear-gradient(90deg, ${alpha(c, 62)}, ${c})`
export const fadeY = (c: string) => `linear-gradient(180deg, ${c}, ${alpha(c, 58)})`

export const easeOutExpo = [0.22, 1, 0.36, 1] as const

/** Erholungsfarbe nach Zone: 67–100 grün, 34–66 gelb, 0–33 rot */
export function recoveryColor(pct: number): string {
  if (pct >= 67) return colors.recGreen
  if (pct >= 34) return colors.recYellow
  return colors.recRed
}
