import { motion } from 'framer-motion'
import type { LumoMood } from '../../lib/lumo'

/** Lumo: kleines Schaf mit Stirnband (eigene Figur, SVG) */
export function LumoFace({ mood = 'happy', size = 72 }: { mood?: LumoMood; size?: number }) {
  const eyesClosed = mood === 'sleepy'
  const tired = mood === 'tired'
  const band = mood === 'sleepy' ? '#7D8CE8' : '#4CC38A'
  const puffs: [number, number, number][] = [
    [50, 30, 17], [33, 36, 15], [67, 36, 15], [26, 52, 15], [74, 52, 15], [32, 68, 15], [68, 68, 15], [50, 74, 17], [50, 52, 24],
  ]
  return (
    <motion.svg
      width={size}
      height={size}
      viewBox="0 0 100 100"
      aria-hidden
      animate={mood === 'cheer' ? { y: [0, -6, 0] } : mood === 'sleepy' ? { rotate: [0, -3, 0] } : { y: [0, -2, 0] }}
      transition={{ duration: mood === 'cheer' ? 0.9 : 3, repeat: Infinity, ease: 'easeInOut' }}
    >
      {/* Beine */}
      <rect x="36" y="80" width="7" height="14" rx="3.5" fill="#3B3F4A" />
      <rect x="57" y="80" width="7" height="14" rx="3.5" fill="#3B3F4A" />
      {/* Wolle */}
      {puffs.map(([x, y, r], i) => (
        <circle key={i} cx={x} cy={y} r={r} fill="#F6F1E7" stroke="#E4DCCB" strokeWidth="1" />
      ))}
      {/* Ohren */}
      <ellipse cx="29" cy="46" rx="9" ry="5" fill="#4A4F5C" transform={`rotate(${tired || eyesClosed ? 30 : -15} 29 46)`} />
      <ellipse cx="71" cy="46" rx="9" ry="5" fill="#4A4F5C" transform={`rotate(${tired || eyesClosed ? -30 : 15} 71 46)`} />
      {/* Gesicht */}
      <ellipse cx="50" cy="55" rx="17" ry="20" fill="#4A4F5C" />
      {/* Stirnband */}
      <path d="M31 40 Q50 31 69 40 L69 46 Q50 37 31 46Z" fill={band} />
      <path d="M68 41 l10 -4 l-3 7z" fill={band} />
      {/* Augen */}
      {eyesClosed ? (
        <>
          <path d="M40 54 q4 3 8 0" stroke="#fff" strokeWidth="2" fill="none" strokeLinecap="round" />
          <path d="M52 54 q4 3 8 0" stroke="#fff" strokeWidth="2" fill="none" strokeLinecap="round" />
        </>
      ) : (
        <>
          <ellipse cx="44" cy="53" rx="4.2" ry={tired ? 2.5 : 5} fill="#fff" />
          <ellipse cx="56" cy="53" rx="4.2" ry={tired ? 2.5 : 5} fill="#fff" />
          <circle cx={mood === 'think' ? 45 : 44.5} cy={mood === 'think' ? 51 : 54} r="2.2" fill="#1C1F26" />
          <circle cx={mood === 'think' ? 57 : 56.5} cy={mood === 'think' ? 51 : 54} r="2.2" fill="#1C1F26" />
          {tired && <path d="M39 49 l9 2 M61 49 l-9 2" stroke="#4A4F5C" strokeWidth="2.5" />}
        </>
      )}
      {/* Wangen */}
      <circle cx="38" cy="62" r="3" fill="#E86FA8" opacity="0.45" />
      <circle cx="62" cy="62" r="3" fill="#E86FA8" opacity="0.45" />
      {/* Mund */}
      {mood === 'cheer' ? <path d="M43 64 q7 8 14 0z" fill="#fff" /> : tired ? <path d="M45 67 q5 -3 10 0" stroke="#fff" strokeWidth="2" fill="none" strokeLinecap="round" /> : mood === 'think' ? <path d="M46 66 h8" stroke="#fff" strokeWidth="2" strokeLinecap="round" /> : <path d="M44 64 q6 5 12 0" stroke="#fff" strokeWidth="2" fill="none" strokeLinecap="round" />}
      {/* Extras */}
      {tired && <path d="M68 28 q4 6 0 8 q-4 -2 0 -8z" fill="#9BB5DA" />}
      {mood === 'sleepy' && (
        <motion.text x="74" y="24" fontSize="12" fontWeight="700" fill="#9BB5DA" animate={{ opacity: [0, 1, 0], y: [26, 18, 12] }} transition={{ duration: 2.4, repeat: Infinity }}>
          z
        </motion.text>
      )}
      {mood === 'cheer' &&
        [[16, 22], [84, 20], [88, 60]].map(([x, y], i) => (
          <motion.path key={i} d={`M${x} ${y - 4} l1.5 3 3 1.5 -3 1.5 -1.5 3 -1.5 -3 -3 -1.5 3 -1.5z`} fill="#E3B05F" animate={{ scale: [0.6, 1.2, 0.6] }} transition={{ duration: 1.2, repeat: Infinity, delay: i * 0.3 }} style={{ transformOrigin: `${x}px ${y}px` }} />
        ))}
    </motion.svg>
  )
}
