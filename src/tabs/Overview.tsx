import { motion } from 'framer-motion'
import { ChevronRight, Info, Plus } from 'lucide-react'
import { isoDay } from '../api/intervals'
import { useBody, useDayActivities, useDayMetrics, useIntervals, useSeries } from '../api/queries'
import { ActivityList } from '../components/ActivityList'
import { Card, Skeleton } from '../components/Card'
import { CountUp } from '../components/CountUp'
import { AgeBadge, Aurora, BatteryScene, FlameScene, HeartScene, MoonScene, SummitScene } from '../components/Illustrations'
import { Ring } from '../components/Ring'
import { Sparkline } from '../components/Sparkline'
import { de1, hm } from '../lib/format'
import { tick } from '../lib/haptics'
import { useJournal } from '../store/journalStore'
import { isTodaySelected, useUi, type InfoKey } from '../store/uiStore'
import { colors, recoveryColor } from '../theme/tokens'
import type { DayMetrics } from '../utils/biometricsEngine'
import { coachTip } from '../utils/coach'

const pct = (v: number) => `${Math.round(v)}%`

function Tile({ title, info, value, fmt, unit, series, base, color, better }: {
  title: string
  info: InfoKey
  value: number | null
  fmt?: (v: number) => string
  unit: string
  series: (number | null)[]
  base: number | null
  color: string
  better: 'up' | 'down' | null
}) {
  const openInfo = useUi((s) => s.openInfo)
  const delta = value != null && base != null ? value - base : null
  const flat = delta == null || Math.abs(delta) < 0.05
  const good = flat || better == null ? null : better === 'up' ? delta! > 0 : delta! < 0
  const f = fmt ?? ((v: number) => String(Math.round(v * 10) / 10).replace('.', ','))
  return (
    <Card title={title} onClick={() => (tick(), openInfo(info))} action={<Info size={13} className="text-label" aria-hidden />}>
      <div className="flex items-baseline gap-1">
        <span className="num text-2xl">{value == null ? '–' : <CountUp value={value} format={f} />}</span>
        {value != null && unit && <span className="text-xs text-label">{unit}</span>}
      </div>
      <p className="mb-1 text-[11px]" style={{ color: good == null ? colors.label : good ? colors.recGreen : colors.recRed }}>
        {delta == null ? 'kein Vergleich' : flat ? '± 0 vs. Ø 30 T.' : `${delta > 0 ? '+' : '−'}${String(Math.abs(Math.round(delta * 10) / 10)).replace('.', ',')} vs. Ø 30 T.`}
      </p>
      <Sparkline values={series} color={color} />
    </Card>
  )
}

const avg = (v: (number | null)[]) => {
  const n = v.filter((x): x is number => x != null)
  return n.length ? n.reduce((a, b) => a + b, 0) / n.length : null
}

/** Wochenbilanz Mo bis gewählter Tag */
function WeekSummary({ week }: { week: DayMetrics[] }) {
  const rec = avg(week.map((d) => d.recovery))
  const strain = week.reduce((s, d) => s + d.strain, 0)
  const sleep = avg(week.map((d) => d.sleepSecs))
  const active = week.filter((d) => d.strain > 0).length
  const items: [string, string, string][] = [
    ['Ø Erholung', rec != null ? `${Math.round(rec)} %` : '–', rec != null ? recoveryColor(rec) : colors.label],
    ['Σ Strain', de1(strain), colors.strain],
    ['Ø Schlaf', sleep != null ? `${hm(sleep)} h` : '–', colors.sleep],
    ['Aktive Tage', `${active}/${week.length}`, colors.text],
  ]
  return (
    <Card title="Diese Woche">
      <div className="grid grid-cols-4 gap-1 text-center">
        {items.map(([k, v, c]) => (
          <div key={k}>
            <p className="num text-base" style={{ color: c }}>{v}</p>
            <p className="text-[10px] leading-tight text-label">{k}</p>
          </div>
        ))}
      </div>
    </Card>
  )
}

export function Overview() {
  const date = useUi((s) => s.date)
  const { setJournalOpen, openInfo } = useUi()
  const q = useIntervals()
  const m = useDayMetrics(date)
  const b = useBody(date)
  const s30 = useSeries(date, 31)
  const acts = useDayActivities(date)
  const tip = coachTip(m, isTodaySelected(date))
  const checkedIn = useJournal((s) => s.entries[isoDay(date)]?.feeling != null)
  const loading = q.isPending && q.fetchStatus === 'fetching'
  const last7 = s30.slice(-7)
  const prev30 = s30.slice(0, -1)
  const dow = (date.getDay() + 6) % 7 // Mo = 0
  const week = s30.slice(-(dow + 1))

  const pick = (f: (d: DayMetrics) => number | null) => [last7.map(f), avg(prev30.map(f))] as const
  const [hrvS, hrvB] = pick((d) => d.hrv)
  const [rhrS, rhrB] = pick((d) => d.restingHR)
  const [respS, respB] = pick((d) => d.respiration)
  const [slS, slB] = pick((d) => (d.sleepSecs != null ? d.sleepSecs / 3600 : null))
  const ctlS = (q.data?.wellness ?? []).filter((w) => w.date <= isoDay(date)).slice(-42).map((w) => w.ctl)

  const recCol = m?.recovery != null ? recoveryColor(m.recovery) : colors.label
  const band = m?.target ? ([m.target[0] / 21, m.target[1] / 21] as [number, number]) : null
  const Art = m?.zone === 'red' ? MoonScene : m?.zone === 'green' ? FlameScene : HeartScene
  const open = (k: InfoKey) => () => (tick(), openInfo(k))

  return (
    <div className="space-y-3">
      {isTodaySelected(date) && !checkedIn && (
        <motion.button
          type="button"
          initial={{ opacity: 0, y: -6 }}
          animate={{ opacity: 1, y: 0 }}
          onClick={() => (tick(), setJournalOpen(true))}
          className="card flex min-h-16 w-full items-center gap-3 overflow-hidden px-3 text-left"
        >
          <MoonScene size={56} />
          <span className="flex-1">
            <span className="block text-sm font-semibold">Morning-Check-in</span>
            <span className="block text-xs text-label">Wie fühlst du dich? 20 Sekunden.</span>
          </span>
          <ChevronRight size={18} className="text-label" />
        </motion.button>
      )}

      <div id="share-card" className="space-y-3">
        <div className="card relative overflow-hidden p-4">
          <Aurora color={recCol} />
          {loading ? (
            <div className="grid grid-cols-3 gap-2">
              {[0, 1, 2].map((i) => <Skeleton key={i} className="mx-auto aspect-square w-full max-w-[104px] rounded-full" />)}
            </div>
          ) : (
            <div className="relative grid grid-cols-3 gap-2">
              <Ring
                progress={m?.sleepPct != null ? m.sleepPct / 100 : null}
                color={colors.sleep}
                value="–"
                count={m?.sleepPct != null ? { n: m.sleepPct, fmt: pct } : undefined}
                label="Schlaf"
                sub={m?.sleepSecs ? hm(m.sleepSecs) + ' h' : undefined}
                onClick={open('sleep')}
              />
              <Ring
                progress={m?.recovery != null ? m.recovery / 100 : null}
                color={recCol}
                value="–"
                count={m?.recovery != null ? { n: m.recovery, fmt: pct } : undefined}
                label="Erholung"
                sub={m?.status === 'building' ? 'vorläufig' : undefined}
                onClick={open('recovery')}
              />
              <Ring
                progress={m ? m.strain / 21 : null}
                color={colors.strain}
                value="–"
                count={m ? { n: m.strain, fmt: de1 } : undefined}
                label="Belastung"
                sub={m?.target ? `Ziel ${de1(m.target[0])}–${de1(m.target[1])}` : undefined}
                band={band}
                onClick={open('strain')}
              />
            </div>
          )}
        </div>

        <Card title="Coach">
          <motion.div key={tip.title} initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="flex items-center gap-3">
            <div className="min-w-0 flex-1">
              <p className="mb-1 font-semibold" style={{ color: m?.zone ? recCol : colors.text }}>{tip.title}</p>
              <p className="text-sm leading-relaxed text-text/85">{tip.text}</p>
            </div>
            <Art size={84} />
          </motion.div>
        </Card>

        <div className="grid grid-cols-2 gap-3">
          <Card title="Energie-Akku" onClick={open('energy')} action={<Info size={13} className="text-label" aria-hidden />}>
            <div className="flex items-center justify-between">
              <span className="num text-2xl">{b?.energy != null ? <CountUp value={b.energy} format={pct} /> : '–'}</span>
              <BatteryScene level={b?.energy ?? null} size={56} />
            </div>
            <p className="mt-1 text-[11px] text-label">{isTodaySelected(date) ? 'jetzt, geschätzt' : 'am Abend, geschätzt'}</p>
          </Card>
          <Card title="Fitnesspunkte" onClick={open('points')} action={<Info size={13} className="text-label" aria-hidden />}>
            <div className="flex items-center justify-between">
              <span className="num text-2xl">{b?.points ? <CountUp value={b.points.points} /> : '–'}</span>
              <SummitScene size={60} progress={b?.points ? b.points.points / Math.max(1, b.points.peak) : 0.5} />
            </div>
            <p className="mt-1 text-[11px]" style={{ color: b?.points?.week == null ? colors.label : b.points.week >= 0 ? colors.recGreen : colors.recRed }}>
              {b?.points?.week == null ? 'kein Vergleich' : `${b.points.week >= 0 ? '+' : '−'}${Math.abs(b.points.week)} in 7 Tagen`}
            </p>
            <Sparkline values={ctlS} color={colors.strain2} height={22} />
          </Card>
        </div>

        <WeekSummary week={week} />

        <div className="grid grid-cols-2 gap-3">
          <Tile title="HRV" info="hrv" value={m?.hrv ?? null} unit="ms" series={hrvS} base={hrvB} color={colors.recGreen} better="up" />
          <Tile title="Ruhepuls" info="rhr" value={m?.restingHR ?? null} unit="bpm" series={rhrS} base={rhrB} color={colors.recRed} better="down" />
          <Tile title="Atemfrequenz" info="resp" value={m?.respiration ?? null} unit="/min" series={respS} base={respB} color={colors.strain2} better={null} />
          <Tile title="Schlafdauer" info="sleepDur" value={m?.sleepSecs != null ? m.sleepSecs / 3600 : null} fmt={(v) => hm(v * 3600)} unit="h" series={slS} base={slB} color={colors.sleep} better="up" />
        </div>

        <div className="grid grid-cols-2 gap-3">
          <Card title="Fitness-Alter" onClick={open('fitAge')} action={<Info size={13} className="text-label" aria-hidden />}>
            <div className="flex items-center justify-between">
              <span className="num text-2xl">{b?.fitAge ? <CountUp value={b.fitAge.fitnessAge} /> : '–'}</span>
              <AgeBadge size={48} />
            </div>
            <p className="mt-1 text-[11px]" style={{ color: b?.fitAge ? (b.fitAge.delta >= 0 ? colors.recGreen : colors.recRed) : colors.label }}>
              {b?.fitAge ? `${Math.abs(b.fitAge.delta)} Jahre ${b.fitAge.delta >= 0 ? 'jünger' : 'älter'}` : `fehlt: ${b?.missing[0] ?? 'Daten'}`}
            </p>
          </Card>
          <Card title="Gewicht" onClick={open('weight')} action={<Info size={13} className="text-label" aria-hidden />}>
            <div className="flex items-baseline gap-1">
              <span className="num text-2xl">{b?.weight != null ? <CountUp value={b.weight} format={de1} /> : '–'}</span>
              {b?.weight != null && <span className="text-xs text-label">kg</span>}
            </div>
            <Sparkline values={(q.data?.wellness ?? []).filter((w) => w.date <= isoDay(date)).slice(-30).map((w) => w.weight)} color={colors.text} />
          </Card>
        </div>
      </div>

      <ActivityList acts={acts} />

      <motion.button
        type="button"
        whileTap={{ scale: 0.9 }}
        onClick={() => (tick(), setJournalOpen(true))}
        className="fixed right-4 bottom-[calc(env(safe-area-inset-bottom)+5rem)] z-20 grid h-14 w-14 place-items-center rounded-full bg-text text-bg shadow-lg shadow-black/60"
        aria-label="Journal-Eintrag"
      >
        <Plus size={26} />
      </motion.button>
    </div>
  )
}
