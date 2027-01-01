import { go } from '../../lib/go'
import { Bike, Check, Footprints } from 'lucide-react'
import { isTodaySelected, useUi } from '../../store/uiStore'
import { colors, fadeX } from '../../theme/tokens'
import { fmtLimit, limitWarning, type Limit, type LimitState } from '../../utils/limits'
import { nb } from '../../utils/nb'
import { useLimits } from './hooks'
import { Ampel } from './Smart'
import { useAcwr } from './smartHooks'

const TONE: Record<LimitState, string> = { pause: colors.sleep, ok: colors.recGreen, near: colors.recYellow, done: colors.recGreen, over: colors.recRed }
const SPORT = { run: { I: Footprints, t: 'Laufen' }, ride: { I: Bike, t: 'Radfahren' } }

function Row({ l, short }: { l: Limit; short?: boolean }) {
  const c = TONE[l.state]
  const { I, t } = SPORT[l.sport]
  return (
    <li>
      <div className="flex flex-wrap items-baseline justify-between gap-x-2">
        <span className="flex items-center gap-1.5 text-sm font-semibold">
          <I size={16} style={{ color: c }} aria-hidden /> {t}
        </span>
        <span className="ml-auto text-right text-sm whitespace-nowrap">
          {l.state === 'done' ? (
            <span className="inline-flex items-center gap-1 text-lg font-bold" style={{ color: c }}>
              <Check size={18} aria-hidden /> erreicht
            </span>
          ) : l.max > 0 ? (
            <>
              höchstens <span className="num text-xl">{fmtLimit(l.max, l.unit)}</span>
            </>
          ) : (
            <span className="text-lg font-bold">{l.done > 0 ? 'genug' : 'heute Pause'}</span>
          )}
        </span>
      </div>
      {l.max > 0 && (
        <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-line" aria-hidden>
          <div className="tone h-full rounded-full" style={{ width: `${Math.min(100, l.state === 'done' ? 100 : (l.done / l.max) * 100)}%`, background: fadeX(c) }} />
        </div>
      )}
      {l.done > 0 && <p className="mt-1 text-[13px]">{l.state === 'done' ? `Heute ${fmtLimit(l.done, l.unit)} von höchstens ${fmtLimit(l.max, l.unit)}.` : `Heute schon ${fmtLimit(l.done, l.unit)}`}</p>}
      {l.state !== 'done' && (!short || l.state !== 'ok') && <p className={`mt-1 text-[13px] leading-snug ${l.state === 'over' || l.state === 'near' ? '' : 'text-label'}`}>{nb(limitWarning(l) ?? l.why)}</p>}
    </li>
  )
}

/** Obergrenzen für heute statt Trainingsplan, automatisch aus den eigenen Einheiten; `on` = fester Tag, sonst der gewählte */
export function LimitCard({ inSheet = false, on }: { inSheet?: boolean; on?: Date }) {
  const sel = useUi((s) => s.date)
  const date = on ?? sel
  const list = useLimits(date)
  if (!list.length) return null
  // gleicher Pausengrund für beide Sportarten → nur einmal zeigen
  const same = list.length > 1 && list.every((l) => l.state === 'pause' && l.why === list[0].why)
  return (
    <div className={inSheet ? 'rounded-lg border border-line p-3' : 'card p-4'}>
      <p className="label mb-2">{on || isTodaySelected(date) ? 'Dein Limit heute' : 'Limit an diesem Tag'}</p>
      {same ? (
        <>
          <p className="text-lg font-bold">Heute Pause</p>
          <p className="mt-1 text-[13px] leading-snug text-label">{list[0].why}</p>
        </>
      ) : (
        <ul className="space-y-3">
          {list.map((l) => (
            <Row key={l.sport} l={l} />
          ))}
        </ul>
      )}
    </div>
  )
}

/** Limits mit Ampel davor, ohne eigene Karte (in „Heute“ und oben im Training) */
export function LimitsWithAmpel({ hideSamePause = false }: { hideSamePause?: boolean }) {
  const list = useLimits(useUi((s) => s.date))
  const a = useAcwr()
  // Pause für alles steht schon als Überschrift da
  const rows = hideSamePause && list.every((l) => l.state === 'pause') ? [] : list
  if (!rows.length) return null
  return (
    <div {...go('limit')} className="mt-3 flex cursor-pointer items-center gap-3 border-t border-line pt-3">
      <Ampel zone={a?.zone ?? null} size={11} />
      <ul className="min-w-0 flex-1 space-y-2.5">
        {rows.map((l) => (
          <Row key={l.sport} l={l} short />
        ))}
      </ul>
    </div>
  )
}
