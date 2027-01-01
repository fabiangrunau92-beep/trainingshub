/**
 * Lumo von der Seite (Blick nach rechts), gleiche 12 Stufen wie nerdArt. Winkel: 0 = nach unten, positiv = nach vorn.
 * Oberkörper hängt an der Hüfte, Hände und Füße können ein Ziel greifen (Lenker, Pedal), dann werden die Gelenke berechnet.
 */
import { ARM, BOLTS, HEAD, LEG, LOOK, SHOULDER, TOP, WAIST, arm, armLen, flames, rad, type Face, type NerdOpts, type NerdPicture } from './nerdArt'
import { KITS, type KitId } from './kits'
import { BLUE, C, COAT, COATD, E, GOLD, GREEN, HAIR, INK, L, NAVY, P, PINK, R, RED, SK, SKD, n, tube } from './nerdDraw'
import { drawProps, type PropRef } from './nerdProps'
import { sideScene, type SideScene } from './sideScenes'

type Pt = [number, number]
/** Arm oder Bein: zwei Winkel, oder 'hold' = greift, was die Szene anbietet (Lenker, Pedal, Tisch) */
export type SideArm = readonly [upper: number, fore: number] | 'hold'
export type SideLeg = readonly [thigh: number, shin: number, foot?: number] | 'hold'

export interface SideSpec {
  /** Neigung des Oberkörpers nach vorn (Grad), 90 = liegt auf dem Bauch */
  lean?: number
  /** Kopf: eigener Winkel, sonst geht er nur wenig mit */
  head?: number
  /** hinten, vorn (= dem Betrachter näher) */
  arms: readonly [SideArm, SideArm]
  legs: readonly [SideLeg, SideLeg]
  scene?: SideScene
  /** ganze Figur samt Gerät kippen, zum Beispiel am Berg */
  rot?: number
  air?: number
}

/** hintere Gliedmaßen etwas dunkler */
const DARKER: Record<string, string> = { '#5f9182': '#4b7467', '#3f6fb5': '#325990', '#7f8db0': '#66728f', '#262c44': '#1c2136', [SK]: '#e6bf9f', [COAT]: '#c9d4ea', [NAVY]: '#263055', [BLUE]: '#3b74bd', [PINK]: '#c25688', [RED]: '#b04358' }
const shade = (a: string) => a.replace(/#[0-9a-f]{6}/g, (c) => DARKER[c] ?? c)

/** Zwei Gelenke so beugen, dass das Ende am Ziel liegt; side: Ellbogen nach unten (-1), Knie nach vorn (1) */
function reachFor([x, y]: Pt, [tx, ty]: Pt, a: number, b: number, side: 1 | -1): [number, number] {
  const d = Math.max(Math.abs(a - b) + 1, Math.min(a + b - 0.5, Math.hypot(tx - x, ty - y)))
  const base = Math.atan2(tx - x, ty - y)
  const acos = (v: number) => Math.acos(Math.max(-1, Math.min(1, v)))
  return [(base + side * acos((a * a + d * d - b * b) / (2 * a * d))) / rad, (base - side * acos((b * b + d * d - a * a) / (2 * b * d))) / rad]
}

/* ------------------------------- Kopf im Profil (Feld 200, Auge bei y = 100) ------------------------------- */

function headSide(t: number, face: Face, o: NerdOpts) {
  const k = LOOK[t]
  const skin = o.sick ? '#e3e2c4' : SK
  const jaw = k >= 8 ? 4 : 0
  const up = o.hat ? 0 : Math.max(0, t - 6) * 2.2
  const weary = face === 'tired' || (face === 'own' && t === 0)
  const skull = P(`M52 96C50 62 74 50 104 50C132 50 146 66 147 90Q148 98 152 103L160 112Q162 119 150 120Q151 127 ${146 + jaw} ${132 + jaw}Q${142 + jaw} ${141 + jaw} 126 ${141 + jaw}H92Q54 138 52 96z`, skin)
  const x = 131
  const eye =
    face === 'sleepy' || face === 'bliss' ? L(`M${x - 7} 100q8 7 15 0`, INK, 3.6)
    : face === 'laugh' || face === 'wink' ? L(`M${x - 7} 103q8 -10 15 0`, INK, 3.8)
    : face === 'grit' ? L(`M${x + 6} 94l-13 6 13 6`, INK, 3.6)
    : E(x + 1, face === 'think' ? 96 : 100, 6.8, weary ? 6 : 10.5, INK, 0, 0) + C(x + 3.5, weary ? 98 : 95, weary ? 1.8 : 3, '#fff')
  const wear = o.wear
  const frame = wear === 'own' ? PINK : wear === 'swim' ? BLUE : '#10131a'
  const lens = wear === 'sun' ? '#10131a' : wear === 'swim' ? '#6bc3d3' : '#bfe6ff'
  const glass = wear === 'none' ? '' :
    L('M116 96L90 99', INK, 9) + L('M116 96L90 99', frame, 4.5) +
    `<rect x="114" y="83" width="35" height="33" rx="9" fill="${lens}" fill-opacity="${wear === 'sun' ? 0.94 : wear === 'swim' ? 0.45 : 0.25}" stroke="${INK}" stroke-width="9"/>` +
    R(114, 83, 35, 33, 9, 'none', 5, frame) + (wear === 'sun' || k >= 8 ? L('M122 108l8-16', '#fff', 3) : '')
  const mouth =
    face === 'sleepy' ? E(143, 128, 3.5, 4, INK, 0, 0)
    : face === 'wow' ? E(142, 129, 5, 6.5, '#7a2f45')
    : weary ? L('M132 131q8 -6 15 -2', INK, 3.2)
    : face === 'think' ? L('M133 128h13', INK, 3.2)
    : face === 'grit' ? P('M126 122h22v11h-20z', '#fff') + L('M127 127h21M135 122v11', INK, 1.4)
    : k >= 8 ? P('M124 122q12 3 25 0q0 15-10 15t-15-15z', '#fff') + L('M126 129h21M136 123v13', INK, 1.4)
    : face === 'laugh' ? P('M126 121q12 3 23 0q-2 16-11 16t-12-16z', '#7a2f45')
    : k >= 5 || face === 'cheer' ? P('M128 122q10 3 20 0q-3 11-10 11t-10-11z', '#fff')
    : L('M130 125q9 8 17 1', INK, 3.2)
  const brow = face === 'sleepy' || face === 'bliss' || face === 'laugh' ? '' : weary ? L('M122 74l18 4', HAIR, 4) : face === 'wow' ? L('M122 73q10-8 20-1', HAIR, 4) : k >= 7 ? L('M120 75l26 7', INK, 6) : ''
  const spiky = k >= 13 && !o.hat
  const col = k === 14 ? GOLD : HAIR
  const top = n(40 - up)
  const hair =
    P(`M150 84C152 52 130 ${top} 100 ${top}C62 ${top} 42 62 46 100Q48 122 60 130Q66 118 68 106Q80 104 84 92Q92 78 106 78Q132 80 150 84z`, col) +
    (spiky ? P('M150 84L160 62 146 62 152 36 132 44 128 14 110 34 96 4 84 34 60 16 62 44 34 38 46 64 24 72 44 88 30 104 50 106 60 130 68 106Q82 102 84 92 92 78 106 78 132 78 150 84z', col) : '')
  const tuft = o.hat || spiky ? '' : tube(`M104 ${top}q-6-14 6-20`, HAIR, 3) + tube(`M112 ${top + 1}q0-12 12-13`, HAIR, 3)
  const bc = k >= 10 ? RED : GREEN
  const band = o.band && ((k >= 4 && k <= 6) || k >= 10) ? P('M48 82l-24 4 8 8-10 9 28-4z', bc) + P('M47 80Q98 62 150 74v11Q98 74 47 92z', bc) : ''
  return (
    tuft + skull + `<g opacity="0.7">${E(122, 123, 7, 5, '#ff9fb3', 0, 0)}</g>` + eye + mouth + hair + band + E(88, 104, 8, 11, skin) + L('M86 99q6 3 2 9', SKD, 2.2) + glass +
    ((wear === 'own' || wear === 'horn') && (!o.kit || o.kit === 'coat') ? tube('M100 90L76 78', GOLD, 4) + C(75, 77.5, 2.6, '#fff') : '') + brow
  )
}

/* ------------------------------- Rumpf im Profil (Hüfte bei 0/0, oben negativ, vorn positiv) ------------------------------- */

/** Maße des Rumpfs im Profil: Tiefe nach vorn und hinten */
const depth = (t: number) => (LOOK[t] >= 8 ? [SHOULDER[t] * 0.5, SHOULDER[t] * 0.4] : [12 + t * 2.2, 13 + t * 1.6])

function trunkSide(t: number, kit?: KitId) {
  const k = LOOK[t]
  const h = 202 - TOP[t]
  const nk = 10 + t * 0.9
  const [front, back] = depth(t)
  const wf = WAIST[t] * 0.5 + 2
  const wb = WAIST[t] * 0.5
  const belly = k === 0 ? 30 : wf + 1
  const y = (f: number) => n(-h * f)
  const trunk = (c: string) =>
    P(`M${n(-nk)} ${n(-h - 4)}Q${n(-back)} ${y(0.95)} ${n(-back)} ${y(0.72)}Q${n(-back)} ${y(0.4)} ${n(-wb)} -6V9H${n(wf)}V-4Q${n(belly)} ${y(k === 0 ? 0.3 : 0.2)} ${n(k === 0 ? 22 : wf)} ${y(0.42)}Q${n(front * 1.12)} ${y(0.5)} ${n(front)} ${y(0.76)}Q${n(front * 0.9)} ${y(0.98)} ${n(nk)} ${n(-h - 4)}z`, c)
  if (kit && kit !== 'coat') {
    const { top, trim } = KITS[kit]
    const bare = top === SK
    let o = trunk(top)
    if (k >= 8) o += L(`M${n(front * 0.2)} ${n(-h * 0.58)}q${n(front * 0.45)} 8 ${n(front * 0.75)} -5`, bare ? SKD : trim, 2.6)
    if (kit === 'sport') o += P(`M${n(nk)} ${n(-h - 4)}H${n(-nk)}Q${n(-back * 0.7)} ${n(-h)} ${n(-back * 0.72)} ${n(-h * 0.8)}Q0 ${n(-h * 0.5)} ${n(front * 0.7)} ${n(-h * 0.8)}z`, SK, 2.4)
    if (kit === 'ride') o += P(`M${n(-wb)} ${n(-h * 0.22)}H${n(wf)}V${n(-h * 0.22 + 9)}H${n(-wb)}z`, '#f2f5fb', 2.2) + P(`M${n(-nk - 1)} ${n(-h - 5)}H${n(nk + 2)}l1 7H${n(-nk - 2)}z`, trim)
    if (kit === 'sleep') o += P(`M${n(-nk)} ${n(-h - 4)}H${n(nk)}l5 9-9 6z`, trim, 2.4)
    if (kit === 'casual' || kit === 'winter') o += P(`M${n(-nk - 4)} ${n(-h - 6)}H${n(nk + 4)}l1 10H${n(-nk - 6)}z`, trim)
    return o
  }
  const tie = P(`M${n(nk - 5)} ${n(-h + 1)}l9 0 ${n(front - nk + 2)} ${n(h * 0.3)} -1 ${n(h * 0.24)} -8 5 -6 -9z`, PINK)
  if (k <= 7)
    return (
      trunk(BLUE) + tie +
      // Kittel: Rücken und Seite, vorn offen
      P(`M${n(nk - 2)} ${n(-h - 4)}H${n(-nk)}Q${n(-back - 2)} ${y(0.95)} ${n(-back - 2)} ${y(0.72)}Q${n(-back - 1)} ${y(0.3)} ${n(-wb - 4)} 20H${n(wf * 0.5)}L${n(front * 0.45)} ${y(0.5)}z`, COAT) +
      P(`M${n(nk - 3)} ${n(-h - 4)}l7 9-7 5 2 9-10-9z`, COAT) +
      (k < 6 ? R(-7, -4, 13, 10, 2, COATD, 2) : '') + (k === 7 ? C(front + 16, y(0.4) as number, 3.5, GOLD, 2) + C(front + 24, y(0.2) as number, 3.5, GOLD, 2) : '')
    )
  const rows = Math.max(3, Math.round((h * 0.42) / 13))
  const pec = E(front * 0.52, -h * 0.7, front * 0.58, h * 0.17, SK, 8)
  const abs = Array.from({ length: rows }, (_, i) => R(wf * 0.3, -h * 0.5 + i * ((h * 0.5) / rows), wf * 0.82, (h * 0.5) / rows, 5, SK, 2)).join('')
  const ribs = [0, 1, 2].map((i) => L(`M${n(-wb * 0.2)} ${n(-h * 0.46 + i * 9)}l${n(wf * 0.4)} 5`, SKD, 2.6)).join('')
  const belt = (c: string) => P(`M${n(-wb - 1)} -3L${n(-wb * 0.5)} -12 0 -3 ${n(wf * 0.5)} -12 ${n(wf + 1)} -4V11H${n(-wb - 1)}z`, c)
  let o = trunk(SK) + pec + abs + ribs
  if (k === 8 || k === 9) {
    const c = k === 8 ? COAT : BLUE
    o += P(`M${n(nk)} ${n(-h - 4)}H${n(-nk)}Q${n(-back - 2)} ${y(0.95)} ${n(-back - 2)} ${y(0.72)}Q${n(-back - 1)} ${y(0.35)} ${n(-wb - 3)} 12H${n(wf * 0.3)}L${n(wf * 0.05)} ${y(0.2)}L${n(wf * 0.5)} ${y(0.3)}L0 ${y(0.42)}L${n(front * 0.4)} ${y(0.55)}L${n(front * 0.1)} ${y(0.68)}L${n(front * 0.6)} ${y(0.8)}L${n(front * 0.35)} ${y(0.9)}z`, c)
  } else o += belt(BLUE)
  if (k === 10) o += P(`M${n(nk)} ${n(-h - 4)}H${n(-nk)}Q${n(-back - 2)} ${y(0.95)} ${n(-back - 2)} ${y(0.7)}L${n(-back * 0.5)} ${y(0.78)}L${n(-back * 0.3)} ${y(0.64)}L0 ${y(0.8)}L${n(front * 0.5)} ${y(0.7)}L${n(front * 0.55)} ${y(0.86)}z`, BLUE)
  if (k >= 11) o += P(`M${n(-nk - 2)} ${n(-h - 5)}H${n(nk + 3)}l5 10-10 6-${n(nk)} -3-${n(nk)} 5z`, COAT)
  if (k >= 12) o += L(`M${n(front * 0.35)} ${y(0.78)}q9 5 5 11t11 8`, k < 13 ? SKD : '#e58f86', 2.6)
  return o + tie
}

/** Umhang aus Kittelresten, weht nach hinten */
function capeSide(t: number, wind: number) {
  const k = LOOK[t]
  if (k < 9) return ''
  const h = 202 - TOP[t]
  const b = SHOULDER[t] * 0.42
  const w = b + 16 + t * 2
  return `<g transform="rotate(${wind} 0 ${n(-h)})">${P(`M6 ${n(-h - 2)}Q${n(-b - 8)} ${n(-h)} ${n(-b - 10)} ${n(-h * 0.6)}L${n(-w - 12)} 22l10-9 5 13 9-13 6 13 9-13 6 11L0 0z`, COATD)}</g>`
}

/* ------------------------------- Bein im Profil ------------------------------- */

/** Beine wachsen mit der Stufe, damit Lumo an Pedal und Boden kommt */
export const grow = (t: number) => 1 + Math.max(0, t - 3) * 0.035
const legLen = (t: number): [number, number] => [38 * grow(t), 38 * grow(t)]
/** Arme im Profil etwas länger, der Kopf etwas kleiner: wirkt erwachsener */
const ARM_LEN = 1.16
const HEAD_SIZE = 0.92

function legSide(t: number, [x, y]: Pt, [u, f, foot = 0]: readonly [number, number, number?], kit?: KitId) {
  const k = LOOK[t]
  const w = LEG[t]
  const wear = kit && KITS[kit]
  const pants = wear?.pants ?? NAVY
  const [T, S] = legLen(t)
  const kx = x + T * Math.sin(u * rad)
  const ky = y + T * Math.cos(u * rad)
  const fx = kx + S * Math.sin(f * rad)
  const fy = ky + S * Math.cos(f * rad)
  const to = (a: number, b: number, c: number, d: number, q0: number, q1: number) => `M${n(a + (c - a) * q0)} ${n(b + (d - b) * q0)}L${n(a + (c - a) * q1)} ${n(b + (d - b) * q1)}`
  let o = ''
  if (wear ? wear.short : k >= 5) {
    o += tube(to(kx, ky, fx, fy, 0, 1), SK, n(w * 0.68))
    if (k >= 7) o += `<g transform="translate(${n(kx)} ${n(ky)}) rotate(${n(-f)})">${E(-w * 0.12, S * 0.42, w * 0.46, S * 0.44, SK)}${L(`M${n(-w * 0.3)} ${n(S * 0.3)}q-3 6 1 11`, SKD, 2)}</g>`
    o += L(to(kx, ky, fx, fy, 0.8, 1), INK, n(w * 0.68 + 8)) + L(to(kx, ky, fx, fy, 0.82, 1), '#fff', n(w * 0.68 + 4))
    const pw = w * 1.15 + 4
    o += tube(to(x, y, kx, ky, 0, 0.72), pants, n(pw))
    if (k >= 9 && !wear) o += `<g transform="translate(${n(x)} ${n(y)}) rotate(${n(-u)})">${P(`M${n(-pw / 2)} ${n(T * 0.72)}l${n(pw * 0.12)} ${n(pw * 0.5 + 8)} ${n(pw * 0.2)} -8 ${n(pw * 0.2)} 10 ${n(pw * 0.2)} -10 ${n(pw * 0.18)} 8 ${n(pw * 0.1)} ${n(-pw * 0.5)}z`, NAVY)}</g>`
  } else o += tube(`M${n(x)} ${n(y)}L${n(kx)} ${n(ky)}L${n(fx)} ${n(fy)}`, pants, w)
  const shoe =
    kit === 'swim' ? P('M-7 7V-6H5Q9 0 19 2q4 2 2 5z', SK)
    : (wear ? kit === 'sleep' : k === 0)
      ? P('M-10 4V-7H6Q20 -6 20 4z', '#f5a3c7') + C(13, -5, 3.5, '#fff', 1.5)
      : P('M-10 9V-9H7Q10 -1 19 0Q25 2 24 9z', k < 7 ? BLUE : k < 10 ? PINK : RED) + P('M-11 7H25v6H-11z', '#fff') + L('M6 -3l5-3M10 0l5-3', '#fff', 2)
  return { art: `${o}<g transform="translate(${n(fx)} ${n(fy)}) rotate(${n(-foot)})">${shoe}</g>`, knee: [kx, ky] as Pt, ankle: [fx, fy] as Pt, low: fy + 13 * Math.cos(foot * rad) + Math.max(0, -22 * Math.sin(foot * rad)) }
}

/** Liegestütz: Neigung, bei der Hände und Füße auf einer Höhe aufsetzen */
function plankLean(t: number) {
  const [U, F] = armLen(t).map((v) => v * ARM_LEN)
  const [T, S] = legLen(t)
  for (let v = 86; v > 40; v--) if ((T + S + 202 - TOP[t]) * Math.cos(v * rad) + 18 >= U + F) return v
  return 40
}

/* ------------------------------- Zusammenbau ------------------------------- */

export function buildSide(t: number, o: NerdOpts, sp: SideSpec): NerdPicture {
  const k = LOOK[t]
  const big = k >= 8
  const g = grow(t)
  const kit = o.kit
  const coat = !kit || kit === 'coat'
  const sc = sideScene(sp.scene, { g, h: 202 - TOP[t], hs: HEAD[t] * HEAD_SIZE, front: depth(t)[0], back: depth(t)[1], lw: LEG[t], shin: legLen(t)[1] })
  const lean = sc.handsDown ? plankLean(t) : (sp.lean ?? 0)
  const hip: Pt = sc.hip ?? [100, 202]
  const h = 202 - TOP[t]
  const along = (d: number, f = 0): Pt => [hip[0] + d * Math.sin(lean * rad) + f * Math.cos(lean * rad), hip[1] - d * Math.cos(lean * rad) + f * Math.sin(lean * rad)]
  const sh = along(h - (big ? 16 : 12), big ? -ARM[t] * 0.04 : -2)
  const [U, F] = armLen(t).map((v) => v * ARM_LEN)
  const arms = sp.arms.map((a, i) => arm(t, 1, a === 'hold' ? reachFor(sh, sc.hands?.[i] ?? [150, 160], U, F, -1) : [a[0], a[1]], { x: sh[0] + (i ? 0 : 5), y: sh[1], watch: i === 1, len: ARM_LEN }, kit))
  const [T, S] = legLen(t)
  const legs = sp.legs.map((l, i) => {
    const at: Pt = [hip[0] + (i ? 0 : 4), hip[1]]
    const pedal = sc.feet?.[i] ?? [100, 249]
    if (sc.handsDown) return legSide(t, at, [-lean, -lean, -60], kit)
    return legSide(t, at, l === 'hold' ? [...reachFor(at, [pedal[0] - 4, pedal[1] - 13], T, S, 1), 0] : l, kit)
  })
  const neck = along(h + (big ? 5 : 1), big ? 5 : 1)
  const tilt = (sp.head ?? lean * 0.3) + (o.pose.tilt ?? 0)
  // Umriss für Größe und Mitte
  const hs = HEAD[t] * HEAD_SIZE
  const hc: Pt = [neck[0] + 46 * hs * Math.sin(tilt * rad), neck[1] - 46 * hs * Math.cos(tilt * rad)]
  const hr = (k >= 13 ? 80 : 60) * hs
  const body = SHOULDER[t] * (big ? 0.55 : 0.5)
  const a2 = ARM[t] * (big ? 0.5 : 0.6)
  const pts: [number, number, number][] = [[hc[0], hc[1], hr], [...along(h * 0.7), body + 4], ...arms.map((a) => [...a.hand, big ? 20 : 10] as [number, number, number]), [sh[0], sh[1], a2], ...legs.flatMap((l) => [[...l.knee, LEG[t] * 0.6], [...l.ankle, 20]] as [number, number, number][])]
  const hands = drawProps((o.pose.props ?? []).filter((q) => q[1] === ':'), { L: arms[0].hand, R: arms[1].hand, s: big ? 1.3 : 1, big, dy: 0, half: body, headY: neck[1], headH: 104 * hs })
  const around = (o.pose.props ?? []).filter((q): q is PropRef => q[1] !== ':')
  const signs = drawProps(around, { L: arms[0].hand, R: arms[1].hand, s: 1, big, dy: 0, half: 40, headY: hc[1] + 46 * hs, headH: 104 * hs })
  const top = Math.min(...pts.map((q) => q[1] - q[2]), ...hands.top, ...signs.top)
  const reach = hands.reach.length ? Math.max(...hands.reach) : 0
  const box = sc.box ?? [100, 100]
  const x0 = Math.min(box[0], ...pts.map((q) => q[0] - q[2]), around.length ? hc[0] - 92 : 999)
  const x1 = Math.max(box[1], ...pts.map((q) => q[0] + q[2]), around.length ? hc[0] + 88 : 0, reach ? 100 + reach : 0)
  const low = sc.hip ? 262 : Math.max(...legs.map((l) => l.low), ...(sc.handsDown ? arms.map((a) => a.hand[1] + (big ? 14 : 7)) : []))
  const dy = 262 - low - (sp.air ?? 0)
  const rot = sp.rot ?? 0
  // Kippen am Berg hebt das vordere Ende an
  const extra = Math.abs(Math.sin(rot * rad)) * (x1 - x0) * 0.5 + (kit === 'sleep' && lean > -60 ? 26 : 0)
  const zoom = Math.min(0.36, 104 / (x1 - x0), 97 / (262 - top - dy + extra))
  const dx = 100 - (x0 + x1) / 2
  const wind = sp.air || (lean > 5 && lean < 60 && !sc.calm) ? 24 : 4
  const bodyAt = `translate(${n(hip[0])} ${n(hip[1])}) rotate(${n(lean)})`
  const glow = (a: string) => `<g transform="translate(100 262) scale(${n(Math.min(1, 54 / (186 * zoom)) * 100) / 100}) translate(-100 -262)">${a}</g>`
  const calm = !coat || o.pose.room || sc.scenery || Math.abs(lean) > 60
  return {
    zoom,
    foot: sc.shadow ?? 40 + LEG[t] * 0.5,
    body: `translate(${n(dx)} ${n(dy)})${rot ? ` rotate(${rot} 100 ${n(262 - dy)})` : ''}`,
    aura: k === 14 && !calm ? glow(flames()) : '',
    bolts: k >= 13 && !calm ? glow(BOLTS) : '',
    under: '',
    legs: `<g transform="translate(0 ${n(-dy)})">${sc.back}</g>` + shade(arms[0].art + legs[0].art) + `<g transform="translate(0 ${n(sc.hip ? -dy : 0)})">${sc.mid}</g>`,
    behind: `<g transform="${bodyAt}">${coat ? capeSide(t, wind) : ''}</g>` + (big ? '' : L(`M${along(h - 2, 0).map(n).join(' ')}L${neck.map(n).join(' ')}`, SK, 16)),
    front: (sc.legOver ? '' : legs[1].art) + `<g transform="${bodyAt}">${trunkSide(t, kit)}</g>` + (sc.legOver ? legs[1].art : ''),
    head: { scale: hs, x: n(neck[0]), y: n(neck[1]), tilt: n(tilt), art: headSide(t, o.face, o) },
    top: hands.back + (sc.held ? sc.held(arms[0].hand, arms[1].hand) : '') + arms[1].art + hands.front + (around.length ? `<g transform="translate(${n(hc[0] - 100)} 0)">${signs.front}</g>` : '') + `<g transform="translate(0 ${n(-dy)})">${sc.front}</g>`,
    over: '',
    hand: arms[1].hand,
    bust: [50 - 30, 97 + (top + dy - 262) * zoom, 60],
  }
}
