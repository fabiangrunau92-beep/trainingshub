import { colors } from '../theme/tokens'
import type { Take } from '../utils/chartCoach'
import { nb } from '../utils/nb'
import { Chip } from './Chip'

const TONE = { good: colors.recGreen, ok: colors.strain, warn: colors.recYellow, bad: colors.recRed } as const

/** Einschätzung vom Coach unter einem Diagramm: Urteil, höchstens drei Sätze, ein Rat */
export function CoachTake({ t }: { t: Take | null }) {
  if (!t) return null
  return (
    <div className="mt-4 border-t border-line pt-3">
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-[14px] font-bold">Einschätzung</h3>
        <Chip c={TONE[t.tone]}>{t.chip}</Chip>
      </div>
      <p className="mt-1.5 text-[14px] leading-relaxed">{nb(t.text.join(' '))}</p>
      {t.tip && (
        <p className="mt-2 text-[14px] leading-relaxed">
          <strong className="font-bold">Mein Rat:</strong> {nb(t.tip)}
        </p>
      )}
    </div>
  )
}
