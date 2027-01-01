/**
 * Lumo als Datenforscher: Comic-Figur in 12 Stufen vom Stubenhocker bis zum Ultra-Titan, als festes Bild.
 * Reine SVG-Bausteine als Text (Feld 200 × 262, Füße bei 262). Arme und Beine haben je zwei Gelenke,
 * die Haltungen dazu stehen in poses.ts, die Gegenstände in nerdProps.ts.
 */
import { BLUE, C, COAT, COATD, E, GOLD, GREEN, HAIR, INK, L, NAVY, P, PINK, R, RED, SK, SKD, line, n, tube } from './nerdDraw'
import { drawProps } from './nerdProps'
import type { Pose } from './poses'
import { KITS, type KitId } from './kits'
import { buildSide } from './sideArt'


/** Aussehen je Stufe: 0 Pantoffeln · 2 Tablet · 4 Trinkflasche · 6 Startnummer · 7 Knöpfe · 8 Ärmel weg · 9 Hemd platzt · 10 Fetzen · 11–14 Hemd weg, Adern, Elektro-Haar, Flammen */
export const LOOK = [0, 2, 4, 6, 7, 8, 9, 10, 11, 12, 13, 14]
/** halbe Schulterbreite, halbe Taille, Armdicke, Kopfgröße, Schulterhöhe */
export const SHOULDER = [25, 26, 29, 37, 46, 54, 61, 67, 72, 76, 80, 84]
export const WAIST = [31, 27, 25, 26, 28, 30, 32, 34, 36, 38, 40, 42]
export const ARM = [9, 10, 12, 17, 22, 28, 34, 40, 46, 52, 58, 65]
export const HEAD = [0.9, 0.89, 0.88, 0.86, 0.84, 0.82, 0.8, 0.78, 0.76, 0.75, 0.74, 0.73]
export const TOP = [150, 148, 146, 142, 137, 130, 123, 116, 110, 104, 98, 92]
export const LEG = [13, 13, 14, 15, 18, 21, 24, 27, 30, 33, 36, 39]
const LEG_X = [13, 13, 14, 15, 17, 20, 23, 26, 29, 32, 35, 39]

export const zig = (x0: number, y0: number, x1: number, y1: number, k: number, a: number) =>
  Array.from({ length: k * 2 }, (_, i) => {
    const f = (i + 1) / (k * 2)
    return `L${n(x0 + (x1 - x0) * f)} ${n(y0 + (y1 - y0) * f + (i % 2 ? 0 : a))}`
  }).join('')
const SIDES = [-1, 1] as const
type Side = (typeof SIDES)[number]
const both = (f: (d: Side) => string) => f(-1) + f(1)

/* ------------------------------- Kopf (Feld 200, Augen bei y = 100) ------------------------------- */

export type Eyewear = 'own' | 'sun' | 'horn' | 'swim' | 'none'

function headBase(t: number, sick: boolean) {
  const k = LOOK[t]
  const f = sick ? '#e3e2c4' : SK
  return (
    E(46, 102, 9, 10, f) + E(154, 102, 9, 10, f) + R(48, 54, 104, k < 9 ? 86 : 90, k < 8 ? 42 : 34, f, 3) +
    `<g opacity="0.7">${E(65, 122, 8, 6, '#ff9fb3', 0, 0)}${E(135, 122, 8, 6, '#ff9fb3', 0, 0)}</g>`
  )
}

export type Face = 'own' | 'happy' | 'cheer' | 'tired' | 'think' | 'sleepy' | 'wink' | 'laugh' | 'wow' | 'grit' | 'bliss'

function eyes(t: number, face: Face) {
  if (face === 'sleepy') return L('M70 101q9 7 18 0M112 101q9 7 18 0', INK, 3.6)
  if (face === 'laugh') return L('M70 103q9 -11 18 0M112 103q9 -11 18 0', INK, 3.8)
  if (face === 'bliss') return L('M71 99q8 6 16 0M113 99q8 6 16 0', INK, 3.4)
  if (face === 'grit') return L('M71 94l15 6-15 6M129 94l-15 6 15 6', INK, 3.6)
  if (face === 'wink') return E(79, 100, 8.5, 10.5, INK, 0, 0) + C(82, 96, 3.4, '#fff') + C(76, 104, 1.6, '#fff') + L('M112 102q9 -8 18 0', INK, 3.8)
  const weary = face === 'tired' || (face === 'own' && t === 0)
  const y = face === 'think' ? 96 : 100
  return [79, 121].map((x) => E(x, y, 8.5, weary ? 6 : 10.5, INK, 0, 0) + (weary ? C(x + 3, y - 2, 2, '#fff') : C(x + 3, y - 4, 3.4, '#fff') + C(x - 3, y + 4, 1.6, '#fff'))).join('')
}

function mouth(t: number, face: Face) {
  const k = LOOK[t]
  if (face === 'sleepy') return E(100, 127, 4, 4.5, INK, 0, 0)
  if (face === 'tired' || (face === 'own' && k === 0)) return L('M92 128q8 -5 16 0', INK, 3.2)
  if (face === 'think') return L('M92 126h15', INK, 3.2)
  if (face === 'wow') return E(100, 128, 6, 7.5, '#7a2f45')
  if (face === 'bliss') return L('M90 123q10 9 20 0', INK, 3.2)
  if (face === 'grit') return P('M86 121h28v12h-28z', '#fff') + L('M86 127h28M95 121v12M105 121v12', INK, 1.4)
  if (face === 'laugh' && k < 8) return P('M85 120q15 22 30 0z', '#7a2f45') + P('M91 129q9 -5 18 0q-9 8 -18 0z', '#ff8fa8', 0)
  if (k >= 8) return P('M82 121q18 4 36 0q-1 17-18 17t-18-17z', '#fff') + L('M83 129h34M94 123v14M106 123v14', INK, 1.4)
  if (k >= 5 || face === 'cheer') return P('M88 122q12 15 24 0z', '#fff')
  return L('M90 124q10 9 20 0', INK, 3.2)
}

function brows(t: number, face: Face) {
  if (face === 'sleepy' || face === 'bliss' || face === 'laugh') return ''
  if (face === 'wow') return L('M68 72q10 -8 20 -2M112 70q10 -6 20 2', HAIR, 4)
  if (face === 'tired' || (face === 'own' && t === 0)) return L('M66 74l20-3M134 74l-20-3', HAIR, 4)
  return LOOK[t] >= 7 && face !== 'think' ? L('M62 76l28 6M138 76l-28 6', INK, 6) : ''
}

function glasses(t: number, face: Face, wear: Eyewear) {
  if (wear === 'none') return ''
  const frame = wear === 'own' ? PINK : wear === 'swim' ? BLUE : '#10131a'
  const lens = wear === 'sun' ? '#10131a' : wear === 'swim' ? '#6bc3d3' : '#bfe6ff'
  const op = wear === 'sun' ? 0.94 : wear === 'swim' ? 0.45 : 0.25
  const glint = wear === 'sun' || (LOOK[t] >= 8 && (face === 'own' || face === 'happy' || face === 'cheer'))
  return (
    [79, 121]
      .map(
        (x) =>
          `<rect x="${x - 20}" y="83" width="40" height="33" rx="9" fill="${lens}" fill-opacity="${op}" stroke="${INK}" stroke-width="9"/>` +
          R(x - 20, 83, 40, 33, 9, 'none', 5, frame) +
          (glint ? L(`M${x - 10} 108l10-18M${x - 2} 110l7-12`, '#fff', 3) : ''),
      )
      .join('') +
    L('M98 97h4', frame, 5) +
    L('M59 95l-10-3M141 95l10-3', frame, 4.5)
  )
}

function hair(t: number, hat: boolean, band: boolean, pencil: boolean) {
  const k = LOOK[t]
  const up = hat ? 0 : Math.max(0, t - 6) * 2.2
  const spiky = k >= 13 && !hat
  const col = k >= 10 ? RED : GREEN
  return {
    top:
      P(`M46 92C38 50 70 36 ${n(96 - up / 2)} ${n(38 - up)}c38-2 64 18 58 54-6-6-9-14-10-20-26 2-46-2-58-12-8 14-26 14-34 14-3 6-4 12-6 18z`, k === 14 ? GOLD : HAIR) +
      (spiky ? P('M46 92L40 60 50 64 46 36 64 46 68 14 84 34 98 2 108 32 128 10 132 42 154 30 149 60 162 62 154 92Q150 80 144 72 100 60 58 72 52 78 46 92z', k < 14 ? HAIR : GOLD) : ''),
    tuft: hat || spiky ? '' : tube(`M98 ${n(38 - up)}q-4-16 10-20`, HAIR, 3) + tube(`M107 ${n(38 - up)}q4-12 15-11`, HAIR, 3),
    band: band && ((k >= 4 && k <= 6) || k >= 10) ? P('M46 76q54-22 108 0l0 11q-54-22-108 0z', col) + P('M152 78l22-12-4 14 10 8-28 0z', col) : '',
    pencil: pencil ? tube('M150 90l14-20', GOLD, 4) + C(165, 69, 2.6, '#fff') : '',
  }
}

/* ------------------------------- Beine ------------------------------- */

/** Bein: Oberschenkel- und Unterschenkelwinkel nach außen (Grad, 0 = senkrecht), dazu Längenfaktoren für Verkürzung */
export type LegPose = [thigh: number, shin: number, thighLen?: number, shinLen?: number, foot?: number]
export const rad = Math.PI / 180
const THIGH = 29
const SHIN = 30

function leg(t: number, d: Side, [a, b, la = 1, lb = 1, fa = 0]: LegPose, kit?: KitId) {
  const k = LOOK[t]
  const lw = LEG[t]
  const wear = kit && KITS[kit]
  const pants = wear?.pants ?? NAVY
  const x = 100 + d * LEG_X[t]
  const kx = x + d * THIGH * la * Math.sin(a * rad)
  const ky = 202 + THIGH * la * Math.cos(a * rad)
  const fx = kx + d * SHIN * lb * Math.sin(b * rad)
  const fy = ky + SHIN * lb * Math.cos(b * rad)
  const sh = (x0: number, y0: number, x1: number, y1: number) => `M${n(x0)} ${n(y0)}L${n(x1)} ${n(y1)}`
  let o = ''
  if (wear ? wear.short : k >= 5) {
    o += tube(sh(kx, ky, fx, fy), SK, lw * 0.72)
    const mx = (kx + fx) / 2
    const my = (ky + fy) / 2
    if (k >= 7 && lb > 0.6) o += E(mx, my, lw * 0.5 + 1, 13 * lb, SK, n(-d * b)) + L(`M${n(mx + d * lw * 0.15)} ${n(my - 5)}q${d * 3} 6 0 11`, SKD, 2)
    if (lb > 0.5) o += L(sh(kx + (fx - kx) * 0.8, ky + (fy - ky) * 0.8, fx, fy), INK, n(lw * 0.72 + 9)) + L(sh(kx + (fx - kx) * 0.82, ky + (fy - ky) * 0.82, fx, fy), '#fff', n(lw * 0.72 + 5))
    // kurze Hose, ab Stufe 7 ausgefranst
    const w = lw * 1.25 + 4
    const px = x + (kx - x) * 0.72
    const py = 202 + (ky - 202) * 0.72
    o += tube(sh(x, 200, px, py), pants, w)
    if (k >= 9 && !wear) {
      const ux = d * Math.sin(a * rad)
      const uy = Math.cos(a * rad)
      const q = (u: number, v: number) => `${n(px + ux * v - uy * u)} ${n(py + uy * v + ux * u)}`
      o += P(`M${q(-w / 2, w * 0.2)}L${q(-w * 0.35, w / 2 + 9)}L${q(-w * 0.12, w / 2 + 1)}L${q(w * 0.08, w / 2 + 10)}L${q(w * 0.28, w / 2 + 1)}L${q(w / 2 - 1, w / 2 + 8)}L${q(w / 2, w * 0.2)}`, NAVY)
    }
  } else o += tube(`M${x} 200L${n(kx)} ${n(ky)}L${n(fx)} ${n(fy)}`, pants, lw)
  const s = `<g transform="translate(${n(fx + d * 2)} ${n(fy + 13)}) rotate(${n(-d * fa)} 0 -13)">`
  if (kit === 'swim') o += s + E(0, -4, 12, 6, SK) + '</g>'
  else if (wear ? kit === 'sleep' : k === 0) o += s + E(0, -6, 15, 7, '#f5a3c7') + C(-8, -10, 3.5, '#fff', 1.5) + '</g>'
  else o += s + P('M-14 -2q-1-15 11-15h7q11 0 11 15z', k < 7 ? BLUE : k < 10 ? PINK : RED) + P('M-15 -5h31v5h-31z', '#fff') + (k >= 13 ? [-10, -3, 4, 11].map((q) => C(q, -7, 4, SK, 2)).join('') : '') + '</g>'
  return { art: o, y: fy + 13 }
}

/* ------------------------------- Rumpf ------------------------------- */

function torso(t: number, kit?: KitId) {
  const k = LOOK[t]
  const s = SHOULDER[t]
  const w = WAIST[t]
  const y = TOP[t]
  const nk = 11 + t * 1.2
  const trunk = (c: string) =>
    P(`M${n(100 - nk)} ${y - 4}Q${n(100 - s * 0.8)} ${y - 2} ${100 - s} ${y + 14}Q${n(100 - s * 0.98)} ${y + 38} ${100 - w} 192Q${99 - w} 206 ${103 - w} 210H${97 + w}Q${101 + w} 206 ${100 + w} 192Q${n(100 + s * 0.98)} ${y + 38} ${100 + s} ${y + 14}Q${n(100 + s * 0.8)} ${y - 2} ${n(100 + nk)} ${y - 4}z`, c)
  if (kit && kit !== 'coat') {
    const { top, trim } = KITS[kit]
    const bare = top === SK
    let o = trunk(top) + (k === 0 ? E(100, 186, 25, 19, top) : '')
    if (k >= 8) o += both((d) => L(`M${n(100 + d * 4)} ${n(y + 24 + t * 2)}q${n(d * s * 0.34)} ${n(7 + t)} ${n(d * s * 0.66)} ${n(-6 - t)}`, bare ? SKD : trim, 2.6))
    if (bare && k >= 7) o += [0, 1, 2].map((i) => L(`M${n(100 - w * 0.4)} ${n(178 + i * 10)}h${n(w * 0.8)}`, SKD, 2.2)).join('') + L('M100 170V202', SKD, 2.2)
    if (kit === 'sport') o += both((d) => P(`M${n(100 + d * (nk + 2))} ${y - 4}Q${n(100 + d * s * 0.62)} ${y + 20} ${n(100 + d * s)} ${y + 34}V${y + 12}Q${n(100 + d * s * 0.8)} ${y - 2} ${n(100 + d * (nk + 2))} ${y - 4}z`, SK)) + P(`M${n(100 - nk)} ${y - 4}Q100 ${y + 18} ${n(100 + nk)} ${y - 4}z`, SK)
    if (kit === 'ride') o += L(`M100 ${y}V206`, trim, 2.4) + P(`M${n(101 - w - 1)} 180Q100 188 ${n(99 + w + 1)} 180V191Q100 199 ${n(101 - w - 1)} 191z`, '#f2f5fb', 2.4) + P(`M${n(100 - nk)} ${y - 5}Q100 ${y + 9} ${n(100 + nk)} ${y - 5}v6Q100 ${y + 16} ${n(100 - nk)} ${y + 1}z`, trim)
    if (kit === 'sleep') o += P(`M${n(100 - nk)} ${y - 4}L100 ${y + 16} ${n(100 + nk)} ${y - 4}l6 8-${n(nk + 1)} 17H${n(95)}L${n(94 - nk)} ${y + 4}z`, trim, 2.6) + [34, 50, 66].filter((v) => y + v < 206).map((v) => C(100, y + v, 2.6, '#fff', 1.6)).join('')
    if (kit === 'casual' || kit === 'winter') o += L(`M100 ${y + 10}V208`, trim, 2.6) + P(`M${n(100 - nk - 5)} ${y - 6}Q100 ${y + 16} ${n(100 + nk + 5)} ${y - 6}l3 11Q100 ${y + 30} ${n(97 - nk - 5)} ${y + 5}z`, trim)
    return o
  }
  const tie = (l: number) => P(`M95 ${y + 2}h10l-3 8 5 ${l - 14}-7 9-7-9 5-${l - 14}z`, PINK)
  if (k <= 7) {
    const g = k === 0 ? 13 : k === 6 ? 13 : k === 7 ? 15 : 12
    let o = trunk(COAT)
    o +=
      k === 0
        ? P(`M87 ${y - 3}H113Q127 190 112 209H88Q73 190 87 ${y - 3}z`, BLUE) + E(100, 186, 24, 20, BLUE) + C(100, 180, 1.8, INK) + C(100, 192, 1.8, INK)
        : P(`M${100 - g} ${y - 3}H${100 + g}L${n(100 + g * 0.55)} 209H${n(100 - g * 0.55)}z`, BLUE)
    o += tie(k ? 36 : 26) + P(`M${100 - g} ${y - 3}l-9 9 7 5-4 7 12 13zM${100 + g} ${y - 3}l9 9-7 5 4 7-12 13z`, COAT)
    if (k < 5) o += R(101 + w * 0.45, 184, w * 0.4 + 2, 10, 2, COATD, 2)
    if (k === 6) o += R(82, 178, 36, 22, 2, '#fff', 3) + `<text x="100" y="195" font-size="17" font-weight="800" text-anchor="middle" fill="${INK}">${t + 1}</text>`
    if (k === 7) {
      o += L(`M${106 - s} ${y + 30}l14 5M${107 - s} ${y + 40}l12 3M${94 + s} ${y + 30}l-14 5M${93 + s} ${y + 40}l-12 3`, COATD, 3)
      o += C(128, 196, 3.5, GOLD, 2) + L('M116 192l5 2', GOLD, 2) + C(148, 214, 3.5, GOLD, 2) + L('M136 210l5 2', GOLD, 2)
    }
    return o
  }
  if (k === 8)
    return (
      trunk(BLUE) +
      P(`M94 ${y + 20}l-9 14 6 5-10 12 9 5-5 12 15-9 15 9-5-12 9-5-10-12 6-5-9-14z`, SK) + L('M100 172v22M94 178h12M94 187h12', SKD, 2.4) +
      both((d) => P(`M${n(100 + d * nk)} ${y - 4}L${n(100 + d * s * 0.95)} ${y + 6}L${n(100 + d * s * 0.97)} ${y + 34}L${100 + d * w} 196L${100 + d * (w + 4)} 216${zig(100 + d * (w + 4), 216, 100 + d * (w - 10), 214, 2, -7)}L${100 + d * (w - 9)} 180L${n(100 + d * (nk + 12))} ${y + 24}z`, COAT)) +
      tie(34)
    )
  // freier Oberkörper: Brust, Bauchmuskeln, Flanken
  const pw = s * 0.46
  const py = y + 22
  const ph = 13 + (t - 5) * 2.9
  let o = trunk(SK) + both((d) => E(100 + d * pw * 0.98, py + 3, pw, ph, SK, d * -8))
  const rows = Math.max(3, Math.floor((203 - py - ph - 4) / 15) + 1)
  for (let i = 0; i < rows; i++) o += both((d) => R(100 + ((d - 1) / 2) * w * 0.42 + d, py + ph + 4 + i * 15, w * 0.42, 14, 5.5, SK, 2))
  o += both((d) => [0, 1, 2].map((i) => L(`M${n(100 + d * w * 0.62)} ${n(py + ph + 9 + i * 10)}l${n(d * w * 0.26)} -5`, SKD, 2.6)).join('') + L(`M${n(100 + d * pw * 0.5)} ${n(py + ph - 4)}q${n(d * pw * 0.5)} 5 ${n(d * pw * 0.9)} -3`, SKD, 2.4))
  if (k === 9) {
    o += both((d) => {
      const a = (v: number) => n(100 + d * v)
      return P(`M${a(nk)} ${y - 4}L${a(s * 0.86)} ${y + 3}L${a(s * 0.94)} ${y + 32}L${a(w)} 192L${a(w - 2)} 209H${a(8)}L${a(14)} 200L${a(9)} 192L${a(20)} 182L${a(15)} 172L${a(27)} ${y + 36}L${a(22)} ${y + 28}L${a(30)} ${y + 18}L${a(17)} ${y + 10}z`, BLUE)
    })
    return o + tie(38)
  }
  if (k === 10) {
    o += P(`M${n(100 + nk)} ${y - 4}L${n(100 + s * 0.8)} ${y + 2}L${n(100 + s * 0.9)} ${y + 16}L${n(100 + s * 0.62)} ${y + 12}L${n(100 + s * 0.55)} ${y + 26}L${n(100 + s * 0.42)} ${y + 10}L${n(103 + nk)} ${y + 15}z`, BLUE)
    o += P(`M${n(100 - nk)} ${y - 4}L${n(100 - s * 0.8)} ${y + 2}L${n(100 - s * 0.88)} ${y + 20}L${n(100 - s * 0.66)} ${y + 9}L${n(100 - s * 0.5)} ${y + 22}L${n(96 - nk)} ${y + 8}z`, BLUE)
  }
  const b = k === 10 ? 197 : 203
  o += P(`M${99 - w} ${b - 3}L${n(100 - w * 0.6)} ${b - 10}L${n(100 - w * 0.45)} ${b}L${n(100 - w * 0.1)} ${b - 7}L${n(100 + w * 0.2)} ${b + 1}L${n(100 + w * 0.5)} ${b - 11}L${n(100 + w * 0.7)} ${b - 1}L${101 + w} ${b - 6}V212H${99 - w}z`, BLUE)
  if (k >= 11) {
    o += P(`M${n(97 - nk)} ${y - 3}L100 ${y + 7}L${n(103 + nk)} ${y - 3}L${n(107 + nk)} ${y + 9}L${n(97 + nk)} ${y + 7}L109 ${y + 15}L100 ${y + 10}L91 ${y + 15}L${n(103 - nk)} ${y + 8}L${n(92 - nk)} ${y + 11}z`, COAT)
    o += both((d) => L(`M${n(100 + d * s * 0.72)} ${y + 16}q${d * -6} 4 ${d * -13} 2`, SKD, 2.6))
  }
  if (k >= 12) o += both((d) => L(`M${n(100 + d * s * 0.75)} ${y + 22}q${d * -6} 6 ${d * -3} 11t${d * -9} 8M${n(100 + d * s * 0.62)} ${y + 32}l${d * -9} -2`, k < 13 ? SKD : '#e58f86', 2.6))
  return o + tie(k >= 11 ? 46 : 40)
}

/* ------------------------------- Arme ------------------------------- */

/** Arm: Oberarm- und Unterarmwinkel nach außen (0 = hängt, 90 = waagerecht, 180 = nach oben, negativ = vor den Körper) */
export type ArmPose = [upper: number, fore: number, layer?: 'back' | 'front' | 'top']

/** Ober- und Unterarmlänge ohne Streckung */
export const armLen = (t: number) => (LOOK[t] >= 8 ? [ARM[t] * 0.72 + 12, ARM[t] * 0.62 + 26] : [21 + ARM[t] * 0.25, 22 + ARM[t] * 0.2]) as [number, number]

export function arm(t: number, d: Side, [u, f]: ArmPose, at?: { x: number; y: number; watch: boolean; len: number }, kit?: KitId) {
  const k = LOOK[t]
  const a = ARM[t]
  const big = k >= 8
  const q = Math.min(1.6, Math.max(0, (t - 4) / 4))
  const sx = at ? at.x : 100 + d * (SHOULDER[t] - a * 0.1)
  const sy = at ? at.y : TOP[t] + (big ? 16 : 14)
  const watch = at ? at.watch : d === -1
  // erhobene Arme dürfen comichaft länger werden, sonst verschwinden sie hinter dem großen Kopf
  const reach = at ? 1 : big ? 1 + 0.12 * Math.max(0, (u - 100) / 80) : 1 + 0.75 * Math.max(0, (Math.min(u, 180) - 80) / 100)
  const [U0, F0] = armLen(t)
  const U = U0 * reach * (at?.len ?? 1)
  const F = F0 * (at?.len ?? 1) * (big ? 1 : 1 + (reach - 1) * 0.6)
  const bend = f - u >= 0 ? 1 : -1
  const straight = Math.abs(f - u) < 35
  const wear = kit && kit !== 'coat' ? KITS[kit] : undefined
  const cloth = wear ? wear.sleeve : k <= 7 ? COAT : SK
  const cuff = wear ? wear.cuff : cloth
  let fore = ''
  let up = ''
  let hand = ''
  if (big) {
    fore = tube(`M0 0V${n(F - 4)}`, cuff, a * 0.55) + E(0, F * 0.36, a * 0.45, F * 0.38, cuff)
    if (k >= 10 && cuff === SK) fore += L(`M${n(a * 0.12)} ${n(F * 0.2)}l-4 6 4 5`, SKD, 2.2)
    const r = 8 + a * 0.17
    hand = R(-r, F - r, 2 * r, 2 * r, r * 0.6, SK, 3) + [-1, 0, 1].map((i) => L(`M${n(i * r * 0.5)} ${n(F + r - 2)}v${n(-r * 0.7)}`, INK, 1.8)).join('')
    if (watch) hand = R(-10, F - r - 9, 20, 8, 3, '#141a30', 1.5) + R(-7, F - r - 12, 14, 14, 4, '#0b1120', 2.5, GREEN) + hand
    up = E(-bend * a * 0.1, U * 0.55, a * 0.42, U * 0.62, cloth)
    up += E(bend * a * (straight ? 0.12 : 0.28), U * 0.52, a * (straight ? 0.38 : 0.42 + 0.13 * q), a * (0.44 + 0.09 * q), cloth)
    up += L(`M${n(bend * a * 0.5)} ${n(U * 0.36)}q${n(bend * a * 0.1)} ${n(a * 0.16)} ${n(-bend * a * 0.05)} ${n(a * 0.32)}`, '#fff', 2.6)
    if (k >= 10 && cloth === SK) up += L(`M${n(bend * a * 0.1)} ${n(U * 0.4)}l5 5-3 5 6 6`, SKD, 2.4)
    up += E(0, -1, a * 0.52, a * 0.5, cloth) + L(`M${n(a * 0.1)} ${n(-a * 0.32)}q${n(a * 0.28)} ${n(a * 0.06)} ${n(a * 0.3)} ${n(a * 0.34)}`, '#fff', 2.4)
    if (k <= 9 && !wear) {
      const r2 = a * 0.62
      up += P(`M${n(-r2)} ${n(-r2 * 0.7)}Q0 ${n(-r2 * 1.35)} ${n(r2)} ${n(-r2 * 0.7)}L${n(r2)} ${n(r2 * 0.3)}l-5 8-4-7-6 10-6-9-5 7-${n(Math.max(3, r2 * 2 - 26) / 2)}-8L${n(-r2)} ${n(r2 * 0.3)}z`, k === 8 ? COAT : BLUE)
    }
  } else {
    fore = tube(`M0 0V${n(F - 7)}`, cuff, a)
    hand = E(0, F, 7 + t * 0.35, 7 + t * 0.35, SK)
    if (watch && k >= 2) hand += R(-9, F - 12, 18, 7, 3, '#141a30', 1.5) + R(-6, F - 15, 12, 13, 3.5, '#0b1120', 2.5, GREEN)
    up = tube(`M0 0V${n(U)}`, cloth, a)
    if (k >= 6) up += E(a * 0.08, U * 0.42, a * 0.64, a * 0.85, cloth) + L(`M${n(a * 0.42)} ${n(U * 0.2)}q4 7 1 13`, COATD, 2.5)
  }
  const x = sx + d * (U * Math.sin(u * rad) + F * Math.sin(f * rad))
  const y = sy + U * Math.cos(u * rad) + F * Math.cos(f * rad)
  const elbow = `translate(0 ${n(U)}) rotate(${n(u - f)})`
  // Hand zuerst unter dem Ärmel (Stoff), bei Muskeln oben drauf
  const art = big
    ? `<g transform="${elbow}">${fore}${hand}</g>${up}`
    : `<g transform="${elbow}">${E(0, F, 7 + t * 0.35, 7 + t * 0.35, SK)}${fore}${watch && k >= 2 ? hand.slice(hand.indexOf('<rect')) : ''}</g>${up}<g transform="${elbow}">${L(`M0 0V${n(F - 9)}`, cuff, n(a))}</g>`
  return { art: `<g transform="translate(${n(sx)} ${n(sy)}) scale(${d} 1) rotate(${-u})">${art}</g>`, hand: [n(x), n(y)] as [number, number], reach: Math.max(d * (x - 100), d * (sx + d * U * Math.sin(u * rad) - 100) + a * 0.5) }
}

/* ------------------------------- Hintergrund: Kittel-Umhang, Flammen, Blitze ------------------------------- */

export function flames() {
  const f = (k: number, rx: number, ry: number, j: number, c: string, op: number) => {
    const pt = Array.from({ length: k * 2 + 1 }, (_, i) => {
      const a = Math.PI * (1 - i / (k * 2))
      const q = i % 2 ? 1 + j * (i % 4 === 1 ? 1.5 : 1) : 1
      return `${Math.round(100 + rx * q * Math.cos(a))} ${Math.round(225 - ry * q * Math.sin(a))}`
    })
    return `<path d="M${pt.join('L')}Q${100 + rx} 262 100 262T${100 - rx} 225z" fill="${c}" opacity="${op}" stroke="${c}" stroke-width="6" stroke-linejoin="round"/>`
  }
  return f(9, 150, 205, 0.16, '#ff9d3c', 0.75) + f(8, 140, 185, 0.13, '#ffd76a', 0.8)
}
export const BOLTS = [[30, 50, 1], [172, 44, 1.2], [-22, 214, 1], [222, 210, 1]].map(([x, y, q]) => `<path transform="translate(${x} ${y}) scale(${q})" d="M4-14L-8 3H0L-4 15 9-3H1z" fill="${GOLD}" ${line()}/>`).join('')

function cape(t: number) {
  const k = LOOK[t]
  if (k < 9) return ''
  const s = SHOULDER[t]
  const y = TOP[t]
  const w = s + 14 + (k - 9) * 5
  return P(`M80 ${y - 4}Q${100 - s} ${y} ${n(100 - s * 0.9)} ${y + 30}L${100 - w} 226${zig(100 - w, 226, 100 + w, 226, 7, -13)}L${n(100 + s * 0.9)} ${y + 30}Q${100 + s} ${y} 120 ${y - 4}z`, COATD)
}

function neck(t: number) {
  const y = TOP[t]
  if (LOOK[t] < 8) return R(91, y - 14, 18, 18, 4, SK, 3)
  const q = SHOULDER[t] * 0.62
  return P(`M${n(100 - q)} ${y + 3}Q${n(100 - q * 0.45)} ${y - 6} 84 ${y - 20}H116Q${n(100 + q * 0.45)} ${y - 6} ${n(100 + q)} ${y + 3}z`, SK)
}

/* ------------------------------- Zusammenbau ------------------------------- */

/** Fertiges Bild: Ebenen von hinten nach vorn */
export interface NerdPicture {
  zoom: number
  /** halbe Breite des Schattens */
  foot: number
  /** Verschiebung und Drehung der ganzen Figur */
  body: string
  /** Neigung des Oberkörpers um die Hüfte */
  lean?: string
  aura: string
  bolts: string
  under: string
  legs: string
  behind: string
  front: string
  head: { scale: number; x: number; y: number; tilt: number; art: string }
  top: string
  over: string
  /** rechte Hand, für selbst gewählte Accessoires */
  hand: [number, number]
  /** Ausschnitt Kopf + Schultern für sehr kleine Darstellung: [x, y, Seite] im 100er-Feld */
  bust: readonly [number, number, number]
}
export interface NerdOpts { face: Face; wear: Eyewear; hat: boolean; band: boolean; sick: boolean; pose: Pose; kit?: KitId }

export const clampStage = (s: number) => Math.max(0, Math.min(LOOK.length - 1, Math.round(s)))

const STAND: [LegPose, LegPose] = [[2, 0], [2, 0]]

function build(t: number, o: NerdOpts): NerdPicture {
  if (o.pose.side) return buildSide(t, o, o.pose.side)
  const big = LOOK[t] >= 8
  const p = o.pose
  const coat = !o.kit || o.kit === 'coat'
  const wild = coat && !p.room
  const h = hair(t, o.hat, o.band, !o.kit || o.kit === 'coat')
  const zoomMax = t > 4 ? Math.min(0.36, 54 / (SHOULDER[t] + ARM[t] * 1.12 + 24)) : 0.36
  const legs = (p.legs ?? STAND).map((l, i) => leg(t, i ? 1 : -1, l, o.kit))
  const arms = p.arms.map((a, i) => ({ ...arm(t, i ? 1 : -1, a, undefined, o.kit), layer: a[2] ?? (a[0] > 60 || (big && a[1] > 20) ? 'back' : 'front') }))
  const headY = TOP[t] - (big ? 7 : 2)
  const top = headY - (LOOK[t] >= 13 ? 146 : 126) * HEAD[t]
  // Füße auf den Boden (oder in die Luft), liegende Figuren mittig absetzen
  const air = p.air ?? 0
  const half = Math.max(SHOULDER[t] + 8, 54 * HEAD[t])
  const midY = (top + 262) / 2
  const lying = Math.abs(p.rot ?? 0) === 90
  const len = midY - top
  const shoulder = midY - TOP[t] - 10
  const [low, high0] = (p.rot ?? 0) > 0 ? [arms[1], arms[0]] : [arms[0], arms[1]]
  const lowReach = low.reach + (big ? 10 : 2)
  // Seitstütz: so weit drehen, dass Hand und Füße den Boden berühren
  const rot = p.rot === 90 ? (Math.atan2(len + shoulder, lowReach - LEG_X[t] - 10) * 180) / Math.PI : (p.rot ?? 0)
  const [sin, cos] = [Math.abs(Math.sin((rot * Math.PI) / 180)), Math.cos((rot * Math.PI) / 180)]
  const down = Math.max(half * sin, lowReach * sin - shoulder * cos)
  const dy = lying ? 262 - down - midY : Math.abs(rot) >= 120 ? 262 + top - 2 * midY + 4 : 262 - Math.max(...legs.map((l) => l.y))
  const props = drawProps(p.props ?? [], { L: arms[0].hand, R: arms[1].hand, s: big ? 1.3 : 1, big, dy: dy - air, half: SHOULDER[t], headY, headH: 104 * HEAD[t] })
  // alles muss in das 100er-Feld passen: Breite aus Armen, Gegenständen und Schultern
  const wide = lying ? Math.max(len * sin + 50 * cos + 6, high0.reach * cos + shoulder * sin + 14, ...props.reach) : Math.max(half, ...arms.map((a) => a.reach + (big ? 14 : 9)), ...props.reach)
  const high = lying ? down + Math.max(half * sin + len * cos, high0.reach * sin + shoulder * cos + 8) : 262 - Math.min(top + dy, ...arms.map((a) => a.hand[1] + dy - 14), ...props.top.map((y) => y + dy)) + air
  const zoom = Math.min(zoomMax, 56 / wide, 101 / Math.max(1, high))
  const layer = (l: string) => arms.filter((a) => a.layer === l).map((a) => a.art).join('')
  const headLayers = {
    scale: HEAD[t],
    x: 100,
    y: headY,
    tilt: p.tilt ?? 0,
    art: headBase(t, o.sick) + eyes(t, o.face) + mouth(t, o.face) + glasses(t, o.face, o.wear) + h.tuft + h.top + h.band + h.pencil + brows(t, o.face),
  }
  return {
    zoom,
    foot: lying ? (262 - top) / 2 - 10 : LEG_X[t] + 34,
    body: `translate(0 ${n(dy - air)})${rot ? ` rotate(${rot} 100 ${n(midY)})` : ''}`,
    lean: p.lean ? `rotate(${p.lean} 100 200)` : undefined,
    aura: LOOK[t] === 14 && !lying && !rot && !props.scenery && wild ? flames() : '',
    bolts: LOOK[t] >= 13 && !lying && !rot && wild ? BOLTS : '',
    under: props.ground,
    legs: legs.map((l) => l.art).join(''),
    behind: (coat ? cape(t) : '') + props.back + neck(t) + layer('back'),
    front: torso(t, o.kit) + props.mid + layer('front'),
    head: headLayers,
    top: layer('top') + props.front,
    over: props.over,
    hand: arms[1].hand,
    bust: (() => {
      const side = Math.max(128 * HEAD[t], SHOULDER[t] * 2 + 14) * zoom
      return [50 - side / 2, 97 + (top + dy - 262) * zoom, side] as const
    })(),
  }
}

const cache = new Map<string, ReturnType<typeof build>>()
/** Bild einer Stufe (0–11) in einer Haltung, je Zustand einmal berechnet */
export function nerdArt(stage: number, o: NerdOpts) {
  const t = clampStage(stage)
  const key = `${t}|${o.pose.id}|${o.face}|${o.wear}|${+o.hat}${+o.band}${+o.sick}|${o.kit}`
  let v = cache.get(key)
  if (!v) cache.set(key, (v = build(t, o)))
  return v
}
