/**
 * Feste Haltungen für Lumo, von vorn (p) und von der Seite (q). Jede Haltung ist ein Standbild: Arme und Beine je zwei Winkel (siehe nerdArt),
 * dazu Neigung, Gesicht und höchstens ein Gegenstand. Kleidung und Hintergrund gehören zur Szene, nicht zur Haltung. Auswahl passend zu Szene und Stimmung, zuletzt gezeigte zuletzt.
 */
import type { ArmPose, Face, LegPose } from './nerdArt'
import type { KitId } from './kits'
import type { PropRef } from './nerdProps'
import type { RoomId } from './rooms'
import type { SideArm, SideLeg, SideSpec } from './sideArt'

export type PoseTag = 'run' | 'ride' | 'gym' | 'walk' | 'water' | 'winter' | 'indoor' | 'treadmill' | 'yoga' | 'rest' | 'bed' | 'sofa' | 'lie' | 'lab' | 'desk' | 'food' | 'travel' | 'party' | 'win' | 'faith' | 'sick' | 'happy' | 'calm' | 'cheer' | 'think' | 'tired' | 'sleepy'

export interface Pose {
  id: string
  tags: readonly PoseTag[]
  arms: [ArmPose, ArmPose]
  legs?: [LegPose, LegPose]
  /** Oberkörper neigen, Kopf neigen, ganze Figur drehen (Grad), Abstand vom Boden */
  lean?: number
  tilt?: number
  rot?: number
  air?: number
  face?: Face
  props?: readonly PropRef[]
  /** von der Seite gezeichnet (sideArt), Arme und Beine stehen dann hier */
  side?: SideSpec
  /** Kleidung und Hintergrund der Szene */
  kit?: KitId
  room?: RoomId
}

/* Arme */
const hang: ArmPose = [14, 6]
const hip: ArmPose = [52, -48]
const up: ArmPose = [148, 170]
const wide: ArmPose = [92, 92]
const flex: ArmPose = [88, 176]
const carry: ArmPose = [24, 96]
const lift: ArmPose = [62, 150]
const cross: ArmPose = [22, -88, 'front']
const chin: ArmPose = [34, -152, 'top']
const wave: ArmPose = [112, 162]
const sky: ArmPose = [140, 158]
const bar: ArmPose = [72, 172]
/* Beine */
const run: [LegPose, LegPose] = [[24, 78, 1, 0.9, 40], [30, -4]]
const step: [LegPose, LegPose] = [[4, 0], [26, 2, 0.8, 0.9]]
const squat: [LegPose, LegPose] = [[66, -8], [66, -8]]
const spread: [LegPose, LegPose] = [[22, 14], [22, 14]]
const jump: [LegPose, LegPose] = [[34, 62, 1, 1, 20], [34, 62, 1, 1, 20]]
const sit: [LegPose, LegPose] = [[14, 2, 0.45], [14, 2, 0.45]]
const lotus: [LegPose, LegPose] = [[82, -84], [82, -84]]
const kick: [LegPose, LegPose] = [[4, 0], [76, 70, 1, 1, 30]]
const tree: [LegPose, LegPose] = [[0, 0], [62, -74]]

const p = (id: string, tags: string, L: ArmPose, R: ArmPose, o: Omit<Pose, 'id' | 'tags' | 'arms'> = {}): Pose => ({ id, tags: tags.split(' ') as PoseTag[], arms: [L, R], ...o })

/** Haltung von der Seite, Blick nach rechts; Arme und Beine: hinten, vorn */
const q = (id: string, tags: string, arms: [SideArm, SideArm], legs: [SideLeg, SideLeg], side: Omit<SideSpec, 'arms' | 'legs'> = {}, o: Omit<Pose, 'id' | 'tags' | 'arms' | 'side'> = {}): Pose => ({ id, tags: tags.split(' ') as PoseTag[], arms: [hang, hang], side: { arms, legs, ...side }, ...o })
const bars: [SideArm, SideArm] = ['hold', 'hold']
const stride: [SideLeg, SideLeg] = [[-24, -92, -78], [56, -12, 12]]
const stride2: [SideLeg, SideLeg] = [[62, -20, 10], [-18, -84, -66]]
const walk: [SideLeg, SideLeg] = [[-16, -34, -24], [22, 6, 8]]
const seat: [SideLeg, SideLeg] = [[84, 4], [78, -4]]
const stand: [SideLeg, SideLeg] = [[6, 0], [-4, -4]]
const lying: [SideLeg, SideLeg] = [[90, 90], [90, 90]]

/** Eine Szene: alle Haltungen darin teilen Kleidung und Hintergrund */
const scene = (kit: KitId, room: RoomId, list: Pose[]): Pose[] => list.map((x) => ({ kit, room, ...x }))

export const POSES: readonly Pose[] = [
  // Draußen auf dem Rad: Trikot und Helm
  ...scene('ride', 'road', [
    q('rennrad', 'ride', bars, bars, { lean: 46, head: 8, scene: 'bike' }),
    q('radlocker', 'ride', bars, bars, { lean: 36, head: 2, scene: 'bike' }, { face: 'happy' }),
    q('radgruss', 'ride', [[94, 108], 'hold'], bars, { lean: 30, head: 2, scene: 'bike' }, { face: 'wink' }),
    q('radtrinken', 'ride tired', ['hold', [52, 142]], bars, { lean: 30, head: 0, scene: 'bike' }, { face: 'bliss', props: ['R:bottle'] }),
    q('radaero', 'ride', bars, bars, { lean: 58, head: 10, scene: 'bike' }, { face: 'grit' }),
    q('radschieben', 'ride tired', bars, walk, { lean: 4, scene: 'push' }),
  ]),
  ...scene('ride', 'pass', [
    q('radpass', 'ride', bars, bars, { lean: 42, head: 6, scene: 'bike' }),
    q('radberg', 'ride', bars, bars, { lean: 38, head: 8, scene: 'climb' }, { face: 'grit' }),
  ]),
  // Rolle und Laufband zu Hause
  ...scene('sport', 'room', [
    q('rolle', 'indoor', bars, bars, { lean: 44, head: 10, scene: 'trainer' }, { face: 'grit' }),
    q('rollelocker', 'indoor', bars, bars, { lean: 34, head: 2, scene: 'trainer' }, { face: 'happy' }),
    q('rolletrinken', 'indoor tired', ['hold', [52, 142]], bars, { lean: 28, head: 0, scene: 'trainer' }, { face: 'bliss', props: ['R:bottle'] }),
    q('rollesieg', 'indoor', [[98, 122], 'hold'], bars, { lean: 24, head: 0, scene: 'trainer' }, { face: 'laugh' }),
    q('laufband', 'treadmill', [[44, 130], [-48, 38]], stride, { lean: 8, scene: 'treadmill' }),
    q('laufbandlocker', 'treadmill', [[-46, 40], [34, 122]], stride2, { lean: 5, scene: 'treadmill' }, { face: 'happy' }),
    q('laufbandgehen', 'treadmill tired', [[26, 42], [-24, -4]], walk, { lean: 2, scene: 'treadmill' }),
  ]),
  // Laufen draußen
  ...scene('sport', 'park', [
    q('joggen', 'run', [[-46, 40], [34, 122]], stride2, { lean: 7 }),
    q('joggenlocker', 'run', [[40, 126], [-44, 42]], stride, { lean: 6 }, { face: 'happy' }),
    q('hundelauf', 'run walk', [[-44, 40], [40, 78]], stride2, { lean: 6, scene: 'dog' }),
    p('dehnen', 'run yoga', hip, [140, -160, 'back'], { legs: spread, lean: -14, face: 'bliss' }),
    p('trinkpause', 'run tired', hip, lift, { props: ['R:bottle'], face: 'bliss' }),
    p('verschnaufen', 'run tired', [34, -8], [34, -8], { legs: spread, lean: 6, tilt: 6, face: 'tired' }),
    p('zeitcheck', 'run', [30, -96, 'front'], hip, { legs: step, tilt: -6, face: 'happy' }),
    p('banane', 'run', hip, lift, { props: ['R:banana'] }),
  ]),
  ...scene('sport', 'track', [
    q('sprint', 'run', [[58, 150], [-58, 34]], stride, { lean: 18, head: 6 }, { face: 'grit' }),
    q('bahnlauf', 'run', [[-50, 36], [46, 138]], stride2, { lean: 12, head: 4 }),
    p('zieleinlauf', 'run win', up, up, { legs: run, face: 'laugh', props: ['ribbon'] }),
    p('stoppuhr', 'run', hip, lift, { props: ['R:stopwatch'] }),
    p('zielfahne', 'run win', hip, wave, { props: ['R:finishflag'], legs: step, face: 'laugh' }),
  ]),
  // Gehen und Wandern
  ...scene('casual', 'park', [
    q('gehen', 'walk calm happy', [[26, 42], [-24, -4]], walk, { lean: 2 }),
    p('spazieren', 'walk calm happy', [20, 4], [22, 30], { legs: step }),
    q('hundespaziergang', 'walk happy', [[-24, 8], [36, 70]], walk, { lean: 2, scene: 'dog' }),
    p('foto', 'walk travel happy', [34, -128, 'top'], [34, 104], { props: ['R:camera'], legs: step }),
    p('karte', 'walk travel', hip, carry, { legs: step, props: ['R:map'], tilt: 6, face: 'think' }),
    p('winken', 'happy walk travel', hip, wave, { tilt: 4 }),
  ]),
  ...scene('casual', 'trail', [
    q('wandern', 'walk travel', [[-20, 6], [40, 84]], walk, { lean: 6, scene: 'hike' }),
    q('weitblick', 'walk travel calm', [[104, 110], [-30, 60]], stand, { lean: 2 }),
  ]),
  // Kraft
  ...scene('sport', 'gym', [
    p('ueberkopf', 'gym', bar, bar, { legs: spread, props: ['barbell'], face: 'grit' }),
    p('kniebeuge', 'gym', [58, 158], [58, 158], { legs: squat, props: ['barbell'], face: 'grit' }),
    p('kreuzheben', 'gym', [16, 0], [16, 0], { legs: spread, props: ['barbellFloor'], face: 'grit' }),
    p('hantelcurl', 'gym', [20, 8], [30, 130], { legs: spread, props: ['L:dumbbell', 'R:dumbbell'] }),
    p('seitheben', 'gym', wide, wide, { legs: spread, props: ['L:dumbbell', 'R:dumbbell'], face: 'grit' }),
    p('schulterdruecken', 'gym', bar, bar, { props: ['L:dumbbell', 'R:dumbbell'] }),
    p('kettlebell', 'gym', hip, [20, 6], { legs: squat, props: ['R:kettlebell'] }),
    p('klimmzug', 'gym', [150, 178], [150, 178], { legs: [[4, 40, 1, 0.9, 20], [4, 40, 1, 0.9, 20]], air: 30, props: ['pullbar'], face: 'grit' }),
    p('doppelbizeps', 'gym', flex, flex, { legs: spread }),
    p('bizeps', 'gym', hip, flex, { legs: step, face: 'wink' }),
    p('medizinball', 'gym', [30, -44, 'front'], [30, -44, 'front'], { legs: squat, props: ['medicine'] }),
    p('protein', 'gym', hip, carry, { props: ['R:shake'], face: 'wink' }),
    p('hanteltuch', 'gym tired', hip, lift, { props: ['R:bottle'], face: 'bliss' }),
    q('liegestuetz', 'gym', [[4, 0], [2, 0]], [[-72, -72, -60], [-72, -72, -60]], { lean: 72, head: 30, scene: 'mat' }, { face: 'grit' }),
    q('boxen', 'gym', [[84, 90], [30, 138]], [[-26, -36, -20], [34, -6]], { lean: 10, scene: 'bag' }, { face: 'grit' }),
    q('rudern', 'gym', bars, bars, { lean: -12, scene: 'rower' }),
  ]),
  // Beweglichkeit
  ...scene('sport', 'studio', [
    p('meditation', 'yoga rest', [46, 24], [46, 24], { legs: lotus, face: 'bliss', props: ['mat'] }),
    p('baum', 'yoga', [150, 184], [150, 184], { legs: tree, face: 'bliss', props: ['mat'] }),
    p('krieger', 'yoga', wide, wide, { legs: [[64, -6], [40, 44, 1, 1, 20]], props: ['mat'] }),
    p('seitbeuge', 'yoga', hip, [150, -170, 'back'], { legs: spread, lean: -18, face: 'bliss', props: ['mat'] }),
    p('band', 'yoga gym', [80, 84], [80, 84], { legs: spread, props: ['band'] }),
    q('bretthalten', 'yoga gym', [[3, 0], [1, 0]], [[-72, -72, -60], [-72, -72, -60]], { lean: 72, head: 50, scene: 'mat' }, { face: 'happy' }),
  ]),
  // Wasser und Schnee
  ...scene('swim', 'pool', [
    q('kraulen', 'water', [[150, 120], [84, 88]], [[-82, -78, -70], [-96, -88, -70]], { lean: 78, head: 24, scene: 'water' }, { face: 'happy' }),
    q('gleiten', 'water', [[96, 92], [90, 90]], [[-88, -88, -70], [-90, -90, -70]], { lean: 84, head: 30, scene: 'water' }, { face: 'bliss' }),
  ]),
  ...scene('winter', 'snow', [
    q('langlauf', 'winter', [[52, 92], [-34, 6]], [[-24, -46, -28], [38, -8]], { lean: 18, head: 6, scene: 'ski' }),
    q('schlittenfahrt', 'winter', bars, bars, { lean: -12, scene: 'sled' }, { face: 'laugh' }),
    p('schneespaziergang', 'winter', [20, 4], [22, 30], { legs: step }),
  ]),
  // Schlafen: Schlafanzug und Schlafmütze, keine Brille
  ...scene('sleep', 'night', [
    q('schlafen', 'bed sleepy', [[88, 92], [84, 96]], lying, { lean: -80, head: -74, scene: 'bed' }, { face: 'sleepy' }),
    q('einschlafen', 'bed sleepy', [[50, 92], [40, 96]], lying, { lean: -26, head: -10, scene: 'bedsit' }, { face: 'sleepy' }),
    q('bettlesen', 'bed', [[24, 104], [20, 96]], lying, { lean: -20, head: 6, scene: 'bedsit' }, { face: 'happy', props: ['R:book'] }),
    q('betttee', 'bed', [[16, 80], [20, 112]], lying, { lean: -18, head: 2, scene: 'bedsit' }, { face: 'bliss', props: ['R:tea'] }),
    q('bettkante', 'bed sleepy tired', [[20, 64], [16, 60]], seat, { lean: 6, head: 12, scene: 'bededge' }, { face: 'sleepy' }),
  ]),
  ...scene('sleep', 'morning', [
    q('ausschlafen', 'bed sleepy', [[88, 92], [84, 96]], lying, { lean: -80, head: -74, scene: 'bed' }, { face: 'bliss' }),
    q('aufwachen', 'bed', [[108, 116], [100, 108]], lying, { lean: -8, head: -10, scene: 'bedsit' }, { face: 'laugh' }),
    q('aufstehen', 'bed tired', [[104, 112], [20, 60]], seat, { lean: -4, head: -4, scene: 'bededge' }, { face: 'bliss' }),
    q('bettwecker', 'bed tired', [[20, 64], [44, 104]], seat, { lean: 4, head: 8, scene: 'bededge' }, { face: 'tired', props: ['R:clock'] }),
  ]),
  // Ausruhen zu Hause
  ...scene('casual', 'living', [
    p('sofa', 'sofa rest calm tired', [70, 30], carry, { legs: sit, props: ['sofa', 'R:remote'] }),
    p('sofalesen', 'sofa rest calm think', [30, -50, 'front'], [26, 60], { legs: sit, props: ['sofa', 'R:book'] }),
    p('sofatee', 'sofa rest sick calm', [70, 30], carry, { legs: sit, props: ['sofa', 'R:tea'], face: 'bliss' }),
    p('krank', 'sick', [20, -40, 'front'], [20, -40, 'front'], { legs: sit, props: ['sofa'], tilt: 8, face: 'tired' }),
    p('kranktee', 'sick', [20, -40, 'front'], carry, { legs: sit, props: ['sofa', 'R:tea'], tilt: 6, face: 'tired' }),
    q('lesesessel', 'rest calm sofa think', [[34, 96], [26, 84]], seat, { lean: -12, head: 8, scene: 'chair' }, { props: ['R:book'] }),
    q('teesessel', 'rest calm sofa tired', [[20, 60], [22, 112]], seat, { lean: -14, head: 2, scene: 'chair' }, { face: 'bliss', props: ['R:tea'] }),
    q('nickerchen', 'rest sofa tired', [[20, 70], [18, 76]], seat, { lean: -24, head: 4, scene: 'chair' }, { face: 'sleepy' }),
  ]),
  ...scene('casual', 'kitchen', [
    p('kaffee', 'food tired calm happy', hip, carry, { props: ['R:coffee'] }),
    p('obst', 'food happy', hip, carry, { props: ['R:apple'], face: 'laugh' }),
    p('moehre', 'food happy', carry, hip, { props: ['L:carrot'], face: 'wink' }),
    p('pizza', 'food happy cheer', hip, lift, { props: ['R:pizza'], face: 'laugh' }),
    p('kuechentee', 'food calm sick', hip, carry, { props: ['R:tea'], face: 'bliss' }),
  ]),
  // Stille
  ...scene('casual', 'quiet', [
    p('beten', 'faith calm rest', [18, -122, 'front'], [18, -122, 'front'], { tilt: 8, face: 'bliss' }),
    q('knien', 'faith calm rest', [[40, 142], [34, 144]], [[2, -92, -84], [0, -92, -84]], { lean: 6, head: 16 }, { face: 'bliss' }),
    p('bibel', 'faith rest calm', [22, -40, 'front'], carry, { props: ['R:bible'] }),
    p('danke', 'faith calm cheer', [128, 150], [128, 150], { tilt: -6, face: 'bliss' }),
  ]),
  // Labor: Kittel, Brille, Stift
  ...scene('coat', 'lab', [
    p('tablet', 'lab happy think', hip, carry, { props: ['R:tablet'] }),
    p('klemmbrett', 'lab think', [20, -56, 'front'], carry, { props: ['R:clipboard'], face: 'think' }),
    p('diagramm', 'lab happy', [30, -50, 'front'], [30, -50, 'front'], { props: ['board'] }),
    p('mikroskop', 'lab think', hip, [24, 50], { props: ['microscope'], lean: 6, tilt: 8, face: 'think' }),
    p('kolben', 'lab happy', hip, lift, { props: ['R:flask'] }),
    p('reagenz', 'lab happy', hip, lift, { props: ['R:tube'], face: 'wow' }),
    p('lupe', 'lab think', hip, [44, 156], { props: ['R:magnifier'], lean: 6, face: 'wow' }),
    p('rechner', 'lab think', [24, -44, 'front'], carry, { props: ['R:calculator'], face: 'think' }),
    p('laptop', 'desk lab think', [28, -30, 'front'], [28, -30, 'front'], { props: ['desk'] }),
    q('schreibtisch', 'desk lab think happy', bars, seat, { lean: 8, scene: 'desk' }, { face: 'think' }),
    p('idee', 'think lab happy', hip, [118, 176], { props: ['idea'], face: 'wow' }),
    p('gruebeln', 'think', [24, -84, 'front'], chin, { tilt: 10, face: 'think' }),
    p('achselzucken', 'think', [40, 112], [40, 112], { tilt: 10, face: 'think' }),
    p('verschraenkt', 'happy think calm', cross, cross, { legs: spread }),
    p('zeigen', 'lab happy', hip, [118, 128], { face: 'happy' }),
    p('klarheit', 'happy lab calm', hip, hip, { legs: spread }),
  ]),
  // Erfolg
  ...scene('sport', 'stage', [
    p('jubeln', 'win cheer', up, up, { face: 'laugh' }),
    p('luftsprung', 'cheer win', up, up, { legs: jump, air: 30, face: 'laugh' }),
    p('pokal', 'win cheer', hip, sky, { props: ['R:trophy'], face: 'laugh' }),
    p('medaille', 'win cheer', hip, lift, { props: ['R:medal'] }),
    p('stolz', 'win cheer', flex, flex, { legs: spread }),
    p('bestwert', 'win cheer', [150, 172], [150, 172], { props: ['banner'], face: 'laugh' }),
  ]),
  ...scene('casual', 'stage', [
    p('tanzen', 'party cheer', up, hip, { legs: kick, lean: 6, face: 'laugh' }),
    p('geschenk', 'party cheer', hip, carry, { props: ['R:gift'], face: 'laugh' }),
  ]),
]

const ID = new Map(POSES.map((x) => [x.id, x]))
export const poseById = (id: string) => ID.get(id) ?? STILL
/** neutrale Haltung für Kleidungs-Vorschau und kleine Ausschnitte (zählt nicht zu den Haltungen) */
export const STILL: Pose = { id: 'still', tags: [], arms: [hang, hang] }
export const PROUD: Pose = { id: 'stolz', tags: [], arms: [flex, flex] }
export const CARRY: Pose = { id: 'halten', tags: [], arms: [hip, lift] }

/** Haltungen je Szene im Seitenkopf */
const SCENE: [RegExp, PoseTag[]][] = [
  [/^(bike|velodrome|pass)$/, ['ride']],
  [/^indoor$/, ['indoor']],
  [/^treadmill$/, ['treadmill']],
  [/^walk$/, ['walk']],
  [/^(track|finish|forest|bridge)$/, ['run']],
  [/^(city|rainwalk|autumnpark|meadow|garden|summit)$/, ['walk']],
  [/^(beach|train|plane|camping|balloon|lighthouse)$/, ['travel', 'calm']],
  [/^(lake|pool)$/, ['water']],
  [/^(gym)$/, ['gym']],
  [/^training$/, ['run', 'gym', 'yoga']],
  [/^(podium|stage)$/, ['win']],
  [/^(home|cafe|kitchen|sauna)$/, ['calm', 'rest']],
  [/^hammock$/, ['lie']],
  [/^(bed|starhill|moon)$/, ['bed']],
  [/^(library|office)$/, ['lab', 'desk']],
  [/^(yoga)$/, ['yoga']],
  [/^(doctor)$/, ['sick']],
  [/^(church)$/, ['faith']],
  [/^(ski|sled)$/, ['winter']],
  [/^(xmas|fireworks|easter)$/, ['party', 'win']],
]

/** Ohne Szene: Alltag, Labor und Zuhause. Sport, Bett, Wasser und Schnee nur, wenn die Seite oder das Training dazu passt. */
const byMood = (x: Pose, mood: string) => (x.kit === 'casual' || x.kit === 'coat' || x.room === 'stage') && x.tags.includes((mood === 'sleepy' ? 'rest' : mood) as PoseTag)

const KEY = 'fh-lumo-poses'
const load = (): string[] => {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? '[]')
  } catch {
    return []
  }
}
let recent: string[] | null = null
const chosen = new Map<string, Pose>()

/**
 * Haltung für eine Stelle der App: wechselt bei jedem Öffnen und spätestens nach zwei Stunden.
 * free: Lumo hält schon etwas (Schirm). Aus den passenden Haltungen kommt die, die am längsten nicht zu sehen war.
 */
export function poseFor(key: string, mood: string, scene?: string, free = false): Pose {
  const k = `${key}|${mood}|${scene ?? ''}|${free}|${Math.floor(Date.now() / 72e5)}`
  const hit = chosen.get(k)
  if (hit) return hit
  recent ??= load()
  const tags = (scene && SCENE.find(([r]) => r.test(scene))?.[1]) || null
  const weary = mood === 'tired' || mood === 'sleepy'
  // in der Hand etwas Eigenes: nur Haltungen mit freier Hand
  const fits = (x: Pose) => !free || !x.props?.some((r) => r[1] === ':')
  let pool = POSES.filter((x) => fits(x) && (tags ? x.tags.some((t) => tags.includes(t)) : byMood(x, mood)))
  // müde Stimmung hat Vorrang vor Jubel an der gleichen Stelle
  if (tags && weary) {
    const calm = pool.filter((x) => !x.tags.includes('cheer') && !x.tags.includes('win'))
    if (calm.length) pool = calm
  }
  if (!pool.length) pool = POSES.filter((x) => fits(x) && byMood(x, mood))
  if (!pool.length) pool = POSES.filter(fits)
  const age = (x: Pose) => recent!.lastIndexOf(x.id)
  const oldest = Math.min(...pool.map(age))
  const never = pool.filter((x) => age(x) === oldest)
  const pose = never[Math.floor(Math.random() * never.length)]
  chosen.set(k, pose)
  recent = [...recent.filter((x) => x !== pose.id), pose.id]
  try {
    localStorage.setItem(KEY, JSON.stringify(recent))
  } catch {
    /* Speicher voll: dann nur für diese Sitzung */
  }
  return pose
}
