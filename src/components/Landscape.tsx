import { motion } from 'framer-motion'
import { useId } from 'react'

export type SceneMood = 'dawn' | 'day' | 'dusk' | 'night' | 'rest'

const SKY: Record<SceneMood, [string, string, string]> = {
  dawn: ['#2b3a55', '#c98b6b', '#e8c39e'],
  day: ['#3c6e91', '#7fa9c4', '#cfe0ea'],
  dusk: ['#2a2540', '#7a4e6b', '#d58a6a'],
  night: ['#101a38', '#1f2f5c', '#3a4f86'],
  rest: ['#1b2a2a', '#4d6b62', '#a9c2b0'],
}
const HILLS: Record<SceneMood, [string, string, string]> = {
  dawn: ['#3d4a5c', '#2a3443', '#1a212c'],
  day: ['#4f6f5e', '#3c5849', '#2a4034'],
  dusk: ['#3d3148', '#2b2335', '#1b1622'],
  night: ['#26365e', '#1a2748', '#121c36'],
  rest: ['#3f5a50', '#2e443c', '#1f302a'],
}

/** Stimmungsvolle Landschaft (eigene Vektorgrafik) als Bild-Hintergrund */
export function Landscape({ mood, className = '' }: { mood: SceneMood; className?: string }) {
  const id = useId().replace(/:/g, '')
  const [s0, s1, s2] = SKY[mood]
  const [h0, h1, h2] = HILLS[mood]
  const night = mood === 'night'
  const sunY = mood === 'dawn' ? 70 : mood === 'dusk' ? 74 : 30
  return (
    <svg viewBox="0 0 360 160" preserveAspectRatio="xMidYMid slice" className={`absolute inset-0 h-full w-full ${className}`} aria-hidden>
      <defs>
        <linearGradient id={`sky${id}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={s0} />
          <stop offset=".6" stopColor={s1} />
          <stop offset="1" stopColor={s2} />
        </linearGradient>
        <radialGradient id={`sun${id}`}>
          <stop offset="0" stopColor={night ? '#f3f0e0' : '#fff4d6'} />
          <stop offset=".35" stopColor={night ? '#f3f0e0' : '#ffe3a8'} stopOpacity=".9" />
          <stop offset="1" stopColor={night ? '#f3f0e0' : '#ffd38a'} stopOpacity="0" />
        </radialGradient>
        <linearGradient id={`fade${id}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#000" stopOpacity="0" />
          <stop offset="1" stopColor="#000" stopOpacity=".55" />
        </linearGradient>
      </defs>
      <rect width="360" height="160" fill={`url(#sky${id})`} />
      {night &&
        [[30, 20], [80, 40], [130, 15], [200, 32], [250, 12], [300, 45], [335, 22], [165, 55], [60, 62]].map(([x, y], i) => (
          <motion.circle key={i} cx={x} cy={y} r={i % 3 ? 0.8 : 1.2} fill="#fff" animate={{ opacity: [0.3, 1, 0.3] }} transition={{ duration: 2.5 + (i % 4), repeat: Infinity, delay: i * 0.3 }} />
        ))}
      <motion.circle cx={night ? 292 : 270} cy={sunY} r={night ? 26 : 40} fill={`url(#sun${id})`} animate={{ opacity: [0.85, 1, 0.85] }} transition={{ duration: 6, repeat: Infinity }} />
      {night && <circle cx={292} cy={sunY} r={9} fill="#f3f0e0" />}
      {night && <circle cx={296} cy={sunY - 3} r={8} fill={s1} />}
      <path d="M0 104 C50 84 90 92 130 86 C180 78 220 96 270 88 C310 82 340 90 360 86 V160 H0Z" fill={h0} />
      <path d="M0 122 C40 110 80 116 120 108 C170 98 210 118 260 110 C300 104 330 112 360 106 V160 H0Z" fill={h1} />
      <path d="M0 140 C60 128 110 136 170 130 C230 124 290 138 360 128 V160 H0Z" fill={h2} />
      {/* Weg zum Horizont */}
      <path d="M150 160 C170 146 190 138 206 128 C212 124 218 120 224 118" stroke={night ? '#2a3550' : '#d9c9a8'} strokeOpacity=".35" strokeWidth="3" fill="none" strokeLinecap="round" />
      <rect width="360" height="160" fill={`url(#fade${id})`} />
    </svg>
  )
}
