import { useMemo } from 'react'
import { ChevronRight } from 'lucide-react'
import { isoDay } from '../api/intervals'
import { useDaily, useIntervals } from '../api/queries'
import { FindingList } from '../components/Findings'
import { Sections } from '../components/Sections'
import { useKcalOf } from '../components/extras/kcalHooks'
import { typeDe } from '../lib/format'
import { tick } from '../lib/haptics'
import { useSettings } from '../store/settingsStore'
import { isTodaySelected, useUi } from '../store/uiStore'
import { alpha, colors } from '../theme/tokens'
import { d0, hmH, report, REPORT_ROWS, type ReportDay } from '../utils/report'

const dm = (iso: string) => `${+iso.slice(8, 10)}.${+iso.slice(5, 7)}.`

/** Balken je Tag über 30 Tage; Tage ohne Wert bleiben leer. part = kräftiger Anteil am Balken */
function DayBars({ days, get, part, color, goal, label }: { days: ReportDay[]; get: (d: ReportDay) => number | null; part?: (d: ReportDay) => number | null; color: string; goal?: number; label: string }) {
  const max = Math.max(goal ?? 0, ...days.map((d) => get(d) ?? 0)) || 1
  return (
    <div role="img" aria-label={label}>
      <div className="relative flex h-20 items-end gap-[2px]">
        {days.map((d) => {
          const v = get(d) ?? 0
          const p = part?.(d)
          return (
            <div key={d.date} className="flex h-full min-w-0 flex-1 items-end rounded-sm bg-line/30">
              {v > 0 && (
                <div className="flex w-full items-end overflow-hidden rounded-sm" style={{ height: `${Math.max(4, (v / max) * 100)}%`, background: part ? alpha(color, 35) : color }}>
                  {p != null && <div className="w-full" style={{ height: `${Math.min(100, (p / v) * 100)}%`, background: color }} />}
                </div>
              )}
            </div>
          )
        })}
        {goal != null && <div className="absolute inset-x-0 border-t border-dashed border-text/70" style={{ bottom: `${(goal / max) * 100}%` }} />}
      </div>
      <div className="mt-1 flex justify-between text-[12px] text-label" aria-hidden>
        <span>{dm(days[0].date)}</span>
        <span>{dm(days[Math.floor(days.length / 2)].date)}</span>
        <span>{dm(days[days.length - 1].date)}</span>
      </div>
    </div>
  )
}

function Stat({ t, v, unit, prev }: { t: string; v: string; unit?: string; prev?: string | null }) {
  return (
    <div className="min-w-0 rounded-lg border border-line p-2.5">
      <p className="text-[12.5px] leading-tight text-label">{t}</p>
      <p className="num mt-0.5 text-xl leading-tight">
        {v}
        {unit && <span className="ml-1 text-xs font-normal text-label">{unit}</span>}
      </p>
      {prev != null && <p className="num mt-0.5 text-[12px] text-label">davor {prev}</p>}
    </div>
  )
}

function Line({ k, v }: { k: string; v: string }) {
  return (
    <div className="flex flex-wrap items-baseline justify-between gap-x-3 py-1.5 text-[13.5px]">
      <span className="text-label">{k}</span>
      <span className="num ml-auto text-right">{v}</span>
    </div>
  )
}

/** Reiter „Bericht“: immer die letzten 30 Tage bis zum gewählten Tag, daneben die 30 Tage davor */
export function Report() {
  const date = useUi((s) => s.date)
  const openWorkout = useUi((s) => s.openWorkout)
  const { data } = useIntervals()
  const rows = useDaily(date, REPORT_ROWS)
  const goal = useSettings((s) => s.manual.sleepGoalH) ?? 8
  const kcalOf = useKcalOf(REPORT_ROWS)
  const end = isoDay(date)
  const r = useMemo(() => (data ? report(end, isTodaySelected(date) ? end : '', rows, data.activities, goal, kcalOf) : null), [data, date, end, rows, goal, kcalOf])
  if (!r) return null
  const { train, sleep, steps, kcal, daily } = r
  if (!r.text && !kcal) return <p className="card p-4 text-sm text-label">Für diese 30 Tage liegen noch keine Daten vor.</p>
  return (
    <Sections
      page="report"
      title="Bericht"
      items={[
        {
          id: 'sum',
          title: 'Überblick',
          node: (
            <section className="card p-4">
              <h2 className="label">
                {dm(r.from)} bis {dm(r.to)}
              </h2>
              {r.text && <p className="mt-1.5 text-[15px] leading-snug">{r.text}</p>}
              <div className="mt-3 grid grid-cols-2 gap-2">
                {train && <Stat t="Training" v={hmH(train.h)} unit="h" prev={hmH(train.prevH)} />}
                {sleep && <Stat t="Schlaf pro Nacht" v={hmH(sleep.avg)} unit="h" prev={sleep.prev != null ? hmH(sleep.prev) : null} />}
                {steps && <Stat t="Schritte pro Tag" v={d0(steps.avg)} prev={steps.prev != null ? d0(steps.prev) : null} />}
                {kcal?.total != null && <Stat t="Kalorien pro Tag" v={d0(kcal.total)} unit="kcal" prev={kcal.prevTotal != null ? d0(kcal.prevTotal) : null} />}
              </div>
            </section>
          ),
        },
        (r.changes.length > 0 || r.open.length > 0) && {
          id: 'changes',
          title: 'Was sich verändert hat',
          node: (
            <section className="card p-4">
              <h2 className="label">Was sich verändert hat</h2>
              <p className="mt-1 text-[12.5px] text-label">30 Tage davor → letzte 30 Tage</p>
              <FindingList list={r.changes} />
              {r.open.length > 0 && (
                <div className="mt-3 rounded-md bg-line/40 px-2.5 py-2 text-[12.5px] leading-snug text-label">
                  <p className="font-semibold">Noch ohne Vergleich</p>
                  {r.open.map((x) => (
                    <p key={x} className="mt-0.5">{x}</p>
                  ))}
                </div>
              )}
            </section>
          ),
        },
        train && train.n > 0 && {
          id: 'train',
          title: 'Training',
          node: (
            <section className="card p-4">
              <h2 className="label mb-2">Training</h2>
              <DayBars days={daily} get={(d) => d.h} color={colors.strain} label="Trainingszeit je Tag" />
              <div className="mt-2 divide-y divide-line">
                <Line k="Einheiten" v={`${train.n} an ${train.days} ${train.days === 1 ? 'Tag' : 'Tagen'}`} />
                {train.sports.map((s) => (
                  <Line key={s.name} k={s.name} v={`${hmH(s.h)} h${s.km >= 1 ? ` · ${d0(s.km)} km` : ''}`} />
                ))}
              </div>
              {train.top && (
                <button type="button" onClick={() => (tick(), openWorkout(train.top!.id))} className="mt-2 flex min-h-12 w-full items-center gap-2 rounded-lg border border-line px-3 py-2 text-left active:bg-line/40">
                  <span className="min-w-0 flex-1">
                    <span className="block text-[12.5px] text-label">Härteste Einheit</span>
                    <span className="block text-[13.5px] font-semibold break-words">
                      {train.top.name || typeDe(train.top.type)}, {dm(train.top.date)}
                    </span>
                  </span>
                  {train.top.load != null && <span className="num text-[13px] text-label">Last {d0(train.top.load)}</span>}
                  <ChevronRight size={16} className="shrink-0 text-label" aria-hidden />
                </button>
              )}
            </section>
          ),
        },
        sleep && {
          id: 'sleep',
          title: 'Schlaf',
          node: (
            <section className="card p-4">
              <h2 className="label mb-2">Schlaf</h2>
              <DayBars days={daily} get={(d) => d.sleepH} goal={goal} color={colors.sleep} label="Schlafdauer je Nacht" />
              <p className="mt-1 text-[12px] text-label">Gestrichelt: dein Ziel von {hmH(goal)} h</p>
              <div className="mt-1 divide-y divide-line">
                <Line k="Ziel erreicht" v={`${sleep.reached} von ${sleep.n} Nächten`} />
                <Line k="Längste Nacht" v={`${hmH(sleep.max.v)} h am ${dm(sleep.max.date)}`} />
                <Line k="Kürzeste Nacht" v={`${hmH(sleep.min.v)} h am ${dm(sleep.min.date)}`} />
              </div>
            </section>
          ),
        },
        steps && {
          id: 'steps',
          title: 'Schritte',
          node: (
            <section className="card p-4">
              <h2 className="label mb-2">Schritte</h2>
              <DayBars days={daily} get={(d) => d.steps} color={colors.recGreen} label="Schritte je Tag" />
              <div className="mt-2 divide-y divide-line">
                <Line k={`Schnitt aus ${steps.n} ${steps.n === 1 ? 'Tag' : 'Tagen'}`} v={d0(steps.avg)} />
                <Line k="Meiste Schritte" v={`${d0(steps.max.v)} am ${dm(steps.max.date)}`} />
              </div>
            </section>
          ),
        },
        kcal && {
          id: 'kcal',
          title: 'Kalorien',
          node: (
            <section className="card p-4">
              <h2 className="label mb-2">Kalorienverbrauch</h2>
              <DayBars days={daily} get={(d) => d.kcal?.total ?? d.kcal?.active ?? null} part={(d) => d.kcal?.active ?? null} color={colors.recYellow} label="Kalorienverbrauch je Tag" />
              {kcal.passive != null && <p className="mt-1 text-[12px] text-label">Kräftig: aktiv, hell: passiv</p>}
              <div className="mt-1 divide-y divide-line">
                {kcal.active != null && <Line k="Aktiv pro Tag" v={`${d0(kcal.active)} kcal`} />}
                {kcal.passive != null && <Line k="Passiv pro Tag" v={`${d0(kcal.passive)} kcal`} />}
                {kcal.total != null && <Line k="Gesamt pro Tag" v={`${d0(kcal.total)} kcal`} />}
              </div>
              <p className="mt-1 text-[12px] text-label">Schnitt aus {kcal.days} {kcal.days === 1 ? 'Tag' : 'Tagen'}</p>
            </section>
          ),
        },
      ]}
    />
  )
}
