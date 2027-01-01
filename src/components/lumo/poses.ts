/**
 * Feste Haltungen für Lumo, von vorn (p) und von der Seite (q). Jede Haltung ist ein Standbild: Arme und Beine je zwei Winkel (siehe nerdArt),
 * dazu Neigung, Gesicht und Gegenstände. Auswahl passend zu Szene und Stimmung, zuletzt gezeigte zuletzt.
 */
import type { ArmPose, Face, LegPose } from './nerdArt'
import type { PropRef } from './nerdProps'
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
const point: ArmPose = [84, 88]
const sky: ArmPose = [140, 158]
const nape: ArmPose = [128, -128, 'back']
const pump: ArmPose = [38, 128]
const swing: ArmPose = [46, -20]
const bar: ArmPose = [72, 172]
/* Beine */
const run: [LegPose, LegPose] = [[24, 78, 1, 0.9, 40], [30, -4]]
const run2: [LegPose, LegPose] = [[34, -6], [20, 84, 1, 0.9, 40]]
const step: [LegPose, LegPose] = [[4, 0], [26, 2, 0.8, 0.9]]
const squat: [LegPose, LegPose] = [[66, -8], [66, -8]]
const spread: [LegPose, LegPose] = [[22, 14], [22, 14]]
const jump: [LegPose, LegPose] = [[34, 62, 1, 1, 20], [34, 62, 1, 1, 20]]
const star: [LegPose, LegPose] = [[40, 40, 1, 1, 20], [40, 40, 1, 1, 20]]
const sit: [LegPose, LegPose] = [[14, 2, 0.45], [14, 2, 0.45]]
const lotus: [LegPose, LegPose] = [[82, -84], [82, -84]]
const kick: [LegPose, LegPose] = [[4, 0], [76, 70, 1, 1, 30]]
const knee: [LegPose, LegPose] = [[56, -10], [20, 86, 0.8, 0.8, 40]]
const crossed: [LegPose, LegPose] = [[-6, -14], [-2, -6]]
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

export const POSES: readonly Pose[] = [
  // Rad, von der Seite
  q('rennrad', 'ride', bars, bars, { lean: 42, head: 6, scene: 'bike' }),
  q('freihaendig', 'ride cheer', [[70, 104], [-62, -84]], bars, { lean: 4, scene: 'bike' }, { face: 'laugh' }),
  q('radgruss', 'ride happy', [[122, 168], 'hold'], bars, { lean: 24, scene: 'bike' }, { face: 'wink' }),
  q('radsieg', 'ride cheer', [[150, 166], [-158, -172]], bars, { lean: -4, scene: 'bike' }, { face: 'laugh', props: ['stars'] }),
  q('rolle', 'ride indoor', bars, bars, { lean: 40, head: 12, scene: 'trainer' }, { face: 'grit', props: ['sweat'] }),
  q('rolletrinken', 'ride indoor tired', ['hold', [44, 138]], bars, { lean: 24, scene: 'trainer' }, { face: 'bliss', props: ['R:bottle', 'sweat'] }),
  q('rollesieg', 'ride indoor cheer', [[150, 166], 'hold'], bars, { lean: 14, scene: 'trainer' }, { face: 'laugh', props: ['stars'] }),
  q('radtrinken', 'ride tired', ['hold', [44, 138]], bars, { lean: 24, scene: 'bike' }, { face: 'bliss', props: ['R:bottle'] }),
  q('radaero', 'ride', bars, bars, { lean: 62, head: 8, scene: 'bike' }, { face: 'grit' }),
  q('radberg', 'ride', bars, bars, { lean: 34, head: 10, scene: 'climb', rot: -11 }, { face: 'grit', props: ['sweat'] }),
  q('radschieben', 'ride walk tired', bars, walk, { lean: 8, scene: 'push' }),
  // Laufen und Gehen, von der Seite
  q('sprintseite', 'run', [[58, 150], [-58, 34]], stride, { lean: 20, head: 6, air: 10, scene: 'speed' }, { face: 'grit' }),
  q('joggen', 'run happy', [[-46, 40], [34, 122]], stride2, { lean: 8 }),
  q('laufbandseite', 'run treadmill', [[44, 130], [-48, 38]], stride, { lean: 8, scene: 'treadmill' }, { props: ['sweat'] }),
  q('berglauf', 'run', [[52, 142], [-50, 36]], stride, { lean: 24, head: 8, scene: 'hill', rot: -12 }, { face: 'grit', props: ['sweat'] }),
  q('weitsprung', 'run cheer', [[120, 150], [-70, -40]], [[-58, -76, -60], [76, 50, 20]], { lean: 10, air: 44 }, { face: 'laugh' }),
  q('hundelauf', 'run walk happy', [[-44, 40], [40, 78]], stride2, { lean: 6, scene: 'dog' }),
  q('gehen', 'walk calm happy', [[26, 42], [-24, -4]], walk, { lean: 2 }),
  q('wanderstock', 'walk travel', [[-20, 6], [40, 84]], walk, { lean: 8, scene: 'hike' }),
  q('schirmgang', 'walk', [[-18, 8], [40, 134]], walk, {}, { props: ['R:umbrella'] }),
  q('koffer', 'travel happy', [[30, 66], [-30, -36]], walk, { scene: 'case' }),
  q('treppeseite', 'walk run', [[40, 118], [-36, 20]], [[-4, -14], [74, -4]], { lean: 10, scene: 'stairs' }),
  // Kraft, Wasser, Schnee, von der Seite
  q('liegestuetz', 'gym', [[4, 0], [2, 0]], [[-72, -72, -60], [-72, -72, -60]], { lean: 72, head: 30, scene: 'mat' }, { face: 'grit' }),
  q('hockehantel', 'gym', [[-20, 158], [-34, 166]], [[88, -24], [82, -26]], { lean: 30, head: 6, scene: 'bar' }, { face: 'grit' }),
  q('boxhieb', 'gym', [[84, 90], [30, 138]], [[-26, -36, -20], [34, -6]], { lean: 12, scene: 'bag' }, { face: 'grit' }),
  q('rudergeraet', 'gym', bars, bars, { lean: -12, scene: 'rower' }, { props: ['sweat'] }),
  q('kraulen', 'water', [[150, 120], [84, 88]], [[-82, -78, -70], [-96, -88, -70]], { lean: 78, head: 24, scene: 'water' }, { face: 'grit' }),
  q('langlauf', 'winter', [[52, 92], [-34, 6]], [[-24, -46, -28], [38, -8]], { lean: 20, head: 6, scene: 'ski' }),
  q('schlittenfahrt', 'winter cheer', bars, bars, { lean: -14, scene: 'sled' }, { face: 'laugh' }),
  // Ruhe und Daten, von der Seite
  q('bettseite', 'bed sleepy rest', [[104, 84], [98, 80]], [[92, 88], [90, 90]], { lean: -76, head: -70, scene: 'bed' }, { face: 'sleepy' }),
  q('lesesessel', 'rest calm sofa think', [[34, 96], [26, 84]], seat, { lean: -12, head: 8, scene: 'chair' }, { props: ['R:book'] }),
  q('teesessel', 'rest calm sofa tired', [[20, 60], [22, 112]], seat, { lean: -14, head: 2, scene: 'chair' }, { face: 'bliss', props: ['R:tea'] }),
  q('schreibtisch', 'desk lab think', bars, seat, { lean: 8, scene: 'desk' }, { face: 'think' }),
  q('knien', 'faith calm rest', [[40, 142], [34, 144]], [[2, -92, -84], [0, -92, -84]], { lean: 8, head: 18 }, { face: 'bliss' }),
  q('weitblick', 'walk calm happy', [[104, 110], [-30, 60]], stand, { lean: 2 }),
  // Laufen und Gehen
  p('sprint', 'run', swing, pump, { legs: run, lean: 8, face: 'grit', props: ['speed'] }),
  p('jog', 'run happy', pump, swing, { legs: run2, lean: 4 }),
  p('laufband', 'run treadmill', pump, swing, { legs: run2, props: ['treadmill', 'sweat'] }),
  p('zieleinlauf', 'run win cheer', up, up, { legs: run, face: 'laugh', props: ['ribbon', 'stars'] }),
  p('startschuss', 'run', [30, 20], hip, { legs: knee, lean: 10, face: 'grit' }),
  p('zeitcheck', 'run gym think', [30, -96, 'front'], hip, { legs: step, tilt: -8, face: 'wow' }),
  p('trinkpause', 'run tired', hip, lift, { props: ['R:bottle', 'sweat'], face: 'bliss' }),
  p('dehnen', 'run yoga calm', hip, [140, -160, 'back'], { legs: spread, lean: -16, face: 'bliss' }),
  p('huerde', 'run gym', wide, pump, { legs: [[62, 20], [20, 96, 1, 0.9, 40]], air: 26, face: 'grit', props: ['speed'] }),
  p('stoppuhr', 'run gym', hip, lift, { props: ['R:stopwatch'], face: 'wow' }),
  p('platt', 'run tired', [40, -14], [40, -14], { legs: spread, lean: 14, tilt: 10, face: 'tired', props: ['sweat', 'steam'] }),
  p('spazieren', 'walk calm happy', [20, 4], [22, 30], { legs: step }),
  p('treppen', 'walk run', pump, swing, { legs: step, props: ['stairs'] }),
  p('wandern', 'walk travel', hip, carry, { legs: step, props: ['R:map'], tilt: 8, face: 'think' }),
  p('regen', 'walk', hang, lift, { legs: step, props: ['R:umbrella'], tilt: -5 }),
  p('laterne', 'walk calm faith', hang, point, { legs: step, props: ['R:lantern'] }),
  p('seilspringen', 'run gym', [46, 74], [46, 74], { legs: [[6, 30, 1, 0.9, 20], [6, 30, 1, 0.9, 20]], air: 18, props: ['rope'], face: 'laugh' }),
  // Kraft
  p('ueberkopf', 'gym', bar, bar, { legs: spread, props: ['barbell'], face: 'grit' }),
  p('kniebeuge', 'gym', [58, 158], [58, 158], { legs: squat, props: ['barbell', 'sweat'], face: 'grit' }),
  p('kreuzheben', 'gym', [16, 0], [16, 0], { legs: spread, props: ['barbellFloor'], face: 'grit' }),
  p('doppelbizeps', 'gym win cheer', flex, flex, { legs: spread, props: ['sparks'] }),
  p('bizeps', 'gym happy', hip, flex, { legs: step, face: 'wink', props: ['stars'] }),
  p('hantelcurl', 'gym', [20, 8], [30, 130], { legs: spread, props: ['L:dumbbell', 'R:dumbbell'] }),
  p('seitheben', 'gym', wide, wide, { legs: spread, props: ['L:dumbbell', 'R:dumbbell'], face: 'grit' }),
  p('schulterdruecken', 'gym', bar, bar, { props: ['L:dumbbell', 'R:dumbbell'] }),
  p('kettlebell', 'gym', hip, [20, 6], { legs: squat, props: ['R:kettlebell'] }),
  p('klimmzug', 'gym', [150, 178], [150, 178], { legs: [[4, 40, 1, 0.9, 20], [4, 40, 1, 0.9, 20]], air: 30, props: ['pullbar'], face: 'grit' }),
  p('boxen', 'gym', [30, -140, 'top'], point, { legs: spread, lean: 6, props: ['bag'], face: 'grit' }),
  p('medizinball', 'gym', [30, -44, 'front'], [30, -44, 'front'], { legs: squat, props: ['medicine'] }),
  p('band', 'gym', [80, 84], [80, 84], { legs: spread, props: ['band'], face: 'grit' }),
  p('rudern', 'gym', [30, -50, 'front'], [30, -50, 'front'], { legs: [[60, -30, 0.9, 0.8], [60, -30, 0.9, 0.8]], props: ['rower', 'sweat'] }),
  p('protein', 'gym food happy', flex, carry, { props: ['R:shake'], face: 'wink' }),
  p('hampelmann', 'gym run cheer', [146, 150], [146, 150], { legs: star, air: 14, face: 'laugh' }),
  p('ausfallschritt', 'gym yoga', hip, hip, { legs: [[62, -6], [44, 60, 1, 1, 30]] }),
  p('seitstuetz', 'gym', [90, 92], [90, 92], { rot: 90, props: ['mat'], face: 'grit' }),
  p('handstand', 'gym cheer', [158, 176], [158, 176], { rot: 180, legs: [[10, 8], [10, 8]], face: 'wow' }),
  // Beweglichkeit und Ruhe
  p('meditation', 'yoga rest calm faith', [46, 24], [46, 24], { legs: lotus, face: 'bliss', props: ['mat'] }),
  p('schweben', 'yoga calm', [46, 24], [46, 24], { legs: lotus, air: 30, face: 'bliss', props: ['data'] }),
  p('baum', 'yoga calm', [150, 184], [150, 184], { legs: tree, face: 'bliss', props: ['mat'] }),
  p('krieger', 'yoga', wide, wide, { legs: [[64, -6], [40, 44, 1, 1, 20]], props: ['mat'] }),
  p('seitbeuge', 'yoga rest', hip, [150, -170, 'back'], { legs: spread, lean: -18, face: 'bliss', props: ['mat'] }),
  p('sterne', 'lie rest calm faith', nape, nape, { rot: -90, legs: crossed, face: 'bliss', props: ['stars'] }),
  p('beten', 'faith calm rest', [18, -122, 'front'], [18, -122, 'front'], { tilt: 8, face: 'bliss' }),
  p('bibel', 'faith rest calm', [22, -40, 'front'], carry, { props: ['R:bible'] }),
  p('danke', 'faith win cheer', [128, 150], [128, 150], { tilt: -6, face: 'bliss', props: ['rays'] }),
  // Sofa und Bett
  p('sofa', 'sofa rest calm tired', [70, 30], carry, { legs: sit, props: ['sofa', 'R:remote'] }),
  p('sofalesen', 'sofa rest calm think', [30, -50, 'front'], [26, 60], { legs: sit, props: ['sofa', 'R:book'] }),
  p('sofatee', 'sofa rest sick calm', [70, 30], carry, { legs: sit, props: ['sofa', 'R:tea'], face: 'bliss' }),
  p('krank', 'sick tired', [20, -40, 'front'], carry, { legs: sit, props: ['sofa', 'R:thermo'], tilt: 10, face: 'tired' }),
  p('decke', 'bed sleepy rest sick', [20, 4], [20, 4], { props: ['blanket', 'zzz'], tilt: 10, face: 'sleepy' }),
  p('teddy', 'bed sleepy', [20, -40, 'front'], [30, 70], { props: ['blanket', 'R:teddy', 'zzz'], tilt: 8, face: 'sleepy' }),
  p('wecker', 'bed tired', hang, lift, { props: ['blanket', 'R:clock'], face: 'tired' }),
  p('gaehnen', 'bed sleepy tired', up, [38, -156, 'top'], { props: ['zzz'], face: 'sleepy', tilt: -8 }),
  p('schlafwandler', 'sleepy', [84, 88], [84, 88], { legs: step, props: ['zzz'], face: 'sleepy' }),
  p('kissen', 'bed sleepy tired', hang, carry, { props: ['R:pillow', 'zzz'], face: 'sleepy', tilt: 12 }),
  p('schlafen', 'lie bed sleepy rest', nape, [20, 6], { rot: -90, props: ['zzz'], face: 'sleepy' }),
  p('zaehne', 'bed calm', hip, [30, -150, 'top'], { props: ['R:brush'], face: 'happy' }),
  p('badewanne', 'rest calm', [76, 60], [76, 60], { props: ['tub'], face: 'bliss' }),
  // Labor und Daten
  p('tablet', 'lab happy think', hip, carry, { props: ['R:tablet'] }),
  p('klemmbrett', 'lab think', [20, -56, 'front'], carry, { props: ['R:clipboard'], face: 'think' }),
  p('whiteboard', 'lab think', hip, [104, 140], { props: ['whiteboard', 'R:pencil'] }),
  p('diagramm', 'lab happy', [30, -50, 'front'], [30, -50, 'front'], { props: ['board'] }),
  p('mikroskop', 'lab think', hip, [24, 50], { props: ['microscope'], lean: 6, tilt: 8, face: 'think' }),
  p('kolben', 'lab happy', hip, lift, { props: ['R:flask'], face: 'wow' }),
  p('reagenz', 'lab', lift, lift, { props: ['L:tube', 'R:tube'] }),
  p('lupe', 'lab think', hip, [44, 156], { props: ['R:magnifier'], lean: 6, face: 'wow' }),
  p('rechner', 'lab think', [24, -44, 'front'], carry, { props: ['R:calculator', 'data'], face: 'think' }),
  p('laptop', 'desk lab think', [28, -30, 'front'], [28, -30, 'front'], { props: ['desk', 'data'] }),
  p('drehstuhl', 'desk lab calm', nape, nape, { legs: sit, props: ['chair'], face: 'bliss' }),
  p('server', 'lab', hip, point, { props: ['server'], tilt: 6 }),
  p('idee', 'think lab cheer happy', hip, [118, 176], { props: ['idea'], face: 'wow' }),
  p('gruebeln', 'think', [24, -84, 'front'], chin, { props: ['question'], tilt: 10, face: 'think' }),
  p('achselzucken', 'think', [40, 112], [40, 112], { props: ['question'], tilt: 12, face: 'think' }),
  p('verschraenkt', 'happy think calm', cross, cross, { legs: spread }),
  p('zeigen', 'lab happy', hip, [118, 128], { legs: spread, face: 'happy' }),
  // Essen und Trinken
  p('kaffee', 'food desk tired calm', hip, carry, { props: ['R:coffee'], face: 'tired' }),
  p('banane', 'food run happy', hip, lift, { props: ['R:banana'] }),
  p('obst', 'food happy', carry, carry, { props: ['L:apple', 'R:carrot'], face: 'laugh' }),
  p('pizza', 'food happy cheer', hip, lift, { props: ['R:pizza', 'hearts'], face: 'laugh' }),
  p('donut', 'food think', [40, 112], carry, { props: ['R:donut', 'question'], face: 'think' }),
  // Unterwegs, Wasser, Schnee
  p('schwimmen', 'water', sky, [60, 30], { props: ['puddle'], lean: 10, face: 'grit' }),
  p('planschen', 'water cheer', up, up, { props: ['puddle'], face: 'laugh' }),
  p('foto', 'travel happy', [34, -128, 'top'], [34, 104], { props: ['R:camera'], legs: step }),
  p('ski', 'winter', [40, 14], [40, 14], { legs: [[18, -14], [18, -14]], props: ['skis'], lean: 4 }),
  p('schlitten', 'winter cheer', up, up, { legs: sit, air: 12, props: ['sled'], face: 'laugh' }),
  // Feiern und Grüßen
  p('winken', 'happy travel', hip, wave, { tilt: 6 }),
  p('luftsprung', 'cheer win', up, up, { legs: jump, air: 34, face: 'laugh', props: ['stars'] }),
  p('pokal', 'win cheer', hip, sky, { props: ['R:trophy', 'rays'], face: 'laugh' }),
  p('medaille', 'win cheer', flex, lift, { props: ['R:medal', 'confetti'] }),
  p('bestwert', 'win cheer', [150, 172], [150, 172], { props: ['banner', 'stars'], face: 'laugh' }),
  p('zielfahne', 'run win cheer', hip, wave, { props: ['R:finishflag'], legs: step, face: 'laugh' }),
  p('durchsage', 'cheer happy', hip, [40, 126], { props: ['R:megaphone'], legs: spread, face: 'laugh' }),
  p('tanzen', 'party cheer', up, hip, { legs: kick, lean: 8, props: ['notes'], face: 'laugh' }),
  p('geschenk', 'party happy', hip, carry, { props: ['R:gift', 'stars'], face: 'laugh' }),
]

const ID = new Map(POSES.map((x) => [x.id, x]))
export const poseById = (id: string) => ID.get(id) ?? STILL
/** Accessoires, die auch am Kopf im Profil richtig sitzen */
export const SIDE_OK = new Set<string>(['none', 'santa', 'party', 'crown', 'beanie', 'cowboy', 'bandana', 'scarf', 'sunglasses', 'nerd', 'swimgoggles', 'halo', 'flower', 'leaf', 'clover', 'sunflower'])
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
  [/^training$/, ['run', 'ride', 'gym', 'yoga', 'walk']],
  [/^(podium|stage)$/, ['win']],
  [/^(home|cafe|kitchen|sauna)$/, ['calm', 'rest']],
  [/^hammock$/, ['lie']],
  [/^(bed|starhill|moon)$/, ['bed', 'sleepy']],
  [/^(library|office)$/, ['lab', 'desk']],
  [/^(yoga)$/, ['yoga']],
  [/^(doctor)$/, ['sick']],
  [/^(church)$/, ['faith']],
  [/^(ski|sled)$/, ['winter']],
  [/^(xmas|fireworks|easter)$/, ['party', 'win']],
]

/** Ohne Szene: gute Laune darf fast alles, müde und schlapp nur Passendes. So kommen alle vor. */
const DOWN: readonly PoseTag[] = ['sick', 'tired', 'sleepy']
const byMood = (x: Pose, mood: string) => {
  const has = (...t: PoseTag[]) => t.some((q) => x.tags.includes(q))
  if (mood === 'happy') return !has(...DOWN) || has('happy', 'calm')
  if (mood === 'cheer') return has('cheer', 'win', 'party', 'gym', 'run', 'ride') && !has('tired')
  if (mood === 'think') return has('think', 'lab', 'desk')
  if (mood === 'tired') return has('tired', 'sofa', 'sick')
  if (mood === 'sleepy') return has('sleepy', 'bed')
  return has(mood as PoseTag)
}

/** Rolle und Laufband nur, wenn wirklich drinnen trainiert wurde */
const INDOOR: readonly PoseTag[] = ['indoor', 'treadmill']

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
 * free: Lumo hält schon etwas; side: das Accessoire passt auch von der Seite. Aus den passenden Haltungen kommt die, die am längsten nicht zu sehen war.
 */
export function poseFor(key: string, mood: string, scene?: string, free = false, side = true): Pose {
  const k = `${key}|${mood}|${scene ?? ''}|${free}|${side}|${Math.floor(Date.now() / 72e5)}`
  const hit = chosen.get(k)
  if (hit) return hit
  recent ??= load()
  const tags = (scene && SCENE.find(([r]) => r.test(scene))?.[1]) || null
  const weary = mood === 'tired' || mood === 'sleepy'
  // in der Hand etwas Eigenes: nur Haltungen mit freier Hand
  const fits = (x: Pose) => (side || !x.side) && (!free || !x.props?.some((r) => r[1] === ':'))
  let pool = POSES.filter((x) => fits(x) && (tags ? x.tags.some((t) => tags.includes(t)) && INDOOR.every((t) => !x.tags.includes(t) || tags.includes(t)) : byMood(x, mood)))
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
