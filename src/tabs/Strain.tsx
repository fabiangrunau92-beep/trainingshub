import { PeriodView } from '../components/Period'
import { LoadScience } from '../components/LoadScience'
import { useDayActivities, useDayMetrics, useSportZones } from '../api/queries'
import { ActivityList } from '../components/ActivityList'
import { Card } from '../components/Card'
import { Aurora, FlameScene } from '../components/Illustrations'
import { Ring } from '../components/Ring'
import { ZoneBars } from '../components/ZoneBars'
import { de1 } from '../lib/format'
import { useUi } from '../store/uiStore'
import { Trends } from './Trends'
import { colors, recoveryColor } from '../theme/tokens'

function StrainDay() {
  const date = useUi((s) => s.date)
  const openInfo = useUi((s) => s.openInfo)
  const m = useDayMetrics(date)
  const acts = useDayActivities(date)
  const zones = acts.reduce<number[]>((z, a) => {
    a.hrZoneSecs?.forEach((s, i) => (z[i] = (z[i] ?? 0) + s))
    return z
  }, [])
  const sz = useSportZones(acts.find((a) => a.hrZoneSecs)?.type ?? acts[0]?.type)
  const t = m?.target
  const state = !m || !t ? null : m.strain < t[0] ? `Noch ${de1(t[0] - m.strain)} bis zum Zielbereich.` : m.strain > t[1] ? 'Über dem Ziel – Erholung einplanen.' : 'Im Zielbereich.'
  return (
    <div className="space-y-3">
      <Card className="overflow-hidden" onClick={() => openInfo('strain')}>
        <Aurora color={colors.strain} />
        <FlameScene size={80} className="pointer-events-none absolute top-2 right-2 opacity-80" />
        <div className="relative flex flex-col items-center">
          <Ring
            progress={m ? m.strain / 21 : null}
            color={colors.strain}
            value="–"
            count={m ? { n: m.strain, fmt: de1 } : undefined}
            label="Tages-Strain (0–21)"
            size={180}
            stroke={13}
            band={t ? [t[0] / 21, t[1] / 21] : null}
          />
          {t && m?.recovery != null && (
            <p className="mt-3 text-center text-sm">
              Ziel <span className="num">{de1(t[0])}–{de1(t[1])}</span> bei Erholung{' '}
              <span className="num" style={{ color: recoveryColor(m.recovery) }}>{m.recovery} %</span>
              <br />
              <span className="text-label">{state}</span>
            </p>
          )}
          {!t && <p className="mt-3 text-sm text-label">Ziel-Strain braucht einen Erholungswert.</p>}
        </div>
      </Card>
      <Card title="Herzfrequenz-Zonen heute">
        <ZoneBars secs={zones.length ? Array.from(zones, (x) => x ?? 0) : null} bounds={acts.find((a) => a.hrZones)?.hrZones ?? sz?.hrZones} names={sz?.hrZoneNames} unit="bpm" />
      </Card>
      <ActivityList acts={acts} />
    </div>
  )
}

export function Strain() {
  return <PeriodView metrics={['strain', 'load', 'ctl', 'tsb', 'steps', 'weight']} day={<StrainDay />} extra={(len) => <><LoadScience len={len} /><Trends /></>} />
}
