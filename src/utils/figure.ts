/**
 * Trainingsfigur: macht aus einer Haltung (Gelenkpunkte aus utils/stabi) Körperteile mit Umriss.
 * Gerechnet wird je Bild neu: Arme und Beine behalten dabei ihre Länge, und die Gelenke laufen auf natürlichen Bögen.
 */
import type { Exercise, FootPose, FrontPose, Kit, Muscle, Pose } from './stabi'

export type P = [number, number]
/** Füllung: Name aus PAINT in der Figur-Komponente */
export type Paint = 'skin' | 'skin2' | 'shirt' | 'shirt2' | 'shorts' | 'shorts2' | 'shoe' | 'shoe2' | 'sole' | 'hair' | 'line' | 'hit' | 'band' | 'block' | 'block2' | 'pad' | 'pad2' | 'eye' | 'soft' | 'nail'
export interface Shape { d: string; c: Paint; /** Strichbreite statt Fläche */ w?: number }

const n1 = (v: number) => (Math.round(v * 10) / 10).toString()
const pt = (p: P) => `${n1(p[0])} ${n1(p[1])}`
const add = (a: P, b: P, k = 1): P => [a[0] + b[0] * k, a[1] + b[1] * k]
const mix = (a: P, b: P, t: number): P => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]
const unit = (a: P, b: P): P => { const x = b[0] - a[0], y = b[1] - a[1], l = Math.hypot(x, y) || 1; return [x / l, y / l] }
const rot = (v: P, w: number): P => [v[0] * Math.cos(w) - v[1] * Math.sin(w), v[0] * Math.sin(w) + v[1] * Math.cos(w)]
const num = (a: number | undefined, b: number | undefined, t: number) => (a ?? 0) + ((b ?? 0) - (a ?? 0)) * t

/** Hülle um zwei Kreise: ein Arm- oder Beinabschnitt, der sich verjüngt */
export function taper(a: P, b: P, ra: number, rb: number): string {
  const d = Math.max(0.01, Math.hypot(b[0] - a[0], b[1] - a[1])), u = unit(a, b), w = Math.acos(Math.max(-1, Math.min(1, (ra - rb) / d)))
  const l = rot(u, w), r = rot(u, -w)
  return `M${pt(add(a, l, ra))}A${n1(ra)} ${n1(ra)} 0 1 1 ${pt(add(a, r, ra))}L${pt(add(b, r, rb))}A${n1(rb)} ${n1(rb)} 0 0 1 ${pt(add(b, l, rb))}Z`
}
const dot = (c: P, r: number, ry = r) => `M${pt([c[0] - r, c[1]])}a${n1(r)} ${n1(ry)} 0 1 0 ${n1(2 * r)} 0a${n1(r)} ${n1(ry)} 0 1 0 ${n1(-2 * r)} 0Z`
const box = (x: number, y: number, w: number, h: number, r = 1.5) => `M${pt([x + r, y])}H${n1(x + w - r)}Q${pt([x + w, y])} ${pt([x + w, y + r])}V${n1(y + h - r)}Q${pt([x + w, y + h])} ${pt([x + w - r, y + h])}H${n1(x + r)}Q${pt([x, y + h])} ${pt([x, y + h - r])}V${n1(y + r)}Q${pt([x, y])} ${pt([x + r, y])}Z`
const line = (...l: P[]) => 'M' + l.map(pt).join('L')

/** Gelenk zwischen a und c bei festen Längen; bend = Seite, zu der es ausweicht */
function joint(a: P, c: P, l: number, bend: 1 | -1): { j: P; end: P } {
  const dist = Math.hypot(c[0] - a[0], c[1] - a[1]), d = Math.max(1, Math.min(dist, 2 * l - 0.05))
  const th = Math.atan2(c[1] - a[1], c[0] - a[0]), al = Math.acos(d / (2 * l)) * bend
  return { j: [a[0] + l * Math.cos(th + al), a[1] + l * Math.sin(th + al)], end: [a[0] + d * Math.cos(th), a[1] + d * Math.sin(th)] }
}

/** Haltung zwischen a und b */
export function between(a: Pose, b: Pose, t: number): Pose {
  const tl = (p: Pose): P => p.hd ?? add(p.s, unit(p.h, p.s), 10.5)
  return { ...b, h: mix(a.h, b.h, t), s: mix(a.s, b.s, t), f1: mix(a.f1, b.f1, t), f2: mix(a.f2, b.f2, t), a1: mix(a.a1, b.a1, t), a2: mix(a.a2 ?? a.a1, b.a2 ?? b.a1, t), hd: mix(tl(a), tl(b), t) }
}

const GROUND = 76
/** Schuh: Richtung folgt dem Unterschenkel, steht er am Boden, liegt die Sohle flach */
function shoe(knee: P, foot: P, far: boolean, lat: boolean): Shape[] {
  const d = unit(knee, foot), low = foot[1] >= 72
  let t: P = [d[1], -d[0]]
  if (low && knee[1] >= 70.5 && d[0] < -0.5) t = [-0.97, 0.25] // kniend: Fußrücken am Boden
  else if (low && t[0] > 0.55) t = [1, 0]
  const flat = t[0] === 1, n: P = flat ? [0, 1] : [d[0], d[1]], L = lat ? 4 : 9
  // Ferse etwas hinter dem Knöchel, Sohle um 2,2 unter dem Gelenk
  const o = flat ? ([foot[0], Math.min(foot[1], GROUND - 2.4)] as P) : foot
  const at = (x: number, y: number): P => [o[0] + t[0] * x + n[0] * y, o[1] + t[1] * x + n[1] * y]
  const c: Paint = far ? 'shoe2' : 'shoe'
  return [
    { c, d: `M${pt(at(-2.9, -2.4))}Q${pt(at(-3.6, 0.8))} ${pt(at(-2.9, 2))}L${pt(at(L - 0.6, 2))}Q${pt(at(L + 0.8, 0.6))} ${pt(at(L - 1.2, -0.5))}Q${pt(at(L * 0.45, -1.3))} ${pt(at(2.6, -3))}Z` },
    { c: 'sole', d: line(at(-2.6, 1.9), at(L - 0.8, 1.9)), w: 1.3 },
  ]
}

function leg(h: P, f: P, bend: 1 | -1, far: boolean, hit: Set<Muscle>, lat: boolean): { s: Shape[]; knee: P; foot: P } {
  const q = joint(h, [f[0], Math.min(f[1], GROUND - 2.4)], 17, bend), k = q.j, e = q.end, skin: Paint = far ? 'skin2' : 'skin'
  const calf = mix(k, e, 0.32)
  return {
    knee: k, foot: e,
    s: [
      { c: skin, d: taper(k, calf, 3.5, 3.7) }, { c: skin, d: taper(calf, e, 3.7, 2.1) },
      ...(!far && hit.has('calf') ? [{ c: 'hit' as Paint, d: taper(mix(k, e, 0.18), mix(k, e, 0.5), 2.6, 1.8) }] : []),
      { c: skin, d: taper(h, k, 5.3, 3.6) },
      { c: far ? 'shorts2' : 'shorts', d: taper(h, mix(h, k, 0.58), 6, 5.2) },
      ...(!far && hit.has('quad') ? [{ c: 'hit' as Paint, d: taper(mix(h, k, 0.25), mix(h, k, 0.82), 3.4, 2.4) }] : []),
      ...shoe(k, e, far, lat),
    ],
  }
}

function arm(s: P, a: P, bend: 1 | -1, far: boolean): { s: Shape[]; hand: P } {
  const q = joint(s, a, 11.5, bend), skin: Paint = far ? 'skin2' : 'skin', u = unit(q.j, q.end)
  return { hand: q.end, s: [
    { c: skin, d: taper(s, q.j, 3.1, 2.3) }, { c: skin, d: taper(q.j, q.end, 2.4, 1.6) }, { c: skin, d: taper(q.end, add(q.end, u, 1.9), 1.8, 1.4) },
    { c: far ? 'shirt2' : 'shirt', d: taper(s, mix(s, q.j, 0.52), 3.9, 3.3) },
  ] }
}

/** Kopf im Profil (lat: von vorn): oben = Verlängerung des Halses, Gesicht = Vorderseite des Körpers */
function head(c: P, up: P, lat: boolean): Shape[] {
  const fr: P = [-up[1], up[0]], at = (x: number, y: number): P => [c[0] + fr[0] * x - up[0] * y, c[1] + fr[1] * x - up[1] * y]
  const q = (l: [number, number][]) => l.map(([x, y]) => pt(at(x, y)))
  if (lat) {
    const f = q([[-5, -1], [-5, 6.6], [0, 6.6], [5, 6.6], [5, -1], [5, -7], [0, -7], [-5, -7]]), h = q([[-5.5, 0], [-6.2, -7.8], [0, -7.8], [6.2, -7.8], [5.5, 0], [4.4, -3.4], [0, -3.6], [-4.4, -3.4]])
    return [{ c: 'skin', d: `M${f[0]}Q${f[1]} ${f[2]}Q${f[3]} ${f[4]}Q${f[5]} ${f[6]}Q${f[7]} ${f[0]}Z` }, { c: 'hair', d: `M${h[0]}Q${h[1]} ${h[2]}Q${h[3]} ${h[4]}Q${h[5]} ${h[6]}Q${h[7]} ${h[0]}Z` }, { c: 'eye', d: dot(at(-2, 0.4), 0.65) }, { c: 'eye', d: dot(at(2, 0.4), 0.65) }, { c: 'line', d: `M${pt(at(-1.4, 3.4))}Q${pt(at(0, 4.3))} ${pt(at(1.4, 3.4))}`, w: 0.7 }]
  }
  // Umriss: Stirn, Nase, Kinn, Kiefer, Hinterkopf
  const f = q([[4.4, -4], [5.2, -1.4], [6.5, 1.1], [5.1, 1.8], [5.2, 4.2], [3.8, 5.9], [1.6, 5.9], [-1.2, 4], [-5.4, 3.4], [-5.8, -1], [-5.6, -7], [0.5, -7], [3.4, -6.8]])
  const h = q([[4.9, -3.6], [5.2, -7.9], [0.2, -7.9], [-6.6, -7.7], [-6.4, -0.8], [-6.2, 2.6], [-3.6, 3.6], [-3, 0.6], [-1.4, 0.4], [-0.6, -2.8], [1.4, -3.6]])
  return [
    { c: 'skin', d: `M${f[0]}L${f[1]}L${f[2]}L${f[3]}L${f[4]}Q${f[5]} ${f[6]}L${f[7]}Q${f[8]} ${f[9]}Q${f[10]} ${f[11]}Q${f[12]} ${f[0]}Z` },
    { c: 'hair', d: `M${h[0]}Q${h[1]} ${h[2]}Q${h[3]} ${h[4]}Q${h[5]} ${h[6]}Q${h[7]} ${h[8]}Q${h[9]} ${h[10]}Z` },
    { c: 'skin2', d: dot(at(-1.3, 0.9), 1.15, 1.5) },
    { c: 'eye', d: dot(at(3.5, -0.6), 0.65) },
  ]
}

function body(p: Pose, ex: Exercise, kit: Kit | null, glow: boolean): Shape[] {
  const hit = new Set(glow ? ex.hit : []), lat = !!ex.lat
  const up = unit(p.h, p.s), front: P = [-up[1], up[0]], waist = mix(p.h, p.s, 0.42), hd = p.hd ?? add(p.s, up, 10.5), nk = unit(p.s, hd)
  const far = leg(p.h, p.f2, p.k2 ?? -1, true, hit, lat), near = leg(p.h, p.f1, p.k1 ?? -1, false, hit, lat)
  const aF = arm(add(p.s, up, -2.2), p.a2 ?? p.a1, p.e2 ?? 1, true), aN = arm(add(p.s, up, -2.2), p.a1, p.e1 ?? 1, false)
  const back = (k: number): P => add(p.h, front, -k)
  const out: Shape[] = [
    ...aF.s, ...far.s,
    ...(kit === 'blocks' && ex.id === 'bridge' ? [{ c: 'block' as Paint, d: box(near.knee[0] - 5, near.knee[1] - 7, 10, 9) }] : []),
    { c: 'skin', d: taper(p.s, add(p.s, nk, 6), 2.7, 2.5) },
    { c: 'shirt', d: taper(add(p.s, up, -3), waist, 6.3, 5) }, { c: 'shirt', d: taper(waist, p.h, 5, 5.3) },
    ...near.s, { c: 'shorts', d: taper(p.h, mix(p.h, p.s, 0.14), 6, 5.5) },
    ...(hit.has('glute') ? [{ c: 'hit' as Paint, d: lat ? dot(add(p.h, up, -2), 4, 3.4) : taper(back(2.4), add(back(1.6), unit(p.h, near.knee), 4), 3.6, 2.8) }] : []),
    ...(hit.has('core') ? [{ c: 'hit' as Paint, d: taper(add(mix(p.h, p.s, 0.25), front, lat ? 0 : 1.6), add(mix(p.h, p.s, 0.6), front, lat ? 0 : 1.8), 2.9, 3.1) }] : []),
    ...(hit.has('back') ? [{ c: 'hit' as Paint, d: taper(add(mix(p.h, p.s, 0.5), front, -2.4), add(mix(p.h, p.s, 0.85), front, -2.6), 2.2, 2.9) }] : []),
    ...(hit.has('chest') ? [{ c: 'hit' as Paint, d: taper(add(mix(p.h, p.s, 0.66), front, 2.6), add(mix(p.h, p.s, 0.82), front, 2.8), 2.3, 2.6) }] : []),
    ...head(hd, nk, lat), ...aN.s,
    ...(hit.has('shoulder') ? [{ c: 'hit' as Paint, d: dot(add(p.s, up, -2), 3) }] : []),
  ]
  if (kit === 'band') {
    const b = (...l: P[]): Shape => ({ c: 'band', d: line(...l), w: 1.7 })
    if (ex.id === 'abduct') { const a = mix(near.knee, near.foot, 0.82), c = mix(far.knee, far.foot, 0.82), u = unit(near.knee, near.foot), v: P = [-u[1] * 2.6, u[0] * 2.6]; out.push(b(add(a, v, -1), add(a, v), c), b(add(a, v, -1), add(c, [3, 0]))) }
    if (ex.id === 'squat') { const u = unit(p.h, near.knee), k = mix(p.h, near.knee, 0.8), v: P = [-u[1] * 4.2, u[0] * 4.2]; out.push({ ...b(add(k, v, -1), add(k, v)), w: 2.6 }) }
    if (ex.id === 'row' || ex.id === 'press') out.push(b(aN.hand, [near.foot[0] + 2, GROUND]))
    if (ex.id === 'rot') out.push(b(aN.hand, [ex.wall ?? 90, aN.hand[1]]))
  }
  return out
}

/** Becken von vorn auf einer Stufe oder einem Klotz: Standbein links im Bild, die andere Seite senkt und hebt sich */
function frontBody(p: FrontPose, kit: Kit | null, glow: boolean): Shape[] {
  const L: P = [52, 37], R: P = [66.5, 37 + p.drop], m: P = [59.2, (L[1] + R[1]) / 2], S: P = [59.2 - p.drop * 0.3, m[1] - 24]
  const limb = (h: P, k: P, f: P, far: boolean): Shape[] => [
    { c: far ? 'skin2' : 'skin', d: taper(k, mix(k, f, 0.32), 3.5, 3.7) }, { c: far ? 'skin2' : 'skin', d: taper(mix(k, f, 0.32), f, 3.7, 2.2) }, { c: far ? 'skin2' : 'skin', d: taper(h, k, 5.4, 3.6) },
    { c: far ? 'shorts2' : 'shorts', d: taper(h, mix(h, k, 0.6), 6.2, 5.3) },
    { c: far ? 'shoe2' : 'shoe', d: box(f[0] - 3.4, f[1] - 1.8, 6.8, 5.2, 2.2) }, { c: 'sole', d: line([f[0] - 2.8, f[1] + 3.2], [f[0] + 2.8, f[1] + 3.2]), w: 1.2 },
  ]
  const side = (k: 1 | -1): Shape[] => { const a: P = [S[0] + k * 9.5, S[1] + 2], e: P = [a[0] + k * 6.5, a[1] + 10], h: P = [m[0] + k * 10.5, m[1] - 3]; return [{ c: 'skin', d: taper(a, e, 3.1, 2.4) }, { c: 'skin', d: taper(e, h, 2.4, 1.7) }, { c: 'shirt', d: taper(a, mix(a, e, 0.52), 3.9, 3.3) }] }
  const y = 69.5, foot: P = [51.5, y - 3.6]
  return [
    { c: kit === 'blocks' ? 'block' : 'block2', d: kit === 'blocks' ? box(41, y, 18, 8) : box(30, y, 29, 8.5, 0.6) },
    ...limb(R, [R[0] + 0.8, R[1] + 16], [R[0], R[1] + 31.5], true), ...limb(L, [51.6, 52], foot, false),
    { c: 'skin', d: taper(S, [S[0], S[1] - 6], 2.8, 2.6) },
    { c: 'shirt', d: taper([S[0] - 7.5, S[1] + 2.4], [S[0] + 7.5, S[1] + 2.4], 4, 4) }, { c: 'shirt', d: taper([S[0], S[1] + 6], [m[0], m[1] - 6], 9.8, 7.4) },
    { c: 'shorts', d: taper(add(L, [0.5, -1.6]), add(R, [-0.5, -1.6]), 5.6, 5.6) },
    ...(glow ? [{ c: 'hit' as Paint, d: taper([L[0] - 2.6, L[1] - 4], [L[0] - 2.4, L[1] + 3], 2.5, 2.9) }] : []),
    { c: 'band', d: line([L[0] - 7, L[1] - 7 - p.drop * 0.5], [R[0] + 7, R[1] - 7 + p.drop * 0.5]), w: 1.2 },
    ...side(-1), ...side(1), ...head([S[0], S[1] - 11.5], [0, -1], true),
  ]
}

/** Fuß von nah, mit Wade, Knöchel, Gewölbe und Zehen */
function foot(p: FootPose, kit: Kit | null, glow: boolean): Shape[] {
  const arch = p.arch ?? 0, heel = ((p.heel ?? 0) * Math.PI) / 180, tip = ((p.tip ?? 0) * Math.PI) / 180, B: P = [82 - arch * 4, 75], H: P = [30, 75]
  const turn = (q: P, c: P, w: number): P => add(c, rot([q[0] - c[0], q[1] - c[1]], w))
  const at = (x: number, y: number): P => turn(turn([x, y], B, heel), H, -tip), t = (x: number, y: number) => pt(at(x, y))
  const root = (dy: number): P => turn([B[0] - 2, B[1] - dy], H, -tip)
  const toe = (dy: number, len: number, deg: number, r: number): { s: string; nail: P } => { const w = -((deg * Math.PI) / 180) - tip, a = root(dy), e = add(a, rot([len, 0], w)), m = add(mix(a, e, 0.55), rot([0, -0.8], w)); return { s: taper(a, m, r + 0.5, r) + taper(m, e, r, r * 0.86), nail: add(e, rot([1.1, -r * 0.5], w)) } }
  const an = at(40, 44), knee: P = [an[0] - 1 + heel * 6, -18], calf = mix(an, knee, 0.62), big = toe(4, 17, p.big ?? 0, 3.9), small = toe(4.6, 14, p.toes ?? 0, 2.9), mid = toe(4.4, 15.5, p.toes ?? 0, 3.1)
  const sole = 74.6 - arch * 9.5
  return [
    { c: 'skin2', d: small.s }, { c: 'skin2', d: mid.s },
    { c: 'skin', d: taper(calf, an, 12.4, 8.4) }, { c: 'skin', d: taper(knee, calf, 11, 12.4) },
    ...(glow && p.heel != null ? [{ c: 'hit' as Paint, d: taper(add(calf, [-5, -2]), add(mix(calf, an, 0.55), [-4, 0]), 5, 2.6) }] : []),
    { c: 'skin', d: `M${t(31, 42)}Q${t(30, 56)} ${t(26.5, 63)}Q${t(23.5, 74.8)} ${t(33, 75)}Q${t(41, 75.4)} ${t(47, sole + 2.2)}Q${t(57, sole - 1.6)} ${t(67, sole + 1.6)}Q${t(74, 75.6)} ${t(B[0], 75)}Q${t(B[0] + 5.5, 73)} ${t(B[0] + 1, 66.6)}Q${t(64, 58 - arch * 4)} ${t(54, 48 - arch * 1.5)}Q${t(49, 44)} ${t(49, 40)}Z` },
    { c: 'soft', d: `M${t(46, sole + 0.5)}Q${t(57, sole - 4)} ${t(68, sole + 0.8)}`, w: 1.1 },
    { c: 'soft', d: `M${t(36, 54)}Q${t(40, 50)} ${t(44, 54.5)}`, w: 1.2 },
    ...(glow && p.arch != null && p.heel == null && p.tip == null ? [{ c: 'hit' as Paint, d: taper(at(48, sole - 3.4), at(68, sole - 2.6), 2.6, 2.4) }] : []),
    ...(glow && p.tip != null ? [{ c: 'hit' as Paint, d: taper(add(calf, [8, 4]), add(mix(calf, an, 0.7), [5, 0]), 3.2, 2.1) }] : []),
    { c: 'skin', d: big.s }, { c: 'nail', d: dot(big.nail, 1.7, 1.2) },
    ...(kit === 'blocks' ? [{ c: 'block' as Paint, d: box(an[0] - 9, an[1] - 13, 17, 11) }] : []),
  ]
}

/** Alle Formen einer Übung bei Anteil t (0 = Anfang, 1 = Endhaltung), hinten zuerst; die Zahl der Formen ist für jedes t gleich */
export function figure(ex: Exercise, t: number, o: { kit?: Kit | null; glow?: boolean; swap?: boolean } = {}): Shape[] {
  const kit = o.kit ?? null, glow = o.glow ?? true
  if (ex.foot) { const [a, b] = ex.foot; return foot({ ...(a.arch != null || b.arch != null ? { arch: num(a.arch, b.arch, t) } : {}), ...(b.heel != null ? { heel: num(a.heel, b.heel, t) } : {}), ...(b.tip != null ? { tip: num(a.tip, b.tip, t) } : {}), big: num(a.big, b.big, t), toes: num(a.toes, b.toes, t) }, kit, glow) }
  if (ex.front) return frontBody({ drop: num(ex.front[0].drop, ex.front[1].drop, t) }, kit, glow)
  // „Seite wechseln“: im zweiten Durchgang arbeiten die anderen beiden
  const b = o.swap && ex.alt ? { ...ex.a, f2: ex.b.f1[0] === ex.a.f1[0] ? ex.a.f2 : ex.b.f1, a1: ex.b.a2 ?? ex.b.a1 } : ex.b
  const p = between(ex.a, b, t)
  const up = kit === 'cushion' && ex.id === 'balance' ? 4 : 0
  const q: Pose = up ? { ...p, h: [p.h[0], p.h[1] - up], s: [p.s[0], p.s[1] - up], f1: [p.f1[0], p.f1[1] - up], f2: [p.f2[0], p.f2[1] - up], a1: [p.a1[0], p.a1[1] - up], a2: p.a2 && [p.a2[0], p.a2[1] - up], hd: p.hd && [p.hd[0], p.hd[1] - up] } : p
  return [...(up ? [{ c: 'pad' as Paint, d: dot([62, 75], 15, 3.6) }, { c: 'pad2' as Paint, d: dot([62, 73.6], 13, 2) }] : []), ...body(q, ex, kit, glow)]
}
/** liegt, kniet oder stützt: dann mit Matte */
export const onMat = (ex: Exercise) => !ex.foot && !ex.front && ex.b.h[1] > 52 && !['squat', 'wallsit'].includes(ex.id)

/** Lauf der Bewegung: hin, halten, zurück, kurz warten (Sekunden) */
const BEAT = [1.5, 0.7, 1.5, 0.4], LOOP = BEAT.reduce((a, b) => a + b, 0)
const ease = (x: number) => x * x * (3 - 2 * x)
export function phase(sec: number): { t: number; swap: boolean } {
  const x = sec % LOOP, swap = Math.floor(sec / LOOP) % 2 === 1
  return { swap, t: x < BEAT[0] ? ease(x / BEAT[0]) : x < BEAT[0] + BEAT[1] ? 1 : x < LOOP - BEAT[3] ? 1 - ease((x - BEAT[0] - BEAT[1]) / BEAT[2]) : 0 }
}
