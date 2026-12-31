import { useExtras, type PhaseKind } from '../../store/extrasStore'
import { isTodaySelected } from '../../store/uiStore'
import { useStop } from './hooks'

/** Phasen, in denen ein Rat zum Training nicht passt */
const PAUSED: PhaseKind[] = ['sick', 'injured', 'vacation', 'rest']

/** Passt heute ein Rat zum Training? Nicht beim Zurückblättern, nicht in einer Pause und nicht, wenn das Tageslimit erreicht ist */
export function useAdvise(date: Date): boolean {
  const phase = useExtras((s) => s.phase?.kind)
  const stop = useStop(date)
  return isTodaySelected(date) && !stop && !(phase && PAUSED.includes(phase))
}
