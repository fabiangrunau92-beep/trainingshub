import { useMemo } from 'react'
import { useDaily, useIntervals } from '../api/queries'
import { addDaysIso } from '../utils/biometricsEngine'
import { isoDay } from '../api/intervals'
import { distribution, monotony } from '../utils/load'
import { closedDays } from '../utils/science'
import { useAcwr } from './extras/smartHooks'
import { useUi } from '../store/uiStore'
import { colors } from '../theme/tokens'
import { Card } from './Card'

const d2 = (v: number) => v.toFixed(2).replace('.', ',')
const ACWR_COL = { low: colors.label, sweet: colors.recGreen, high: colors.recYellow, danger: colors.recRed, restart: colors.strain }
const ACWR_TXT = { low: 'weniger als sonst', sweet: 'wie gewohnt', high: 'erhöht', danger: 'stark gestiegen', restart: 'Wiedereinstieg' }

/** ACWR, Monotonie, Intensitätsverteilung für den gewählten Zeitraum */
export function LoadScience({ len }: { len: number }) {
  const date = useUi((s) => s.date)
  const { data } = useIntervals()
  const rows = useDaily(date, 8)
  const a = useAcwr()
  const end = isoDay(date)
  const r = useMemo(() => {
    const loads = closedDays(rows, isoDay(new Date()))
    const acts = (data?.activities ?? []).filter((a) => a.date <= end && a.date > addDaysIso(end, -len))
    return { m: monotony(loads.slice(-7)), d: distribution(acts) }
  }, [rows, data, end, len])
  const { m, d } = r
  return (
    <Card to="zones" title="Trainingssteuerung">
      <div className="grid grid-cols-3 gap-2 text-center">
        <div className="rounded-xl border border-line px-1 py-2">
          <p className="text-[12px] text-label">Akut : Chronisch</p>
          <p className="num text-lg" style={{ color: a ? ACWR_COL[a.zone] : colors.label }}>{a ? d2(a.ratio) : '–'}</p>
          <p className="text-[12px] text-label">{a ? ACWR_TXT[a.zone] : 'braucht 28 Tage Daten'}</p>
        </div>
        <div className="rounded-xl border border-line px-1 py-2">
          <p className="text-[12px] text-label">Monotonie</p>
          <p className="num text-lg" style={{ color: m && m.monotony > 2 ? colors.recYellow : colors.text }}>{m ? d2(Math.min(m.monotony, 9.99)) : '–'}</p>
          <p className="text-[12px] text-label">{m ? (m.monotony > 2 ? 'zu gleichförmig' : 'gut gemischt') : 'kein Training'}</p>
        </div>
        <div className="rounded-xl border border-line px-1 py-2">
          <p className="text-[12px] text-label">Tageslast der Woche</p>
          <p className="num text-lg">{m ? m.strain : '–'}</p>
          <p className="text-[12px] text-label">Last × Monotonie</p>
        </div>
      </div>
      <p className="mt-3 mb-1 text-xs text-label">
        Intensität ({d.totalH.toFixed(1).replace('.', ',')} h){d.model !== 'zu wenig Daten' ? ` · ${d.model}` : ''}
      </p>
      {d.model !== 'zu wenig Daten' ? (
        <>
          <div className="flex h-2.5 overflow-hidden rounded-full">
            <div style={{ width: `${d.low * 100}%`, background: colors.recGreen }} />
            <div style={{ width: `${d.mid * 100}%`, background: colors.recYellow }} />
            <div style={{ width: `${d.high * 100}%`, background: colors.recRed }} />
          </div>
          <p className="mt-1 text-xs text-label">
            locker {Math.round(d.low * 100)} % · mittel {Math.round(d.mid * 100)} % · hart {Math.round(d.high * 100)} %{d.pi != null ? ` · PI ${d2(d.pi)}` : ''}
          </p>
        </>
      ) : (
        <p className="text-xs text-label">–</p>
      )}
    </Card>
  )
}
