/** Geräte und Umgebung für Lumo von der Seite: Rad, Laufband, Wasser, Möbel. Boden bei y = 262, Blick nach rechts. */
import { BLUE, C, GOLD, GREEN, INK, L, NAVY, P, PINK, R, RED, n, tube } from './nerdDraw'

type Pt = [number, number]
export type SideScene = 'bike' | 'climb' | 'trainer' | 'push' | 'treadmill' | 'hill' | 'dog' | 'stairs' | 'hike' | 'case' | 'mat' | 'bar' | 'bag' | 'rower' | 'water' | 'ski' | 'sled' | 'bed' | 'chair' | 'desk' | 'speed'

export interface SceneArt {
  /** hinter allem, zwischen den Beinen, vor allem */
  back: string
  mid: string
  front: string
  /** fester Platz der Hüfte (Sattel, Stuhl); sonst stehen die Füße auf dem Boden */
  hip?: Pt
  /** Ziele für Hände und Füße: hinten, vorn */
  hands?: [Pt, Pt]
  feet?: [Pt, Pt]
  /** linke und rechte Kante, damit alles ins Bild passt */
  box?: [number, number]
  /** Gegenstand zwischen den Händen */
  held?: (far: Pt, near: Pt) => string
  shadow?: number
  /** vorderes Bein liegt über dem Kittel */
  legOver?: boolean
  handsDown?: boolean
  /** Kulisse vorhanden: keine Flammen dahinter */
  scenery?: boolean
  calm?: boolean
}

const STEEL = '#cbd3e6'
const DARK = '#2a3350'
const WOOD = '#a9744b'

function wheel(x: number, y: number, r: number) {
  const spokes = Array.from({ length: 6 }, (_, i) => `M${n(x - r * Math.cos(i * 0.524))} ${n(y - r * Math.sin(i * 0.524))}L${n(x + r * Math.cos(i * 0.524))} ${n(y + r * Math.sin(i * 0.524))}`).join('')
  return `<circle cx="${n(x)}" cy="${n(y)}" r="${n(r)}" fill="none" stroke="${INK}" stroke-width="10"/><circle cx="${n(x)}" cy="${n(y)}" r="${n(r)}" fill="none" stroke="#e8edf7" stroke-width="4.5"/>` + L(spokes, '#8e9ab3', 1.4) + C(x, y, 4, STEEL, 2)
}

/** Rennrad im Maßstab der Figur, Sattel bei (78, 176), Lenker bei (142, 162) */
function bike(g: number) {
  const q = (x: number, y: number): Pt => [100 + (x - 100) * g, 262 - (262 - y) * g]
  const m = (...p: Pt[]) => 'M' + p.map(([x, y]) => q(x, y).map(n).join(' ')).join('L')
  const bb: Pt = [98, 224]
  const seat: Pt = [76, 184]
  const head: Pt = [138, 180]
  const rear: Pt = [40, 230]
  const front: Pt = [162, 230]
  const back = wheel(...q(...rear), 31 * g) + wheel(...q(...front), 31 * g) + tube(m(bb, [87, 217]), STEEL, 4) + tube(m([82, 217], [92, 217]), DARK, 3)
  const mid =
    tube(m(rear, bb, seat, rear), PINK, 5) + tube(m(seat, head, bb), PINK, 5.5) + tube(m([135, 170], head, front), PINK, 5) + tube(m(seat, [74, 177]), STEEL, 4) +
    P(`M${q(62, 173).map(n).join(' ')}q${n(14 * g)} -5 ${n(30 * g)} 1l-${n(8 * g)} 6h-${n(16 * g)}z`, DARK) +
    tube(m([135, 170], [146, 165]), STEEL, 4) + tube(`${m([146, 165], [152, 166])}q${n(9 * g)} ${n(8 * g)} ${n(-2 * g)} ${n(13 * g)}l${n(-7 * g)} 0`, DARK, 4) + C(...q(...bb), 8 * g, STEEL, 3) + tube(m(bb, [109, 231]), STEEL, 4) + tube(m([104, 231], [115, 231]), DARK, 3)
  return { back, mid, hip: q(78, 168) as Pt, hands: [q(150, 163), q(146, 164)] as [Pt, Pt], feet: [q(87, 216), q(109, 230)] as [Pt, Pt], box: [q(5, 0)[0], q(197, 0)[0]] as [number, number], q }
}

const none = { back: '', mid: '', front: '' }

export function sideScene(id: SideScene | undefined, g: number): SceneArt {
  const w = (v: number) => 100 + v * g
  const y = (v: number) => 262 - v * g
  switch (id) {
    case 'bike': { const b = bike(g); return { ...none, ...b, shadow: 88, legOver: true, scenery: true } }
    case 'climb': {
      const b = bike(g)
      return { ...none, ...b, hip: b.q(92, 160), back: P(`M${n(w(-100))} 263H${n(w(104))}v10H${n(w(-100))}z`, "#3f7d5c") + b.back, shadow: 0, legOver: true, scenery: true }
    }
    case 'trainer': {
      const b = bike(g)
      const [rx] = b.q(40, 0)
      return { ...none, ...b, back: P(`M${n(rx - 26)} 262L${n(rx)} ${n(y(34))}L${n(rx + 26)} 262z`, BLUE) + b.back, front: R(w(84), y(150), 52 * g, 36 * g, 4, DARK, 3) + L(`M${n(w(90))} ${n(y(126))}l${n(9 * g)}-9 ${n(9 * g)} 6 ${n(9 * g)}-12 ${n(9 * g)} 5`, GREEN, 3.5) + tube(`M${n(w(110))} ${n(y(114))}V259`, STEEL, 4) + R(w(94), 256, 34 * g, 7, 3, DARK, 3), box: [b.box[0], w(138)], shadow: 88, legOver: true, scenery: true }
    }
    case 'push': {
      const b = bike(g)
      const s = 42 * g
      return { ...none, back: `<g transform="translate(${n(s)} 0)">${b.back + b.mid}</g>`, hands: [[b.hands[0][0] + s, b.hands[0][1]], [b.q(80, 172)[0] + s, b.q(80, 172)[1]]], box: [40, b.box[1] + s], shadow: 90, scenery: true }
    }
    case 'treadmill': return { ...none, back: P(`M${n(w(-74))} 263h${n(160 * g)}v11H${n(w(-74))}z`, DARK) + tube(`M${n(w(76))} 262L${n(w(88))} ${n(y(104))}H${n(w(66))}`, STEEL, 5) + R(w(66), y(132), 34 * g, 26 * g, 4, DARK, 3) + L(`M${n(w(72))} ${n(y(118))}h6l4-7 5 12 4-5h5`, GREEN, 3), box: [w(-74), w(102)], shadow: 0, scenery: true }
    case 'hill': return { ...none, back: P(`M${n(w(-90))} 263H${n(w(92))}v10H${n(w(-90))}z`, '#3f7d5c') + [-60, -10, 50].map((x) => L(`M${n(w(x))} 262l-4-8M${n(w(x))} 262l3-9`, GREEN, 3)).join(''), box: [w(-80), w(84)], shadow: 0 }
    case 'dog': {
      const x = w(92)
      const d = '#b07a4a'
      return { ...none, back: tube(`M${n(x - 22)} 232l-12-14`, d, 5) + [[-18, -10], [-10, -2], [14, 24], [22, 16]].map(([a, b]) => tube(`M${n(x + a)} 240L${n(x + b)} 259`, d, 5)).join('') + R(x - 26, 222, 54, 22, 11, d, 3) + R(x + 16, 200, 30, 26, 11, d, 3) + R(x + 36, 211, 18, 13, 6, '#d9a878', 3) + C(x + 53, 213, 3.4, INK) + C(x + 35, 209, 2.8, INK) + P(`M${n(x + 18)} 202q-9 4-7 20 9 3 12-8z`, '#8a5c35') + L(`M${n(x + 18)} 226q6 4 14 1`, RED, 5), held: (_, a) => L(`M${a[0]} ${a[1]}Q${n((a[0] + x) / 2)} 236 ${n(x + 20)} 227`, RED, 3), box: [40, x + 58], shadow: 70 }
    }
    case 'stairs': return { ...none, back: P(`M${n(w(8))} 264v-18h34v-22h34v-22h34v62z`, STEEL), box: [50, w(8) + 102], scenery: true, calm: true }
    case 'hike': return { ...none, held: (_, a) => tube(`M${n(a[0] + 3)} ${n(a[1] - 24)}L${n(a[0] + 14)} 262`, WOOD, 5), calm: true }
    case 'case': return { ...none, held: (_, a) => L(`M${a[0]} ${a[1]}L${n(a[0] - 16)} 208`, INK, 7) + L(`M${a[0]} ${a[1]}L${n(a[0] - 16)} 208`, STEEL, 3) + `<g transform="rotate(14 ${n(a[0] - 26)} 262)">${R(a[0] - 52, 200, 42, 54, 6, GOLD, 3)}${L(`M${n(a[0] - 40)} 206v42M${n(a[0] - 24)} 206v42`, WOOD, 3)}${C(a[0] - 44, 258, 5, DARK, 2)}${C(a[0] - 18, 258, 5, DARK, 2)}</g>`, box: [-10, 150], calm: true }
    case 'mat': return { ...none, back: R(w(-110), 260, 250 * g, 8, 4, GREEN, 3), handsDown: true, box: [w(-60), w(110)], shadow: 0 }
    case 'bar': return { ...none, held: (_, a) => C(a[0], a[1] - 2, 30, DARK, 3) + C(a[0], a[1] - 2, 20, PINK, 3) + C(a[0], a[1] - 2, 6, STEEL, 2), calm: true }
    case 'bag': return { ...none, back: L(`M${n(w(106))} ${n(y(200))}V${n(y(160))}`, STEEL, 4) + R(w(84), y(160), 46 * g, 124 * g, 16, RED, 3) + L(`M${n(w(86))} ${n(y(124))}h${n(42 * g)}M${n(w(86))} ${n(y(80))}h${n(42 * g)}`, '#fff', 4), box: [40, w(132)], calm: true, scenery: true }
    case 'rower': return { ...none, back: tube(`M${n(w(-60))} 246H${n(w(96))}`, STEEL, 7) + tube(`M${n(w(-52))} 246V262M${n(w(88))} 246V262`, STEEL, 5) + C(w(100), y(36), 24 * g, DARK, 3) + C(w(100), y(36), 9 * g, BLUE, 2) + R(w(-26), 234, 46, 10, 4, PINK, 3), hip: [100, 222], feet: [[w(62), 242], [w(58), 244]], hands: [[w(64), y(74)], [w(60), y(74)]], held: (_, a) => L(`M${a[0]} ${a[1]}L${n(w(98))} ${n(y(40))}`, INK, 3) + tube(`M${a[0]} ${n(a[1] - 9)}v18`, WOOD, 5), box: [w(-62), w(126)], scenery: true, shadow: 80, legOver: true }
    case 'water': return { ...none, hip: [64, 236], front: `<g opacity="0.94">${P(`M${n(w(-110))} 270V240q16-12 32 0t32 0 32 0 32 0 32 0 32 0 32 0 32 0V270z`, '#4fa6d8')}${L(`M${n(w(-104))} 254q16-9 32 0t32 0 32 0 32 0 32 0 32 0`, '#cfeeff', 3.5)}</g>`, box: [w(-106), w(110)], shadow: 0, scenery: true }
    case 'ski': return { ...none, back: P(`M${n(w(-90))} 264h${n(190 * g)}v9H${n(w(-90))}z`, '#e8f1fb'), mid: '', front: L(`M${n(w(-70))} 262H${n(w(72))}q12 0 16-10`, INK, 9) + L(`M${n(w(-70))} 262H${n(w(72))}q12 0 16-10`, PINK, 5), held: (a, b) => [a, b].map(([x, v]) => tube(`M${x} ${n(v - 6)}L${n(x - 26)} 260`, STEEL, 3)).join(''), box: [w(-76), w(94)], shadow: 0 }
    case 'sled': return { ...none, back: P(`M${n(w(-90))} 264h${n(190 * g)}v9H${n(w(-90))}z`, '#e8f1fb'), hip: [86, 228], feet: [[w(52), 248], [w(48), 250]], hands: [[w(44), 222], [w(40), 224]], front: R(w(-48), 240, 104 * g, 9, 3, RED, 3) + tube(`M${n(w(-54))} 260H${n(w(54))}q22 0 18-26`, STEEL, 4) + tube(`M${n(w(-30))} 249v10M${n(w(34))} 249v10`, STEEL, 4), box: [w(-76), w(84)], shadow: 0, scenery: true }
    case 'bed': return { ...none, hip: [128, 214], back: R(w(-118), y(96), 14, 96 * g + 2, 4, WOOD, 3) + R(w(112), y(46), 12, 46 * g + 2, 4, WOOD, 3) + R(w(-108), 232, 222 * g, 22, 4, WOOD, 3) + R(w(-106), 220, 218 * g, 17, 7, '#f7f9ff', 3) + R(w(-104), 202, 74 * g, 24, 11, '#dfe8fb', 3), front: P(`M${n(w(8))} 238Q${n(w(4))} ${n(y(74))} ${n(w(34))} ${n(y(76))}Q${n(w(84))} ${n(y(70))} ${n(w(112))} ${n(y(52))}V238z`, '#5d7bbf') + L(`M${n(w(14))} ${n(y(66))}q10-8 26-6`, '#9db6ee', 6) + [34, 62, 90].map((x, i) => C(w(x), y(38 + (i % 2) * 9), 4, GOLD)).join(''), box: [w(-118), w(126)], scenery: true, shadow: 100, calm: true }
    case 'chair': return { ...none, hip: [92, 214], back: R(w(-46), y(108), 24, 92 * g, 11, '#7d61a8', 3) + R(w(-40), 222, 76 * g, 26, 9, '#8c6fb8', 3) + R(w(-34), 246, 8, 16, 1, WOOD, 3) + R(w(24), 246, 8, 16, 1, WOOD, 3), front: '', box: [w(-48), 160], scenery: true, calm: true, shadow: 60, legOver: true }
    case 'desk': return { ...none, hip: [76, 212], hands: [[w(44), y(64)], [w(38), y(63)]], back: tube(`M76 226V254M56 260l20-9 20 9`, STEEL, 5) + R(50, 220, 54, 10, 5, NAVY, 3) + tube(`M50 224Q38 200 44 ${n(y(96))}`, NAVY, 8) + P(`M${n(w(30))} ${n(y(60))}h${n(40 * g)}l${n(14 * g)}-${n(36 * g)}h-5l-${n(14 * g)} ${n(31 * g)}h-${n(35 * g)}z`, DARK) + C(w(77), y(80), 3, PINK), front: R(w(20), y(58), 88 * g, 8, 3, WOOD, 3) + R(w(96), y(58) + 8, 8, 58 * g - 8, 1, WOOD, 3), box: [30, w(110)], scenery: true, calm: true, shadow: 80, legOver: true }
    case 'speed': return { ...none, back: L('M-4 168h40M-16 198h48M2 228h30', '#e8edf7', 4.5), box: [-16, 150] }
    default: return none
  }
}
