export type Pt = readonly [number, number]
const n = (v: number) => +v.toFixed(2)

/** Gerade Linie von Messwert zu Messwert: Spitzen bleiben spitz, zwischen zwei Werten wird nichts dazuerfunden (Fabian 31.12.) */
export const curve = (p: readonly Pt[]): string => p.map((q, i) => `${i ? 'L' : 'M'}${n(q[0])},${n(q[1])}`).join('')

/** Fläche zwischen Linie und unterem Rand */
export const areaUnder = (p: readonly Pt[], bottom: number) => (p.length < 2 ? '' : `${curve(p)}L${n(p[p.length - 1][0])},${bottom}L${n(p[0][0])},${bottom}Z`)
