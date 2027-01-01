/** Kalorienverbrauch: Kachel auf der Startseite und Statistik mit Durchschnitten (Rechnung: utils/kcal.ts) */
import { useMemo, useState, type ReactNode } from 'react'
import { isToday } from 'date-fns'
import { ChevronRight, Flame } from 'lucide-react'
import { Bar, BarChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { isoDay } from '../../api/intervals'
import { useClockNow } from '../../lib/clock'
import { useIntervals, useProfile } from '../../api/queries'
import { MiniBars, MiniTile } from '../../home/MiniTile'
import { useTileSize } from '../../home/tileSize'
import { openValue } from '../../lib/go'
import { tick } from '../../lib/haptics'
import { useHealth } from '../../store/healthStore'
import { useSettings } from '../../store/settingsStore'
import { useUi } from '../../store/uiStore'
import { colors } from '../../theme/tokens'
import { ageOn } from '../../utils/age'
import { addDaysIso, type Activity } from '../../utils/biometricsEngine'
import { kcalAvg, kcalDays, kcalRanges, type KcalAvg, type KcalDay } from '../../utils/kcal'
import { Card } from '../Card'
import { ChartBox } from '../ChartBox'
import { BAR_TIP } from '../chartTip'
import { Segmented } from '../Segmented'
import { KcalGrant } from './KcalGrant'

const int = (v: number) => Math.round(v).toLocaleString('de-DE')
const dm = (d: string) => `${+d.slice(8, 10)}.${+d.slice(5, 7)}.`
const SPANS = [7, 30, 90, 365]
const WD = ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So']
const wdOf = (d: string) => (new Date(d + 'T12:00:00Z').getUTCDay() + 6) % 7
const C = { train: colors.strain, daily: colors.recGreen, passive: colors.label }
const SHORT = (r: number) => (r === 365 ? '1 J' : `${r} T`)

export interface Kcal {
  /** gewählter Tag; heute nur bis jetzt */
  day: KcalDay
  today: boolean
  /** abgeschlossene Tage, älteste zuerst */
  past: KcalDay[]
}

/** null = Angaben fehlen, undefined = Daten noch nicht geladen */
export function useKcal(days: number): Kcal | null | undefined {
  const date = useUi((s) => s.date)
  const { data } = useIntervals()
  const { data: prof } = useProfile()
  const manual = useSettings((s) => s.manual)
  const hc = useHealth((s) => s.daily)
  const end = isoDay(date)
  const today = isToday(date)
  // stündlich neu, sonst bliebe „bis jetzt“ auf dem Stand vom Öffnen
  const clock = useClockNow().getTime()
  return useMemo(() => {
    if (!data) return undefined
    const now = new Date(Math.max(clock, Date.now()))
    const l = kcalDays(
      data.wellness,
      data.activities,
      hc,
      { weight: prof?.weight ?? manual.weight ?? null, heightCm: manual.heightCm ?? prof?.heightCm ?? null, ageOn: (d) => ageOn(d, manual.birthYear, prof), sex: manual.sex ?? prof?.sex ?? 'M' },
      addDaysIso(end, -days),
      end,
      today ? { day: end, part: (now.getHours() * 60 + now.getMinutes()) / 1440 } : undefined,
    )
    if (!l.length) return null
    return { day: l[l.length - 1], today, past: today ? l.slice(0, -1) : l.slice(1) }
  }, [data, prof, manual, hc, end, today, days, clock])
}

/** Anteile Training, Alltag, Passiv als Balken */
function Split({ train, daily, passive }: { train: number; daily: number; passive: number }) {
  const sum = train + daily + passive || 1
  return (
    <div className="flex h-2.5 gap-[2px] overflow-hidden rounded-full" aria-hidden>
      {([[train, C.train], [daily, C.daily], [passive, C.passive]] as const).map(([v, c], i) => v > 0 && <span key={i} className="tone" style={{ width: `${(v / sum) * 100}%`, background: c }} />)}
    </div>
  )
}

const Dot = ({ c }: { c: string }) => <span className="mr-1.5 inline-block h-2 w-2 shrink-0 rounded-full" style={{ background: c }} aria-hidden />

function Missing() {
  return <p className="text-sm text-label">Für den Grundumsatz fehlen Gewicht, Größe oder Geburtsjahr. Eintragen unter Einstellungen, Ich.</p>
}

/** Kachel: Verbrauch des Tages, Aufteilung und Durchschnitte. Antippen öffnet die Statistik. */
export function KcalTile() {
  const k = useKcal(31)
  const half = useTileSize() === 'half'
  if (k === undefined) return null
  const a7 = k && kcalAvg(k.past.slice(-7))
  const a30 = k && kcalAvg(k.past.slice(-30))
  const d = k?.day
  if (half)
    return (
      <MiniTile
        title="Kalorien"
        icon={Flame}
        color={C.train}
        value={d ? (d.total ?? d.train + d.passive) : null}
        unit="kcal"
        fmt={int}
        to="kcal"
        chart={k && <MiniBars values={[...k.past.slice(-6), k.day].map((x) => x.total ?? null)} color={C.train} />}
        foot={d ? `aktiv ${int(d.active ?? d.train)}` : 'Angaben fehlen'}
      />
    )
  return (
      <button type="button" data-kcal onClick={() => (tick(), openValue('kcal'))} className="card block w-full px-3.5 py-3 text-left active:opacity-90" aria-label="Kalorien: Statistik öffnen">
        <span className="flex items-center justify-between">
          <span className="label">Kalorien</span>
          <ChevronRight size={16} className="text-label" aria-hidden />
        </span>
        {!d ? (
          <span className="mt-2 block"><Missing /></span>
        ) : (
          <>
            <span className="mt-1.5 mb-2.5 flex flex-wrap items-baseline gap-x-1.5">
              <span className="num text-[26px] leading-none">{int(d.total ?? d.train + d.passive)}</span>
              <span className="text-xs text-label">kcal {k.today ? 'bis jetzt' : 'an diesem Tag'}{d.total == null && ', ohne Alltag'}</span>
            </span>
            <Split train={d.active ?? d.train} daily={0} passive={d.passive} />
            <span className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-[13px]">
              <span className="whitespace-nowrap"><Dot c={C.train} />Aktiv <span className="num">{int(d.active ?? d.train)}</span></span>
              <span className="whitespace-nowrap"><Dot c={C.passive} />Passiv <span className="num">{int(d.passive)}</span></span>
            </span>
            {a7 && (
              <span className="mt-3 grid grid-cols-[1fr_auto_auto_auto] gap-x-3 gap-y-1 border-t border-line pt-2.5 text-right text-[13px]">
                <span className="text-left text-[12px] text-label">Ø pro Tag</span>
                {['Aktiv', 'Passiv', 'Gesamt'].map((t) => <span key={t} className="text-[12px] text-label">{t}</span>)}
                {([['7 Tage', a7], ...(a30 && a30.n > a7.n ? [['30 Tage', a30] as const] : [])] as const).map(([t, a]) => (
                  <span key={t} className="contents">
                    <span className="text-left text-label">{t}</span>
                    <span className="num">{int(a.active)}</span>
                    <span className="num">{int(a.passive)}</span>
                    <span className="num">{int(a.total)}</span>
                  </span>
                ))}
              </span>
            )}
          </>
        )}
      </button>
  )
}

function Row({ t, c, sub, vals }: { t: string; c?: string; sub?: boolean; vals: ReactNode[] }) {
  return (
    <tr className={sub ? 'text-label' : 'border-t border-line'}>
      <th scope="row" className={`py-1.5 text-left font-normal whitespace-nowrap ${sub ? 'pl-3' : 'font-semibold'}`}>{c && <Dot c={c} />}{t}</th>
      {vals.map((v, i) => <td key={i} className="num py-1.5 pl-1 text-right whitespace-nowrap">{v}</td>)}
    </tr>
  )
}

const SPORT: [string, RegExp][] = [['Rad', /Ride$/i], ['Laufen', /Run$/i], ['Gehen', /Walk|Hike/i], ['Kraft', /^(WeightTraining|Workout|Crossfit|Pilates)$/i], ['Stabi', /^Stability$/]]

/** Kalorien der Einheiten je Sportart, wie Uhr oder Zwift sie melden */
function trainSums(acts: Activity[], end: string, len: number) {
  const from = addDaysIso(end, -len)
  const by = new Map<string, number>()
  for (const a of acts) {
    if (a.date <= from || a.date > end || !a.kcal) continue
    const s = SPORT.find(([, re]) => re.test(a.type))?.[0] ?? 'Anderes'
    by.set(s, (by.get(s) ?? 0) + a.kcal)
  }
  return by
}

/** Säulen: je Tag, ab 90 Tagen Durchschnitt je Woche */
function bars(days: KcalDay[], len: number) {
  const step = len > 31 ? 7 : 1
  const cut = days.slice(-len)
  const out: { l: string; Training: number | null; Alltag: number | null; Passiv: number | null }[] = []
  for (let i = cut.length % step; i < cut.length; i += step) {
    const a = kcalAvg(cut.slice(i, i + step))
    if (!a && !out.length) continue
    // ein Tag ohne Messung bleibt eine Lücke
    out.push({ l: dm(cut[i].date), Training: a && Math.round(a.train), Alltag: a && Math.round(a.daily), Passiv: a && Math.round(a.passive) })
  }
  return out
}

/** Vergleich mit dem gleich langen Zeitraum davor; erst ab der Hälfte der Tage auf beiden Seiten */
function change(now: KcalAvg | null, prev: KcalAvg | null, len: number): string | null {
  if (!now || !prev || now.n < len / 2 || prev.n < len / 2) return null
  const d = now.active - prev.active
  return Math.abs(d) < 25 ? `Aktiv etwa so viel wie in den ${len} Tagen davor.` : `Aktiv ${int(Math.abs(d))} kcal pro Tag ${d > 0 ? 'mehr' : 'weniger'} als in den ${len} Tagen davor.`
}

/** Statistik: Tag, Durchschnitte je Zeitraum, Verlauf, Wochentage, Training */
export function KcalView() {
  const k = useKcal(730)
  const { data } = useIntervals()
  const end = isoDay(useUi((s) => s.date))
  const [pick, setPick] = useState(7)
  const [span, setSpan] = useState(30)
  const past = k?.past
  const ranges = useMemo(() => (past ? kcalRanges(past) : []), [past])
  const len = ranges.includes(pick) ? pick : (ranges[0] ?? 7)
  const v = useMemo(() => {
    if (!past) return null
    const cut = past.slice(-len).filter((d) => d.active != null)
    const sorted = [...cut].sort((a, b) => b.active! - a.active!)
    return {
      cols: ranges.map((r) => ({ r, a: kcalAvg(past.slice(-r)) })).filter((x): x is { r: number; a: KcalAvg } => !!x.a),
      now: kcalAvg(cut),
      prev: kcalAvg(past.slice(-2 * len, -len)),
      bars: bars(past, len),
      hi: sorted[0],
      lo: sorted.at(-1),
      wd: WD.map((_, i) => kcalAvg(past.slice(-90).filter((d) => wdOf(d.date) === i))?.active ?? null),
      watch: past.some((d) => d.watch),
    }
  }, [past, ranges, len])
  const sums = useMemo(() => SPANS.map((r) => trainSums(data?.activities ?? [], end, r)), [data, end])
  if (k === undefined) return null
  if (!k || !v) return <Card><Missing /></Card>
  const d = k.day
  const wdMax = Math.max(1, ...v.wd.map((x) => x ?? 0))
  const sum = sums[SPANS.indexOf(span)]
  const all = [...sum.values()].reduce((a, b) => a + b, 0)
  const diff = change(v.now, v.prev, len)
  return (
    <div className="space-y-2.5">
      <Card title={k.today ? 'Heute bis jetzt' : dm(d.date)} info={<p>Geschätzt. Passiv ist dein Grundumsatz aus Gewicht, Größe und Alter. Aktiv kommt aus Training und Schritten{v.watch ? ' oder von der Uhr, wenn sie mehr misst' : ''}.</p>}>
        <p className="mb-2.5"><span className="num text-3xl">{int(d.total ?? d.train + d.passive)}</span> <span className="text-sm text-label">{d.total == null ? 'kcal ohne Alltag, Schritte fehlen' : 'kcal gesamt'}</span></p>
        <Split train={d.train} daily={d.daily ?? 0} passive={d.passive} />
        <div className="mt-3 grid grid-cols-3 gap-2">
          {([['Training', d.train, C.train], ['Alltag', d.daily, C.daily], ['Passiv', d.passive, C.passive]] as const).map(([t, x, c]) => (
            <div key={t}>
              <p className="num text-lg">{x == null ? '–' : int(x)}</p>
              <p className="text-[12px] text-label"><Dot c={c} />{t}</p>
            </div>
          ))}
        </div>
      </Card>
      <KcalGrant />
      {v.cols.length > 0 ? (
        <>
          <Card title="Durchschnitt pro Tag in kcal" info={<p>{k.today ? 'Der heutige Tag zählt noch nicht mit. ' : ''}Gezählt werden Tage, an denen Schritte{v.watch ? ' oder aktive Kalorien der Uhr' : ''} vorliegen.</p>}>
            <table className="w-full text-[12.5px]">
              <thead>
                <tr className="text-[12px] text-label">
                  <td />
                  {v.cols.map((x) => <th key={x.r} scope="col" className="pb-1.5 pl-1 text-right font-normal whitespace-nowrap">{SHORT(x.r)}</th>)}
                </tr>
              </thead>
              <tbody>
                <Row t="Aktiv" vals={v.cols.map((x) => int(x.a.active))} />
                <Row t="Training" c={C.train} sub vals={v.cols.map((x) => int(x.a.train))} />
                <Row t="Alltag" c={C.daily} sub vals={v.cols.map((x) => int(x.a.daily))} />
                <Row t="Passiv" c={C.passive} vals={v.cols.map((x) => int(x.a.passive))} />
                <Row t="Gesamt" vals={v.cols.map((x) => int(x.a.total))} />
                <Row t="Tage" sub vals={v.cols.map((x) => x.a.n)} />
              </tbody>
            </table>
          </Card>
          <Card title="Verlauf">
            {ranges.length > 1 && <div className="mb-3"><Segmented label="Zeitraum" value={len} onChange={setPick} options={ranges.map((r) => ({ v: r, t: SHORT(r) }))} /></div>}
            <ChartBox h={150} label="Kalorien im Verlauf">
              <ResponsiveContainer>
                <BarChart data={v.bars} margin={{ top: 4, right: 0, bottom: 0, left: -14 }}>
                  <XAxis dataKey="l" tick={{ fill: colors.label, fontSize: 11 }} tickLine={false} axisLine={false} interval="preserveStartEnd" minTickGap={14} />
                  <YAxis tick={{ fill: colors.label, fontSize: 11 }} tickLine={false} axisLine={false} tickFormatter={(x) => int(Number(x))} />
                  <Tooltip {...BAR_TIP} formatter={(x, n) => [`${int(Number(x))} kcal`, n]} />
                  <Bar dataKey="Passiv" stackId="k" fill={C.passive} isAnimationActive={false} />
                  <Bar dataKey="Alltag" stackId="k" fill={C.daily} isAnimationActive={false} />
                  <Bar dataKey="Training" stackId="k" fill={C.train} radius={[1.5, 1.5, 0, 0]} isAnimationActive={false} />
                </BarChart>
              </ResponsiveContainer>
            </ChartBox>
            <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-[12px] text-label">
              <span className="whitespace-nowrap"><Dot c={C.train} />Training</span>
              <span className="whitespace-nowrap"><Dot c={C.daily} />Alltag</span>
              <span className="whitespace-nowrap"><Dot c={C.passive} />Passiv</span>
              {len > 31 && <span>Ø pro Tag je Woche</span>}
            </div>
            <ul className="mt-2.5 space-y-1 border-t border-line pt-2.5 text-[13px]">
              {diff && <li>{diff}</li>}
              {v.hi && v.lo && v.hi !== v.lo && (
                <li>Am aktivsten am {dm(v.hi.date)} mit {int(v.hi.active!)} kcal, am ruhigsten am {dm(v.lo.date)} mit {int(v.lo.active!)} kcal.</li>
              )}
            </ul>
          </Card>
          {v.wd.every((x) => x != null) && (
            <Card title="Aktive Kalorien nach Wochentag">
              <div className="flex items-end gap-1.5">
                {v.wd.map((x, i) => (
                  <div key={WD[i]} className="flex min-w-0 flex-1 flex-col items-center gap-1">
                    <span className="num text-[12px]">{int(x!)}</span>
                    <div className="w-full rounded-sm" style={{ height: Math.max(4, (x! / wdMax) * 64), background: colors.strain }} />
                    <span className="text-[12px] text-label">{WD[i]}</span>
                  </div>
                ))}
              </div>
              <p className="mt-2 text-[12px] text-label">Durchschnitt der letzten 90 Tage</p>
            </Card>
          )}
        </>
      ) : (
        <Card><p className="text-sm text-label">Für Durchschnitte fehlen noch Tage mit Schritten.</p></Card>
      )}
      {sums[3].size > 0 && (
        <Card title="Kalorien im Training" info={<p>Wie von Uhr oder Zwift gemeldet, samt Ruheanteil.</p>}>
          <Segmented label="Zeitraum Training" value={span} onChange={setSpan} options={SPANS.map((r) => ({ v: r, t: SHORT(r) }))} />
          <p className="mt-3"><span className="num text-2xl">{int(all)}</span> <span className="text-sm text-label">kcal, pro Woche {int((all / span) * 7)}</span></p>
          <ul className="mt-2.5 space-y-2 text-[13px]">
            {[...sum].sort((a, b) => b[1] - a[1]).map(([t, x]) => (
              <li key={t}>
                <div className="flex justify-between gap-2"><span>{t}</span><span className="num">{int(x)}</span></div>
                <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-line"><div className="h-full rounded-full" style={{ width: `${(x / all) * 100}%`, background: C.train }} /></div>
              </li>
            ))}
          </ul>
        </Card>
      )}
    </div>
  )
}
