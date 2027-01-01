import { usePaceCurves, usePowerCurves } from '../api/queries'
import { colors } from '../theme/tokens'
import { clock } from '../utils/records'
import { powerProfile, runProfile, type Profile } from '../utils/perfProfile'
import { Card } from './Card'

const pctTxt = (p: number) => `${Math.round(p * 100)} %`

function Table({ p, fmt, color }: { p: Profile; fmt: (v: number) => string; color: string }) {
  return (
    <>
      <div className="grid grid-cols-[auto_repeat(3,minmax(0,1fr))] gap-x-2 gap-y-1.5 text-xs">
        <span className="text-[12px] text-label" />
        <span className="text-right text-[12px] text-label">90 Tage</span>
        <span className="text-right text-[12px] text-label">12 Monate</span>
        <span className="text-right text-[12px] text-label">Bestwert</span>
        {p.rows.map((r) => (
          <div key={r.key} className="contents">
            <span className="whitespace-nowrap text-label">{r.label}</span>
            <span className="num text-right" style={{ color: r.pct != null && r.pct >= 0.97 ? color : undefined }}>
              {r.d90 != null ? fmt(r.d90) : '–'}
            </span>
            <span className="num text-right">{r.y != null ? fmt(r.y) : '–'}</span>
            <span className="num text-right text-label">{r.all != null ? fmt(r.all) : '–'}</span>
          </div>
        ))}
      </div>
      {p.strong && p.weak && (
        <p className="mt-2.5 text-[13px] leading-snug">
          Am nächsten an deiner Bestleistung bist du über <b>{p.strong.label}</b> mit {pctTxt(p.strong.pct!)}, am meisten Luft ist über <b>{p.weak.label}</b> mit {pctTxt(p.weak.pct!)}.
        </p>
      )}
    </>
  )
}

/** Leistungsprofil einer Sportart: beste Werte der letzten 90 Tage, 12 Monate und aller Zeit – nur eigene Werte */
export function ProfileCard({ sport }: { sport: 'ride' | 'run' }) {
  const { data: pow } = usePowerCurves()
  const { data: pace } = usePaceCurves()
  const p = sport === 'ride' ? powerProfile(pow) : runProfile(pace)
  if (!p.rows.length) return null
  return (
    <Card to={sport === 'ride' ? 'power' : 'pace'} title={sport === 'ride' ? 'Watt je Dauer' : 'Zeit je Strecke'} info={<p>Verglichen wird nur mit deinen eigenen Bestwerten aus Intervals.</p>}>
      <Table p={p} fmt={sport === 'ride' ? (w) => String(Math.round(w)) : clock} color={sport === 'ride' ? colors.strain : colors.recGreen} />
    </Card>
  )
}
