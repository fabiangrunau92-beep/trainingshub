/** Farben und Grundformen der Comic-Figur (SVG als Text, dunkle Kontur) */
export const INK = '#1b1730'
export const SK = '#f8d8bf'
export const SKD = '#e9b797'
export const COAT = '#f7f9ff'
export const COATD = '#cfd9ec'
export const BLUE = '#4f93ea'
export const PINK = '#ec6fa8'
export const NAVY = '#33406b'
export const HAIR = '#2d3350'
export const GOLD = '#f2bd55'
export const GREEN = '#4cc38a'
export const RED = '#d9566f'

export const n = (v: number) => Math.round(v * 10) / 10
export const line = (w = 3, c = INK) => `stroke="${c}" stroke-width="${w}" stroke-linejoin="round" stroke-linecap="round"`
export const P = (d: string, f = 'none', w = 3) => `<path d="${d}" fill="${f}" ${line(w)}/>`
export const L = (d: string, c = INK, w = 2.2) => `<path d="${d}" fill="none" ${line(w, c)}/>`
export const C = (x: number, y: number, r: number, f: string, w = 0) => `<circle cx="${n(x)}" cy="${n(y)}" r="${r}" fill="${f}" ${w ? line(w) : ''}/>`
export const E = (x: number, y: number, a: number, b: number, f: string, rot = 0, w = 3) =>
  `<ellipse cx="${n(x)}" cy="${n(y)}" rx="${n(a)}" ry="${n(b)}" fill="${f}" transform="rotate(${rot} ${n(x)} ${n(y)})" ${w ? line(w) : ''}/>`
export const R = (x: number, y: number, w: number, h: number, rx: number, f: string, sw = 0, sc = INK) =>
  `<rect x="${n(x)}" y="${n(y)}" width="${n(w)}" height="${n(h)}" rx="${n(rx)}" fill="${f}" ${sw ? line(sw, sc) : ''}/>`
export const tube = (d: string, c: string, w: number) => L(d, INK, n(w + 6)) + L(d, c, n(w))
