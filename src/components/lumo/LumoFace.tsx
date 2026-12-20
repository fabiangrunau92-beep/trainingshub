import { EXTRA2 } from './extras2'
import type { Extra2 } from '../../lib/lumoOutfit'
import { motion, type TargetAndTransition } from 'framer-motion'
import { useEffect, useId, useRef, useState, type RefObject } from 'react'
import { useLumoBody } from '../../store/lumoStore'
import { useExtras } from '../../store/extrasStore'
import type { LumoMood } from '../../lib/lumo'
import type { Ambient, Extra, Outfit } from '../../lib/lumoOutfit'

const PINK = '#E86FA8'
const GOLD = '#E3B05F'

function OutfitArt({ o, sleepy }: { o: Outfit; sleepy: boolean }) {
  switch (o) {
    case 'helmet':
      return (
        <g>
          <path d="M27 47 Q27 20 50 19 Q73 20 73 47 Q50 38 27 47Z" fill="#4E9FE0" />
          <path d="M38 24 l3 12 M50 21 v13 M62 24 l-3 12" stroke="#0C1322" strokeWidth="3" strokeLinecap="round" opacity="0.55" />
          <path d="M33 47 Q36 70 44 72 M67 47 Q64 70 56 72" stroke="#2A3550" strokeWidth="2" fill="none" />
          <path d="M70 43 l9 1 -2 4z" fill="#3B7FC0" />
        </g>
      )
    case 'nightcap':
      return (
        <g>
          <path d="M30 42 Q48 30 70 40 Q74 24 88 16 Q70 16 52 24 Q38 30 30 42Z" fill="#7D8CE8" />
          <path d="M29 42 Q50 32 71 40 L71 45 Q50 37 29 47Z" fill="#F6F1E7" />
          <circle cx="88" cy="17" r="5" fill="#F6F1E7" />
          {sleepy && <circle cx="62" cy="27" r="1.5" fill="#fff" opacity="0.7" />}
        </g>
      )
    case 'cap':
      return (
        <g>
          <path d="M30 44 Q31 25 50 24 Q69 25 70 44Z" fill="#E86FA8" />
          <path d="M66 41 Q80 40 88 45 Q78 47 66 46Z" fill="#C2508A" />
          <circle cx="50" cy="24" r="2.5" fill="#C2508A" />
        </g>
      )
    case 'towel':
      return (
        <g>
          <path d="M31 40 Q50 31 69 40 L69 46 Q50 37 31 46Z" fill="#6BC3D3" />
          <path d="M30 72 Q50 82 70 72 L72 80 Q50 90 28 80Z" fill="#F6F1E7" stroke="#D9CFBB" strokeWidth="1" />
          <path d="M62 78 l4 14 h-8z" fill="#F6F1E7" stroke="#D9CFBB" strokeWidth="1" />
        </g>
      )
    case 'medal':
      return (
        <g>
          <path d="M31 40 Q50 31 69 40 L69 46 Q50 37 31 46Z" fill={GOLD} />
          <path d="M42 72 L50 84 L58 72" stroke={PINK} strokeWidth="4" fill="none" />
          <circle cx="50" cy="87" r="7" fill={GOLD} stroke="#B98A3C" strokeWidth="1.5" />
          <path d="M50 83.5 l1.2 2.4 2.6 .4 -1.9 1.8 .5 2.6 -2.4 -1.3 -2.4 1.3 .5 -2.6 -1.9 -1.8 2.6 -.4z" fill="#fff" />
        </g>
      )
    default:
      return (
        <g>
          <path d="M31 40 Q50 31 69 40 L69 46 Q50 37 31 46Z" fill="#4CC38A" />
          <path d="M68 41 l10 -4 l-3 7z" fill="#4CC38A" />
        </g>
      )
  }
}

function ExtraArt({ e }: { e: Extra }) {
  switch (e) {
    case 'sunglasses':
      return (
        <g>
          <rect x="37" y="49" width="12" height="8" rx="3" fill="#10131A" />
          <rect x="51" y="49" width="12" height="8" rx="3" fill="#10131A" />
          <path d="M49 52 h2" stroke="#10131A" strokeWidth="2" />
          <path d="M39 51 l3 -1" stroke="#fff" strokeWidth="1" opacity="0.6" />
        </g>
      )
    case 'party':
      return (
        <g>
          <path d="M42 24 L50 2 L58 24Z" fill={GOLD} />
          <path d="M45 16 l10 -3 M43.5 21 l13 -3" stroke={PINK} strokeWidth="2" />
          <circle cx="50" cy="3" r="3" fill={PINK} />
        </g>
      )
    case 'bowtie':
      return <path d="M50 76 l-9 -5 v10z M50 76 l9 -5 v10z" fill={PINK} />
    case 'headphones':
      return (
        <g>
          <path d="M26 50 Q26 18 50 18 Q74 18 74 50" stroke="#2A3550" strokeWidth="4" fill="none" />
          <rect x="20" y="44" width="10" height="16" rx="4" fill={PINK} />
          <rect x="70" y="44" width="10" height="16" rx="4" fill={PINK} />
        </g>
      )
    case 'flower':
      return (
        <g transform="translate(26 34)">
          {[0, 72, 144, 216, 288].map((a) => (
            <ellipse key={a} cx="0" cy="-5" rx="3" ry="5" fill={PINK} transform={`rotate(${a})`} />
          ))}
          <circle r="2.6" fill={GOLD} />
        </g>
      )
    case 'scarf':
      return (
        <g>
          <path d="M31 72 Q50 82 69 72 L70 79 Q50 89 30 79Z" fill={PINK} />
          <path d="M60 79 l3 13 h-7 l-1 -12z" fill="#C2508A" />
          <path d="M36 75 v5 M44 77 v6 M52 78 v6" stroke="#fff" strokeWidth="1.5" opacity="0.6" />
        </g>
      )
    case 'balloon':
      return (
        <g>
          <path d="M86 40 Q84 60 74 72" stroke="#8E9AB3" strokeWidth="1" fill="none" />
          <ellipse cx="87" cy="30" rx="8" ry="10" fill={PINK} />
          <path d="M84 26 q2 -3 5 -2" stroke="#fff" strokeWidth="1.5" fill="none" opacity="0.7" />
        </g>
      )
    case 'thermo':
      return (
        <g>
          <rect x="58" y="62" width="22" height="4" rx="2" fill="#F6F1E7" transform="rotate(-18 58 64)" />
          <circle cx="79" cy="57" r="3" fill="#D9475E" />
          <path d="M34 40 q4 -4 8 0" stroke="#9BB5DA" strokeWidth="2" fill="none" />
          <circle cx="66" cy="38" r="2" fill="#9BB5DA" opacity="0.8" />
        </g>
      )
    case 'bandage':
      return (
        <g>
          <rect x="52" y="40" width="16" height="7" rx="3" fill="#E9C9A7" transform="rotate(-25 60 43)" />
          <path d="M57 41 v5 M61 40 v5" stroke="#C9A584" strokeWidth="1" transform="rotate(-25 60 43)" />
        </g>
      )
    case 'halo':
      return (
        <motion.ellipse cx="50" cy="10" rx="16" ry="4" fill="none" stroke={GOLD} strokeWidth="3" animate={{ opacity: [0.6, 1, 0.6] }} transition={{ duration: 2.4, repeat: Infinity }} />
      )
    case 'suitcase':
      return (
        <g>
          <rect x="74" y="64" width="20" height="16" rx="3" fill="#E3B05F" />
          <path d="M80 64 v-4 h8 v4" stroke="#8A6A2E" strokeWidth="2" fill="none" />
          <path d="M74 71 h20" stroke="#8A6A2E" strokeWidth="1.5" />
        </g>
      )
    case 'santa':
      return (
        <g>
          <path d="M30 40 Q34 18 56 16 Q74 16 84 30 Q76 26 70 30 Q72 34 70 40Z" fill="#D9475E" />
          <path d="M28 38 Q50 30 72 38 L72 45 Q50 37 28 45Z" fill="#F6F1E7" />
          <circle cx="85" cy="31" r="5" fill="#F6F1E7" />
        </g>
      )
    case 'egg':
      return (
        <g transform="translate(84 66) rotate(12)">
          <ellipse rx="8" ry="10.5" fill="#E3B05F" />
          <path d="M-8 -1 q4 -3 8 0 q4 3 8 0" stroke={PINK} strokeWidth="2" fill="none" />
          <path d="M-7 5 q3.5 -2.5 7 0 q3.5 2.5 7 0" stroke="#6BC3D3" strokeWidth="2" fill="none" />
        </g>
      )
    case 'leaf':
      return (
        <g transform="translate(30 30) rotate(-30)">
          <path d="M0 0 Q8 -10 0 -18 Q-8 -10 0 0Z" fill="#E08A3C" />
          <path d="M0 0 V-16" stroke="#A85A1C" strokeWidth="1" />
        </g>
      )
    case 'umbrella':
      return (
        <g>
          <path d="M70 30 Q86 10 102 30 Z" fill="#6BC3D3" />
          <path d="M86 30 V56 q0 4 -4 4" stroke="#8E9AB3" strokeWidth="2" fill="none" strokeLinecap="round" />
          <path d="M70 30 q4 -3 8 0 q4 -3 8 0 q4 -3 8 0 q4 -3 8 0" fill="#4FA3B3" />
        </g>
      )
    case 'bottle':
      return (
        <g>
          <rect x="78" y="58" width="9" height="20" rx="3" fill="#4E9FE0" />
          <rect x="80" y="54" width="5" height="5" rx="1" fill="#2A3550" />
          <rect x="78" y="64" width="9" height="5" fill="#fff" opacity="0.5" />
        </g>
      )
    default:
      return e in EXTRA2 ? <>{EXTRA2[e as Extra2]}</> : null
  }
}

const AMB: Record<Ambient, { c: string; n: number; shape: 'dot' | 'petal' | 'leaf' | 'star' | 'ray' | 'drop' }> = {
  none: { c: '', n: 0, shape: 'dot' },
  snow: { c: '#FFFFFF', n: 7, shape: 'dot' },
  petals: { c: '#F2A7C8', n: 5, shape: 'petal' },
  leaves: { c: '#E08A3C', n: 4, shape: 'leaf' },
  sun: { c: '#E3B05F', n: 6, shape: 'ray' },
  stars: { c: '#E3B05F', n: 6, shape: 'star' },
  rain: { c: '#8FC3F0', n: 9, shape: 'drop' },
  storm: { c: '#8FC3F0', n: 11, shape: 'drop' },
}

/** Jahreszeit-Effekt: Schnee, Blüten, Laub, Sonne, Sterne */
function AmbientArt({ a }: { a: Ambient }) {
  const cfg = AMB[a]
  if (!cfg.n) return null
  if (cfg.shape === 'ray')
    return (
      <motion.g animate={{ rotate: 360 }} transition={{ duration: 24, repeat: Infinity, ease: 'linear' }} style={{ transformOrigin: '14px 14px', transformBox: 'view-box' }} opacity={0.75}>
        <circle cx="14" cy="14" r="5" fill={cfg.c} />
        {Array.from({ length: 8 }, (_, i) => (
          <path key={i} d="M14 4 v-4" stroke={cfg.c} strokeWidth="2" strokeLinecap="round" transform={`rotate(${i * 45} 14 14)`} />
        ))}
      </motion.g>
    )
  return (
    <g>
      {Array.from({ length: cfg.n }, (_, i) => {
        const x = 6 + ((i * 37) % 92)
        const dur = 3.2 + (i % 3) * 0.9
        return (
          <motion.g key={i} initial={{ y: -8, opacity: 0 }} animate={{ y: [-8, 104], x: [0, i % 2 ? 6 : -6, 0], opacity: [0, 1, 1, 0], rotate: cfg.shape === 'dot' || cfg.shape === 'drop' ? 0 : [0, 180] }} transition={{ duration: cfg.shape === 'drop' ? dur / 3 : dur, repeat: Infinity, delay: i * 0.55, ease: 'linear' }}>
            {cfg.shape === 'dot' && <circle cx={x} cy={0} r={1.6 + (i % 2)} fill={cfg.c} opacity={0.85} />}
            {cfg.shape === 'drop' && <path d={`M${x} 0 l-1.5 5`} stroke={cfg.c} strokeWidth={1.4} strokeLinecap="round" />}
            {cfg.shape === 'petal' && <ellipse cx={x} cy={0} rx={2} ry={3.2} fill={cfg.c} />}
            {cfg.shape === 'leaf' && <path d={`M${x} 0 q4 -4 0 -8 q-4 4 0 8z`} fill={cfg.c} />}
            {cfg.shape === 'star' && <path d={`M${x} -3 l1 2 2 1 -2 1 -1 2 -1 -2 -2 -1 2 -1z`} fill={cfg.c} />}
          </motion.g>
        )
      })}
    </g>
  )
}

const GESTURE_ANIM = {
  idle: {},
  hop: { y: [0, -12, 0, -5, 0], scaleY: [1, 0.92, 1.05, 0.97, 1] },
  wiggle: { rotate: [0, -8, 8, -6, 6, 0] },
  tilt: {},
  look: {},
  stretch: { scaleX: [1, 1.12, 0.94, 1], scaleY: [1, 0.9, 1.08, 1] },
  // 30 neue Bewegungen
  doubleHop: { y: [0, -10, 0, -16, 0], scaleY: [1, 0.9, 1.06, 0.9, 1] },
  bounceBall: { y: [0, -18, 0, -10, 0, -4, 0], scaleY: [1, 1.05, 0.85, 1.03, 0.9, 1, 1] },
  shiver: { x: [0, -2, 2, -2, 2, -1, 1, 0] },
  moonwalk: { x: [0, -10, -20, -10, 0], rotate: [0, -4, 0, -4, 0] },
  nod: {},
  headShake: {},
  // nur Kopf, Ohren oder Arme
  peek: {},
  perk: {},
  wave: {},
  cheerArms: { y: [0, -6, 0, -6, 0] },
  squash: { scaleY: [1, 0.7, 1.15, 1], scaleX: [1, 1.25, 0.9, 1] },
  dance: { rotate: [0, -10, 10, -10, 10, 0], y: [0, -4, 0, -4, 0, 0] },
  sway: { rotate: [0, 5, -5, 5, 0], x: [0, 3, -3, 3, 0] },
  tiptoe: { scaleY: [1, 1.12, 1.12, 1], y: [0, -3, -3, 0] },
  sneeze: { scale: [1, 1.06, 1.06, 0.92, 1], x: [0, 0, 0, -6, 0] },
  hiccup: { y: [0, -6, 0, 0, -6, 0] },
  wobble: { skewX: [0, 10, -10, 6, -6, 0] },
  zoom: { scale: [1, 1.3, 1] },
  shrink: { scale: [1, 0.6, 0.6, 1] },
  sidestepL: { x: [0, -12, -12, 0] },
  sidestepR: { x: [0, 12, 12, 0] },
  hopLeft: { x: [0, -8, -16, -8, 0], y: [0, -10, 0, -10, 0] },
  hopRight: { x: [0, 8, 16, 8, 0], y: [0, -10, 0, -10, 0] },
  dizzy: { rotate: [0, 15, -15, 12, -12, 0], x: [0, 4, -4, 3, -3, 0] },
  float: { y: [0, -14, -14, 0], rotate: [0, -3, 3, 0] },
  sprint: { y: [0, -2, 0, -2, 0, -2, 0, -2, 0], x: [0, 1, 0, -1, 0, 1, 0, -1, 0] },
  bow: { scaleY: [1, 0.85, 0.85, 1], y: [0, 4, 4, 0], rotate: [0, 6, 6, 0] },
  yawn: { scaleY: [1, 1.1, 1.1, 0.95, 1], scaleX: [1, 0.95, 0.95, 1.05, 1] },
  jelly: { scaleX: [1, 1.15, 0.9, 1.05, 0.98, 1], scaleY: [1, 0.85, 1.1, 0.96, 1.02, 1] },
  pendulum: { rotate: [0, 10, -10, 7, -7, 3, 0] },
  // passend zur Umgebung
  graze: { rotate: [0, 9, 9, 7, 9, 0], y: [0, 2, 2, 2, 2, 0] },
  rear: { rotate: [0, -12, -12, 0], y: [0, -3, -3, 0] },
  trot: { x: [0, 4, 8, 4, 0], y: [0, -4, 0, -4, 0] },
  shake: { x: [0, -2, 2, -2, 2, -2, 2, 0], rotate: [0, -3, 3, -3, 3, -3, 3, 0] },
  lean: { rotate: [0, -7, -7, 0] },
  lie: { scaleY: [1, 0.82, 0.82, 1], y: [0, 6, 6, 0] },
} satisfies Record<string, TargetAndTransition>

/** Kopf bewegt sich eigenständig (Drehpunkt Hals) */
const HEAD_ANIM: Partial<Record<string, TargetAndTransition>> = {
  nod: { rotate: [0, 8, 0, 8, 0], y: [0, 2, 0, 2, 0] },
  headShake: { rotate: [0, -10, 10, -10, 10, 0] },
  tilt: { rotate: [0, 16, 16, 0] },
  peek: { rotate: [0, -14, -14, 14, 14, 0], x: [0, -2, -2, 2, 2, 0] },
  look: { x: [0, -3, -3, 3, 3, 0], rotate: [0, -5, -5, 5, 5, 0] },
  perk: { y: [0, -4, -4, 0], rotate: [0, -4, 4, 0] },
  graze: { rotate: [0, 22, 20, 22, 0], y: [0, 9, 10, 9, 0] },
  yawn: { rotate: [0, -12, -12, 0], y: [0, -2, -2, 0] },
  sneeze: { rotate: [0, -8, -8, 14, 0], y: [0, -2, -2, 3, 0] },
  bow: { rotate: [0, 14, 14, 0], y: [0, 4, 4, 0] },
  rear: { rotate: [0, -10, -10, 0] },
  dance: { rotate: [0, 10, -10, 10, -10, 0] },
  shake: { rotate: [0, -12, 12, -12, 12, -12, 12, 0] },
  wave: { rotate: [0, 8, 8, 8, 0] },
  lean: { rotate: [0, -6, -6, 0] },
  dizzy: { rotate: [0, -12, 12, -10, 10, 0] },
}
/** Ohren klappen eigenständig */
const EAR_ANIM: Partial<Record<string, number[]>> = {
  perk: [0, -28, -28, 0],
  headShake: [0, 20, -20, 20, -20, 0],
  shake: [0, 25, -25, 25, -25, 25, 0],
  sneeze: [0, 0, -30, 10, 0],
  hop: [0, -20, 10, 0],
  doubleHop: [0, -20, 10, -20, 10, 0],
  bounceBall: [0, -25, 15, -15, 0],
  sprint: [0, 15, 0, 15, 0, 15, 0],
  trot: [0, 15, 0, 15, 0],
}
type Gesture = keyof typeof GESTURE_ANIM
const GESTURES = (Object.keys(GESTURE_ANIM) as Gesture[]).filter((g) => g !== 'idle')
const LONG: Gesture[] = ['bounceBall', 'moonwalk', 'dizzy', 'pendulum', 'jelly', 'dance', 'hopLeft', 'hopRight', 'sprint', 'graze', 'trot', 'shake', 'lie']

const BIG: Gesture[] = ['wave', 'peek', 'perk', 'bounceBall', 'moonwalk', 'dance', 'hopLeft', 'hopRight', 'doubleHop', 'jelly', 'squash', 'float', 'sneeze', 'bow', 'graze', 'rear', 'trot']
/** Bewegungen je Umgebung */
const SCENE_MOVES: [RegExp, Gesture[]][] = [
  [/bike|velodrome|pass/, ['lean', 'nod', 'sprint', 'lean']],
  [/track|finish|forest|bridge|city|rainwalk/, ['trot', 'sprint', 'doubleHop', 'hopRight']],
  [/beach|lake|pool/, ['shake', 'sway', 'float', 'shake']],
  [/gym|podium|stage/, ['squash', 'cheerArms', 'bow', 'wave', 'rear', 'jelly']],
  [/home|bed|hammock|library|cafe|kitchen|office|train|plane|starhill|moon|lighthouse|doctor/, ['yawn', 'nod', 'peek', 'stretch', 'lie', 'wave', 'perk']],
  [/meadow|garden|autumnpark|summit|camping|yoga/, ['graze', 'hop', 'perk', 'rear', 'peek', 'graze']],
  [/ski|sled|sauna/, ['shiver', 'lean', 'shake']],
  [/xmas|fireworks|easter|church|balloon/, ['doubleHop', 'dance', 'wave', 'cheerArms', 'bow']],
]
const movesFor = (scene?: string) => SCENE_MOVES.find(([r]) => scene && r.test(scene))?.[1] ?? null
const rnd = <T,>(l: T[]) => l[Math.floor(Math.random() * l.length)]

/**
 * Bewegungen: sobald Lumo ins Bild kommt, eine große Bewegung (Rolle, Salto …),
 * danach alle 3–8 s eine zufällige. Außerhalb des Bildes oder bei verborgener App: Pause (Akku).
 */
function useGesture(enabled: boolean, ref: RefObject<SVGSVGElement | null>, scene?: string): [Gesture, () => void] {
  const pool = movesFor(scene)
  const [g, setG] = useState<Gesture>('idle')
  useEffect(() => {
    const el = ref.current
    if (!enabled || !el) return
    let t: ReturnType<typeof setTimeout> | undefined
    let back: ReturnType<typeof setTimeout> | undefined
    let seen = false
    const play = (x: Gesture) => {
      setG(x)
      clearTimeout(back)
      back = setTimeout(() => setG('idle'), LONG.includes(x) ? 2000 : 1400)
    }
    const loop = (first: boolean) => {
      clearTimeout(t)
      t = setTimeout(() => {
        if (!seen || document.hidden) return
        play(pool && Math.random() < 0.8 ? rnd(pool) : first || Math.random() < 0.7 ? rnd(BIG) : rnd(GESTURES))
        loop(false)
      }, first ? 700 : 2500 + Math.random() * 3500)
    }
    const io = new IntersectionObserver(([e]) => {
      const now = e.isIntersecting && e.intersectionRatio > 0.3
      if (now && !seen) loop(true)
      if (!now) clearTimeout(t)
      seen = now
    }, { threshold: [0, 0.3, 1] })
    io.observe(el)
    const vis = () => (document.hidden ? clearTimeout(t) : seen && loop(true))
    document.addEventListener('visibilitychange', vis)
    return () => {
      io.disconnect()
      document.removeEventListener('visibilitychange', vis)
      clearTimeout(t)
      clearTimeout(back)
    }
  }, [enabled, ref, pool])
  return [g, () => (setG(rnd(pool ?? BIG)), setTimeout(() => setG('idle'), 2000))]
}

const WOOL = '#F6F1E7'
const WOOL_EDGE = '#E4DCCB'
const LEG = '#3B3F4A'
const SKIN = '#F2D6C6'
const FACE = '#F7E3D4'
const INK = '#2A2235'


/**
 * Lumo „Kleiner Sportler“: steht aufrecht, Kopf oben, Körper darunter. 12 Stufen wie die Ränge:
 * 1 Wollknäuel (dicker Bauch, Stummelärmchen) · 2 Kuschelschaf (Hausschuhe) · 3 Spaziergänger (Turnschuhe) ·
 * 4 Lämmchen in Form (Söckchen) · 5 Freizeitsportler (Trinkflasche) · 6 Sportschaf (Trikot) ·
 * 7 Läufer (Startnummer, Shorts) · 8 Ausdauerschaf (Uhr) · 9 Athlet (Bizeps, Waden) ·
 * 10 Kraftpaket (Muskelshirt, Bauchmuskeln, ein Arm angespannt) · 11 Wettkampfschaf (beide Arme, Silber) ·
 * 12 Champion (Gold, Glanz).
 */
function LumoBody({ stage, sick, g = 'idle' }: { stage: number; sick: boolean; g?: string }) {
  const t = Math.max(0, Math.min(11, stage))
  const k = t / 11
  const uid = useId().replace(/:/g, '')
  const wool = sick ? '#E9EEE6' : WOOL
  const rx = 20 - 7 * k
  const ry = 13 - k
  const cy = 74 - 4 * k
  const bottom = cy + ry
  const ground = 97
  const legW = 8 - 1.6 * k
  const legX = Math.max(5, rx * 0.42)
  const shirt = t >= 5 ? (t >= 10 ? PINK : t >= 8 ? '#4E9FE0' : '#3FB5A0') : null
  const tank = t >= 9
  const shoe = t >= 9 ? PINK : t >= 6 ? '#4E9FE0' : '#F2F4F7'
  const bicep = t >= 8 ? 1.5 + (t - 8) * 0.9 : 0
  const armLen = t <= 2 ? 7 : t <= 3 ? 10 : 15
  const shoulderY = cy - ry * 0.55
  const arm = (d: 1 | -1, flex: boolean) => {
    const sx = 50 + d * (rx + (flex ? 0 : 1))
    if (flex)
      return (
        <g key={`a${d}`}>
          <path d={`M${sx} ${shoulderY + 2} l${d * 10} 1 l${d * 1} -12`} stroke={SKIN} strokeWidth="6" fill="none" strokeLinecap="round" strokeLinejoin="round" />
          <ellipse cx={sx + d * 6} cy={shoulderY + 1} rx={3 + bicep * 0.55} ry={2.6 + bicep * 0.55} fill={SKIN} />
          <circle cx={sx + d * 11} cy={shoulderY - 11} r="3.6" fill={SKIN} />
          {t >= 8 && d === -1 && <rect x={sx + d * 11 - 3.6} y={shoulderY - 8.5} width="7.2" height="2.8" rx="1.4" fill={PINK} />}
        </g>
      )
    const ex = sx + d * 4
    const ey = shoulderY + armLen
    return (
      <g key={`a${d}`}>
        <path d={`M${sx} ${shoulderY + 1} Q${sx + d * 5} ${shoulderY + armLen * 0.5} ${ex} ${ey}`} stroke={SKIN} strokeWidth="6" fill="none" strokeLinecap="round" />
        {bicep > 0 && <ellipse cx={sx + d * 3.2} cy={shoulderY + armLen * 0.38} rx={2.4 + bicep * 0.4} ry={3 + bicep * 0.45} fill={SKIN} />}
        <circle cx={ex} cy={ey} r="4" fill={SKIN} />
        {t >= 7 && d === -1 && <rect x={ex - 3.4} y={ey - 6} width="6.8" height="2.6" rx="1.3" fill={PINK} />}
        {(t === 4 || t === 5) && d === 1 && (
          <g>
            <rect x={ex - 2} y={ey - 11} width="5.5" height="11" rx="1.8" fill="#6BC3D3" />
            <rect x={ex - 0.6} y={ey - 13} width="2.8" height="2.4" rx="0.8" fill="#E8EDF7" />
          </g>
        )}
      </g>
    )
  }
  return (
    <g>
      {t === 11 && <motion.circle cx="50" cy="56" r="46" fill="none" stroke={GOLD} strokeWidth="2.5" animate={{ opacity: [0.25, 0.6, 0.25] }} transition={{ duration: 2.4, repeat: Infinity }} />}
      <ellipse cx="50" cy={ground + 1} rx={rx + 4} ry="2.6" fill="#000" opacity="0.18" />
      {/* Beine */}
      {[-1, 1].map((d) => {
        const x = 50 + d * legX - legW / 2
        const top = bottom - 5
        const h = ground - top
        const step = ['trot', 'sprint', 'dance', 'hopLeft', 'hopRight'].includes(g)
        return (
          <motion.g key={`${d}${g}`} animate={step ? { y: d > 0 ? [0, -4, 0, -4, 0] : [0, 0, -4, 0, -4, 0] } : { y: 0 }} transition={{ duration: 1.4 }}>
            <rect x={x} y={top} width={legW} height={h} rx={legW / 2} fill={LEG} />
            {t >= 8 && <ellipse cx={x + legW / 2 - d * 0.5} cy={top + h * 0.55} rx={legW * 0.66} ry={h * 0.18} fill={LEG} />}
            {t >= 3 && <rect x={x - 0.3} y={ground - 6.5} width={legW + 0.6} height="2.6" fill="#F2F4F7" />}
            {t === 1 && <ellipse cx={x + legW / 2} cy={ground - 1.2} rx={legW * 0.95} ry="2.8" fill="#F5A3C7" stroke="#fff" strokeWidth="0.7" strokeDasharray="1 1" />}
            {t >= 2 && <rect x={x - 1.8} y={ground - 4} width={legW + 3.6} height="4.4" rx="2.2" fill={shoe} />}
          </motion.g>
        )
      })}
      {/* Körper aus Wolle mit Löckchen am Rand */}
      {Array.from({ length: 14 }, (_, i) => {
        const a = (i / 14) * Math.PI * 2
        const r = 6.5 - 2.5 * k
        return <circle key={i} cx={50 + Math.cos(a) * (rx - r * 0.45)} cy={cy + Math.sin(a) * (ry - r * 0.45)} r={r} fill={wool} stroke={WOOL_EDGE} strokeWidth="1" />
      })}
      <ellipse cx="50" cy={cy} rx={rx - 2} ry={ry - 2} fill={wool} />
      {[-0.6, -0.2, 0.2, 0.6].map((f, i) => (
        <path key={i} d={`M${50 + f * rx - 3} ${cy - ry * 0.55 + (i % 2) * 4} q3 -3.5 6 0`} stroke={WOOL_EDGE} strokeWidth="1.1" fill="none" strokeLinecap="round" />
      ))}
      {/* Bauch in den ersten Stufen */}
      {t <= 3 && (
        <g>
          <ellipse cx="50" cy={cy + ry * 0.35} rx={rx * (0.88 - t * 0.08)} ry={ry * (0.72 - t * 0.1)} fill={wool} stroke={WOOL_EDGE} strokeWidth="1" />
          <path d={`M47 ${cy + ry * 0.35} q3 2 6 0`} stroke={WOOL_EDGE} strokeWidth="1.1" fill="none" strokeLinecap="round" />
        </g>
      )}
      {/* Trikot / Muskelshirt */}
      {shirt && (
        <g>
          <clipPath id={`e${uid}`}>
            <ellipse cx="50" cy={cy} rx={rx} ry={ry} />
          </clipPath>
          <g clipPath={`url(#e${uid})`}>
            {tank ? <path d={`M${50 - rx * 0.62} ${cy - ry} L${50 - rx * 0.42} ${cy - ry * 0.3} L${50 - rx * 0.62} ${cy + ry} H${50 + rx * 0.62} L${50 + rx * 0.42} ${cy - ry * 0.3} L${50 + rx * 0.62} ${cy - ry}Z`} fill={shirt} /> : <rect x={50 - rx} y={cy - ry * 0.7} width={rx * 2} height={ry * 2} fill={shirt} />}
            {t >= 6 && <rect x={50 - rx} y={cy + ry * 0.55} width={rx * 2} height={ry} fill="#2A3350" />}
          </g>
          {!tank && <path d={`M${50 - rx * 0.92} ${cy - ry * 0.62} Q50 ${cy - ry * 0.35} ${50 + rx * 0.92} ${cy - ry * 0.62}`} stroke="#ffffff55" strokeWidth="1.4" fill="none" />}
          {t >= 9 && (
            <g stroke="#ffffff70" strokeWidth="1.2" strokeLinecap="round">
              <path d={`M50 ${cy - ry * 0.2} v${ry * 0.7}`} />
              <path d={`M46.5 ${cy} h7 M46.8 ${cy + ry * 0.25} h6.4`} />
            </g>
          )}
          {t >= 6 && t <= 8 && (
            <g>
              <rect x="44" y={cy - 4} width="12" height="8" rx="1" fill="#fff" />
              <text x="50" y={cy + 2.2} fontSize="5.6" fontWeight="800" textAnchor="middle" fill="#1C2030">
                {t + 1}
              </text>
            </g>
          )}
        </g>
      )}
      {/* hängende Arme vorne */}
      {[-1, 1].map((d) => {
        const flex = (d === 1 && t >= 9) || (d === -1 && t >= 10)
        if (flex) return null
        const swing = ['trot', 'sprint', 'dance', 'moonwalk'].includes(g)
        const rot = g === 'wave' && d === 1 ? [0, -150, -125, -150, -125, -150, 0] : g === 'cheerArms' ? [0, d * -150, d * -150, d * -150, 0] : swing ? [0, d * 30, d * -30, d * 30, d * -30, 0] : g === 'stretch' ? [0, d * -120, d * -120, 0] : [0, d * 4, 0]
        return (
          <motion.g key={`${d}${g}`} animate={{ rotate: rot }} transition={g === 'idle' ? { duration: 3.6, repeat: Infinity, ease: 'easeInOut', delay: d > 0 ? 0.4 : 0 } : { duration: 1.4, ease: 'easeInOut' }} style={{ transformOrigin: `${50 + d * (rx + 1)}px ${shoulderY + 1}px`, transformBox: 'view-box' }}>
            {arm(d as 1 | -1, false)}
          </motion.g>
        )
      })}
      {/* angespannte Arme vorne */}
      {t >= 9 && arm(1, true)}
      {t >= 10 && arm(-1, true)}
      {/* Medaille */}
      {t >= 10 && (
        <g>
          <path d={`M44 ${cy - ry - 1} L50 ${cy - 2} L56 ${cy - ry - 1}`} stroke={t === 11 ? '#D9475E' : '#4E9FE0'} strokeWidth="2.2" fill="none" />
          <circle cx="50" cy={cy + 1} r="4.3" fill={t === 11 ? GOLD : '#C9D1E3'} stroke="#fff" strokeWidth="0.8" />
          <text x="50" y={cy + 3} fontSize="5" fontWeight="800" textAnchor="middle" fill="#1C2030">
            {t === 11 ? '1' : '2'}
          </text>
        </g>
      )}
      {t === 11 &&
        [
          [12, 30],
          [88, 22],
        ].map(([x, y], i) => <path key={i} d={`M${x} ${y - 4} l1.5 3 3 1.5 -3 1.5 -1.5 3 -1.5 -3 -3 -1.5 3 -1.5z`} fill={GOLD} />)}
    </g>
  )
}

/** Kopfwolle: runder Wollkranz um das Gesicht (Grundfigur Nr. 7) */
function HeadWool({ sick }: { sick: boolean }) {
  const wool = sick ? '#E9EEE6' : WOOL
  return (
    <g>
      {Array.from({ length: 13 }, (_, i) => {
        const a = (i / 13) * Math.PI * 2 - Math.PI / 2
        return <circle key={i} cx={50 + Math.cos(a) * 27} cy={52 + Math.sin(a) * 24} r="9" fill={wool} stroke={WOOL_EDGE} strokeWidth="1.4" />
      })}
      <ellipse cx="50" cy="52" rx="27" ry="24" fill={wool} />
    </g>
  )
}

/** Stirnlocken über dem Gesicht */
function Fringe({ sick }: { sick: boolean }) {
  const wool = sick ? '#E9EEE6' : WOOL
  return (
    <g>
      {[[41, 41, 6.5], [50, 38.5, 7.5], [59, 41, 6.5]].map(([x, y, r], i) => (
        <circle key={i} cx={x} cy={y} r={r} fill={wool} stroke={WOOL_EDGE} strokeWidth="1.2" />
      ))}
    </g>
  )
}

/** Lumo: kleines Schaf (eigene Figur, SVG) mit Outfit je Bereich und täglichem Überraschungs-Accessoire */
export function LumoFace({ mood = 'happy', size = 72, outfit = 'headband', extra = 'none', ambient = 'none', lively = true, stage, scene }: { mood?: LumoMood; size?: number; outfit?: Outfit; extra?: Extra; ambient?: Ambient; lively?: boolean; stage?: number; scene?: string }) {
  const auto = useLumoBody()
  const body = stage ?? auto
  const sick = useExtras((x) => x.phase?.kind === 'sick') && stage == null
  const svgRef = useRef<SVGSVGElement>(null)
  const [g, poke] = useGesture(lively && mood !== 'sleepy', svgRef, scene)
  const look = g === 'look'
  const eyesClosed = mood === 'sleepy'
  const tired = mood === 'tired'
  return (
    <motion.svg
      ref={svgRef}
      width={size}
      height={size}
      viewBox="0 0 100 100"
      aria-hidden
      overflow="visible"
      animate={mood === 'cheer' ? { y: [0, -6, 0] } : mood === 'sleepy' ? { rotate: [0, -3, 0] } : { y: [0, -2, 0] }}
      transition={{ duration: mood === 'cheer' ? 0.9 : 3, repeat: Infinity, ease: 'easeInOut' }}
      onClick={lively ? (e) => (e.stopPropagation(), poke()) : undefined}
      style={lively ? { cursor: 'pointer', pointerEvents: 'auto' } : undefined}
    >
      <AmbientArt a={ambient} />
      <motion.g key={g} animate={GESTURE_ANIM[g]} transition={{ duration: LONG.includes(g) ? 1.8 : 1.1, ease: 'easeInOut' }} style={{ transformOrigin: '50px 92px', transformBox: 'view-box' }}>
      <LumoBody stage={body} sick={sick} g={g} />
      <motion.g animate={{ rotate: [0, 3, 0, -3, 0] }} transition={{ duration: 7, repeat: Infinity, ease: 'easeInOut' }} style={{ transformOrigin: '50px 52px', transformBox: 'view-box' }}>
      <motion.g key={`h${g}`} animate={HEAD_ANIM[g] ?? { rotate: 0, x: 0, y: 0 }} transition={{ duration: LONG.includes(g) ? 1.8 : 1.2, ease: 'easeInOut' }} style={{ transformOrigin: '50px 52px', transformBox: 'view-box' }}>
      <g transform="translate(50 35) scale(0.8) translate(-50 -50)">
      <HeadWool sick={sick} />
      {[-1, 1].map((d) => (
        <motion.g key={`e${d}${g}`} animate={{ rotate: (EAR_ANIM[g] ?? [0, 0, 0, -18, 0, 0]).map((v) => v * d) }} transition={EAR_ANIM[g] ? { duration: 1.2 } : { duration: 5, repeat: Infinity, delay: d > 0 ? 2.2 : 0, times: [0, 0.8, 0.85, 0.88, 0.92, 1] }} style={{ transformOrigin: `${50 + d * 25}px 56px`, transformBox: 'view-box' }}>
          <ellipse cx={50 + d * 29} cy="57" rx="9" ry="5" fill={SKIN} transform={`rotate(${(tired || eyesClosed ? 35 : -12) * -d} ${50 + d * 29} 57)`} />
        </motion.g>
      ))}
      <ellipse cx="50" cy="59" rx="20" ry="17.5" fill={sick ? '#EFE6DA' : FACE} />
      <Fringe sick={sick} />
      <OutfitArt o={outfit} sleepy={eyesClosed} />
      {eyesClosed ? (
        <>
          <path d="M37 57 q4 3 8 0" stroke={INK} strokeWidth="2" fill="none" strokeLinecap="round" />
          <path d="M55 57 q4 3 8 0" stroke={INK} strokeWidth="2" fill="none" strokeLinecap="round" />
        </>
      ) : (
        <motion.g animate={{ scaleY: [1, 1, 0.1, 1] }} transition={{ duration: 4.2, repeat: Infinity, times: [0, 0.9, 0.95, 1] }} style={{ transformOrigin: '50px 57px', transformBox: 'view-box' }}>
          <motion.g animate={look ? { x: [0, -2, -2, 2, 2, 0] } : { x: 0 }} transition={{ duration: 1.5 }}>
            {[41, 59].map((x) => {
              const y = mood === 'think' ? 55 : 57
              return (
                <g key={x}>
                  <ellipse cx={x} cy={y} rx="4.8" ry={tired ? 2.6 : 5.8} fill={INK} />
                  {!tired && <circle cx={x - 1.5 + (mood === 'think' ? 1 : 0)} cy={y - 2} r="1.9" fill="#fff" />}
                  {!tired && <circle cx={x + 1.5} cy={y + 1.8} r="0.9" fill="#fff" />}
                </g>
              )
            })}
          </motion.g>
          {tired && <path d="M36 51 l9 2 M64 51 l-9 2" stroke={INK} strokeWidth="2" strokeLinecap="round" />}
        </motion.g>
      )}
      <ellipse cx="33" cy="65" rx="5" ry="3.3" fill="#FF9FB8" opacity="0.65" />
      <ellipse cx="67" cy="65" rx="5" ry="3.3" fill="#FF9FB8" opacity="0.65" />
      {mood === 'cheer' ? (
        <g>
          <path d="M44.5 65 q5.5 7 11 0z" fill={INK} />
          <path d="M47.5 68.2 q2.5 -2 5 0 q-2.5 1.6 -5 0z" fill="#FF7AA0" />
        </g>
      ) : tired ? <path d="M46 69 q4 -2.5 8 0" stroke={INK} strokeWidth="1.8" fill="none" strokeLinecap="round" /> : mood === 'think' ? <path d="M47 68 h6" stroke={INK} strokeWidth="1.8" strokeLinecap="round" /> : <path d="M46 66 q4 3.6 8 0" stroke={INK} strokeWidth="1.8" fill="none" strokeLinecap="round" />}
      {sick && (
        <g>
          <rect x="54" y="63" width="16" height="3" rx="1.5" fill="#E8EDF7" transform="rotate(18 54 64)" />
          <circle cx="69" cy="69" r="2.4" fill="#E5484D" />
          <circle cx="38" cy="62" r="3.4" fill="#9FD3A8" opacity="0.5" />
        </g>
      )}
      <ExtraArt e={extra} />
      </g>
      </motion.g>
      </motion.g>
      </motion.g>
      {tired && <path d="M68 28 q4 6 0 8 q-4 -2 0 -8z" fill="#9BB5DA" />}
      {mood === 'sleepy' && (
        <motion.text x="74" y="24" fontSize="12" fontWeight="700" fill="#9BB5DA" animate={{ opacity: [0, 1, 0], y: [26, 18, 12] }} transition={{ duration: 2.4, repeat: Infinity }}>
          z
        </motion.text>
      )}
      {mood === 'cheer' &&
        [[16, 22], [84, 20], [88, 60]].map(([x, y], i) => (
          <motion.path key={i} d={`M${x} ${y - 4} l1.5 3 3 1.5 -3 1.5 -1.5 3 -1.5 -3 -3 -1.5 3 -1.5z`} fill={GOLD} animate={{ scale: [0.6, 1.2, 0.6] }} transition={{ duration: 1.2, repeat: Infinity, delay: i * 0.3 }} style={{ transformOrigin: `${x}px ${y}px`, transformBox: 'view-box' }} />
        ))}
    </motion.svg>
  )
}
