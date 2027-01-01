/** Geräte und Umgebung für Lumo von der Seite: Rad, Laufband, Wasser, Möbel. Boden bei y = 262, Blick nach rechts. */
import { BLUE, C, GOLD, GREEN, INK, L, NAVY, P, PINK, R, RED, n, tube } from './nerdDraw'

type Pt = [number, number]
export type SideScene = 'bike' | 'climb' | 'trainer' | 'push' | 'treadmill'  | 'dog' | 'stairs' | 'hike' | 'case' | 'mat' | 'bar' | 'bag' | 'rower' | 'water' | 'ski' | 'sled' | 'bed' | 'bedsit' | 'bededge' | 'chair' | 'desk' | 'speed'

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
const FRAME = '#e9edf5'

function wheel(x: number, y: number, r: number) {
  const spokes = Array.from({ length: 6 }, (_, i) => `M${n(x - r * Math.cos(i * 0.524))} ${n(y - r * Math.sin(i * 0.524))}L${n(x + r * Math.cos(i * 0.524))} ${n(y + r * Math.sin(i * 0.524))}`).join('')
  return `<circle cx="${n(x)}" cy="${n(y)}" r="${n(r)}" fill="none" stroke="${INK}" stroke-width="7"/><circle cx="${n(x)}" cy="${n(y)}" r="${n(r)}" fill="none" stroke="#3a4159" stroke-width="3.4"/><circle cx="${n(x)}" cy="${n(y)}" r="${n(r - 3.6)}" fill="none" stroke="#cfd6e6" stroke-width="1.8"/>` + L(spokes, '#aab4c9', 0.9) + C(x, y, 3, STEEL, 1.8)
}

/** Maße der Figur, damit Möbel und Rad passen */
export interface Fit { g: number; h: number; hs: number; front: number; back: number; lw: number; shin: number }

/** Rennrad mit echten Verhältnissen: 1 Einheit ≈ 1 cm bei Beinlänge 88 cm, wächst mit der Figur */
function bike(g: number) {
  const q = (x: number, y: number): Pt => [100 + (x - 100) * g, 262 - (262 - y) * g]
  const m = (...p: Pt[]) => 'M' + p.map(([x, y]) => q(x, y).map(n).join(' ')).join('L')
  const t = (w: number) => n(w * Math.sqrt(g))
  const bb: Pt = [95, 234]
  const rear: Pt = [54, 229]
  const front: Pt = [155, 229]
  const seat: Pt = [79, 183]
  const head: Pt = [132, 176]
  const low: Pt = [136, 189]
  const back = wheel(...q(...rear), 31 * g) + wheel(...q(...front), 31 * g) + tube(m(bb, [79, 230]), STEEL, t(3)) + tube(m([73, 231], [85, 231]), DARK, t(2.4))
  const mid =
    tube(m(rear, [90, 234]), FRAME, t(2.6)) + tube(m(rear, [80, 187]), FRAME, t(2.2)) + tube(m(seat, bb), FRAME, t(4)) + tube(m([80, 187], head), FRAME, t(3.6)) + tube(m(bb, low), FRAME, t(4.6)) + tube(m(head, low), FRAME, t(5)) +
    tube(`${m(low)}Q${q(142, 212).map(n).join(' ')} ${q(...front).map(n).join(' ')}`, DARK, t(2.8)) + tube(m(seat, [76, 173]), DARK, t(2.6)) +
    P(`M${q(63, 169).map(n).join(' ')}Q${q(70, 166).map(n).join(' ')} ${q(91, 169).map(n).join(' ')}L${q(90, 172).map(n).join(' ')} ${q(74, 175).map(n).join(' ')}z`, DARK, 2.4) +
    tube(m(head, [130, 168], [143, 165]), DARK, t(2.8)) + tube(`${m([143, 165], [151, 164])}Q${q(161, 166).map(n).join(' ')} ${q(157, 175).map(n).join(' ')}Q${q(153, 181).map(n).join(' ')} ${q(146, 180).map(n).join(' ')}`, DARK, t(2.8)) + tube(m([153, 164], [154, 157]), DARK, t(2.6)) +
    C(...q(...bb), n(8 * g), STEEL, 2.4) + C(...q(...bb), n(3 * g), DARK) + L(m([95, 226], rear) + m([95, 242], [54, 233]), DARK, 1.6) + tube(m(bb, [111, 239]), STEEL, t(3)) + tube(m([105, 240], [118, 240]), DARK, t(2.4))
  return { back, mid, hip: q(78, 164) as Pt, hands: [q(153, 161), q(150, 161)] as [Pt, Pt], feet: [q(80, 230), q(113, 239)] as [Pt, Pt], box: [q(20, 0)[0], q(189, 0)[0]] as [number, number], q }
}

/** Bett von der Seite: Kopfteil links, Matratze, Kissen. top = Oberkante der Matratze */
function bed(x0: number, x1: number, top: number) {
  return (
    R(x0 - 10, top - 46, 12, 262 - top + 46, 3, WOOD, 3) + R(x1 - 2, top - 18, 10, 262 - top + 18, 3, WOOD, 3) +
    R(x0, top + 13, x1 - x0, 13, 2, WOOD, 3) + R(x0 + 1, top, x1 - x0 - 2, 16, 5, '#eef2fa', 3)
  )
}
const COVER = '#6c86bd'
const FOLD = '#dfe7f5'

const none = { back: '', mid: '', front: '' }

export function sideScene(id: SideScene | undefined, f: Fit): SceneArt {
  const { g } = f
  // sitzen: Füße stehen auf dem Boden
  const sitY = 262 - 13 - f.shin - f.lw * 0.3
  const under = sitY + f.lw * 0.5 + 3
  const w = (v: number) => 100 + v * g
  const y = (v: number) => 262 - v * g
  switch (id) {
    case 'bike': { const b = bike(g); return { ...none, ...b, shadow: 88, legOver: true, scenery: true } }
    case 'climb': { const b = bike(g); return { ...none, ...b, hip: b.q(92, 158), shadow: 80, legOver: true, scenery: true } }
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
    case 'rower': return { ...none, back: tube(`M${n(w(-60))} 246H${n(w(96))}`, STEEL, 7) + tube(`M${n(w(-52))} 246V262M${n(w(88))} 246V262`, STEEL, 5) + C(w(104), y(36), 24 * g, DARK, 3) + C(w(104), y(36), 9 * g, BLUE, 2) + R(66, 234, 44, 10, 4, DARK, 3), hip: [88, 234 - f.lw * 0.5 - 3], feet: [[w(62), 238], [w(58), 240]], hands: [[w(50), y(74)], [w(46), y(74)]], held: (_, a) => L(`M${a[0]} ${a[1]}L${n(w(98))} ${n(y(40))}`, INK, 3) + tube(`M${a[0]} ${n(a[1] - 9)}v18`, WOOD, 5), box: [w(-62), w(126)], scenery: true, shadow: 80, legOver: true }
    case 'water': {
      const wave = `q16-12 32 0${'t32 0'.repeat(20)}`
      return { ...none, hip: [64, 236], front: `<path d="M-280 300V240${wave}V300z" fill="#4b97c4" opacity="0.94"/><path d="M-280 240${wave}" fill="none" stroke="#cfeeff" stroke-width="3"/>`, box: [w(-106), w(110)], shadow: 0, scenery: true }
    }
    case 'ski': return { ...none,  mid: '', front: L(`M${n(w(-70))} 262H${n(w(72))}q12 0 16-10`, INK, 9) + L(`M${n(w(-70))} 262H${n(w(72))}q12 0 16-10`, PINK, 5), held: (a, b) => [a, b].map(([x, v]) => tube(`M${x} ${n(v - 6)}L${n(x - 26)} 260`, STEEL, 3)).join(''), box: [w(-76), w(94)], shadow: 0 }
    case 'sled': return { ...none,  hip: [72, 238 - f.lw * 0.5], feet: [[w(46), 248], [w(42), 250]], hands: [[w(28), 222], [w(24), 224]], front: R(w(-48), 240, 104 * g, 9, 3, RED, 3) + tube(`M${n(w(-54))} 260H${n(w(54))}q22 0 18-26`, STEEL, 4) + tube(`M${n(w(-30))} 249v10M${n(w(34))} 249v10`, STEEL, 4), box: [w(-76), w(84)], shadow: 0, scenery: true }
    case 'bed': {
      const top = 228
      const rest = Math.max(f.back * 0.9, 22)
      const x0 = 100 - f.h - 104 * f.hs - 8
      const cap = 34 * f.hs
      const x1 = 100 + f.shin * 2 + 34
      const a = 100 - f.h * 0.62
      const toe = 100 + f.shin * 2
      const hy = top - rest
      return {
        ...none, hip: [100, hy], calm: true, scenery: true, shadow: 0, box: [x0 - 12 - cap, x1 + 10],
        back: bed(x0, x1, top) + P(`M${n(x0 + 4)} ${top}q-4-24 12-25h${n(84 * f.hs)}q14 4 10 25z`, '#f7f9ff', 3),
        front: P(`M${n(a)} ${top + 10}V${n(hy - f.front - 2)}Q${n(a + 30)} ${n(hy - f.front - 6)} 100 ${n(hy - f.lw * 0.6 - 6)}T${n(toe - 14)} ${n(hy - 14)}Q${n(toe)} ${n(hy - 30)} ${n(toe + 12)} ${n(hy - 16)}Q${n(x1 - 4)} ${n(hy)} ${n(x1 - 5)} ${top + 12}z`, COVER, 3) + P(`M${n(a - 4)} ${top + 8}V${n(hy - f.front - 2)}q9-6 18-2V${top + 9}z`, FOLD, 3),
      }
    }
    case 'bedsit': {
      const top = 228
      const hy = top - 12 - f.lw * 0.3
      const x0 = 92 - f.back - 20
      const x1 = 92 + f.shin * 2 + 36
      const toe = 92 + f.shin * 2
      return {
        ...none, hip: [92, hy], calm: true, scenery: true, shadow: 0, box: [x0 - 12, x1 + 10],
        back: bed(x0, x1, top) + R(x0 + 2, top - 44, 22, 46, 9, '#f7f9ff', 3),
        front: P(`M${n(92 - f.back * 0.6)} ${top + 10}V${n(hy - 8)}Q110 ${n(hy - f.lw * 0.6 - 10)} ${n(toe - 14)} ${n(hy - 12)}Q${n(toe)} ${n(hy - 30)} ${n(toe + 12)} ${n(hy - 14)}Q${n(x1 - 4)} ${n(hy)} ${n(x1 - 5)} ${top + 12}z`, COVER, 3) + P(`M${n(92 - f.back * 0.6 - 3)} ${top + 9}V${n(hy - 9)}q12-7 20-3V${top + 9}z`, FOLD, 3),
      }
    }
    case 'bededge': return { ...none, hip: [100, sitY], calm: true, scenery: true, shadow: 40, legOver: true, box: [6, 168], back: R(2, under - 48, 12, 262 - under + 48, 3, WOOD, 3) + R(8, under + 14, 100, 14, 2, WOOD, 3) + R(98, under + 24, 9, 262 - under - 24, 1, WOOD, 3) + R(9, under, 100, 17, 6, '#eef2fa', 3) + P(`M14 ${n(under + 4)}q-2-26 14-26h16q12 2 10 26z`, '#f7f9ff', 3) + P(`M52 ${n(under + 19)}V${n(under - 3)}q20-6 34 0v22z`, COVER, 3) }
    case 'chair': return { ...none, hip: [92, sitY], back: R(92 - f.back - 30, under - 74 * g, 26, 74 * g + 20, 11, '#7f6f9c', 3) + R(92 - f.back - 22, under, f.back + 66 * g, 24, 8, '#9382b0', 3) + R(92 - f.back - 14, under + 24, 8, Math.max(4, 238 - under), 1, WOOD, 3) + R(92 + 44 * g - 14, under + 24, 8, Math.max(4, 238 - under), 1, WOOD, 3), box: [92 - f.back - 32, 168], scenery: true, calm: true, shadow: 60, legOver: true }
    case 'desk': {
      const ty = under - 32 * g
      return { ...none, hip: [76, sitY], hands: [[w(50), ty - 9], [w(44), ty - 8]], back: tube(`M76 ${n(under + 8)}V254M54 260l22-9 22 9`, STEEL, 5) + R(76 - f.back - 8, under, f.back + 40, 10, 5, NAVY, 3) + tube(`M${n(76 - f.back - 4)} ${n(under)}q-10-22-4-${n(50 * g)}`, NAVY, 7) + P(`M${n(w(40))} ${n(ty)}h${n(34 * g)}l${n(12 * g)}-${n(32 * g)}h-5l-${n(12 * g)} ${n(28 * g)}h-${n(29 * g)}z`, DARK), front: R(w(30), ty, 84 * g, 7, 3, WOOD, 3) + R(w(104), ty + 7, 7, 262 - ty - 7, 1, WOOD, 3), box: [76 - f.back - 20, w(118)], scenery: true, calm: true, shadow: 80, legOver: true }
    }
    case 'speed': return { ...none, back: L('M-4 168h40M-16 198h48M2 228h30', '#e8edf7', 4.5), box: [-16, 150] }
    default: return none
  }
}
