import { useMemo, useState } from 'react'
import { TrendingUp } from 'lucide-react'
import { isoDay } from '../../api/intervals'
import { useIntervals } from '../../api/queries'
import { useUi } from '../../store/uiStore'
import { colors } from '../../theme/tokens'
import { GROUP_LABEL, trainingEffect, VERDICT_TEXT, type Verdict } from '../../utils/effect'
import { Card } from '../Card'
import { Segmented } from '../Segmented'

const pc = (x: number) => `${x >= 0 ? '+' : '−'}${Math.abs(x * 100).toFixed(1).replace('.', ',')} %`
const TONE: Record<Verdict, string> = { wirkt: colors.recGreen, effizienter: colors.recGreen, gleich: colors.label, stillstand: colors.recYellow, sinkt: colors.recRed, weniger: colors.label, schwächer: colors.recYellow, offen: colors.label }

/** Wirkt dein Training? Fitnesspunkte (Belastung) gegen Leistung bei gleichem Puls */
export function EffectCard() {
  const date = useUi((s) => s.date)
  const { data } = useIntervals()
  const [weeks, setWeeks] = useState<4 | 12 | 52>(4)
  const day = isoDay(date)
  const r = useMemo(() => (data ? trainingEffect(data.activities, data.wellness, day, weeks) : null), [data, day, weeks])
  if (!r) return null
  return (
    <Card title="Wirkt dein Training?" action={<TrendingUp size={14} className="text-label" aria-hidden />}>
      <div className="mb-2.5 flex justify-end">
        <Segmented label="Zeitraum" value={weeks} onChange={setWeeks} options={[{ v: 4, t: '4 W' }, { v: 12, t: '12 W' }, { v: 52, t: '1 J' }]} />
      </div>
      <div className="grid grid-cols-[repeat(auto-fit,minmax(6.5rem,1fr))] gap-2 text-center">
        <div className="rounded-md bg-line/50 px-1 py-1.5">
          <p className="text-[12px] text-label">Belastung</p>
          <p className="num text-xl">{r.ctlChange == null ? '–' : `${r.ctlChange >= 0 ? '+' : '−'}${Math.abs(Math.round(r.ctlChange))}`}</p>
          <p className="text-[12px] text-label">Fitnesspunkte</p>
        </div>
        {r.rows.map((x) => (
          <div key={x.group} className="rounded-md bg-line/50 px-1 py-1.5">
            <p className="text-[12px] text-label">{GROUP_LABEL[x.group]}</p>
            <p className="num text-xl" style={{ color: !x.clear ? undefined : x.effChange >= 0.02 ? colors.recGreen : x.effChange <= -0.02 ? colors.recRed : undefined }}>{pc(x.effChange)}</p>
            <p className="text-[12px] text-label">bei gleichem Puls</p>
          </div>
        ))}
      </div>
      <p className="mt-2.5 border-l-2 pl-2.5 text-[13px] leading-snug" style={{ borderColor: r.verdict ? TONE[r.verdict] : colors.label }}>
        {r.verdict ? VERDICT_TEXT[r.verdict] : r.rows.length ? `Deine Fitnesspunkte reichen noch keine ${weeks} Wochen zurück, deshalb fehlt das Urteil.` : `Für einen fairen Vergleich brauche ich je mindestens 4 Einheiten ab 20 Minuten in den letzten ${weeks} Wochen und den ${weeks} Wochen davor.`}
      </p>
      <p className="mt-1.5 text-[12px] leading-snug text-label">
        Verglichen werden die letzten {weeks} Wochen mit den {weeks} davor. Rad: Watt je Herzschlag aus Intervals, Laufen: Meter je Herzschlag. Einheiten mit Brustgurt-Aussetzern zählen nicht.
      </p>
    </Card>
  )
}
