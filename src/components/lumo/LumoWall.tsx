import { WARDROBE, EXTRA_LABEL, type Outfit } from '../../lib/lumoOutfit'
import type { LumoMood } from '../../lib/lumo'
import { LumoFace } from './LumoFace'

const MOODS: LumoMood[] = ['happy', 'calm', 'cheer', 'think', 'tired', 'sleepy']
const OUTFITS: Outfit[] = ['headband', 'helmet', 'nightcap', 'towel', 'medal', 'cap']
const STAGES = [0, 3, 7, 11]

/** Prüfansicht (?lumoextras): Stimmungen, Kleidung, kleine Größen und alle Accessoires auf mehreren Stufen */
export function LumoWall() {
  const row = (t: string, items: React.ReactNode) => (
    <div>
      <p className="text-sm text-text">{t}</p>
      <div className="flex flex-wrap gap-8 p-4">{items}</div>
    </div>
  )
  return (
    <div className="bg-bg p-4">
      {STAGES.map((s) => row(`Stimmung ${s + 1}`, MOODS.map((m) => <LumoFace key={m} size={110} stage={s} mood={m} lively={false} />)))}
      {STAGES.map((s) => row(`Kleidung ${s + 1}`, OUTFITS.map((o) => <LumoFace key={o} size={110} stage={s} outfit={o} lively={false} />)))}
      {row('Klein', Array.from({ length: 12 }, (_, s) => <LumoFace key={s} size={28} stage={s} lively={false} />))}
      {row('Accessoires', WARDROBE.map((e, i) => (
        <div key={e} className="text-center text-xs text-text">
          <LumoFace size={110} stage={i % 2 ? 7 : 3} extra={e} lively={false} />
          {EXTRA_LABEL[e]}
        </div>
      )))}
    </div>
  )
}
