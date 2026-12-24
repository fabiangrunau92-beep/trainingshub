import { usePaceCurves, usePowerCurves } from '../api/queries'
import { colors } from '../theme/tokens'
import { clock } from '../utils/records'
import { powerProfile, runProfile, type Profile } from '../utils/perfProfile'
import { Card } from './Card'

const pctTxt = (p: number) => `${Math.round(p * 100)} %`

function Table({ p, fmt, color }: { p: Profile; fmt: (v: number) => string; color: string }) {
  return (
    <>
      <div className="grid grid-cols-[minmax(0,1.1fr)_repeat(3,minmax(0,1fr))] gap-x-2 gap-y-1.5 text-xs">
        <span className="text-[11px] text-label" />
        <span className="text-right text-[11px] text-label">90 Tage</span>
        <span className="text-right text-[11px] text-label">12 Monate</span>
        <span className="text-right text-[11px] text-label">Bestwert</span>
        {p.rows.map((r) => (
          <div key={r.key} className="contents">
            <span className="truncate text-label">{r.label}</span>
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
          Stark zurzeit: <b>{p.strong.label}</b> ({pctTxt(p.strong.pct!)} deines Bestwerts). Am meisten Luft nach oben: <b>{p.weak.label}</b> ({pctTxt(p.weak.pct!)}).
        </p>
      )}
    </>
  )
}

/** Leistungsprofil: beste Werte der letzten 90 Tage, 12 Monate und aller Zeit – nur eigene Werte */
export function ProfileCard() {
  const { data: pow } = usePowerCurves()
  const { data: pace } = usePaceCurves()
  const pp = powerProfile(pow)
  const rp = runProfile(pace)
  if (!pp.rows.length && !rp.rows.length) return null
  return (
    <Card title="Leistungsprofil">
      {pp.rows.length > 0 && (
        <>
          <p className="label mb-1.5">Rad · Watt</p>
          <Table p={pp} fmt={(w) => String(Math.round(w))} color={colors.strain} />
        </>
      )}
      {rp.rows.length > 0 && (
        <div className={pp.rows.length ? 'mt-4' : ''}>
          <p className="label mb-1.5">Laufen · Zeit</p>
          <Table p={rp} fmt={clock} color={colors.recGreen} />
        </div>
      )}
      <p className="mt-2 text-[11px] text-label">Verglichen wird nur mit deinen eigenen Bestwerten aus Intervals.</p>
    </Card>
  )
}
