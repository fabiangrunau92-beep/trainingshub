import { ChartBox } from '../components/ChartBox'
import { TIP } from '../components/chartTip'
import { Area, AreaChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { isoDay } from '../api/intervals'
import { useBody, useIntervals, useSeries } from '../api/queries'
import { SummitScene } from '../components/Illustrations'
import { CountUp } from '../components/CountUp'
import { StrainRecoveryCard } from '../components/PairCharts'
import { Card } from '../components/Card'
import { useJournal } from '../store/journalStore'
import { useUi } from '../store/uiStore'
import { colors } from '../theme/tokens'
import { habitImpact, MIN_HABIT_N } from '../utils/trends'

const short = (iso: string) => `${iso.slice(8, 10)}.${iso.slice(5, 7)}.`
const tip = TIP
const axis = { tick: { fill: colors.label, fontSize: 11 }, tickLine: false, axisLine: false } as const

/** Verläufe: Fitnesspunkte, Tageslast und Erholung, Journal-Analyse (im Tab Belastung) */
export function Trends() {
  const date = useUi((s) => s.date)
  const { data } = useIntervals()
  const entries = useJournal((s) => s.entries)
  const openInfo = useUi((s) => s.openInfo)
  const body = useBody(date)
  const pts = (data?.wellness ?? []).filter((w) => w.date <= isoDay(date) && w.ctl != null).slice(-90).map((w) => ({ label: short(w.date), ctl: Math.round(w.ctl!) }))
  const impact = habitImpact(useSeries(date, 90), entries)

  return (
    <div className="space-y-3">
      <Card title="Fitnesspunkte" onClick={() => openInfo('points')} help="points">
        <div className="mb-2 flex items-center gap-3">
          <SummitScene size={84} progress={body?.points ? body.points.points / Math.max(1, body.points.peak) : 0.5} />
          <div>
            <p className="num text-3xl" style={{ color: colors.strain2 }}>{body?.points ? <CountUp value={body.points.points} /> : '–'}</p>
            <p className="text-xs text-label">
              {body?.points ? `${body.points.week != null ? `${body.points.week >= 0 ? '+' : '−'}${Math.abs(body.points.week)} in 7 Tagen · ` : ''}ohne Training in 7 Tagen: ${body.points.restIn7}` : 'keine Daten'}
            </p>
          </div>
        </div>
        <ChartBox h={120} label="Fitnesspunkte der letzten 90 Tage">
          <ResponsiveContainer>
            <AreaChart data={pts} margin={{ top: 4, right: 0, bottom: 0, left: -24 }}>
              <defs>
                <linearGradient id="ctlg" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0" stopColor={colors.strain2} stopOpacity={0.5} />
                  <stop offset="1" stopColor={colors.strain2} stopOpacity={0} />
                </linearGradient>
              </defs>
              <XAxis dataKey="label" {...axis} interval="preserveStartEnd" minTickGap={24} />
              <YAxis {...axis} domain={['dataMin - 5', 'dataMax + 5']} />
              <Tooltip {...tip} formatter={(v) => [`${v} Punkte`, 'Fitness']} />
              <Area dataKey="ctl" stroke={colors.strain2} strokeWidth={1.25} fill="url(#ctlg)" />
            </AreaChart>
          </ResponsiveContainer>
        </ChartBox>
      </Card>

      <StrainRecoveryCard ranges />

      <Card title="Journal-Analyse (90 Tage)" info={<p>Ø Erholung am Morgen danach, mit und ohne im Vergleich. Zusammenhang, keine Ursache.</p>}>
        <ul className="space-y-2 text-sm">
          {impact.map((h) => (
            <li key={h.key} className="flex items-center justify-between gap-2">
              <span>{h.label}</span>
              {h.delta == null ? (
                <span className="text-xs text-label">ab {MIN_HABIT_N}× mit und ohne ({h.withN}/{h.withoutN})</span>
              ) : (
                <span className="num" style={{ color: h.delta >= 0 ? colors.recGreen : colors.recRed }}>
                  {h.delta >= 0 ? '+' : '−'}{Math.abs(h.delta)} % Erholung
                </span>
              )}
            </li>
          ))}
        </ul>
      </Card>

    </div>
  )
}
