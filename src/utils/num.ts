/** Zahl aus einer Eingabe in deutscher Schreibweise: „84,2“, „84.2“, „1.200“, „1.200,5“. null = keine Zahl */
export function parseNum(text: string): number | null {
  let t = text.trim().replace(/[\s']/g, '')
  if (t.includes(',') && t.includes('.')) t = t.lastIndexOf(',') > t.lastIndexOf('.') ? t.replace(/\./g, '').replace(',', '.') : t.replace(/,/g, '')
  else if (/^[1-9]\d{0,2}(\.\d{3})+$/.test(t)) t = t.replace(/\./g, '')
  else t = t.replace(',', '.')
  return /^-?(\d+\.?\d*|\.\d+)$/.test(t) ? Number(t) : null
}
export const within = (v: number | null, [lo, hi]: readonly [number, number]): v is number => v != null && v >= lo && v <= hi
