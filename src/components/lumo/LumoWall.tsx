import { WARDROBE, EXTRA_LABEL, type Extra, type Outfit } from '../../lib/lumoOutfit'
import type { LumoMood } from '../../lib/lumo'
import { LumoFace } from './LumoFace'
import { CARRY, POSES, STILL } from './poses'

const MOODS: LumoMood[] = ['happy', 'calm', 'cheer', 'think', 'tired', 'sleepy']
const OUTFITS: Outfit[] = ['headband', 'helmet', 'nightcap', 'towel', 'medal', 'cap']
const STAGES = [0, 3, 7, 11]
const HAND_EXTRA = new Set<string>(['balloon', 'bottle', 'umbrella', 'suitcase', 'egg', 'wand', 'heartballoon', 'coffee', 'bible', 'guitar', 'mic', 'dumbbell', 'trophy', 'flag', 'kite', 'lantern'])

/** Prüfansicht (?poses oder ?poses=5, dazu &seite, &outfit=helmet, &extra=beanie): alle Haltungen auf einer Stufe */
export function PoseWall({ stage }: { stage: number }) {
  const only = new URLSearchParams(location.search)
  const list = POSES.filter((x) => !only.has('seite') || x.side)
  return (
    <div className="grid grid-cols-10 gap-x-3 gap-y-2 bg-bg p-4">
      {list.map((x, i) => (
        <div key={x.id} className="text-center text-xs text-text">
          <LumoFace size={128} stage={stage} pose={x} outfit={(only.get('outfit') as Outfit) ?? 'headband'} extra={(only.get('extra') as Extra) ?? 'none'} />
          {i + 1} {x.id}
        </div>
      ))}
    </div>
  )
}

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
      {STAGES.map((s) => row(`Stimmung ${s + 1}`, MOODS.map((m) => <LumoFace key={m} size={110} stage={s} mood={m} pose={STILL} />)))}
      {STAGES.map((s) => row(`Kleidung ${s + 1}`, OUTFITS.map((o) => <LumoFace key={o} size={110} stage={s} outfit={o} pose={STILL} />)))}
      {row('Klein', Array.from({ length: 12 }, (_, s) => <LumoFace key={s} size={28} stage={s} />))}
      {row('Accessoires', WARDROBE.map((e, i) => (
        <div key={e} className="text-center text-xs text-text">
          <LumoFace size={110} stage={i % 2 ? 7 : 3} extra={e} pose={HAND_EXTRA.has(e) ? CARRY : STILL} />
          {EXTRA_LABEL[e]}
        </div>
      )))}
    </div>
  )
}
