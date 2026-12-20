// oxlint-disable react/only-export-components -- Komponenten + zugehörige Helfer
/**
 * Lumo-Szenen im Seitenkopf: je nach Tag, Training, Phase, Uhrzeit, Wetter und Belastungsampel
 * wechselt Lumo die Umgebung (Zuhause, Rad, Laufbahn, Strand …) – überraschend, aber nachvollziehbar.
 * Nur SVG + wenige transform-Animationen (GPU), keine Timer außer framer-motion.
 */
import { motion, useReducedMotion } from 'framer-motion'
import { useMemo, useState, type ReactNode } from 'react'
import { isoDay } from '../../api/intervals'
import { useDayActivities, useDayMetrics } from '../../api/queries'
import type { LumoMood } from '../../lib/lumo'
import { useExtras } from '../../store/extrasStore'
import { useUi } from '../../store/uiStore'
import type { AcwrZone } from '../../utils/science'
import { useAcwr } from '../extras/smartHooks'
import { useNowWeather } from '../extras/hooks'

export type Scene = 'default' | 'home' | 'bike' | 'track' | 'beach' | 'gym' | 'hammock' | 'city' | 'bed' | 'peek'
export type HeroKey = 'sleep' | 'recovery' | 'strain' | 'age'

const hash = (s: string) => {
  let h = 7
  for (const c of s) h = (h * 31 + c.charCodeAt(0)) | 0
  return Math.abs(h)
}
const pick = <T,>(l: T[], seed: string): T => l[hash(seed) % l.length]

const POOL: Record<HeroKey, Scene[]> = {
  sleep: ['default', 'default', 'bed', 'home', 'peek'],
  recovery: ['default', 'hammock', 'home', 'peek', 'default'],
  strain: ['default', 'bike', 'track', 'gym', 'peek'],
  age: ['default', 'track', 'bike', 'peek', 'default'],
}

const BUBBLE = {
  danger: ['Rot! Heute locker – die Last ist zu schnell gestiegen.', 'Ampel rot. Ich nehm die Hängematte, du auch?', 'Stopp! Mehr Last als dein Körper gewohnt ist.'],
  high: ['Gelb: Last steigt flott. Lieber ruhig dosieren.', 'Achtung, Ampel gelb. Heute kein Heldentum.'],
  sick: ['Tee, Decke, Ruhe. Training kann warten.', 'Krank ist Pause. Ich halte die Couch warm.'],
  record: ['Neuer Bestwert! Ich hab’s gesehen.', 'Das war stark heute.'],
  heat: ['Uff, heiß. Trink was und nimm Tempo raus.'],
  cold: ['Kalt draußen. Länger einlaufen.'],
} as const

export interface HeroState {
  scene: Scene
  mood: LumoMood | null
  bubble: string | null
  zone: AcwrZone | null
  enter: 'drop' | 'left' | 'right' | 'up'
}

export function useHeroState(id: HeroKey): HeroState {
  const date = useUi((s) => s.date)
  const acts = useDayActivities(date)
  const m = useDayMetrics(date)
  const a = useAcwr()
  const phase = useExtras((s) => s.phase?.kind)
  const w = useNowWeather()
  const [hour] = useState(() => new Date().getHours())
  const day = isoDay(date)
  return useMemo(() => {
    const seed = `${day}-${id}-${Math.floor(hour / 4)}`
    const fz = typeof location !== 'undefined' ? new URLSearchParams(location.search).get('zone') : null
    const zone = (fz as AcwrZone | null) ?? a?.zone ?? null
    const rode = acts.some((x) => /Ride/.test(x.type))
    const ran = acts.some((x) => /Run/.test(x.type))
    const walked = acts.some((x) => /Walk/.test(x.type))
    let scene: Scene = pick(POOL[id], seed)
    if (id === 'strain' || id === 'age') {
      if (rode) scene = 'bike'
      else if (ran) scene = 'track'
      else if (walked && hash(seed) % 2) scene = 'city'
    }
    if (id === 'recovery' && zone === 'danger') scene = 'hammock'
    if (hour >= 22 || hour < 5) scene = id === 'sleep' ? 'bed' : 'home'
    if (phase === 'sick' || phase === 'injured') scene = id === 'sleep' ? 'bed' : 'home'
    if (phase === 'vacation') scene = 'beach'
    const force = typeof location !== 'undefined' ? new URLSearchParams(location.search).get('scene') : null
    if (force) scene = force as Scene
    const enter = pick(['drop', 'left', 'right', 'up'] as const, seed + 'e')
    let bubble: string | null = null
    let mood: LumoMood | null = null
    if (zone === 'danger' || zone === 'high') {
      bubble = pick([...BUBBLE[zone]], seed)
      mood = 'think'
    } else if (phase === 'sick') bubble = pick([...BUBBLE.sick], seed)
    else if (w && w.temp >= 28 && id === 'strain') bubble = BUBBLE.heat[0]
    else if (w && w.temp <= -3 && id === 'strain') bubble = BUBBLE.cold[0]
    if (!mood && m?.recovery != null) mood = m.recovery >= 75 ? 'cheer' : m.recovery <= 33 ? 'tired' : null
    return { scene, mood, bubble, zone, enter }
  }, [day, id, hour, a, acts, phase, w, m])
}

/* --------------------------- Hintergrund-Requisiten (viewBox 360×160) --------------------------- */
export function SceneBack({ scene, night }: { scene: Scene; night: boolean }) {
  if (scene === 'home' || scene === 'bed')
    return (
      <g>
        <rect x="0" y="0" width="360" height="160" fill="#1B2540" opacity="0.82" />
        <rect x="186" y="14" width="84" height="62" fill={night ? '#0B1430' : '#7FB2E5'} stroke="#3A4A70" strokeWidth="5" />
        <path d="M228 14 v62 M186 45 h84" stroke="#3A4A70" strokeWidth="3" />
        {night ? <circle cx="252" cy="30" r="8" fill="#F1E7C6" /> : <circle cx="204" cy="30" r="9" fill="#F6D77A" />}
        <rect x="0" y="132" width="360" height="28" fill="#2A3350" />
        <path d="M330 34 h20 l-6 18 h-8z" fill="#E3B05F" opacity="0.9" />
        <path d="M340 52 v76" stroke="#5A6687" strokeWidth="2" />
        <motion.ellipse cx="340" cy="62" rx="40" ry="20" fill="#E3B05F" opacity="0.08" animate={{ opacity: [0.06, 0.12, 0.06] }} transition={{ duration: 4, repeat: Infinity }} />
        {scene === 'home' && <rect x="196" y="104" width="150" height="30" rx="6" fill="#5B4A7A" />}
        {scene === 'bed' && <rect x="190" y="110" width="160" height="22" rx="4" fill="#3E5688" />}
        <rect x="176" y="112" width="12" height="14" rx="2" fill="#E86FA8" />
        {[0, 1].map((i) => (
          <motion.path key={i} d={`M${179 + i * 5} 108 q3 -5 0 -10`} stroke="#DCE4F5" strokeWidth="1.4" fill="none" animate={{ opacity: [0, 0.8, 0], y: [0, -6] }} transition={{ duration: 2.4, repeat: Infinity, delay: i * 1.1 }} />
        ))}
      </g>
    )
  if (scene === 'track')
    return (
      <g>
        <path d="M0 118 Q180 96 360 118 V160 H0Z" fill="#C2574A" opacity="0.9" />
        {[124, 134, 146].map((y, i) => (
          <path key={i} d={`M0 ${y} Q180 ${y - 20 + i * 2} 360 ${y}`} stroke="#F3E3D8" strokeWidth="1.4" fill="none" opacity="0.8" />
        ))}
        <rect x="300" y="86" width="3" height="34" fill="#E8EDF7" />
        <path d="M303 86 h18 v10 h-18z" fill="#E8EDF7" />
        <path d="M303 86 h6 v5 h-6z M315 86 h6 v5 h-6z M309 91 h6 v5 h-6z" fill="#1C2030" />
      </g>
    )
  if (scene === 'beach')
    return (
      <g>
        <path d="M0 112 H360 V130 H0Z" fill="#4FA6D8" opacity="0.85" />
        <motion.path d="M0 116 q20 -4 40 0 t40 0 t40 0 t40 0 t40 0 t40 0 t40 0 t40 0 t40 0" stroke="#DDF1FB" strokeWidth="1.5" fill="none" animate={{ x: [0, -40] }} transition={{ duration: 5, repeat: Infinity, ease: 'linear' }} />
        <path d="M0 128 Q180 120 360 130 V160 H0Z" fill="#E9CF95" />
        <path d="M60 128 q4 -40 -6 -62" stroke="#8B6A44" strokeWidth="5" fill="none" />
        <path d="M54 66 q-22 -2 -32 10 M54 66 q18 -12 34 -4 M54 66 q-6 -18 -22 -22 M54 66 q14 4 18 20" stroke="#3FA067" strokeWidth="6" fill="none" strokeLinecap="round" />
      </g>
    )
  if (scene === 'gym')
    return (
      <g>
        <rect x="0" y="0" width="360" height="160" fill="#16203A" opacity="0.7" />
        <rect x="0" y="134" width="360" height="26" fill="#2B2F3F" />
        {[30, 70, 110].map((x) => (
          <rect key={x} x={x} y="98" width="26" height="36" rx="3" fill="#2F3B5C" stroke="#4E9FE0" strokeOpacity="0.4" />
        ))}
        <text x="44" y="60" fontSize="14" fontWeight="800" fill="#4E9FE0" opacity="0.5">GYM</text>
      </g>
    )
  if (scene === 'hammock')
    return (
      <g>
        <path d="M200 140 V60 M340 140 V60" stroke="#6B4E36" strokeWidth="6" />
        <circle cx="200" cy="54" r="22" fill="#3FA067" opacity="0.85" />
        <circle cx="340" cy="50" r="24" fill="#3FA067" opacity="0.85" />
        <path d="M202 92 Q270 132 338 92" stroke="#E3B05F" strokeWidth="3" fill="none" />
      </g>
    )
  if (scene === 'city')
    return (
      <g>
        {[[8, 60, 34], [46, 40, 28], [78, 70, 40], [124, 50, 30], [250, 56, 36], [292, 34, 30], [326, 64, 34]].map(([x, y, w], i) => (
          <g key={i}>
            <rect x={x} y={y} width={w} height={140 - y} fill="#2C3A5E" opacity="0.85" />
            {Array.from({ length: 4 }, (_, k) => (
              <rect key={k} x={x + 6 + (k % 2) * (w / 2 - 4)} y={y + 10 + Math.floor(k / 2) * 18} width="6" height="8" fill="#E3B05F" opacity={(i + k) % 3 ? 0.25 : 0.8} />
            ))}
          </g>
        ))}
        <rect x="0" y="136" width="360" height="24" fill="#3A4458" />
        <path d="M0 148 H360" stroke="#E8EDF7" strokeWidth="2" strokeDasharray="14 12" opacity="0.6" />
      </g>
    )
  return null
}

/* --------------------------- Träger rund um Lumo (Rad, Decke, Hantel …) --------------------------- */
function Bike({ spin }: { spin: boolean }) {
  const wheel = (cx: number) => (
    <motion.g animate={spin ? { rotate: 360 } : undefined} transition={{ duration: 0.8, repeat: Infinity, ease: 'linear' }} style={{ transformOrigin: `${cx}px 64px`, transformBox: 'view-box' }}>
      <circle cx={cx} cy="64" r="15" stroke="#E8EDF7" strokeWidth="3" fill="none" />
      <path d={`M${cx - 15} 64 H${cx + 15} M${cx} 49 V79`} stroke="#8E9AB3" strokeWidth="1" />
    </motion.g>
  )
  return (
    <svg viewBox="0 0 110 82" width="104" height="78" className="absolute -bottom-1 left-1/2 -translate-x-1/2" aria-hidden overflow="visible">
      {wheel(22)}
      {wheel(88)}
      <path d="M22 64 L44 40 H76 L88 64 M44 40 L56 64 L76 40 M56 64 L22 64 M76 40 L72 30 h10" stroke="#E86FA8" strokeWidth="3.5" fill="none" strokeLinejoin="round" />
      <path d="M40 38 h10" stroke="#1C2030" strokeWidth="4" strokeLinecap="round" />
    </svg>
  )
}

export function LumoCarrier({ scene, children, reduce }: { scene: Scene; children: ReactNode; reduce: boolean }) {
  if (scene === 'bike')
    return (
      <motion.div className="relative h-[100px] w-[110px]" animate={reduce ? undefined : { y: [0, -1.5, 0] }} transition={{ duration: 0.4, repeat: Infinity }}>
        <Bike spin={!reduce} />
        <div className="absolute top-[14px] left-[18px]">{children}</div>
        {!reduce && [0, 1, 2].map((i) => (
          <motion.span key={i} className="absolute left-0 h-[2px] w-5 rounded-full bg-white/50" style={{ top: 50 + i * 9 }} animate={{ x: [0, -18], opacity: [0.7, 0] }} transition={{ duration: 0.6, repeat: Infinity, delay: i * 0.2 }} />
        ))}
      </motion.div>
    )
  if (scene === 'gym')
    return (
      <div className="relative">
        <motion.svg viewBox="0 0 80 16" width="80" height="16" className="absolute top-[2px] left-1/2 -translate-x-1/2" animate={reduce ? undefined : { y: [0, -12, 0] }} transition={{ duration: 1.6, repeat: Infinity, ease: 'easeInOut' }} aria-hidden>
          <rect x="4" y="2" width="8" height="12" rx="2" fill="#8E9AB3" />
          <rect x="68" y="2" width="8" height="12" rx="2" fill="#8E9AB3" />
          <rect x="12" y="6" width="56" height="4" fill="#C9D1E3" />
        </motion.svg>
        {children}
      </div>
    )
  if (scene === 'hammock')
    return (
      <motion.div animate={reduce ? undefined : { rotate: [-5, 5, -5], x: [-3, 3, -3] }} transition={{ duration: 4, repeat: Infinity, ease: 'easeInOut' }} style={{ transformOrigin: '50% -60%' }}>
        {children}
      </motion.div>
    )
  if (scene === 'home' || scene === 'bed')
    return (
      <div className="relative">
        {children}
        <div className="absolute inset-x-[-10px] bottom-[-4px] h-[42%] rounded-t-[10px]" style={{ background: scene === 'bed' ? '#5D7BBF' : '#8C6FB8', boxShadow: 'inset 0 4px 0 rgba(255,255,255,0.15)' }} />
      </div>
    )
  return <>{children}</>
}

/** Position von Lumo im Kopf je Szene (Tailwind-Klassen) */
export function lumoSpot(scene: Scene, fallback: string): string {
  switch (scene) {
    case 'bike': return 'right-[14%] bottom-[10%]'
    case 'track': return 'bottom-[12%]'
    case 'city': return 'bottom-[14%]'
    case 'home': return 'right-[8%] bottom-[18%]'
    case 'bed': return 'right-[8%] bottom-[22%]'
    case 'beach': return 'right-[30%] bottom-[14%]'
    case 'gym': return 'right-[18%] bottom-[16%]'
    case 'hammock': return 'right-[20%] bottom-[30%]'
    case 'peek': return 'right-[8%] -bottom-[18%]'
    default: return fallback
  }
}

/** Laufbahn/Stadt: Lumo zieht von links nach rechts durchs Bild */
export function Traveller({ scene, children, reduce }: { scene: Scene; children: ReactNode; reduce: boolean }) {
  if ((scene !== 'track' && scene !== 'city') || reduce) return <div className="absolute right-[22%] bottom-[12%]">{children}</div>
  const dur = scene === 'track' ? 7 : 14
  return (
    <motion.div className="absolute bottom-[12%]" initial={{ left: '-20%' }} animate={{ left: ['-20%', '110%'] }} transition={{ duration: dur, repeat: Infinity, repeatDelay: scene === 'track' ? 3 : 5, ease: 'linear' }}>
      <motion.div animate={{ y: [0, scene === 'track' ? -7 : -3, 0] }} transition={{ duration: scene === 'track' ? 0.35 : 0.6, repeat: Infinity }}>
        {children}
      </motion.div>
    </motion.div>
  )
}

export const ENTER = {
  drop: { initial: { y: -90, opacity: 0 }, animate: { y: 0, opacity: 1 } },
  left: { initial: { x: -160, opacity: 0 }, animate: { x: 0, opacity: 1 } },
  right: { initial: { x: 160, opacity: 0 }, animate: { x: 0, opacity: 1 } },
  up: { initial: { y: 40, opacity: 0 }, animate: { y: 0, opacity: 1 } },
} as const

export { useReducedMotion }
