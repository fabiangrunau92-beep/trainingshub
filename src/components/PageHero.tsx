import { wisdomFor, type Theme } from '../lib/lumoWisdom'
import { useSettings } from '../store/settingsStore'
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
import { ENTER, LumoCarrier, SceneBack, Traveller, lumoSpot, useHeroState, useReducedMotion } from './lumo/HeroScene'
import { Ampel, ACWR_TEXT } from './extras/Smart'
import { BadgeRow } from './extras/Badges'

export type HeroId = 'sleep' | 'recovery' | 'strain' | 'age'

const CFG: Record<HeroId, { mood: SceneMood; ctx: LumoContext; mood2: 'sleepy' | 'calm' | 'cheer' | 'happy' }> = {
  sleep: { mood: 'night', ctx: 'sleep', mood2: 'sleepy' },
  recovery: { mood: 'rest', ctx: 'recovery', mood2: 'calm' },
  strain: { mood: 'dawn', ctx: 'training', mood2: 'happy' },
  age: { mood: 'day', ctx: 'league', mood2: 'cheer' },
}

const WIS: Record<HeroId, Theme[]> = { sleep: ['night', 'rest'], recovery: ['rest', 'patience', 'hope'], strain: ['effort', 'discipline'], age: ['body', 'humility', 'joy'] }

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
        <path d="M232 128 l0 -26 M232 104 q-10 4 -14 14 M232 108 q10 2 14 12 M232 114 q-8 4 -10 12" stroke="#4CC38A" strokeWidth="3" fill="none" strokeLinecap="round" />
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
  const hs = useHeroState(id)
  const faith = useSettings((s) => s.verses)
  const wis = wisdomFor(day, WIS[id])
  const reduce = !!useReducedMotion()
  const lumoPos = lumoSpot(hs.scene, id === 'age' ? 'right-[11%] bottom-[34%]' : id === 'sleep' ? 'right-[12%] bottom-[22%]' : 'right-[18%] bottom-[8%]')
  const [hr] = useState(() => new Date().getHours())
  const night = id === 'sleep' || hr >= 20 || hr < 6
  const mood = hs.mood ?? (hs.scene === 'bed' ? 'sleepy' : c.mood2)
  const face = <LumoFace scene={hs.scene} mood={mood} size={hs.scene === 'bike' ? 50 : hs.scene === 'peek' ? 76 : 64} outfit={hs.scene === 'bike' ? 'helmet' : look.outfit} extra={wet && !sea.festive ? 'umbrella' : hs.scene === 'beach' ? 'sunglasses' : look.extra} ambient={ambient} />
  const e = ENTER[hs.enter]
  const showAmpel = hs.zone === 'danger' || hs.zone === 'high'
  return (
    <>
    <div className="mb-3 overflow-hidden rounded-[var(--radius-card)] border border-line bg-[var(--color-card)]">
    <div className="relative h-24 overflow-hidden md:h-32">
      <Landscape mood={c.mood} />
      <svg viewBox="0 0 360 160" preserveAspectRatio="xMidYMid slice" className="absolute inset-0 h-full w-full" aria-hidden>
        {hs.scene === 'default' || hs.scene === 'peek' ? <Props id={id} /> : <SceneBack scene={hs.scene} night={night} />}
      </svg>
      {hs.scene === 'track' || hs.scene === 'city' ? (
        <Traveller scene={hs.scene} reduce={reduce}>{face}</Traveller>
      ) : (
        <motion.div className={`absolute ${lumoPos}`} initial={reduce ? false : e.initial} animate={e.animate} transition={{ type: 'spring', stiffness: 110, damping: 13, delay: 0.15 }}>
          <LumoCarrier scene={hs.scene} reduce={reduce}>{face}</LumoCarrier>
        </motion.div>
      )}
      {showAmpel && (
        <motion.div className="absolute top-2 right-2" initial={{ scale: 0.6, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ delay: 0.6 }} title={hs.zone ? ACWR_TEXT[hs.zone] : ''}>
          <Ampel zone={hs.zone} size={9} />
        </motion.div>
      )}
      {hs.bubble && (
        <motion.div initial={{ opacity: 0, x: -8 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.9 }} className="absolute top-2 left-2 max-w-[52%]">
          <p className="relative rounded-md rounded-br-none bg-white/95 px-2.5 py-1.5 text-[12px] leading-snug font-semibold text-[#1C2030] shadow">
            {hs.bubble}
          </p>
        </motion.div>
      )}
    </div>
    <div className="flex items-start justify-between gap-3 px-3.5 pt-2 pb-2.5">
      <div className="min-w-0">
        <h1 className="text-[20px] leading-tight font-extrabold tracking-tight">{title}</h1>
        {faith ? (
          <p className="mt-0.5 font-serif text-[13px] leading-snug italic">
            „{wis.t}“ <span className="text-[11px] not-italic text-label">frei nach {wis.ref}</span>
          </p>
        ) : (
          <p className="mt-0.5 text-[13px] leading-snug text-label">{sub}</p>
        )}
      </div>
      {(w || sea.name) && (
        <div className="mt-1 flex shrink-0 flex-col items-end gap-0.5 text-[11.5px] text-label">
          {w && (
            <span className="flex items-center gap-1">
              <SkyIcon s={w.sky} />
              <span className="num text-text">{Math.round(w.temp)} °C</span>
            </span>
          )}
          {w && w.rain >= 30 && <span>{Math.round(w.rain)} % Regen</span>}
          {sea.name && <span>{sea.name}</span>}
        </div>
      )}
    </div>
    </div>
    <BadgeRow id={id} />
    </>
  )
}
