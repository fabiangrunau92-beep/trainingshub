import { useMemo } from 'react'
import { Lightbulb } from 'lucide-react'
import { useDaily, useIntervals } from '../../api/queries'
import { useFeelLog } from '../../store/feelStore'
import { useUi } from '../../store/uiStore'
import { colors } from '../../theme/tokens'
import { patterns } from '../../utils/patterns'
import { Card } from '../Card'
import { useFeelBrain } from '../feel/useFeel'

const TONE = { good: colors.recGreen, warn: colors.recYellow, info: colors.strain2 } as const

/** Muster-Detektor: wiederkehrende Zusammenhänge aus dem letzten Jahr */
export function PatternsCard() {
  const date = useUi((s) => s.date)
  const rows = useDaily(date, 365)
  const { data } = useIntervals()
  const b = useFeelBrain()
  const said = useFeelLog((s) => s.said)
  const all = useMemo(() => (data ? patterns(rows, data.activities) : []), [rows, data])
  // was im Profil als falsch markiert ist, erscheint auch hier nicht
  const list = [
    ...all.filter((p) => said[`p-${p.key}`] !== -1),
    ...(b?.causes ?? []).filter((c) => c.clear && said[`f-${c.key}`] !== -1).map((c) => ({ key: `f-${c.key}`, text: c.text, tone: 'info' as const, n: c.na + c.nb })),
  ]
  return (
    <Card title="Deine Muster">
      {list.length === 0 ? (
        <p className="text-sm text-label">Noch kein klares Muster – dafür braucht es je Vergleich mindestens 8 Tage.</p>
      ) : (
        <ul className="space-y-2">
          {list.map((p) => (
            <li key={p.key} className="flex gap-2.5 border-l-2 pl-2.5 text-sm leading-snug" style={{ borderColor: TONE[p.tone] }}>
              <Lightbulb size={16} className="mt-0.5 shrink-0" color={TONE[p.tone]} aria-hidden />
              <span>
                {p.text} <span className="text-xs text-label">· {p.n} Tage</span>
              </span>
            </li>
          ))}
        </ul>
      )}
    </Card>
  )
}
