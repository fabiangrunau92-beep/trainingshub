export type Pt = readonly [number, number]
const n = (v: number) => +v.toFixed(2)

/**
 * Weiche Linie durch alle Punkte (monoton, Fritsch und Carlson): sie geht genau durch jeden Messwert
 * und schießt zwischen zwei Werten nie darüber oder darunter hinaus. x muss aufsteigend sein.
 */
export function curve(p: readonly Pt[]): string {
  if (!p.length) return ''
  const head = `M${n(p[0][0])},${n(p[0][1])}`
  if (p.length === 1) return head
  if (p.length === 2) return `${head}L${n(p[1][0])},${n(p[1][1])}`
  const dx = p.slice(1).map((q, i) => q[0] - p[i][0])
  const s = p.slice(1).map((q, i) => (q[1] - p[i][1]) / (dx[i] || 1))
  const m = p.map((_, i) => {
    if (i === 0) return s[0]
    if (i === p.length - 1) return s[i - 1]
    const [a, b] = [s[i - 1], s[i]]
    if (a * b <= 0) return 0
    const [w1, w2] = [2 * dx[i] + dx[i - 1], dx[i] + 2 * dx[i - 1]]
    return (w1 + w2) / (w1 / a + w2 / b)
  })
  return head + p.slice(1).map((q, i) => {
    const h = dx[i] / 3
    return `C${n(p[i][0] + h)},${n(p[i][1] + m[i] * h)} ${n(q[0] - h)},${n(q[1] - m[i + 1] * h)} ${n(q[0])},${n(q[1])}`
  }).join('')
}

/** Fläche zwischen Linie und unterem Rand */
export const areaUnder = (p: readonly Pt[], bottom: number) => (p.length < 2 ? '' : `${curve(p)}L${n(p[p.length - 1][0])},${bottom}L${n(p[0][0])},${bottom}Z`)
