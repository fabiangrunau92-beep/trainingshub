import { useSettings } from '../store/settingsStore'
import { nightVerse } from '../lib/verses'
import { isoDay } from '../api/intervals'
import { PeriodView } from '../components/Period'
import { BAR_TIP } from '../components/chartTip'
import { useMemo, useState } from 'react'
import { Bar, BarChart, Cell, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { useDayMetrics, useIntervals, useSeries, useWellnessDay } from '../api/queries'
import { sleepBank, type SleepBank } from '../utils/sleepBank'
import { Info } from 'lucide-react'
import { Card } from '../components/Card'
import { Aurora, MoonScene } from '../components/Illustrations'
import { Ring } from '../components/Ring'
import { Segmented } from '../components/Segmented'
import { hm, hoursDe } from '../lib/format'
import { useUi } from '../store/uiStore'
import { colors } from '../theme/tokens'

const short = (iso: string) => `${iso.slice(8, 10)}.${iso.slice(5, 7)}.`
const LVL_COL = { gut: colors.recGreen, leicht: colors.recYellow, deutlich: '#E39A5F', hoch: colors.recRed }

function SleepBankCard({ b }: { b: SleepBank }) {
  const debt = Math.max(0, -b.balanceH)
  const col = LVL_COL[b.level]
  const max = Math.max(1, ...b.nights.map((n) => Math.abs(n.deltaH ?? 0)))
  return (
    <Card title="Schlafkonto · 14 Nächte">
      <div className="flex items-end justify-between">
        <div>
          <p className="num text-3xl" style={{ color: col }}>
            {b.balanceH > 0 ? '+' : b.balanceH < 0 ? '−' : ''}
            {hoursDe(Math.abs(b.balanceH))}
          </p>
          <p className="text-xs text-label">{debt >= 0.1 ? `Schlafschuld · ${b.level}` : 'ausgeglichen'}</p>
        </div>
        <div className="text-right text-xs text-label">
          <p>7 Nächte: <span className="num text-text">{b.week > 0 ? '+' : b.week < 0 ? '−' : ''}{hoursDe(Math.abs(b.week))}</span></p>
          {b.payback > 0 && <p>Ausgleich: ~{b.payback} Nächte mit +1 h</p>}
        </div>
      </div>
      <div className="mt-3 flex h-16 items-center gap-1" role="img" aria-label="Saldo je Nacht">
        {b.nights.map((n) => {
          const h = n.deltaH == null ? 0 : (Math.abs(n.deltaH) / max) * 30
          return (
            <div key={n.date} className="flex h-full flex-1 flex-col justify-center">
              <div className="flex h-1/2 items-end">{n.deltaH != null && n.deltaH > 0 && <div className="w-full rounded-t-sm" style={{ height: h, background: colors.recGreen }} />}</div>
              <div className="h-px w-full bg-line" />
              <div className="flex h-1/2 items-start">{n.deltaH != null && n.deltaH < 0 && <div className="w-full rounded-b-sm" style={{ height: h, background: colors.recRed }} />}{n.deltaH == null && <div className="mx-auto mt-0.5 h-1 w-1 rounded-full bg-line" />}</div>
            </div>
          )
        })}
      </div>
      <p className="mt-1 text-[10px] text-label">Schlaf minus Bedarf je Nacht · {b.measured}/14 gemessen · Berechnet</p>
    </Card>
  )
}

function SleepDay() {
  const date = useUi((s) => s.date)
  const openInfo = useUi((s) => s.openInfo)
  const m = useDayMetrics(date)
  const w = useWellnessDay(date)
  const { data } = useIntervals()
  const iso = isoDay(date)
  const bank = useMemo(() => (data ? sleepBank(data.wellness, data.activities, iso) : null), [data, iso])
  const [range, setRange] = useState(7)
  const series = useSeries(date, range)
  const bars = series.map((d) => ({ label: short(d.date), h: d.sleepSecs != null ? d.sleepSecs / 3600 : 0, need: d.need.totalH, pct: d.sleepPct }))
  const avgH = (() => {
    const v = series.map((d) => d.sleepSecs).filter((x): x is number => x != null)
    return v.length ? v.reduce((a, b) => a + b, 0) / v.length / 3600 : null
  })()

  const rows = m
    ? [
        ['Grundbedarf', m.need.baseH],
        ['Belastung gestern', m.need.strainH],
        ['Schlafschuld', m.need.debtH],
      ]
    : []

  const versesOn = useSettings((s) => s.verses)
  const nv = nightVerse(isoDay(date))
  return (
    <div className="space-y-3">
      <Card className="overflow-hidden" onClick={() => openInfo('sleep')} >
        <Aurora color={colors.sleep} />
        <MoonScene size={110} className="pointer-events-none absolute -top-2 right-0 opacity-90" />
        <div className="relative flex items-center gap-4">
          <Ring progress={m?.sleepPct != null ? m.sleepPct / 100 : null} color={colors.sleep} value="–" count={m?.sleepPct != null ? { n: m.sleepPct, fmt: (v) => `${Math.round(v)}%` } : undefined} label="Schlafleistung" size={128} stroke={10} />
          <div className="space-y-2 text-sm">
            <p>
              <span className="label block">Geschlafen</span>
              <span className="num text-lg">{hm(m?.sleepSecs)} h</span>
            </p>
            <p>
              <span className="label block">Bedarf</span>
              <span className="num text-lg">{m ? hm(m.need.totalH * 3600) : '–'} h</span>
            </p>
            {w?.sleepScore != null && (
              <p>
                <span className="label block">Score Uhr</span>
                <span className="num text-lg">{Math.round(w.sleepScore)}</span>
              </p>
            )}
          </div>
        </div>
      </Card>

      {bank && bank.measured > 0 && <SleepBankCard b={bank} />}

      <Card title="Schlafbedarf heute Nacht" onClick={() => openInfo('sleep')} action={<Info size={13} className="text-label" aria-hidden />}>
        {m ? (
          <>
            <ul className="space-y-1.5 text-sm">
              {rows.map(([t, h]) => (
                <li key={t as string} className="flex justify-between">
                  <span className="text-label">{t}</span>
                  <span className="num">+ {hoursDe(h as number)}</span>
                </li>
              ))}
            </ul>
            <div className="mt-2 flex justify-between border-t border-line pt-2 text-sm font-semibold">
              <span>Gesamt{m.need.totalH >= 10 ? ' (max.)' : ''}</span>
              <span className="num">{hoursDe(m.need.totalH)}</span>
            </div>
          </>
        ) : (
          <p className="text-sm text-label">Keine Daten.</p>
        )}
      </Card>

      <Card title="Schlafphasen">
        <p className="text-sm text-label">
          Intervals.icu überträgt keine Schlafphasen (Tief, REM, Leicht). Angezeigt werden Dauer, Bedarf und, falls vorhanden, der Schlaf-Score der Uhr.
        </p>
      </Card>

      <Card>
        <div className="mb-3 flex items-center justify-between">
          <h2 className="label">Verlauf · Ø {avgH != null ? hm(avgH * 3600) : '–'} h</h2>
          <Segmented label="Zeitraum" value={range} onChange={setRange} options={[{ v: 7, t: '7 T' }, { v: 30, t: '30 T' }]} />
        </div>
        <div style={{ height: 170 }} role="img" aria-label="Schlafdauer je Nacht mit Bedarfslinie">
          <ResponsiveContainer>
            <BarChart data={bars} margin={{ top: 6, right: 6, bottom: 0, left: -24 }}>
              <XAxis dataKey="label" tick={{ fill: colors.label, fontSize: 10 }} tickLine={false} axisLine={false} interval="preserveStartEnd" minTickGap={14} />
              <YAxis tick={{ fill: colors.label, fontSize: 10 }} tickLine={false} axisLine={false} domain={[0, 10]} ticks={[0, 4, 8, 10]} />
              <Tooltip
                {...BAR_TIP}
                formatter={(v) => [`${hm(Number(v) * 3600)} h`, 'Schlaf']}
              />
              <ReferenceLine y={8} stroke={colors.label} strokeDasharray="3 3" />
              <Bar dataKey="h" radius={[4, 4, 0, 0]}>
                {bars.map((b) => (
                  <Cell key={b.label} fill={b.pct != null && b.pct >= 85 ? colors.sleep : `${colors.sleep}77`} />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      </Card>
      {versesOn && (
        <p className="px-2 pt-1 text-center font-serif text-xs italic text-label">
          „{nv.t}“ <span className="not-italic">– {nv.ref}</span>
        </p>
      )}
    </div>
  )
}

export function Sleep() {
  return <PeriodView metrics={['sleepH', 'sleepPct', 'sleepScore', 'rhr']} day={<SleepDay />} />
}
