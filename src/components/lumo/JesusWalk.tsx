/**
 * „Jesus geht mit dir“: Jesus als freundliche Cartoon-Figur im Stil von Lumo, mit Wanderstab,
 * Lumo läuft daneben. Würdevoll: ruhige Haltung, warmer Schein, keine Witze.
 */
import { motion, useReducedMotion } from 'framer-motion'
import { LumoFace } from './LumoFace'

const SKIN = '#E9B98F'
const HAIR = '#6B4A32'
const ROBE = '#F2EEE6'
const SASH = '#D9475E'
const GOLD = '#E3B05F'
const WOOD = '#8B6A44'

export function JesusWalk({ size = 150 }: { size?: number }) {
  const reduce = useReducedMotion()
  return (
    <div className="relative" style={{ width: size * 1.45, height: size }} aria-label="Jesus geht mit dir" role="img">
      <motion.svg viewBox="0 0 100 100" width={size} height={size} className="absolute top-0 left-0" overflow="visible" animate={reduce ? undefined : { y: [0, -1.2, 0] }} transition={{ duration: 1.4, repeat: Infinity, ease: 'easeInOut' }}>
        <circle cx="46" cy="30" r="21" fill={GOLD} opacity="0.18" />
        <circle cx="46" cy="30" r="18" fill="none" stroke={GOLD} strokeWidth="1.6" opacity="0.85" />
        {/* Füße */}
        <ellipse cx="40" cy="96" rx="5" ry="2.2" fill="#8B6A44" />
        <ellipse cx="53" cy="96" rx="5" ry="2.2" fill="#8B6A44" />
        {/* Gewand */}
        <path d="M30 95 Q31 64 36 54 Q46 48 56 54 Q61 64 62 95Z" fill={ROBE} stroke="#DCD5C8" strokeWidth="0.8" />
        <path d="M52 53 Q56 74 58 95 L52 95 Q50 74 47 55Z" fill={SASH} opacity="0.9" />
        <path d="M34 90 Q46 93 60 90" stroke="#DCD5C8" strokeWidth="0.8" fill="none" />
        {/* Arm mit Stab */}
        <path d="M58 58 Q66 62 70 60" stroke={ROBE} strokeWidth="7" strokeLinecap="round" fill="none" />
        <path d="M72 97 V40 Q72 32 66 32 Q61 32 61 37" stroke={WOOD} strokeWidth="2.6" fill="none" strokeLinecap="round" />
        <circle cx="71" cy="60" r="3.4" fill={SKIN} />
        {/* anderer Arm, offen zu Lumo */}
        <path d="M35 58 Q28 66 26 72" stroke={ROBE} strokeWidth="7" strokeLinecap="round" fill="none" />
        <circle cx="25.5" cy="73.5" r="3.4" fill={SKIN} />
        {/* Kopf */}
        <path d="M33 30 Q33 13 46 13 Q59 13 59 30 V42 Q55 48 52 48 H40 Q37 48 33 42Z" fill={HAIR} />
        <ellipse cx="46" cy="30" rx="10.5" ry="12.5" fill={SKIN} />
        <path d="M36.5 34 Q46 50 55.5 34 V38 Q46 52 36.5 38Z" fill={HAIR} />
        <path d="M37 22 Q46 16 55 22" stroke={HAIR} strokeWidth="3" fill="none" strokeLinecap="round" />
        <ellipse cx="42" cy="29" rx="1.6" ry="1.9" fill="#2A1E16" />
        <ellipse cx="50" cy="29" rx="1.6" ry="1.9" fill="#2A1E16" />
        <circle cx="39" cy="33.5" r="2" fill="#E88A8A" opacity="0.35" />
        <circle cx="53" cy="33.5" r="2" fill="#E88A8A" opacity="0.35" />
        <path d="M43 35.5 Q46 38 49 35.5" stroke="#7A3A2A" strokeWidth="1.2" fill="none" strokeLinecap="round" />
      </motion.svg>
      <div className="absolute bottom-0" style={{ left: size * 0.78 }}>
        <LumoFace size={size * 0.62} mood="happy" outfit="headband" stage={2} lively={false} />
      </div>
    </div>
  )
}
