import { EXTRA2 } from './extras2'
import type { Extra2 } from '../../lib/lumoOutfit'
import { useId } from 'react'
import { dress } from './kits'
import { ROOMS } from './rooms'
import { motion } from './still'
import { STILL, poseFor, type Pose } from './poses'
import { clampStage, nerdArt, type Eyewear, type Face } from './nerdArt'
import { useLumoBody } from '../../store/lumoStore'
import { useExtras } from '../../store/extrasStore'
import type { LumoMood } from '../../lib/lumo'
import type { Ambient, Extra, Outfit } from '../../lib/lumoOutfit'

const HEADGEAR: Outfit[] = ['helmet', 'nightcap', 'cap']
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

const INK = '#1B1730'

/** Hüte ersetzen Haartolle und Stirnband */
const HATS = new Set<string>(['santa', 'party', 'crown', 'beanie', 'cowboy', 'bandana'])
/** sitzen tiefer auf dem Kopf */
const LOW = new Set<string>(['party', 'crown', 'cowboy', 'beanie', 'sunflower', 'clover', 'flower', 'leaf'])
/** Teile, die Lumo in der rechten Hand hält (gezeichnet um x ≈ 82, y ≈ 68) */
const HELD = new Set<string>(['balloon', 'bottle', 'umbrella', 'suitcase', 'egg', 'wand', 'heartballoon', 'coffee', 'bible', 'guitar', 'mic', 'dumbbell', 'trophy', 'flag', 'kite', 'lantern'])
/** Brillen-Accessoires tauschen die eigene Brille aus, statt darüber zu liegen */
const WEAR: Record<string, Eyewear> = { sunglasses: 'sun', nerd: 'horn', swimgoggles: 'swim', monocle: 'none', eyepatch: 'none' }

/** ersetzen die Brille in der Zeichnung selbst */
const WORN = new Set<Eyewear>(['sun', 'horn', 'swim'])

const Raw = ({ a }: { a: string }) => (a ? <g dangerouslySetInnerHTML={{ __html: a }} /> : null)

/**
 * Lumo: Datenforscher im Comic-Stil als festes Bild (nerdArt), von vorn oder von der Seite (poses).
 * Jede Haltung gehört zu einer Szene, die Kleidung und Hintergrund bestimmt (kits, rooms); `outfit` und `extra`
 * gelten nur, wo sie dazu passen. Ohne `pose` sucht poseFor passend zu Szene und Stimmung aus. Bis 40 px nur Kopf und Schultern.
 */
export function LumoFace({ mood = 'happy', size = 72, outfit: wanted = 'headband', extra: asked = 'none', ambient = 'none', stage, scene, pose, spot = '', bare = false }: { mood?: LumoMood; size?: number; outfit?: Outfit; extra?: Extra; ambient?: Ambient; stage?: number; scene?: string; pose?: Pose; /** Stelle in der App, damit nebeneinander verschiedene Haltungen stehen */ spot?: string; /** ohne eigenen Hintergrund, etwa vor einer größeren Szene oder als Sticker */ bare?: boolean }) {
  const clip = useId()
  const auto = useLumoBody()
  const body = clampStage(stage ?? auto)
  const sick = useExtras((x) => x.phase?.kind === 'sick') && stage == null
  const bust = size <= 40
  const umbrella = asked === 'umbrella'
  const ps = pose ?? (bust ? STILL : poseFor(`${spot}${size}${wanted}`, sick ? 'sick' : mood, sick ? 'doctor' : scene, umbrella))
  const set = ps.kit ? dress(ps.kit, ps.room === 'park' || ps.room === 'trail', asked) : { outfit: wanted, extra: asked, wear: WEAR[asked] ?? ('own' as Eyewear) }
  const { outfit, extra, wear } = set
  const held = HELD.has(extra)
  // Zipfel hängen im Profil nach hinten
  const back = ps.side ? 'translate(100 0) scale(-1 1)' : undefined
  const hat = (outfit !== 'none' && HEADGEAR.includes(outfit)) || HATS.has(extra)
  const base: Face = mood === 'happy' || mood === 'calm' ? (stage == null ? 'happy' : 'own') : mood
  const face: Face = sick ? 'tired' : ps.face ?? base
  const sleeping = face === 'sleepy'
  const art = nerdArt(body, { face, wear, hat, band: outfit === 'headband' && !hat, sick, pose: ps, kit: ps.kit })
  const scenic = !bust && !bare && !!ps.room
  const figure = (
    <g transform={scenic ? `translate(50 90) scale(${art.zoom * 0.86}) translate(-100 -262)` : `translate(50 97) scale(${art.zoom}) translate(-100 -262)`}>
      <Raw a={art.aura} />
      {art.foot > 0 && <ellipse cx="100" cy="264" rx={art.foot} ry="6" fill="#000" opacity="0.2" />}
      <Raw a={art.under} />
      <g transform={art.body}>
        <Raw a={art.legs} />
        <g transform={art.lean}>
          <Raw a={art.behind} />
          <Raw a={art.front} />
          <g transform={`rotate(${art.head.tilt} ${art.head.x} ${art.head.y})`}>
            <g transform={`translate(${art.head.x} ${art.head.y}) scale(${art.head.scale}) translate(-100 -140)`}>
              <Raw a={art.head.art} />
              {/* Mützen und Schmuck: Kopf-Koordinaten der Accessoires (Augen bei y = 57) */}
              <g transform="translate(100 100) scale(2.33) translate(-50 -57)">
                {outfit !== 'headband' && outfit !== 'none' && (
                  <g transform={outfit === 'nightcap' ? back : undefined}>
                    <OutfitArt o={outfit} sleepy={sleeping} />
                  </g>
                )}
                {!held && extra !== 'none' && !WORN.has(WEAR[extra] ?? 'own') && !(extra === 'cape' && body >= 5) && (
                  <g transform={LOW.has(extra) ? 'translate(0 9)' : extra === 'santa' ? back : undefined}>
                    <ExtraArt e={extra} />
                  </g>
                )}
                {sick && !ps.side && (
                  <g>
                    <rect x="52" y="67" width="16" height="3" rx="1.5" fill="#E8EDF7" stroke={INK} strokeWidth="1" transform="rotate(18 52 68)" />
                    <circle cx="67" cy="73" r="2.4" fill="#E5484D" stroke={INK} strokeWidth="1" />
                  </g>
                )}
              </g>
            </g>
          </g>
          <Raw a={art.top} />
          {held && (
            <g transform={`translate(${art.hand[0]} ${art.hand[1]}) scale(2) translate(-82 -70)`}>
              <ExtraArt e={extra} />
            </g>
          )}
        </g>
      </g>
      <Raw a={art.bolts} />
      <Raw a={art.over} />
    </g>
  )
  return (
    <svg
      width={size}
      height={size}
      viewBox={bust ? `${art.bust[0]} ${art.bust[1]} ${art.bust[2]} ${art.bust[2]}` : '0 0 100 100'}
      aria-hidden
      data-pose={ps.id}
      overflow={bust ? 'hidden' : 'visible'}
      style={bust ? { borderRadius: 6 } : undefined}
    >
      {scenic ? (
        <>
          <clipPath id={clip}>
            <rect width="100" height="100" rx="14" />
          </clipPath>
          <g clipPath={`url(#${clip})`}>
            <Raw a={ROOMS[ps.room!]} />
            {figure}
          </g>
        </>
      ) : (
        <>
          <AmbientArt a={ambient} />
          {figure}
        </>
      )}
    </svg>
  )
}
