import { ChartBox } from '../components/ChartBox'
import { TIP } from '../components/chartTip'
import { Area, AreaChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { useBody, useDaily } from '../api/queries'
import { SummitScene } from '../components/Illustrations'
import { CountUp } from '../components/CountUp'
import { StrainRecoveryCard } from '../components/PairCharts'
import { Card } from '../components/Card'
import { useUi } from '../store/uiStore'
import { MITER, colors } from '../theme/tokens'

const short = (iso: string) => `${iso.slice(8, 10)}.${iso.slice(5, 7)}.`
const tip = TIP
const axis = { tick: { fill: colors.label, fontSize: 11 }, tickLine: false, axisLine: false } as const

/** Verläufe: Fitnesspunkte, Tageslast und Erholung (im Tab Belastung) */
export function Trends() {
  const date = useUi((s) => s.date)
  const openInfo = useUi((s) => s.openInfo)
  const body = useBody(date)
  const pts = useDaily(date, 90).map((w) => ({ label: short(w.date), ctl: w.ctl != null ? Math.round(w.ctl) : null }))

  return (
    <div className="space-y-2.5">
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
              <Area dataKey="ctl" stroke={colors.strain2} strokeWidth={1.25} strokeLinejoin="miter" strokeMiterlimit={MITER} activeDot={false} fill="url(#ctlg)" />
            </AreaChart>
          </ResponsiveContainer>
        </ChartBox>
      </Card>

      <StrainRecoveryCard ranges />
    </div>
  )
}
