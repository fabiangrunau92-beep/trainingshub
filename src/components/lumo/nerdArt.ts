/**
 * Lumo als Datenforscher: Comic-Figur in 12 Stufen vom Stubenhocker bis zum Ultra-Titan.
 * Reine SVG-Bausteine als Text (Feld 200 × 262, Füße unten), damit LumoFace Kopf, Arme und Beine einzeln bewegen kann.
 */
const INK = '#1b1730'
const SK = '#f8d8bf'
const SKD = '#e9b797'
const COAT = '#f7f9ff'
const COATD = '#cfd9ec'
const BLUE = '#4f93ea'
const PINK = '#ec6fa8'
const NAVY = '#33406b'
const HAIR = '#2d3350'
const GOLD = '#f2bd55'
const GREEN = '#4cc38a'
const RED = '#d9566f'

/** Aussehen je Stufe: 0 Pantoffeln · 2 Tablet · 4 Trinkflasche · 6 Startnummer · 7 Knöpfe · 8 Ärmel weg · 9 Hemd platzt · 10 Fetzen · 11–14 Hemd weg, Adern, Elektro-Haar, Flammen */
const LOOK = [0, 2, 4, 6, 7, 8, 9, 10, 11, 12, 13, 14]
/** halbe Schulterbreite, halbe Taille, Armdicke, Kopfgröße, Schulterhöhe */
const SHOULDER = [25, 26, 29, 37, 46, 54, 61, 67, 72, 76, 80, 84]
const WAIST = [31, 27, 25, 26, 28, 30, 32, 34, 36, 38, 40, 42]
const ARM = [9, 10, 12, 17, 22, 28, 34, 40, 46, 52, 58, 65]
const HEAD = [0.98, 0.96, 0.95, 0.92, 0.89, 0.87, 0.85, 0.83, 0.81, 0.79, 0.77, 0.75]
const TOP = [150, 148, 146, 142, 137, 130, 123, 116, 110, 104, 98, 92]
const LEG = [13, 13, 14, 15, 18, 21, 24, 27, 30, 33, 36, 39]
const LEG_X = [13, 13, 14, 15, 17, 20, 23, 26, 29, 32, 35, 39]

const n = (v: number) => Math.round(v * 10) / 10
const line = (w = 3, c = INK) => `stroke="${c}" stroke-width="${w}" stroke-linejoin="round" stroke-linecap="round"`
const P = (d: string, f = 'none', w = 3) => `<path d="${d}" fill="${f}" ${line(w)}/>`
const L = (d: string, c = INK, w = 2.2) => `<path d="${d}" fill="none" ${line(w, c)}/>`
const C = (x: number, y: number, r: number, f: string, w = 0) => `<circle cx="${n(x)}" cy="${n(y)}" r="${r}" fill="${f}" ${w ? line(w) : ''}/>`
const E = (x: number, y: number, a: number, b: number, f: string, rot = 0, w = 3) =>
  `<ellipse cx="${n(x)}" cy="${n(y)}" rx="${n(a)}" ry="${n(b)}" fill="${f}" transform="rotate(${rot} ${n(x)} ${n(y)})" ${w ? line(w) : ''}/>`
const R = (x: number, y: number, w: number, h: number, rx: number, f: string, sw = 0, sc = INK) =>
  `<rect x="${n(x)}" y="${n(y)}" width="${n(w)}" height="${n(h)}" rx="${n(rx)}" fill="${f}" ${sw ? line(sw, sc) : ''}/>`
const tube = (d: string, c: string, w: number) => L(d, INK, n(w + 6)) + L(d, c, n(w))
const zig = (x0: number, y0: number, x1: number, y1: number, k: number, a: number) =>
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

export type Face = 'own' | 'happy' | 'cheer' | 'tired' | 'think' | 'sleepy'

function eyes(t: number, face: Face) {
  if (face === 'sleepy') return L('M70 101q9 7 18 0M112 101q9 7 18 0', INK, 3.6)
  const weary = face === 'tired' || (face === 'own' && t === 0)
  const y = face === 'think' ? 96 : 100
  return [79, 121].map((x) => E(x, y, 8.5, weary ? 6 : 10.5, INK, 0, 0) + (weary ? C(x + 3, y - 2, 2, '#fff') : C(x + 3, y - 4, 3.4, '#fff') + C(x - 3, y + 4, 1.6, '#fff'))).join('')
}

function mouth(t: number, face: Face) {
  const k = LOOK[t]
  if (face === 'sleepy') return E(100, 127, 4, 4.5, INK, 0, 0)
  if (face === 'tired' || (face === 'own' && k === 0)) return L('M92 128q8 -5 16 0', INK, 3.2)
  if (face === 'think') return L('M92 126h15', INK, 3.2)
  if (k >= 8) return P('M82 121q18 4 36 0q-1 17-18 17t-18-17z', '#fff') + L('M83 129h34M94 123v14M106 123v14', INK, 1.4)
  if (k >= 5 || face === 'cheer') return P('M88 122q12 15 24 0z', '#fff')
  return L('M90 124q10 9 20 0', INK, 3.2)
}

function brows(t: number, face: Face) {
  if (face === 'sleepy') return ''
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

function hair(t: number, hat: boolean, band: boolean) {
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
    pencil: tube('M150 90l14-20', GOLD, 4) + C(165, 69, 2.6, '#fff'),
  }
}

/* ------------------------------- Beine ------------------------------- */

function leg(t: number, d: Side) {
  const k = LOOK[t]
  const lw = LEG[t]
  const x = 100 + d * LEG_X[t]
  const s = x + d * 3
  let o = ''
  if (k >= 5) {
    o += tube(`M${x} 205L${x + d * 2} 246`, SK, lw * 0.72)
    if (k >= 7) o += E(x + d * 2, 229, lw * 0.5 + 1, 13, SK, d * -5) + L(`M${n(x + d * 2 + d * lw * 0.15)} 224q${d * 3} 7 0 13`, SKD, 2)
    o += R(x + d * 2 - lw * 0.36 - 2, 238, lw * 0.72 + 4, 7, 2, '#fff', 2)
    const w = n(lw * 0.66 + 2 + Math.max(0, t - 8) * 1.5)
    o +=
      k < 9
        ? P(`M${x - w} 196h${2 * w}v20h${-2 * w}z`, NAVY)
        : P(`M${x - w} 194h${2 * w}L${x + w + 2} 216${zig(x + w + 2, 216, x - w - 2, 216, 3, 7)}z`, NAVY) + L(`M${x} 204q${d * 5} 6 ${d * 3} 12`, '#5a6aa0', 2)
  } else o += tube(`M${x} 200V246`, NAVY, lw)
  if (k === 0) return o + E(s, 256, 15, 7, '#f5a3c7') + C(s - 8, 252, 3.5, '#fff', 1.5)
  o += P(`M${s - 14} 260q-1-15 11-15h7q11 0 11 15z`, k < 7 ? BLUE : k < 10 ? PINK : RED) + P(`M${s - 15} 257h31v5h-31z`, '#fff')
  return k >= 13 ? o + [-10, -3, 4, 11].map((q) => C(s + q, 255, 4, SK, 2)).join('') : o
}

/* ------------------------------- Rumpf ------------------------------- */

function torso(t: number) {
  const k = LOOK[t]
  const s = SHOULDER[t]
  const w = WAIST[t]
  const y = TOP[t]
  const nk = 11 + t * 1.2
  const trunk = (c: string) =>
    P(`M${n(100 - nk)} ${y - 4}Q${n(100 - s * 0.8)} ${y - 2} ${100 - s} ${y + 14}Q${n(100 - s * 0.98)} ${y + 38} ${100 - w} 192Q${99 - w} 206 ${103 - w} 210H${97 + w}Q${101 + w} 206 ${100 + w} 192Q${n(100 + s * 0.98)} ${y + 38} ${100 + s} ${y + 14}Q${n(100 + s * 0.8)} ${y - 2} ${n(100 + nk)} ${y - 4}z`, c)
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

interface Arm { art: string; hand: [number, number]; pivot: [number, number] }

function hangingArm(t: number, d: Side, holding: boolean): Arm {
  const k = LOOK[t]
  const y = TOP[t]
  const a = ARM[t]
  const x = 100 + d * SHOULDER[t]
  const ex = n(100 + d * (Math.max(SHOULDER[t], WAIST[t]) + a * 0.6 + 3))
  const ey = y + 58
  let o = E(ex, ey + 3, 7 + t * 0.35, 7 + t * 0.35, SK) + tube(`M${n(x - d * a * 0.35)} ${y + 12}Q${n(x + d * (a * 0.6 + 4))} ${y + 34} ${ex} ${ey - 6}`, COAT, a)
  if (k >= 6) o += E(x + d * a * 0.45, y + 24, a * 0.62, a * 0.85, COAT, d * -12) + L(`M${n(x + d * a * 0.8)} ${y + 18}q${d * 4} 7 ${d} 14`, COATD, 2.5)
  if (d === -1 && k >= 2) o += R(ex - 9, ey - 8, 18, 7, 3, '#141a30', 1.5) + R(ex - 6, ey - 11, 12, 13, 3.5, '#0b1120', 2.5, GREEN)
  if (d === 1 && !holding) {
    if (k === 0) o += `<g transform="translate(${ex - 9} ${ey - 9})">${P('M17 4q9 0 9 6t-9 6')}${P('M0 0h18v16q0 5-5 5H5q-5 0-5-5z', GOLD)}${L('M5 -5q-3-4 0-8M12 -5q-3-4 0-8', '#b6c3e2', 2.4)}</g>` + E(ex + 1, ey + 8, 7, 5, SK)
    if (k === 2) o += `<g transform="rotate(8 ${ex} ${ey})">${R(ex - 17, ey - 26, 38, 29, 4, '#dfe7f5', 3)}${R(ex - 13, ey - 22, 30, 21, 2, '#0e1730')}${L(`M${ex - 9} ${ey - 5}l4-7 4 3 4-6 5 2 4-5`, GREEN, 3)}</g>` + E(ex + 2, ey + 5, 8, 6, SK)
    if (k === 4) o += R(ex - 7, ey - 20, 14, 28, 4, '#6bc3d3', 3) + R(ex - 4, ey - 27, 8, 7, 2, '#fff', 3) + E(ex, ey + 2, 8.5, 5.5, SK)
  }
  return { art: o, hand: [ex, ey], pivot: [n(x), y + 14] }
}

function flexedArm(t: number, d: Side): Arm {
  const k = LOOK[t]
  const a = ARM[t]
  const q = Math.min(1.6, (t - 4) / 4)
  const x = 100 + d * (SHOULDER[t] - a * 0.1)
  const sy = TOP[t] + 16
  const U = a * 0.72 + 12
  const F = a * 0.95 + 24
  const ex = x + d * U
  const ey = sy + 8
  const fx = n(ex - d * a * 0.12)
  const fy = n(ey - F)
  const fr = 8 + a * 0.17
  let o = tube(`M${n(ex)} ${n(ey)}L${fx} ${n(fy + 6)}`, SK, a * 0.55)
  o += E(ex - d, ey - F * 0.38, a * 0.46, F * 0.4, SK, d * 6)
  o += E(x + d * U * 0.55, ey + a * 0.12, U * 0.62, a * 0.42, SK, d * -4)
  o += E(x + d * U * 0.55, ey - a * 0.28, a * (0.46 + 0.1 * q), a * (0.42 + 0.14 * q), SK)
  o += L(`M${n(x + d * U * 0.4)} ${n(ey - a * 0.55)}q${n(d * a * 0.18)} ${n(-a * 0.1)} ${n(d * a * 0.34)} ${n(a * 0.08)}`, '#fff', 2.6)
  if (k >= 10) o += L(`M${n(x + d * U * 0.35)} ${n(ey - a * 0.1)}l${d * 5} -5 ${d * 5} 3 ${d * 6} -6M${n(ex - d * 3)} ${n(ey - F * 0.2)}l${d * 5} -7 ${d * -3} -6`, SKD, 2.4)
  o += R(fx - fr, fy - fr, 2 * fr, 2 * fr, fr * 0.6, SK, 3) + [-1, 0, 1].map((i) => L(`M${n(fx + i * fr * 0.5)} ${n(fy - fr + 2)}v${n(fr * 0.7)}`, INK, 1.8)).join('')
  o += E(x, sy - 1, a * 0.52, a * 0.5, SK) + L(`M${n(x - d * a * 0.1)} ${n(sy - a * 0.32)}q${n(d * a * 0.3)} 0 ${n(d * a * 0.36)} ${n(a * 0.3)}`, '#fff', 2.4)
  if (k <= 9) {
    const r = a * 0.6
    o += P(`M${n(x - d * r)} ${n(sy - r * 0.9)}L${n(x + d * r * 0.5)} ${n(sy - r * 0.8)}l${d * -2} 9 ${d * 7} 3 ${d * -8} 6 ${d * 3} 8 ${d * -9} -2L${n(x - d * r * 0.9)} ${n(sy + r * 0.7)}z`, k === 8 ? COAT : BLUE)
  }
  if (d === -1) o += R(fx - 10, fy + 14, 20, 8, 3, '#141a30', 1.5) + R(fx - 7, fy + 11, 14, 14, 4, '#0b1120', 2.5, GREEN)
  return { art: o, hand: [fx, fy], pivot: [n(x), sy] }
}

/* ------------------------------- Hintergrund: Kittel-Umhang, Flammen, Blitze ------------------------------- */

function flames() {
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
const BOLTS = [[30, 50, 1], [172, 44, 1.2], [-22, 214, 1], [222, 210, 1]].map(([x, y, q]) => `<path transform="translate(${x} ${y}) scale(${q})" d="M4-14L-8 3H0L-4 15 9-3H1z" fill="${GOLD}" ${line()}/>`).join('')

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

export interface NerdOpts { face: Face; wear: Eyewear; hat: boolean; band: boolean; sick: boolean; holding: boolean }

export const clampStage = (s: number) => Math.max(0, Math.min(LOOK.length - 1, Math.round(s)))

function build(t: number, o: NerdOpts) {
  const flex = LOOK[t] >= 8
  const arm = (d: Side) => (flex ? flexedArm(t, d) : hangingArm(t, d, o.holding))
  const h = hair(t, o.hat, o.band)
  // Figur passt in das 100er-Feld: Füße bei 97, breite Stufen etwas kleiner
  const zoom = t > 4 ? Math.min(0.36, 54 / (SHOULDER[t] + ARM[t] * 1.12 + 24)) : 0.36
  return {
    flex,
    zoom,
    /** Standfläche */
    foot: LEG_X[t] + 34,
    aura: LOOK[t] === 14 ? flames() : '',
    bolts: LOOK[t] >= 13 ? BOLTS : '',
    cape: cape(t),
    legs: [leg(t, -1), leg(t, 1)],
    neck: neck(t),
    torso: torso(t),
    arms: [arm(-1), arm(1)],
    head: {
      scale: HEAD[t],
      y: TOP[t] - (flex ? 7 : 2),
      base: headBase(t, o.sick),
      eyes: eyes(t, o.face),
      mouth: mouth(t, o.face),
      glasses: glasses(t, o.face, o.wear),
      brows: brows(t, o.face),
      hair: h.top + h.band + h.pencil,
      tuft: h.tuft,
    },
    /** Ausschnitt Kopf + Schultern für sehr kleine Darstellung: [x, y, Seite] im 100er-Feld */
    bust: (() => {
      const side = Math.max(128 * HEAD[t], SHOULDER[t] * 2 + 14) * zoom
      const top = 97 + (TOP[t] - (flex ? 7 : 2) - (LOOK[t] >= 13 ? 146 : 126) * HEAD[t] - 262) * zoom
      return [50 - side / 2, top, side] as const
    })(),
  }
}

const cache = new Map<string, ReturnType<typeof build>>()
/** Bausteine einer Stufe (0–11), je Zustand einmal berechnet */
export function nerdArt(stage: number, o: NerdOpts) {
  const t = clampStage(stage)
  const key = `${t}|${o.face}|${o.wear}|${+o.hat}${+o.band}${+o.sick}${+o.holding}`
  let v = cache.get(key)
  if (!v) cache.set(key, (v = build(t, o)))
  return v
}
