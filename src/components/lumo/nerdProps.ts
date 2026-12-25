/** Gegenstände für Lumos Posen (SVG-Text im 200er-Feld der Figur). Handgegenstände haben ihren Griff bei 0/0. */
import { BLUE, C, E, GOLD, GREEN, INK, L, P, PINK, R, RED, n, tube } from './nerdDraw'

const WOOD = '#b07a45'
const STEEL = '#c9d1e3'
const DARK = '#2a3350'
const WHITE = '#f7f9ff'
const curve = (x: number, y: number, w: number, h: number, c = GREEN, s = 3) => L([0, 0.55, 0.35, 0.8, 0.6, 1].map((v, i) => `${i ? 'L' : 'M'}${n(x + (i * w) / 5)} ${n(y - v * h)}`).join(''), c, s)
const cols = (x: number, y: number, k = 1) => [8, 14, 11, 20].map((h, i) => R(x + i * 8 * k, y - h * k, 6 * k, h * k, 1.5, [BLUE, GREEN, GOLD, PINK][i])).join('')
const ecg = (x: number, y: number, c: string, s = 1) => L(`M${x} ${y}h${8 * s}l${4 * s} ${-7 * s}l${6 * s} ${15 * s}l${5 * s} ${-20 * s}l${5 * s} ${12 * s}h${9 * s}`, c, 3)

/** in einer Hand: [Zeichnung, Höhe über der Hand, halbe Breite] */
const HAND = {
  tablet: [`<g transform="rotate(6)">${R(-20, -34, 40, 32, 4, '#dfe7f5', 3)}${R(-16, -30, 32, 24, 2, '#0e1730')}${curve(-12, -10, 24, 15)}</g>`, 36, 22],
  chart: [R(-24, -46, 48, 40, 3, WHITE, 3) + cols(-15, -12), 48, 26],
  clipboard: [R(-17, -42, 34, 44, 3, WOOD, 3) + R(-13, -36, 26, 34, 1, WHITE) + R(-7, -45, 14, 7, 2, STEEL, 2) + L('M-9 -29h18M-9 -22h18M-9 -15h11', '#8e9ab3', 2.4), 46, 18],
  coffee: [P('M10 -14q10 0 10 7t-10 7') + P('M-10 -20h20v20q0 5-5 5h-10q-5 0-5-5z', GOLD) + L('M-4 -26q-3-4 0-8M4 -26q-3-4 0-8', '#b6c3e2', 2.4), 36, 20],
  tea: [P('M12 -12q10 0 10 6t-10 6') + P('M-13 -18h26q0 20-10 22h-6q-10-2-10-22z', '#e8edf7') + L('M-5 -24q-3-4 0-9M5 -24q-3-4 0-9', '#b6c3e2', 2.4) + L('M4 -14v9', RED, 2), 36, 22],
  bottle: [R(-7, -26, 14, 34, 4, '#6bc3d3', 3) + R(-4, -34, 8, 8, 2, WHITE, 3), 36, 9],
  shake: [P('M-9 -28h18l-3 34h-12z', '#e9a3c4') + R(-11, -33, 22, 7, 2, DARK, 3) + L('M3 -33l5-14', GREEN, 3.4), 48, 12],
  book: [P('M-22 -28q11-7 22 0v28q-11-7-22 0z', WHITE) + P('M22 -28q-11-7-22 0v28q11-7 22 0z', WHITE) + L('M-16 -22q6-3 11 0M-16 -15q6-3 11 0M16 -22q-6-3-11 0M16 -15q-6-3-11 0', '#8e9ab3', 2), 34, 24],
  bible: [R(-13, -34, 26, 36, 3, '#6b4226', 3) + L('M0 -27v20M-6 -21h12', GOLD, 3.4), 36, 14],
  phone: [R(-9, -30, 18, 32, 4, '#0b1120', 3) + R(-6, -26, 12, 22, 1, BLUE) + curve(-4, -10, 8, 9, '#fff', 2), 32, 10],
  dumbbell: [L('M-14 0h28', STEEL, 6) + R(-24, -13, 11, 26, 3, DARK, 3) + R(13, -13, 11, 26, 3, DARK, 3), 14, 25],
  kettlebell: [P('M-9 6q-6-18 9-18t9 18', 'none', 7) + L('M-9 6q-6-18 9-18t9 18', DARK, 4) + C(0, 17, 15, DARK, 3) + L('M-7 12q3-6 8-6', '#7f90b8', 2.4), 14, 16],
  flask: [P('M-6 -40h12v14l13 24q2 7-6 7h-26q-8 0-6-7l13-24z', '#dff3fb') + P('M-13 -12h26l6 10q2 7-6 7h-26q-8 0-6-7z', GREEN) + C(-4, -4, 2.6, '#fff') + C(6, 0, 2, '#fff') + C(3, -46, 3, GREEN, 2), 50, 20],
  tube: [P('M-6 -38h12v34q0 7-6 7t-6-7z', '#dff3fb') + P('M-6 -20h12v16q0 7-6 7t-6-7z', PINK), 40, 8],
  magnifier: [L('M0 2V-12', WOOD, 8) + C(0, -30, 18, '#bfe6ff', 5) + L('M-8 -36q4-7 11-6', '#fff', 3.4), 50, 20],
  calculator: [R(-14, -38, 28, 40, 4, '#dfe7f5', 3) + R(-10, -34, 20, 9, 2, GREEN) + [0, 1, 2].map((i) => [0, 1, 2].map((j) => R(-10 + i * 7.5, -21 + j * 7, 5, 4.6, 1, '#6f7fa5')).join('')).join(''), 40, 15],
  trophy: [P('M-14 -32q-10 0-9 8t11 9M14 -32q10 0 9 8t-11 9') + P('M-15 -38h30v12q0 17-15 18q-15-1-15-18z', GOLD) + R(-4, -9, 8, 8, 0, GOLD, 3) + R(-11, -2, 22, 7, 2, DARK, 3) + L('M-8 -32v8', '#fff', 3), 40, 24],
  medal: [L('M-7 -6L0 12 7 -6', RED, 5) + C(0, 20, 11, GOLD, 3) + `<text x="0" y="25" font-size="13" font-weight="800" text-anchor="middle" fill="${INK}">1</text>`, 8, 12],
  flag: [L('M0 8V-56', INK, 6) + L('M0 8V-56', STEEL, 3) + P('M0 -56h36l-8 11 8 11h-36z', PINK), 58, 38],
  finishflag: [L('M0 8V-56', INK, 6) + L('M0 8V-56', STEEL, 3) + P('M0 -56h36v24h-36z', WHITE) + R(0, -56, 12, 8, 0, INK) + R(24, -56, 12, 8, 0, INK) + R(12, -48, 12, 8, 0, INK) + R(0, -40, 12, 8, 0, INK) + R(24, -40, 12, 8, 0, INK), 58, 38],
  balloon: [L('M0 0q8-18 0-34', STEEL, 2) + P('M0 -34q-18-12-16-28t16-16 16 16-16 28z', PINK) + L('M-7 -62q1-7 7-8', '#fff', 3), 80, 17],
  banana: [P('M-14 -20q2 22 22 20q8-1 10-6-18 4-24-16z', GOLD) + L('M-14 -20l-2-5', WOOD, 4), 26, 19],
  apple: [P('M0 -20q-14-6-15 8t10 16q5 1 5-1 0 2 5 1 11-2 10-16t-15-8z', RED) + L('M0 -20q0-6 4-9', WOOD, 3), 30, 16],
  carrot: [P('M-6 -14q8-6 14 0l-6 28q-3 4-5 0z', '#f0964a') + L('M0 -16l-6-12M1 -17v-14M3 -16l7-11', GREEN, 4), 32, 12],
  pizza: [P('M-16 -28q18-9 36 0l-18 34z', GOLD) + P('M-18 -30q20-11 40 0l-2 6q-18-9-36 0z', WOOD) + C(-2, -18, 4, RED, 1.5) + C(9, -17, 4, RED, 1.5) + C(3, -7, 3.4, RED, 1.5), 38, 22],
  stopwatch: [R(-3, -36, 6, 7, 1, STEEL, 2.5) + C(0, -14, 16, WHITE, 4) + L('M0 -14V-24M0 -14l6 4', RED, 2.8), 38, 17],
  megaphone: [P('M-4 -14l30-14v34l-30-14z', PINK) + R(-12, -15, 10, 10, 3, WHITE, 3) + L('M34 -24l8-5M36 -11h10M34 2l8 5', GOLD, 3.4), 32, 46],
  mic: [R(-4, -14, 8, 24, 3, DARK, 3) + C(0, -21, 10, STEEL, 3) + L('M-6 -24h12M-6 -18h12', '#7f90b8', 2), 32, 11],
  camera: [R(-20, -22, 40, 26, 5, DARK, 3) + R(-8, -28, 16, 7, 2, DARK, 3) + C(0, -9, 9, '#6bc3d3', 3) + C(3, -12, 2.4, '#fff'), 30, 22],
  map: [P('M-26 -30l17 6 18-6 17 6v30l-17-6-18 6-17-6z', '#efe3c4') + L('M-9 -24v30M9 -30v30', WOOD, 2) + L('M-18 -8q12-12 22-4t16-8', RED, 2.6), 32, 28],
  lantern: [L('M0 0v-4', INK, 4) + R(-11, 2, 22, 28, 4, DARK, 3) + R(-6, 7, 12, 18, 2, GOLD), 4, 13],
  umbrella: [L('M0 8V-60', INK, 6) + L('M0 8V-60', WOOD, 3) + P('M-46 -56q4-40 46-42 42 2 46 42-8-7-15 0-8-7-16 0-7-7-15 0-8-7-16 0-7-7-15 0-7-7-15 0z', '#6bc3d3'), 100, 48],
  pencil: [`<g transform="rotate(35)">${R(-4, -34, 8, 34, 1, GOLD, 3)}${P('M-4 0h8l-4 9z', '#f8d8bf')}${R(-4, -40, 8, 7, 2, PINK, 3)}</g>`, 34, 24],
  gift: [R(-17, -30, 34, 30, 3, RED, 3) + L('M0 -30V0M-17 -17h34', GOLD, 5) + P('M0 -30q-16-14-14-2t14 2q16-14 14-2t-14 2z', GOLD), 42, 18],
  ball: [C(0, -13, 16, WHITE, 3) + P('M0 -20l7 5-3 8h-8l-3-8z', INK, 1) + L('M0 -29v8M15 -17l-8 2M9 0l-5-7M-9 0l5-7M-15 -17l8 2', INK, 2), 30, 17],
  heart: [P('M0 0q-24-16-20-30 6-14 20-2 14-12 20 2 4 14-20 30z', PINK) + L('M-12 -25q2-6 7-5', '#fff', 3), 42, 22],
  clock: [C(-10, -32, 6, GOLD, 3) + C(10, -32, 6, GOLD, 3) + C(0, -16, 17, WHITE, 4) + L('M0 -16v-9M0 -16h7', INK, 3) + L('M-24 -36l-6-5M24 -36l6-5', GOLD, 3), 42, 30],
  bell: [L('M0 -4v-6', INK, 5) + P('M-15 16q4-4 4-14 0-12 11-12t11 12q0 10 4 14z', GOLD) + C(0, 19, 4, GOLD, 2.5), 12, 16],
  scale: [R(-26, -10, 52, 12, 3, STEEL, 3) + R(-9, -8, 18, 7, 1, '#0e1730'), 12, 28],
  pillow: [P('M-30 -30q30 8 60 0-6 18 0 36-30-8-60 0 6-18 0-36z', WHITE) + L('M-18 -20q18 4 36 0', '#cfd9ec', 3), 34, 32],
  teddy: [C(-9, -38, 5, WOOD, 3) + C(9, -38, 5, WOOD, 3) + C(0, -29, 12, WOOD, 3) + E(0, -7, 12, 13, WOOD) + C(-4, -31, 1.8, INK) + C(4, -31, 1.8, INK) + E(0, -25, 4, 3, '#efe3c4', 0, 1), 44, 16],
  remote: [R(-5, -28, 10, 32, 3, DARK, 3) + C(0, -22, 2.4, RED) + C(0, -14, 1.8, '#fff') + C(0, -8, 1.8, '#fff'), 30, 7],
  bulb: [P('M-7 -14q-10-8-10-18a17 17 0 0 1 34 0q0 10-10 18z', '#ffe9a0') + R(-7, -14, 14, 10, 2, STEEL, 3) + L('M0 -58v-8M-24 -48l-6-5M24 -48l6-5M-28 -30h-8M28 -30h8', GOLD, 3.6), 68, 38],
  sign10: [L('M0 8V-20', INK, 6) + L('M0 8V-20', WOOD, 3) + C(0, -38, 20, WHITE, 3) + `<text x="0" y="-31" font-size="20" font-weight="800" text-anchor="middle" fill="${INK}">10</text>`, 60, 22],
  donut: [C(0, -13, 16, PINK, 3) + C(0, -13, 5.5, '#121c38', 3) + L('M-10 -20l3 3M9 -22l-2 4M-11 -7l4-1M9 -4l-3-3', '#fff', 2.6), 30, 17],
  towel: [P('M-9 -4h18v44h-18z', '#6bc3d3') + L('M-9 30h18', '#fff', 3), 6, 10],
  whistle: [P('M-16 -12h20a10 10 0 1 1-9 12h-11z', GOLD) + C(5, -3, 3.4, INK), 16, 18],
  brush: [`<g transform="rotate(-20)">${R(-3, -34, 6, 40, 3, BLUE, 3)}${R(-3, -36, 12, 12, 2, WHITE, 3)}</g>`, 40, 16],
  soap: [R(-14, -8, 28, 14, 6, PINK, 3) + C(-10, -16, 5, '#dff3fb', 2) + C(2, -20, 7, '#dff3fb', 2) + C(14, -15, 4, '#dff3fb', 2), 28, 18],
  thermo: [R(-4, -36, 8, 32, 4, WHITE, 3) + C(0, 2, 7, RED, 3) + L('M0 0v-20', RED, 3), 38, 8],
} satisfies Record<string, readonly [string, number, number]>

export type HandProp = keyof typeof HAND
export type StageProp =
  | 'barbell' | 'barbellFloor' | 'rope' | 'band' | 'medicine' | 'board' | 'banner' | 'expander' | 'pullbar' | 'ribbon'
  | 'bike' | 'trainer' | 'treadmill' | 'desk' | 'whiteboard' | 'microscope' | 'sofa' | 'blanket' | 'mat' | 'steps' | 'bag' | 'bench' | 'puddle' | 'tub' | 'chair' | 'rower' | 'server' | 'stairs' | 'skis' | 'sled'
  | 'sweat' | 'zzz' | 'stars' | 'notes' | 'question' | 'idea' | 'hearts' | 'speed' | 'sparks' | 'data' | 'steam' | 'confetti' | 'rays'
export type PropRef = StageProp | `L:${HandProp}` | `R:${HandProp}`

interface Ctx { L: [number, number]; R: [number, number]; s: number; big: boolean; dy: number; half: number; headY: number; headH: number }

const GROWS = new Set<PropRef>(['bike', 'trainer', 'treadmill', 'desk', 'whiteboard', 'microscope', 'sofa', 'blanket', 'steps', 'stairs', 'bag', 'bench', 'puddle', 'tub', 'chair', 'rower', 'server', 'sled'])

/**
 * Ebenen: ground = hinter allem auf dem Boden (Feldkoordinaten, dreht sich nicht mit), back = hinter dem Körper,
 * mid = vor dem Rumpf, front = ganz vorn am Körper, over = vor allem auf dem Boden.
 */
export function drawProps(list: readonly PropRef[], c: Ctx) {
  const o = { ground: '', back: '', mid: '', front: '', over: '', reach: [] as number[], top: [] as number[] }
  const [lx, ly] = c.L
  const [rx, ry] = c.R
  const mx = (lx + rx) / 2
  const my = (ly + ry) / 2
  const w = c.half
  const top = c.headY - c.headH
  /** Zeichen neben dem Kopf */
  const side = w > 60 ? 62 : 60
  for (const p of list) {
    if (p[1] === ':') {
      const [art, up, wide] = HAND[p.slice(2) as HandProp]
      const [x, y] = p[0] === 'L' ? c.L : c.R
      o.front += `<g transform="translate(${x} ${y}) scale(${c.s})">${art}</g>`
      o.reach.push(Math.abs(x - 100) + wide * c.s)
      o.top.push(y - up * c.s)
      continue
    }
    switch (p as StageProp) {
      case 'barbell': {
        const x0 = Math.min(lx, rx) - 34
        const x1 = Math.max(lx, rx) + 34
        const plates = (x: number, d: number) => R(x - 5, my - 26, 10, 52, 3, DARK, 3) + R(x + d * 11 - 4, my - 19, 8, 38, 3, PINK, 3)
        o.back += tube(`M${n(x0)} ${n(my)}H${n(x1)}`, STEEL, 4) + plates(x0 + 14, -1) + plates(x1 - 14, 1)
        o.reach.push(x1 - 100 + 4)
        o.top.push(my - 28)
        break
      }
      case 'barbellFloor': {
        const x0 = Math.min(lx, rx) - 36
        const x1 = Math.max(lx, rx) + 36
        o.front += tube(`M${n(x0)} ${n(my)}H${n(x1)}`, STEEL, 4) + [x0 + 12, x1 - 12].map((x) => R(x - 6, my - 24, 12, 48, 3, DARK, 3) + R(x - 3, my - 5, 6, 10, 2, PINK)).join('')
        o.reach.push(x1 - 100 + 2)
        break
      }
      case 'rope':
        o.back += L(`M${lx} ${ly}Q${n(lx - 40)} ${n(top - 40)} 100 ${n(top - 26)}Q${n(rx + 40)} ${n(top - 40)} ${rx} ${ry}`, PINK, 4)
        o.reach.push(rx - 100 + 24)
        o.top.push(top - 32)
        break
      case 'band': o.front += L(`M${lx} ${ly}Q100 ${n(my + 10)} ${rx} ${ry}`, INK, 9) + L(`M${lx} ${ly}Q100 ${n(my + 10)} ${rx} ${ry}`, RED, 5); break
      case 'expander': o.front += [-5, 0, 5].map((d) => L(`M${lx} ${ly + d}H${rx}`, STEEL, 3)).join(''); break
      case 'medicine': o.front += C(mx, my, 21, '#f0964a', 3) + L(`M${n(mx - 20)} ${n(my)}q20 10 40 0M${n(mx)} ${n(my - 20)}q-9 20 0 40`, INK, 2.4); o.top.push(my - 22); break
      case 'board': o.front += R(mx - 40, my - 34, 80, 48, 4, WHITE, 3) + curve(mx - 30, my + 6, 60, 32, PINK, 4) + L(`M${n(mx - 33)} ${n(my - 28)}v36h66`, '#8e9ab3', 2.4); o.top.push(my - 36); break
      case 'banner': o.front += R(Math.min(lx, rx) - 8, my - 16, Math.abs(rx - lx) + 16, 32, 3, GOLD, 3) + `<text x="${n(mx)}" y="${n(my + 7)}" font-size="19" font-weight="800" text-anchor="middle" fill="${INK}">BESTWERT</text>`; o.top.push(my - 18); break
      case 'ribbon': o.front += P(`M20 188h160v14H20z`, RED) + `<text x="100" y="200" font-size="12" font-weight="800" text-anchor="middle" fill="#fff">ZIEL</text>`; o.reach.push(82); break
      case 'pullbar': {
        const yy = my - 2
        o.back += tube(`M${n(Math.min(lx, rx) - 30)} ${n(yy)}H${n(Math.max(lx, rx) + 30)}`, STEEL, 6)
        o.reach.push(Math.max(lx, rx) - 100 + 34)
        o.top.push(yy - 10)
        break
      }
      case 'bike':
        o.ground += [34, 166].map((x) => C(x, 226, 34, 'none', 9) + `<circle cx="${x}" cy="226" r="34" fill="none" stroke="#e8edf7" stroke-width="4"/>` + L(`M${x - 32} 226h64M${x} 194v64`, '#8e9ab3', 1.6)).join('')
        o.ground += [INK, PINK].map((q, i) => L('M34 226L70 176H140L166 226M70 176L98 228 140 176M34 226H98M140 176L134 156h22M70 176l-4-12', q, i ? 5 : 11)).join('') + L('M54 163h26', INK, 9)
        o.reach.push(104)
        break
      case 'trainer':
        o.ground += R(24, 250, 152, 12, 4, DARK, 3) + C(100, 226, 26, STEEL, 4) + C(100, 226, 9, PINK, 3) + [INK, BLUE].map((q, i) => L('M58 250L70 168M140 250L132 158M124 156h26', q, i ? 6 : 12)).join('') + R(140, 118, 40, 28, 4, '#0e1730', 3) + curve(146, 140, 28, 16)
        o.reach.push(84)
        break
      case 'treadmill':
        o.ground += P('M20 252h160l8 12H12z', DARK) + [INK, STEEL].map((q, i) => L('M176 250L186 150H160', q, i ? 5 : 11)).join('') + R(140, 122, 44, 28, 4, '#0e1730', 3) + ecg(145, 138, GREEN, 0.9)
        o.reach.push(94)
        break
      case 'rower':
        o.ground += tube('M10 254H190', STEEL, 6) + C(170, 232, 20, DARK, 3) + C(170, 232, 7, BLUE, 2) + R(80, 238, 40, 10, 4, PINK, 3)
        o.front += tube(`M${n(Math.min(lx, rx) - 10)} ${n(my)}H${n(Math.max(lx, rx) + 10)}`, WOOD, 5)
        o.reach.push(94)
        break
      case 'desk':
        o.over += R(6, 214, 188, 10, 3, WOOD, 3) + R(18, 224, 9, 38, 1, WOOD, 3) + R(173, 224, 9, 38, 1, WOOD, 3) + R(64, 176, 72, 36, 4, DARK, 3) + C(100, 194, 6, PINK) + P('M150 200h14v14h-14z', GOLD)
        o.reach.push(96)
        break
      case 'server':
        o.ground += R(134, 96, 62, 166, 4, DARK, 3) + [0, 1, 2, 3, 4].map((i) => R(141, 106 + i * 30, 48, 20, 2, '#0e1730', 2) + C(150, 116 + i * 30, 3, GREEN) + C(160, 116 + i * 30, 3, i % 2 ? RED : GOLD) + L(`M168 ${116 + i * 30}h14`, BLUE, 3)).join('')
        o.reach.push(98)
        break
      case 'whiteboard':
        o.ground += R(-6, 84, 212, 128, 5, WHITE, 4) + L('M10 194V100M10 194h180', '#8e9ab3', 3) + curve(20, 186, 160, 76, BLUE, 5) + L('M20 262l14-50M180 262l-14-50', STEEL, 5)
        o.reach.push(110)
        break
      case 'microscope':
        o.over += R(112, 216, 84, 9, 3, WOOD, 3) + R(150, 225, 9, 37, 1, WOOD, 3) + P('M130 214h44v-7h-14q14-12 2-32l-8 5q8 14-4 27h-20z', STEEL) + `<g transform="rotate(-25 150 176)">${R(142, 146, 16, 40, 3, DARK, 3)}${R(145, 138, 10, 10, 2, PINK, 3)}</g>`
        o.reach.push(98)
        break
      case 'sofa':
        o.ground += R(8, 156, 184, 82, 16, '#8c6fb8', 3) + R(18, 212, 164, 38, 8, '#a688d0', 3) + R(20, 250, 12, 12, 1, WOOD, 3) + R(168, 250, 12, 12, 1, WOOD, 3)
        o.over += R(-2, 190, 28, 60, 10, '#7d61a8', 3) + R(174, 190, 28, 60, 10, '#7d61a8', 3)
        o.reach.push(104)
        break
      case 'chair': o.ground += R(56, 150, 88, 76, 10, BLUE, 3) + R(52, 216, 96, 14, 5, DARK, 3) + tube('M100 230v20', STEEL, 6) + L('M66 260q34-18 68 0', INK, 8) + L('M66 260q34-18 68 0', STEEL, 4); break
      case 'bench': o.ground += R(20, 222, 160, 14, 4, PINK, 3) + R(36, 236, 10, 26, 1, STEEL, 3) + R(154, 236, 10, 26, 1, STEEL, 3); o.reach.push(82); break
      case 'blanket':
        o.over += P('M-4 262V212q0-16 18-16 86-12 172 0 18 0 18 16v50z', '#5d7bbf') + L('M4 214q96-16 192 0', '#9db6ee', 6) + [30, 72, 118, 164].map((x, i) => P(`M${x} ${232 + (i % 2) * 12}l3 6 6 1-4 4 1 6-6-3-6 3 1-6-4-4 6-1z`, GOLD, 0)).join('')
        o.reach.push(106)
        break
      case 'mat': o.ground += R(-4, 256, 208, 9, 4, GREEN, 3); o.reach.push(104); break
      case 'steps': case 'stairs': o.ground += P('M100 262v-22h34v-24h34v-24h34v70z', STEEL); o.reach.push(102); break
      case 'bag': o.ground += L('M176 60v44', STEEL, 4) + R(156, 100, 40, 112, 14, RED, 3) + L('M158 134h36M158 176h36', '#fff', 4) + L('M140 128l-9-7M138 142h-11M140 156l-9 7', GOLD, 4); o.reach.push(98); break
      case 'puddle': o.over += `<g opacity="0.92">${P('M-6 264V236q16-12 32 0t32 0 32 0 32 0 32 0 32 0 20 0v28z', '#4fa6d8')}${L('M-2 246q16-10 32 0t32 0 32 0 32 0 32 0 32 0', '#ddf1fb', 3)}</g>`; o.reach.push(106); break
      case 'tub': o.over += P('M-2 206h204q-2 50-36 54H34Q0 256-2 206z', WHITE) + [10, 38, 70, 104, 138, 168, 190].map((x, i) => C(x, 204 - (i % 2) * 5, 13, '#eaf7ff', 2.4)).join(''); o.reach.push(104); break
      case 'skis': o.ground += [70, 130].map((x) => R(x - 9, 254, 18, 9, 4, PINK, 3) + L(`M${x} 262v4`, PINK, 8)).join('') + [n(lx), n(rx)].map((x) => L(`M${x} ${n(my + c.dy)}V262`, INK, 7) + L(`M${x} ${n(my + c.dy)}V262`, STEEL, 3.4) + L(`M${x - 7} 254h14`, STEEL, 3)).join(''); break
      case 'sled': o.over += R(28, 240, 144, 10, 3, RED, 3) + L('M22 262H168q18 0 18-16', INK, 8) + L('M22 262H168q18 0 18-16', STEEL, 4) + L('M50 250v10M146 250v10', STEEL, 5); o.reach.push(90); break
      case 'sweat': o.front += [[100 - side - 4, top + 52, 1], [100 + side + 2, top + 40, 1.2], [100 + side + 12, top + 70, 0.9]].map(([x, y, q]) => `<path transform="translate(${x} ${n(y)}) scale(${q})" d="M0-9q8 11 0 15q-8-4 0-15z" fill="#8fd0f5" stroke="${INK}" stroke-width="2.4"/>`).join(''); break
      case 'zzz': o.front += [[0, 0, 20], [16, -20, 25], [36, -44, 31]].map(([x, y, f]) => `<text x="${100 + 46 + x}" y="${n(top + 32 + y)}" font-size="${f}" font-weight="800" fill="#9bb5da" stroke="${INK}" stroke-width="4" paint-order="stroke">z</text>`).join(''); o.top.push(top - 34); o.reach.push(102); break
      case 'stars': o.front += [[100 - side - 12, top + 24, 1], [100 + side + 14, top + 14, 1.3], [100 + side + 22, top + 74, 0.8], [100 - side - 20, top + 82, 0.8]].map(([x, y, q]) => `<path transform="translate(${n(x)} ${n(y)}) scale(${q})" d="M0-13l3.8 8.4 9.2 1-6.8 6.3 1.8 9.1L0 7.2l-8 4.6 1.8-9.1-6.8-6.3 9.2-1z" fill="${GOLD}" stroke="${INK}" stroke-width="2.4"/>`).join(''); break
      case 'notes': o.front += [[100 + side + 8, top + 26], [100 - side - 14, top + 14]].map(([x, y]) => L(`M${n(x)} ${n(y + 16)}V${n(y - 6)}l13-4v21`, GOLD, 4) + E(x - 4, y + 16, 5.5, 4, GOLD, -15, 2) + E(x + 9, y + 11, 5.5, 4, GOLD, -15, 2)).join(''); break
      case 'question': o.front += [[100 + side - 2, top + 30, 34, 12], [100 - side - 18, top + 40, 24, -12]].map(([x, y, f, a]) => `<text x="${n(x)}" y="${n(y)}" font-size="${f}" font-weight="800" fill="${GOLD}" stroke="${INK}" stroke-width="5" paint-order="stroke" transform="rotate(${a} ${n(x)} ${n(y)})">?</text>`).join(''); break
      case 'idea': o.front += `<g transform="translate(100 ${n(top - 2)}) scale(0.85)">${HAND.bulb[0]}</g>`; o.top.push(top - 58); break
      case 'hearts': o.front += [[100 + side + 6, top + 30, 0.7], [100 - side - 10, top + 20, 0.55], [100 + side + 20, top - 2, 0.45]].map(([x, y, q]) => `<g transform="translate(${n(x)} ${n(y)}) scale(${q})">${HAND.heart[0]}</g>`).join(''); break
      case 'speed': o.ground += L('M-14 150h36M-24 178h44M-14 206h32', '#e8edf7', 4.5); o.reach.push(116); break
      case 'steam': o.front += L(`M80 ${n(top - 4)}q-7-9 0-18M100 ${n(top - 10)}q-7-9 0-18M120 ${n(top - 4)}q-7-9 0-18`, '#dce4f5', 4.5); o.top.push(top - 30); break
      case 'sparks': o.front += [c.L, c.R].map(([x, y]) => L(`M${n(x - 18)} ${n(y - 16)}l-7-7M${n(x)} ${n(y - 22)}v-10M${n(x + 18)} ${n(y - 16)}l7-7`, GOLD, 4)).join(''); o.top.push(my - 34); break
      case 'data': o.front += [['42', 100 - side - 30, top + 34, BLUE], ['π', 100 + side + 4, top + 26, PINK], ['Σ', 100 + side + 12, top + 70, GREEN], ['%', 100 - side - 24, top + 76, GOLD]].map(([v, x, y, f]) => `<text x="${n(x as number)}" y="${n(y as number)}" font-size="24" font-weight="800" fill="${f}" stroke="${INK}" stroke-width="4.5" paint-order="stroke">${v}</text>`).join(''); break
      case 'confetti': o.ground += Array.from({ length: 22 }, (_, i) => R(-10 + ((i * 47) % 220), 20 + ((i * 71) % 190), 7, 11, 1.5, [PINK, BLUE, GREEN, GOLD][i % 4]).replace('/>', ` transform="rotate(${(i * 53) % 180} ${-10 + ((i * 47) % 220)} ${20 + ((i * 71) % 190)})"/>`)).join(''); break
      case 'rays': o.ground += `<g opacity="0.4">${Array.from({ length: 12 }, (_, i) => `<path d="M100 150L${n(100 + 150 * Math.cos(i * 0.5236))} ${n(150 + 150 * Math.sin(i * 0.5236))}L${n(100 + 150 * Math.cos(i * 0.5236 + 0.24))} ${n(150 + 150 * Math.sin(i * 0.5236 + 0.24))}z" fill="${GOLD}"/>`).join('')}</g>`; break
    }
  }
  // Möbel wachsen mit, damit sie hinter breiten Schultern sichtbar bleiben
  const scenery = list.some((p) => GROWS.has(p))
  const k = scenery ? 1 + Math.max(0, w - 46) * 0.009 : 1
  if (k > 1) {
    const grow = (a: string) => a && `<g transform="translate(100 262) scale(${n(k)}) translate(-100 -262)">${a}</g>`
    o.ground = grow(o.ground)
    o.over = grow(o.over)
    o.reach.push(104 * k)
  }
  return { ...o, scenery }
}
