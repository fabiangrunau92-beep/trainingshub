import { EXTRA2 } from './extras2'
import type { Extra2 } from '../../lib/lumoOutfit'
import { motion, type TargetAndTransition } from 'framer-motion'
import { useEffect, useRef, useState, type RefObject } from 'react'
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
  tilt: { rotate: [0, 12, 12, 0] },
  spin: { rotate: [0, 360], scale: [1, 0.9, 1] },
  look: {},
  stretch: { scaleX: [1, 1.12, 0.94, 1], scaleY: [1, 0.9, 1.08, 1] },
  // 30 neue Bewegungen
  roll: { x: [0, 16, 0], rotate: [0, 360, 360] },
  rollBack: { x: [0, -16, 0], rotate: [0, -360, -360] },
  backflip: { y: [0, -22, -22, 0], rotate: [0, -180, -360, -360] },
  frontflip: { y: [0, -22, -22, 0], rotate: [0, 180, 360, 360] },
  twirl: { rotate: [0, 720], scale: [1, 0.85, 1] },
  doubleHop: { y: [0, -10, 0, -16, 0], scaleY: [1, 0.9, 1.06, 0.9, 1] },
  bounceBall: { y: [0, -18, 0, -10, 0, -4, 0], scaleY: [1, 1.05, 0.85, 1.03, 0.9, 1, 1] },
  shiver: { x: [0, -2, 2, -2, 2, -1, 1, 0] },
  moonwalk: { x: [0, -10, -20, -10, 0], rotate: [0, -4, 0, -4, 0] },
  nod: { y: [0, 3, 0, 3, 0], rotate: [0, 3, 0, 3, 0] },
  headShake: { rotate: [0, -6, 6, -6, 6, 0], x: [0, -1, 1, -1, 1, 0] },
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
  pendulum: { rotate: [0, 20, -20, 14, -14, 6, 0] },
} satisfies Record<string, TargetAndTransition>
type Gesture = keyof typeof GESTURE_ANIM
const GESTURES = (Object.keys(GESTURE_ANIM) as Gesture[]).filter((g) => g !== 'idle')
const LONG: Gesture[] = ['twirl', 'bounceBall', 'moonwalk', 'dizzy', 'pendulum', 'jelly', 'dance', 'hopLeft', 'hopRight', 'sprint']

const BIG: Gesture[] = ['roll', 'rollBack', 'backflip', 'frontflip', 'twirl', 'bounceBall', 'moonwalk', 'dance', 'hopLeft', 'hopRight', 'doubleHop', 'jelly', 'pendulum', 'squash', 'zoom', 'float', 'sneeze', 'bow', 'dizzy']
const rnd = <T,>(l: T[]) => l[Math.floor(Math.random() * l.length)]

/**
 * Bewegungen: sobald Lumo ins Bild kommt, eine große Bewegung (Rolle, Salto …),
 * danach alle 3–8 s eine zufällige. Außerhalb des Bildes oder bei verborgener App: Pause (Akku).
 */
function useGesture(enabled: boolean, ref: RefObject<SVGSVGElement | null>): [Gesture, () => void] {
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
        play(first || Math.random() < 0.7 ? rnd(BIG) : rnd(GESTURES))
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
  }, [enabled, ref])
  return [g, () => (setG(rnd(BIG)), setTimeout(() => setG('idle'), 2000))]
}

const WOOL = '#F6F1E7'
const WOOL_EDGE = '#E4DCCB'
const SKIN = '#4A4F5C'
const LEG = '#3B3F4A'
const BASE: [number, number, number][] = [
  [50, 30, 17], [33, 36, 15], [67, 36, 15], [26, 52, 15], [74, 52, 15], [32, 68, 15], [68, 68, 15], [50, 74, 17], [50, 52, 24],
]

/**
 * Lumos Figur in 12 kleinen Schritten (wie die Ränge 1–12): vom runden Wollknäuel zum Champion.
 * Bleibt süß: gleiches Gesicht, nur Taille, Beine, Arme und Haltung ändern sich.
 */
function LumoBody({ stage, sick }: { stage: number; sick: boolean }) {
  const t = Math.max(0, Math.min(11, stage))
  const k = t / 11
  const wool = sick ? '#E9EEE6' : WOOL
  const puffs = BASE.map(([x, y, r]): [number, number, number] => {
    const low = y >= 60
    const shoulder = y <= 40
    const fx = low ? 1 - 0.42 * k : shoulder ? 1 + 0.08 * k : 1 - 0.12 * k
    const fr = low ? 1 - 0.36 * k : shoulder ? 1 : r === 24 ? 1 - 0.3 * k : 1 - 0.14 * k
    return [50 + (x - 50) * fx, y - (low ? 3 * k : 0), r * fr]
  })
  // Bäuchlein in den ersten Rängen, wird schrittweise kleiner
  if (t <= 3) {
    const b = 14 - t * 2.5
    puffs.push([40, 74, b], [60, 74, b], [50, 80, b - 1])
  }
  const legH = 14 + 7 * k
  const legW = 7 - 1.2 * k
  const legY = 80 - 5 * k
  const lx = 39 + 2 * k
  const rx = 61 - 2 * k - legW
  return (
    <g>
      {t === 11 && <circle cx="50" cy="55" r="44" fill="none" stroke={GOLD} strokeWidth="2" opacity="0.35" />}
      {[lx, rx].map((x) => (
        <g key={x}>
          <rect x={x} y={legY} width={legW} height={legH} rx={legW / 2} fill={LEG} />
          {t >= 9 && <ellipse cx={x + legW / 2} cy={legY + legH * 0.55} rx={legW * 0.6} ry={legH * 0.17} fill={LEG} />}
          {t >= 4 && <rect x={x - 1} y={legY + legH - 3} width={legW + 3} height="4" rx="2" fill={t >= 8 ? PINK : '#E8EDF7'} />}
        </g>
      ))}
      {puffs.map(([x, y, r], i) => (
        <circle key={i} cx={x} cy={y} r={r} fill={wool} stroke={WOOL_EDGE} strokeWidth="1" />
      ))}
      {t >= 6 && t <= 9 &&
        [-1, 1].map((d) => (
          <g key={d}>
            <path d={`M${50 + d * 27} 56 q${d * 9} 6 ${d * 10} 16`} stroke={SKIN} strokeWidth="5" fill="none" strokeLinecap="round" />
            {t >= 8 && <ellipse cx={50 + d * 33} cy="62" rx="3.4" ry="4.2" fill={SKIN} />}
            <circle cx={50 + d * 37} cy="72" r="3.4" fill={SKIN} />
          </g>
        ))}
      {t >= 10 &&
        [-1, 1].map((d) => (
          <g key={d}>
            <path d={`M${50 + d * 28} 54 l${d * 12} 2 l${d * 2} -13`} stroke={SKIN} strokeWidth="5" fill="none" strokeLinecap="round" strokeLinejoin="round" />
            <ellipse cx={50 + d * 35} cy="52" rx="4.6" ry="3.8" fill={SKIN} />
            <circle cx={50 + d * 42} cy="42" r="3.8" fill={SKIN} />
          </g>
        ))}
      {t === 11 && <path d="M80 24 l1.5 3 3 1.5 -3 1.5 -1.5 3 -1.5 -3 -3 -1.5 3 -1.5z" fill={GOLD} />}
    </g>
  )
}

/** Lumo: kleines Schaf (eigene Figur, SVG) mit Outfit je Bereich und täglichem Überraschungs-Accessoire */
export function LumoFace({ mood = 'happy', size = 72, outfit = 'headband', extra = 'none', ambient = 'none', lively = true, stage }: { mood?: LumoMood; size?: number; outfit?: Outfit; extra?: Extra; ambient?: Ambient; lively?: boolean; stage?: number }) {
  const auto = useLumoBody()
  const body = stage ?? auto
  const sick = useExtras((x) => x.phase?.kind === 'sick') && stage == null
  const svgRef = useRef<SVGSVGElement>(null)
  const [g, poke] = useGesture(lively && mood !== 'sleepy', svgRef)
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
      <motion.g key={g} animate={GESTURE_ANIM[g]} transition={{ duration: g === 'spin' ? 0.9 : LONG.includes(g) ? 1.8 : 1.1, ease: 'easeInOut' }} style={{ transformOrigin: '50px 92px', transformBox: 'view-box' }}>
      <LumoBody stage={body} sick={sick} />
      <ellipse cx="29" cy="46" rx="9" ry="5" fill="#4A4F5C" transform={`rotate(${tired || eyesClosed ? 30 : -15} 29 46)`} />
      <ellipse cx="71" cy="46" rx="9" ry="5" fill="#4A4F5C" transform={`rotate(${tired || eyesClosed ? -30 : 15} 71 46)`} />
      <ellipse cx="50" cy="55" rx="17" ry="20" fill="#4A4F5C" />
      <OutfitArt o={outfit} sleepy={eyesClosed} />
      {eyesClosed ? (
        <>
          <path d="M40 54 q4 3 8 0" stroke="#fff" strokeWidth="2" fill="none" strokeLinecap="round" />
          <path d="M52 54 q4 3 8 0" stroke="#fff" strokeWidth="2" fill="none" strokeLinecap="round" />
        </>
      ) : (
        <motion.g animate={{ scaleY: [1, 1, 0.1, 1] }} transition={{ duration: 4.2, repeat: Infinity, times: [0, 0.9, 0.95, 1] }} style={{ transformOrigin: '50px 53px', transformBox: 'view-box' }}>
          <ellipse cx="44" cy="53" rx="4.2" ry={tired ? 2.5 : 5} fill="#fff" />
          <ellipse cx="56" cy="53" rx="4.2" ry={tired ? 2.5 : 5} fill="#fff" />
          <motion.g animate={look ? { x: [0, -2, -2, 2, 2, 0] } : { x: 0 }} transition={{ duration: 1.5 }}>
            <circle cx={mood === 'think' ? 45 : 44.5} cy={mood === 'think' ? 51 : 54} r="2.2" fill="#1C1F26" />
            <circle cx={mood === 'think' ? 57 : 56.5} cy={mood === 'think' ? 51 : 54} r="2.2" fill="#1C1F26" />
          </motion.g>
          {tired && <path d="M39 49 l9 2 M61 49 l-9 2" stroke="#4A4F5C" strokeWidth="2.5" />}
        </motion.g>
      )}
      <circle cx="38" cy="62" r="3" fill={PINK} opacity="0.45" />
      <circle cx="62" cy="62" r="3" fill={PINK} opacity="0.45" />
      {mood === 'cheer' ? <path d="M43 64 q7 8 14 0z" fill="#fff" /> : tired ? <path d="M45 67 q5 -3 10 0" stroke="#fff" strokeWidth="2" fill="none" strokeLinecap="round" /> : mood === 'think' ? <path d="M46 66 h8" stroke="#fff" strokeWidth="2" strokeLinecap="round" /> : <path d="M44 64 q6 5 12 0" stroke="#fff" strokeWidth="2" fill="none" strokeLinecap="round" />}
      {sick && (
        <g>
          <rect x="54" y="63" width="16" height="3" rx="1.5" fill="#E8EDF7" transform="rotate(18 54 64)" />
          <circle cx="69" cy="69" r="2.4" fill="#E5484D" />
          <circle cx="38" cy="62" r="3.4" fill="#9FD3A8" opacity="0.5" />
        </g>
      )}
      <ExtraArt e={extra} />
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
