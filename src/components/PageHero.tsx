import { motion } from 'framer-motion'
import { useState } from 'react'
import { isoDay } from '../api/intervals'
import type { LumoContext } from '../lib/lumo'
import { useLumoLook } from './lumo/useLook'
import { Landscape, type SceneMood } from './Landscape'
import { LumoFace } from './lumo/LumoFace'
import { Cloud, CloudFog, CloudLightning, CloudRain, Snowflake, Sun } from 'lucide-react'
import { SKY_LABEL, type Sky } from '../utils/weather'
import { useNowWeather } from './extras/hooks'
import { season, type Ambient } from '../lib/lumoOutfit'

export type HeroId = 'sleep' | 'recovery' | 'strain' | 'age'

const CFG: Record<HeroId, { mood: SceneMood; ctx: LumoContext; mood2: 'sleepy' | 'calm' | 'cheer' | 'happy' }> = {
  sleep: { mood: 'night', ctx: 'sleep', mood2: 'sleepy' },
  recovery: { mood: 'rest', ctx: 'recovery', mood2: 'calm' },
  strain: { mood: 'dawn', ctx: 'training', mood2: 'happy' },
  age: { mood: 'day', ctx: 'league', mood2: 'cheer' },
}

/** Szenen-Vordergrund je Bereich (eigene Vektorgrafik) */
function Props({ id }: { id: HeroId }) {
  if (id === 'sleep')
    return (
      <g>
        <motion.path d="M250 118 q12 -14 28 -6 q10 -12 26 -2 q16 -2 16 12 q0 10 -14 10 h-50 q-14 0 -6 -14z" fill="#DCE4F5" opacity="0.9" animate={{ x: [0, 6, 0] }} transition={{ duration: 8, repeat: Infinity, ease: 'easeInOut' }} />
        {[0, 1, 2].map((i) => (
          <motion.text key={i} x={322 + i * 8} y={92 - i * 10} fontSize={10 + i * 2} fontWeight="700" fill="#9BB5DA" animate={{ opacity: [0, 1, 0] }} transition={{ duration: 3, repeat: Infinity, delay: i * 0.8 }}>
            z
          </motion.text>
        ))}
      </g>
    )
  if (id === 'recovery')
    return (
      <g>
        <path d="M0 140 Q90 132 180 138 T360 136 V160 H0Z" fill="#6BC3D3" opacity="0.25" />
        <motion.path d="M40 146 q8 -3 16 0 M90 150 q8 -3 16 0 M200 148 q8 -3 16 0" stroke="#CFE8EE" strokeWidth="1.5" fill="none" opacity="0.6" animate={{ x: [0, 10, 0] }} transition={{ duration: 6, repeat: Infinity }} />
        <path d="M300 128 l0 -26 M300 104 q-10 4 -14 14 M300 108 q10 2 14 12 M300 114 q-8 4 -10 12" stroke="#4CC38A" strokeWidth="3" fill="none" strokeLinecap="round" />
      </g>
    )
  if (id === 'strain')
    return (
      <g>
        <path d="M120 160 C160 140 200 130 240 112 C255 106 268 100 280 96" stroke="#F2D7B0" strokeOpacity="0.55" strokeWidth="6" fill="none" strokeLinecap="round" strokeDasharray="1 12" />
        <path d="M300 96 l14 -28 l14 28z" fill="#E86FA8" opacity="0.9" />
        <path d="M314 68 v-14 l10 4 -10 4" fill="#E3B05F" stroke="#E3B05F" strokeWidth="1.5" />
      </g>
    )
  return (
    <g>
      <rect x="250" y="112" width="30" height="24" fill="#8E9AB3" />
      <rect x="282" y="98" width="30" height="38" fill="#E3B05F" />
      <rect x="314" y="118" width="30" height="18" fill="#B98A5A" />
      <text x="297" y="122" textAnchor="middle" fontSize="14" fontWeight="800" fill="#fff">1</text>
      {[[262, 40, '#E86FA8'], [300, 30, '#4E9FE0'], [330, 50, '#4CC38A'], [240, 60, '#E3B05F'], [345, 34, '#A98BE8']].map(([x, y, c], i) => (
        <motion.rect key={i} x={x as number} y={y as number} width="4" height="7" rx="1" fill={c as string} animate={{ y: [y as number, (y as number) + 40], rotate: [0, 180], opacity: [1, 0] }} transition={{ duration: 2.4, repeat: Infinity, delay: i * 0.4 }} />
      ))}
    </g>
  )
}

function SkyIcon({ s }: { s: Sky }) {
  const I = s === 'clear' ? Sun : s === 'rain' ? CloudRain : s === 'snow' ? Snowflake : s === 'storm' ? CloudLightning : s === 'fog' ? CloudFog : Cloud
  return <I size={13} aria-label={SKY_LABEL[s]} />
}

/** Illustrierter Seitenkopf mit Titel und Lumo (passend zum Bereich) */
export function PageHero({ id, title, sub }: { id: HeroId; title: string; sub: string }) {
  const c = CFG[id]
  const [day] = useState(() => isoDay(new Date()))
  const look = useLumoLook(c.ctx, day)
  const w = useNowWeather()
  const sea = season(day)
  const wet = w && (w.sky === 'rain' || w.sky === 'storm')
  const ambient: Ambient = w ? (wet ? (w.sky === 'storm' ? 'storm' : 'rain') : w.sky === 'snow' ? 'snow' : sea.ambient === 'snow' && w.temp > 3 ? 'none' : sea.ambient) : sea.ambient
  const lumoPos = id === 'age' ? 'right-[11%] bottom-[34%]' : id === 'sleep' ? 'right-[12%] bottom-[22%]' : 'right-[18%] bottom-[8%]'
  return (
    <div className="relative mb-3 h-36 overflow-hidden rounded-[var(--radius-card)] border border-line md:h-44">
      <Landscape mood={c.mood} />
      <svg viewBox="0 0 360 160" preserveAspectRatio="xMidYMid slice" className="absolute inset-0 h-full w-full" aria-hidden>
        <Props id={id} />
      </svg>
      <motion.div className={`absolute ${lumoPos}`} initial={{ y: 20, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ type: 'spring', stiffness: 120, damping: 12, delay: 0.15 }}>
        <LumoFace mood={c.mood2} size={64} outfit={look.outfit} extra={wet && !sea.festive ? 'umbrella' : look.extra} ambient={ambient} />
      </motion.div>
      {(w || sea.name) && (
        <div className="absolute top-2 left-2 flex items-center gap-1.5 rounded-md bg-black/35 px-2 py-1 text-[11.5px] text-white backdrop-blur-sm">
          {w && (
            <>
              <SkyIcon s={w.sky} />
              <span className="num">{Math.round(w.temp)} °C</span>
              {w.rain >= 30 && <span className="text-white/75">· {Math.round(w.rain)} % Regen</span>}
            </>
          )}
          {sea.name && <span className={w ? 'border-l border-white/30 pl-1.5' : ''}>{sea.name}</span>}
        </div>
      )}
      <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/55 to-transparent px-4 pt-8 pb-3">
        <h1 className="text-2xl font-extrabold tracking-tight text-white drop-shadow">{title}</h1>
        <p className="max-w-[62%] text-[13px] leading-snug text-white/85">{sub}</p>
      </div>
    </div>
  )
}
