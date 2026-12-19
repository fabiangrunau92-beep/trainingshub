import { motion } from 'framer-motion'
import { Activity as ActIcon, ChevronRight, Plus } from 'lucide-react'
import { useDayActivities, useDayMetrics, useIntervals, useSeries } from '../api/queries'
import { Card, Skeleton } from '../components/Card'
import { Ring } from '../components/Ring'
import { Sparkline } from '../components/Sparkline'
import { de1, hm, typeDe } from '../lib/format'
import { tick } from '../lib/haptics'
import { isoDay } from '../api/intervals'
import { useJournal } from '../store/journalStore'
import { isTodaySelected, useUi } from '../store/uiStore'
import { activityLoad, strainFromLoad, type DayMetrics } from '../utils/biometricsEngine'
import { coachTip } from '../utils/coach'
import { colors, recoveryColor } from '../theme/tokens'

function Tile({ title, value, unit, series, base, color, better }: {
  title: string
  value: number | null
  unit: string
  series: (number | null)[]
  base: number | null
  color: string
  /** höher = besser? (für Trendfarbe) */
  better: 'up' | 'down' | null
}) {
  const delta = value != null && base != null ? value - base : null
  const good = delta == null || better == null || Math.abs(delta) < 0.05 ? null : better === 'up' ? delta >= 0 : delta <= 0
  return (
    <Card title={title}>
      <div className="flex items-baseline gap-1">
        <span className="num text-2xl">{value == null ? '–' : unit === 'h' ? hm(value * 3600) : Math.round(value * 10) / 10}</span>
        {value != null && unit !== 'h' && <span className="text-xs text-label">{unit}</span>}
      </div>
      <p className="mb-1 text-[11px]" style={{ color: good == null ? colors.label : good ? colors.recGreen : colors.recRed }}>
        {delta == null ? 'kein Vergleich' : Math.abs(delta) < 0.05 ? '± 0 vs. Ø 30 T.' : `${delta > 0 ? '+' : '−'}${String(Math.abs(Math.round(delta * 10) / 10)).replace('.', ',')} vs. Ø 30 T.`}
      </p>
      <Sparkline values={series} color={color} />
    </Card>
  )
}

const avg = (v: (number | null)[]) => {
  const n = v.filter((x): x is number => x != null)
  return n.length ? n.reduce((a, b) => a + b, 0) / n.length : null
}

export function Overview() {
  const date = useUi((s) => s.date)
  const { setTab, setJournalOpen, openWorkout } = useUi()
  const q = useIntervals()
  const m = useDayMetrics(date)
  const s30 = useSeries(date, 31)
  const acts = useDayActivities(date)
  const tip = coachTip(m, isTodaySelected(date))
  const last7 = s30.slice(-7)
  const prev30 = s30.slice(0, -1)
  const checkedIn = useJournal((s) => s.entries[isoDay(date)]?.feeling != null)
  const loading = q.isPending && q.fetchStatus === 'fetching'

  const pick = (f: (d: DayMetrics) => number | null) => [last7.map(f), avg(prev30.map(f))] as const
  const [hrvS, hrvB] = pick((d) => d.hrv)
  const [rhrS, rhrB] = pick((d) => d.restingHR)
  const [respS, respB] = pick((d) => d.respiration)
  const [slS, slB] = pick((d) => (d.sleepSecs != null ? d.sleepSecs / 3600 : null))

  const recCol = m?.recovery != null ? recoveryColor(m.recovery) : colors.label
  const band = m?.target ? ([m.target[0] / 21, m.target[1] / 21] as [number, number]) : null

  return (
    <div className="space-y-3">
      {isTodaySelected(date) && !checkedIn && (
        <button type="button" onClick={() => (tick(), setJournalOpen(true))} className="card flex min-h-14 w-full items-center justify-between px-4 text-left">
          <span>
            <span className="block text-sm font-semibold">Morning-Check-in</span>
            <span className="block text-xs text-label">Wie fühlst du dich? 20 Sekunden.</span>
          </span>
          <ChevronRight size={18} className="text-label" />
        </button>
      )}
      <div id="share-card" className="space-y-3">
        <Card>
          {loading ? (
            <div className="grid grid-cols-3 gap-2">
              {[0, 1, 2].map((i) => <Skeleton key={i} className="mx-auto aspect-square w-full max-w-[104px] rounded-full" />)}
            </div>
          ) : (
            <div className="grid grid-cols-3 gap-2">
              <Ring
                progress={m?.sleepPct != null ? m.sleepPct / 100 : null}
                color={colors.sleep}
                value={m?.sleepPct != null ? `${m.sleepPct}%` : '–'}
                label="Schlaf"
                sub={m?.sleepSecs ? hm(m.sleepSecs) + ' h' : undefined}
                onClick={() => (tick(), setTab('sleep'))}
              />
              <Ring
                progress={m?.recovery != null ? m.recovery / 100 : null}
                color={recCol}
                value={m?.recovery != null ? `${m.recovery}%` : '–'}
                label="Erholung"
                sub={m?.status === 'building' ? 'vorläufig' : undefined}
                onClick={() => (tick(), setTab('recovery'))}
              />
              <Ring
                progress={m ? m.strain / 21 : null}
                color={colors.strain}
                value={m ? de1(m.strain) : '–'}
                label="Belastung"
                sub={m?.target ? `Ziel ${de1(m.target[0])}–${de1(m.target[1])}` : undefined}
                band={band}
                onClick={() => (tick(), setTab('strain'))}
              />
            </div>
          )}
        </Card>

        <Card title="Coach">
          <motion.div key={tip.title} initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
            <p className="mb-1 font-semibold" style={{ color: m?.zone ? recCol : colors.text }}>{tip.title}</p>
            <p className="text-sm leading-relaxed text-text/85">{tip.text}</p>
          </motion.div>
        </Card>

        <div className="grid grid-cols-2 gap-3">
          <Tile title="HRV" value={m?.hrv ?? null} unit="ms" series={hrvS} base={hrvB} color={colors.recGreen} better="up" />
          <Tile title="Ruhepuls" value={m?.restingHR ?? null} unit="bpm" series={rhrS} base={rhrB} color={colors.recRed} better="down" />
          <Tile title="Atemfrequenz" value={m?.respiration ?? null} unit="/min" series={respS} base={respB} color={colors.strain2} better={null} />
          <Tile title="Schlafdauer" value={m?.sleepSecs != null ? m.sleepSecs / 3600 : null} unit="h" series={slS} base={slB} color={colors.sleep} better="up" />
        </div>
      </div>

      <Card title="Aktivitäten">
        {acts.length === 0 ? (
          <p className="text-sm text-label">Keine Aktivität an diesem Tag.</p>
        ) : (
          <ul className="-mx-2">
            {acts.map((a) => {
              const load = activityLoad(a)
              return (
                <li key={a.id}>
                  <button type="button" onClick={() => (tick(), openWorkout(a.id))} className="flex min-h-14 w-full items-center gap-3 rounded-xl px-2 text-left active:bg-line/60">
                    <span className="num grid h-10 w-10 shrink-0 place-items-center rounded-full border-2 text-xs" style={{ borderColor: colors.strain }}>
                      {load != null ? de1(strainFromLoad(load)) : <ActIcon size={16} />}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-semibold">{a.name || typeDe(a.type)}</span>
                      <span className="block text-xs text-label">
                        {typeDe(a.type)} · {a.start.slice(11, 16)} · {hm(a.durationSec)} h{a.avgHr ? ` · Ø ${Math.round(a.avgHr)} bpm` : ''}
                      </span>
                    </span>
                    <ChevronRight size={16} className="text-label" />
                  </button>
                </li>
              )
            })}
          </ul>
        )}
      </Card>

      <button
        type="button"
        onClick={() => (tick(), setJournalOpen(true))}
        className="fixed right-4 bottom-[calc(env(safe-area-inset-bottom)+5rem)] z-20 grid h-14 w-14 place-items-center rounded-full bg-text text-bg shadow-lg shadow-black/60"
        aria-label="Journal-Eintrag"
      >
        <Plus size={26} />
      </button>
    </div>
  )
}
