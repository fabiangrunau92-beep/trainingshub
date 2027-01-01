/**
 * Stabi- und Mobility-Routinen: genau 15 Minuten ohne Geräte = 18 Abschnitte à 50 s (10 s Wechsel + 40 s Übung).
 * Aufbau: 4 Abschnitte Beweglichkeit, 5 Abschnitte Kräftigung × 2 Runden, 4 Abschnitte Dehnen. Übungen je Seite zählen doppelt.
 * Auswahl:
 *  Knie: Hüfte und Oberschenkel gemeinsam kräftigen (Leitlinie Willy 2019, JOSPT, patellofemoraler Schmerz).
 *  Hüfte: Hüftbeuger unter 120 s je Übung dehnen (Konrad 2021: bis dahin kein Leistungsverlust), dazu Gesäß und Rumpf.
 *  Schulter: Außenrotatoren und Schulterblatt, höchstens 5 Übungen, 2–3-mal pro Woche (Übersicht 2022, 10.3390/ejihpe12060044).
 */
import type { Activity } from './biometricsEngine'
import { addDaysIso } from './biometricsEngine'

export type Focus = 'knee' | 'hip' | 'shoulder'
export type Part = 'mob' | 'str' | 'flex'
type P = [number, number]
/** Körperhaltung von der Seite: Hüfte, Schulter, Füße, Hände; Knie und Ellbogen werden berechnet (Beugerichtung ±1) */
export interface Pose {
  h: P
  s: P
  f1: P
  f2: P
  a1: P
  a2?: P
  k1?: 1 | -1
  k2?: 1 | -1
  e1?: 1 | -1
  e2?: 1 | -1
  /** Kopf, sonst in Verlängerung des Rumpfs */
  hd?: P
}
export interface Exercise {
  id: string
  name: string
  how: string
  part: Part
  focus: Focus[]
  /** je Seite ein Abschnitt */
  sided?: boolean
  /** gehört bei diesem Schwerpunkt immer dazu */
  must?: Focus
  a: Pose
  b: Pose
  /** Wand bei x */
  wall?: number
}

export const FOCUS: Record<Focus, { t: string; sport: string; why: string }> = {
  knee: { t: 'Knie', sport: 'Laufen', why: 'Kräftigt Hüfte und Oberschenkel. Diese Kombination empfiehlt eine Leitlinie bei Schmerzen rund um die Kniescheibe.' },
  hip: { t: 'Hüfte', sport: 'Radfahren', why: 'Dehnt die Hüftbeuger, die beim Sitzen auf dem Rad kurz bleiben, und kräftigt Gesäß und Rumpf als Gegenspieler.' },
  shoulder: { t: 'Schulter', sport: 'Schwimmen', why: 'Kräftigt Schulterblatt und Außenrotatoren und öffnet die Brust. Das gleicht den einseitigen Armzug aus.' },
}
export const PART: Record<Part, string> = { mob: 'Beweglichkeit', str: 'Kräftigung', flex: 'Dehnen' }

const stand: Pose = { h: [58, 40], s: [58, 14], f1: [60, 74], f2: [57, 74], a1: [59, 37], a2: [57, 37] }
const four: Pose = { h: [44, 57], s: [70, 52], f1: [27, 73], f2: [27, 73], a1: [71, 74], a2: [69, 74], k1: -1, k2: -1, hd: [79, 51] }
const back: Pose = { h: [60, 71], s: [34, 71], f1: [80, 74], f2: [82, 74], a1: [57, 73], a2: [57, 73], k1: -1, k2: -1, hd: [25, 70] }
const prone: Pose = { h: [54, 71], s: [80, 69], f1: [20, 73], f2: [20, 73], a1: [103, 72], a2: [103, 72], hd: [89, 67] }

export const EXERCISES: Exercise[] = [
  // Beweglichkeit
  { id: 'cat', name: 'Katze und Kuh', how: 'Im Vierfüßlerstand den Rücken langsam rund machen, dann ins leichte Hohlkreuz sinken.', part: 'mob', focus: ['knee', 'hip', 'shoulder'], a: { ...four, h: [44, 58], s: [70, 53], hd: [79, 48] }, b: { ...four, h: [45, 55], s: [69, 50], hd: [76, 57] } },
  { id: 'swing', name: 'Beinpendel', how: 'Seitlich an der Wand abstützen und ein Bein locker vor und zurück schwingen, der Rumpf bleibt ruhig.', part: 'mob', focus: ['knee', 'hip'], sided: true, a: { ...stand, f1: [82, 63] }, b: { ...stand, f1: [38, 66] } },
  { id: 'ankle', name: 'Knie zur Wand', how: 'Kleiner Schritt vor der Wand, das vordere Knie zur Wand schieben. Die Ferse bleibt am Boden.', part: 'mob', focus: ['knee'], sided: true, wall: 88, a: { h: [54, 42], s: [58, 16], f1: [70, 74], f2: [38, 74], a1: [86, 26], a2: [86, 24], e1: 1, e2: 1 }, b: { h: [63, 44], s: [68, 18], f1: [70, 74], f2: [38, 74], a1: [86, 26], a2: [86, 24], e1: 1, e2: 1 } },
  { id: 'circle', name: 'Hüftkreisen', how: 'Im Vierfüßlerstand ein Knie zur Seite heben und große, langsame Kreise ziehen.', part: 'mob', focus: ['hip'], sided: true, a: four, b: { ...four, f1: [22, 60] } },
  { id: 'open', name: 'Oberkörper aufdrehen', how: 'Im Vierfüßlerstand einen Arm zur Decke führen und dem Arm nachschauen, dann unter dem Körper durchgreifen.', part: 'mob', focus: ['hip', 'shoulder'], sided: true, a: { ...four, a1: [58, 70] }, b: { ...four, a1: [70, 30], hd: [79, 47] } },
  { id: 'arms', name: 'Armkreisen', how: 'Im Stand große Kreise rückwärts, langsam und so weit es ohne Schmerz geht.', part: 'mob', focus: ['shoulder'], a: { ...stand, a1: [80, 14], a2: [36, 14] }, b: { ...stand, a1: [62, -7], a2: [54, 37] } },
  { id: 'wallslide', name: 'Arme an der Wand hochschieben', how: 'Unterarme an die Wand legen und langsam nach oben schieben, die Schultern bleiben tief.', part: 'mob', focus: ['shoulder'], wall: 78, a: { ...stand, a1: [76, 14], a2: [76, 16] }, b: { ...stand, a1: [76, 2], a2: [76, 4] } },
  // Kräftigung
  { id: 'abduct', name: 'Seitliches Beinheben', how: 'Auf der Seite liegen, das obere Bein gestreckt heben und langsam senken. Die Zehen zeigen nach vorn.', part: 'str', focus: ['knee'], must: 'knee', sided: true, a: { h: [58, 69], s: [32, 66], f1: [92, 68], f2: [92, 73], a1: [36, 74], a2: [22, 73], hd: [23, 63] }, b: { h: [58, 69], s: [32, 66], f1: [87, 51], f2: [92, 73], a1: [36, 74], a2: [22, 73], hd: [23, 63] } },
  { id: 'bridge', name: 'Brücke', how: 'Auf dem Rücken die Hüfte heben, bis Knie, Hüfte und Schulter eine Linie bilden. Oben kurz halten.', part: 'str', focus: ['knee', 'hip'], a: back, b: { ...back, h: [59, 59], a1: [57, 74], a2: [57, 74] } },
  { id: 'bridge1', name: 'Einbeinige Brücke', how: 'Wie die Brücke, aber ein Bein bleibt gestreckt in der Luft. Das Becken bleibt gerade.', part: 'str', focus: ['hip', 'knee'], must: 'hip', sided: true, a: { ...back, f1: [90, 58] }, b: { ...back, h: [59, 59], a1: [57, 74], a2: [57, 74], f1: [89, 45] } },
  { id: 'squat', name: 'Langsame Kniebeuge', how: '3 Sekunden runter, 1 Sekunde hoch. Nur so tief, wie das Knie schmerzfrei bleibt.', part: 'str', focus: ['knee'], a: { ...stand, a1: [76, 24], a2: [76, 26] }, b: { h: [44, 56], s: [58, 34], f1: [60, 74], f2: [57, 74], a1: [80, 36], a2: [80, 38] } },
  { id: 'wallsit', name: 'Wandsitz', how: 'Mit dem Rücken an der Wand sitzen und halten. Bei Druck hinter der Kniescheibe höher bleiben.', part: 'str', focus: ['knee'], wall: 40, a: { h: [45, 55], s: [45, 29], f1: [62, 74], f2: [60, 74], a1: [60, 53], a2: [58, 53] }, b: { h: [45, 57], s: [45, 31], f1: [62, 74], f2: [60, 74], a1: [60, 55], a2: [58, 55] } },
  { id: 'lunge', name: 'Ausfallschritt rückwärts', how: 'Ein Bein nach hinten setzen, senkrecht absinken und wieder hochdrücken. Das vordere Knie zeigt über den Fuß.', part: 'str', focus: ['knee', 'hip'], sided: true, a: stand, b: { h: [52, 54], s: [54, 28], f1: [66, 74], f2: [27, 73], a1: [56, 51], a2: [54, 51] } },
  { id: 'single', name: 'Kleine einbeinige Kniebeuge', how: 'Auf einem Bein stehen und ein kleines Stück beugen. Das Knie bleibt über dem Fuß und knickt nicht nach innen.', part: 'str', focus: ['knee'], sided: true, a: { ...stand, f2: [44, 64], a1: [77, 26], a2: [77, 28] }, b: { h: [51, 47], s: [60, 23], f1: [60, 74], f2: [34, 70], a1: [81, 31], a2: [81, 33] } },
  { id: 'side', name: 'Seitstütz', how: 'Auf dem Unterarm seitlich stützen, Hüfte hoch. Leichter: die Knie am Boden lassen.', part: 'str', focus: ['knee', 'hip', 'shoulder'], sided: true, a: { h: [56, 62], s: [32, 58], f1: [88, 72], f2: [88, 73], a1: [44, 74], a2: [52, 59], e1: 1, hd: [24, 54] }, b: { h: [56, 60], s: [32, 57], f1: [88, 72], f2: [88, 73], a1: [44, 74], a2: [52, 57], e1: 1, hd: [24, 53] } },
  { id: 'plank', name: 'Unterarmstütz', how: 'Körper als gerade Linie halten, Bauch und Gesäß fest, ruhig weiteratmen.', part: 'str', focus: ['hip', 'shoulder'], a: { h: [54, 61], s: [80, 62], f1: [22, 72], f2: [21, 73], a1: [91, 74], a2: [90, 74], hd: [89, 60], e1: 1, e2: 1 }, b: { h: [54, 60], s: [80, 61], f1: [22, 72], f2: [21, 73], a1: [91, 74], a2: [90, 74], hd: [89, 59], e1: 1, e2: 1 } },
  { id: 'bird', name: 'Arm und Bein diagonal strecken', how: 'Im Vierfüßlerstand gegenüber Arm und Bein strecken, kurz halten, Seite wechseln. Das Becken bleibt ruhig.', part: 'str', focus: ['hip', 'shoulder'], a: four, b: { ...four, f1: [11, 53], a2: [92, 47] } },
  { id: 'bug', name: 'Käfer', how: 'Auf dem Rücken gegenüber Arm und Bein langsam strecken und zurückholen. Der untere Rücken bleibt am Boden.', part: 'str', focus: ['hip'], a: { ...back, f1: [78, 55], f2: [77, 54], a1: [36, 49], a2: [34, 49] }, b: { ...back, f1: [92, 65], f2: [77, 54], a1: [36, 49], a2: [14, 60] } },
  { id: 'kneeup', name: 'Knie hoch und halten', how: 'Auf einem Bein stehen, das andere Knie über Hüfthöhe ziehen und ohne Hände oben halten.', part: 'str', focus: ['hip'], sided: true, a: { ...stand, f1: [68, 58] }, b: { ...stand, f1: [72, 51] } },
  { id: 'scap', name: 'Schulterblatt-Stütz', how: 'Im Liegestütz mit gestreckten Armen nur die Schulterblätter zusammen- und auseinanderschieben. Leichter auf den Knien.', part: 'str', focus: ['shoulder'], must: 'shoulder', a: { h: [55, 59], s: [80, 53], f1: [23, 72], f2: [22, 73], a1: [81, 74], a2: [79, 74], hd: [89, 51] }, b: { h: [55, 58], s: [80, 50], f1: [23, 72], f2: [22, 73], a1: [81, 74], a2: [79, 74], hd: [89, 49] } },
  { id: 'y', name: 'Y-Heben in Bauchlage', how: 'Auf dem Bauch die Arme schräg nach vorn strecken, Daumen nach oben, und langsam anheben.', part: 'str', focus: ['shoulder'], a: prone, b: { ...prone, s: [80, 66], a1: [101, 57], a2: [101, 59], hd: [89, 64] } },
  { id: 'w', name: 'W-Ziehen in Bauchlage', how: 'Auf dem Bauch die Arme anheben, die Ellbogen nach hinten unten ziehen und die Schulterblätter zusammendrücken.', part: 'str', focus: ['shoulder'], a: { ...prone, a1: [100, 66], a2: [100, 67] }, b: { ...prone, s: [80, 66], a1: [87, 58], a2: [87, 59], hd: [89, 63], e1: 1, e2: 1 } },
  { id: 'rot', name: 'Außenrotation gegen die Wand', how: 'Seitlich zur Wand stehen, Ellbogen am Körper 90 Grad gebeugt. Den Handrücken fest gegen die Wand drücken und halten.', part: 'str', focus: ['shoulder'], sided: true, wall: 74, a: { ...stand, a1: [72, 26] }, b: { ...stand, a1: [73, 25] } },
  // Dehnen
  { id: 'hipflex', name: 'Hüftbeuger im Kniestand', how: 'Hinteres Knie am Boden, Gesäß anspannen und das Becken nach vorn schieben, bis es vorn in der Leiste zieht.', part: 'flex', focus: ['hip', 'knee'], must: 'hip', sided: true, a: { h: [54, 56], s: [54, 30], f1: [70, 74], f2: [30, 73], a1: [68, 54], a2: [67, 54] }, b: { h: [60, 58], s: [58, 32], f1: [70, 74], f2: [30, 73], a1: [73, 55], a2: [72, 55] } },
  { id: 'quad', name: 'Oberschenkel vorn', how: 'Im Stand die Ferse zum Gesäß ziehen, die Knie bleiben nebeneinander, die Hüfte bleibt gestreckt.', part: 'flex', focus: ['knee', 'hip'], sided: true, a: { ...stand, f2: [46, 49], a2: [46, 34], a1: [76, 28], k2: -1 }, b: { ...stand, f2: [47, 45], a2: [47, 33], a1: [76, 28], k2: -1 } },
  { id: 'calf', name: 'Wade an der Wand', how: 'Hinteres Bein strecken, die Ferse in den Boden drücken und die Hüfte nach vorn schieben.', part: 'flex', focus: ['knee'], sided: true, wall: 88, a: { h: [56, 45], s: [66, 21], f1: [70, 74], f2: [36, 74], a1: [86, 24], a2: [86, 22] }, b: { h: [59, 46], s: [69, 22], f1: [70, 74], f2: [36, 74], a1: [86, 24], a2: [86, 22] } },
  { id: 'glute', name: 'Gesäß im Liegen', how: 'Auf dem Rücken einen Knöchel auf das andere Knie legen und das untere Bein heranziehen.', part: 'flex', focus: ['knee', 'hip'], sided: true, a: { ...back, f1: [76, 60], f2: [78, 54], a1: [55, 62], a2: [56, 62] }, b: { ...back, f1: [69, 57], f2: [70, 48], a1: [51, 58], a2: [52, 58] } },
  { id: 'ham', name: 'Oberschenkel hinten im Liegen', how: 'Auf dem Rücken ein Bein mit beiden Händen fassen und fast gestreckt zu dir ziehen.', part: 'flex', focus: ['hip'], sided: true, a: { ...back, f1: [76, 42], a1: [55, 61], a2: [55, 61] }, b: { ...back, f1: [63, 38], a1: [51, 58], a2: [51, 58] } },
  { id: 'pec', name: 'Brust an der Wand', how: 'Unterarm auf Schulterhöhe an Wand oder Türrahmen legen und den Körper sanft wegdrehen.', part: 'flex', focus: ['shoulder'], must: 'shoulder', sided: true, wall: 40, a: { ...stand, a1: [42, 8] }, b: { ...stand, s: [61, 14], h: [60, 40], a1: [42, 8] } },
  { id: 'cross', name: 'Schulter hinten', how: 'Einen Arm quer vor die Brust legen und mit dem anderen sanft heranziehen. Die Schulter bleibt tief.', part: 'flex', focus: ['shoulder'], sided: true, a: { ...stand, a1: [78, 20], a2: [72, 18] }, b: { ...stand, a1: [76, 15], a2: [70, 14] } },
  { id: 'child', name: 'Kindhaltung', how: 'Gesäß auf die Fersen, Arme weit nach vorn und ruhig in den Rücken atmen.', part: 'flex', focus: ['shoulder', 'hip'], a: { h: [38, 61], s: [62, 66], f1: [33, 73], f2: [33, 73], a1: [84, 73], a2: [83, 73], k1: -1, k2: -1, hd: [71, 70] }, b: { h: [36, 61], s: [60, 67], f1: [31, 73], f2: [31, 73], a1: [82, 73], a2: [81, 73], k1: -1, k2: -1, hd: [69, 71] } },
  { id: 'thread', name: 'Arm unter dem Körper durchschieben', how: 'Im Vierfüßlerstand einen Arm unter dem Körper durchschieben und die Schulter ablegen.', part: 'flex', focus: ['shoulder'], sided: true, a: { ...four, s: [68, 60], a1: [52, 72], hd: [77, 64] }, b: { ...four, s: [67, 65], a1: [46, 72], hd: [76, 69] } },
]

export interface Step {
  ex: Exercise
  side: 'links' | 'rechts' | null
  round: 1 | 2 | null
}
export const PREP = 10
export const WORK = 40
export const STEP = PREP + WORK

const cost = (e: Exercise) => (e.sided ? 2 : 1)

/** feste Zufallsreihenfolge: gleiche Nummer = gleiche Routine */
function shuffle<T>(list: T[], seed: number): T[] {
  const out = [...list]
  let x = (seed * 2654435761 + 12345) >>> 0
  for (let i = out.length - 1; i > 0; i--) {
    x = (Math.imul(x, 1664525) + 1013904223) >>> 0
    const j = Math.floor((x / 4294967296) * (i + 1))
    ;[out[i], out[j]] = [out[j], out[i]]
  }
  return out
}

/** erste Auswahl aus der Liste, die genau n Abschnitte füllt */
function fill(list: Exercise[], n: number): Exercise[] | null {
  if (n === 0) return []
  for (let i = 0; i < list.length; i++) {
    if (cost(list[i]) > n) continue
    const rest = fill(list.slice(i + 1), n - cost(list[i]))
    if (rest) return [list[i], ...rest]
  }
  return null
}

function pick(focus: Focus, part: Part, n: number, seed: number): Exercise[] {
  const pool = EXERCISES.filter((e) => e.part === part && e.focus.includes(focus))
  const must = pool.filter((e) => e.must === focus)
  const rest = shuffle(pool.filter((e) => e.must !== focus), seed)
  return [...must, ...fill(rest, n - must.reduce((s, e) => s + cost(e), 0))!]
}

export interface Routine {
  mob: Exercise[]
  str: Exercise[]
  flex: Exercise[]
  steps: Step[]
}

export function routine(focus: Focus, seed: number): Routine {
  const mob = pick(focus, 'mob', 4, seed)
  const str = pick(focus, 'str', 5, seed + 1)
  const flex = pick(focus, 'flex', 4, seed + 2)
  const steps = (l: Exercise[], round: Step['round']): Step[] => l.flatMap((ex) => (ex.sided ? (['links', 'rechts'] as const) : [null]).map((side) => ({ ex, side, round })))
  return { mob, str, flex, steps: [...steps(mob, null), ...steps(str, 1), ...steps(str, 2), ...steps(flex, null)] }
}

/** Schwerpunkt nach der Sportart mit der meisten Zeit in 28 Tagen */
export function mainFocus(acts: Activity[], end: string): Focus | null {
  const from = addDaysIso(end, -28)
  const t: Record<Focus, number> = { knee: 0, hip: 0, shoulder: 0 }
  for (const a of acts) {
    if (a.date <= from || a.date > end) continue
    const f = /Run$/i.test(a.type) ? 'knee' : /Ride$/i.test(a.type) ? 'hip' : /Swim$/i.test(a.type) ? 'shoulder' : null
    if (f) t[f] += a.durationSec ?? 0
  }
  const best = (Object.keys(t) as Focus[]).sort((a, b) => t[b] - t[a])[0]
  return t[best] > 0 ? best : null
}

/* ------------------------------ Figur ------------------------------ */

/** Gelenk zwischen a und c bei festen Längen; bend = Seite, zu der es ausweicht */
function joint(a: P, c: P, l: number, bend: 1 | -1): { j: P; end: P } {
  const dist = Math.hypot(c[0] - a[0], c[1] - a[1])
  const d = Math.max(1, Math.min(dist, 2 * l - 0.05))
  const th = Math.atan2(c[1] - a[1], c[0] - a[0])
  const al = Math.acos(d / (2 * l)) * bend
  return { j: [a[0] + l * Math.cos(th + al), a[1] + l * Math.sin(th + al)], end: [a[0] + d * Math.cos(th), a[1] + d * Math.sin(th)] }
}

/** Linienzüge der Haltung: [hinteres Bein, hinterer Arm, Rumpf, vorderes Bein, vorderer Arm] und Kopf */
export function skeleton(p: Pose): { lines: P[][]; head: P } {
  const leg = (f: P, b: 1 | -1 = -1) => {
    const q = joint(p.h, f, 17, b)
    return [p.h, q.j, q.end]
  }
  const arm = (a: P, b: 1 | -1 = 1) => {
    const q = joint(p.s, a, 11.5, b)
    return [p.s, q.j, q.end]
  }
  const tl = Math.hypot(p.s[0] - p.h[0], p.s[1] - p.h[1])
  const head: P = p.hd ?? [p.s[0] + ((p.s[0] - p.h[0]) / tl) * 9, p.s[1] + ((p.s[1] - p.h[1]) / tl) * 9]
  return { lines: [leg(p.f2, p.k2), arm(p.a2 ?? p.a1, p.e2), [p.h, p.s], leg(p.f1, p.k1), arm(p.a1, p.e1)], head }
}
