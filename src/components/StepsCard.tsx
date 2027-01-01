/** Alles zu den Schritten: Ziel, Stunden des Tages, Strecke, Summen, Zielquote, Serie und Rekord */
import { useMemo } from 'react'
import { isoDay } from '../api/intervals'
import { useBody, useDaily, useProfile } from '../api/queries'
import { useClockNow } from '../lib/clock'
import { go } from '../lib/go'
import { ChevronRight } from 'lucide-react'
import { analyse, METRICS } from '../lib/metricDefs'
import { useHealth } from '../store/healthStore'
import { useSettings } from '../store/settingsStore'
import { isTodaySelected, useUi } from '../store/uiStore'
import { colors, fadeY } from '../theme/tokens'
import { nb } from '../utils/nb'
import { monday, stepTarget } from '../utils/sport'
import { stepKm, stepStats } from '../utils/stepStats'
import { Card } from './Card'
import { AdviceCard, type AdviceItem } from './extras/Advice'

const int = (v: number) => Math.round(v).toLocaleString('de-DE')
const dmy = (d: string) => `${d.slice(8, 10)}.${d.slice(5, 7)}.${d.slice(0, 4)}`
const DAYS = ['Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag', 'Sonntag']

export function StepsCard() {
  const date = useUi((s) => s.date)
  const end = isoDay(date)
  const today = isTodaySelected(date)
  const rows = useDaily(date, 366)
  const manual = useSettings((s) => s.manual)
  const { data: prof } = useProfile()
  const b = useBody(date)
  const hours = useHealth((s) => s.hours[end]?.steps)
  const h = useClockNow().getHours()
  const goal = manual.stepGoal ?? 10000
  const st = useMemo(() => stepStats(rows.map((r) => ({ date: r.date, v: r.steps })), goal, today, monday(end)), [rows, goal, today, end])
  const wd = useMemo(() => analyse(METRICS.steps, today ? rows.slice(-91, -1) : rows.slice(-90))?.weekday, [rows, today])
  const v = rows.at(-1)?.steps ?? null
  const km = v != null ? stepKm(v, manual.heightCm ?? prof?.heightCm) : null
  const [lo, hi] = stepTarget(b?.age ?? null)
  const known = hours?.some((x) => x != null) ? hours : null
  const max = Math.max(1, ...(known ?? []).map((x) => x ?? 0))
  const top = known ? known.indexOf(Math.max(...known.map((x) => x ?? -1))) : -1
  const weak = wd?.reduce<number | null>((m, x, i) => (x != null && (m == null || x < wd[m]!) ? i : m), null)
  const advice: AdviceItem[] = []
  if (st.avg30 != null) {
    if (st.avg30 >= hi) advice.push({ tone: 'good', t: `Im Schnitt ${int(st.avg30)} Schritte am Tag, das liegt im Bereich mit dem größten Gesundheitsnutzen (${lo / 1000} bis ${hi / 1000} Tausend).` })
    else if (st.avg30 >= lo) advice.push({ tone: 'good', t: `Im Schnitt ${int(st.avg30)} Schritte am Tag. Bis ${int(hi)} steigt der Nutzen noch.` })
    else advice.push({ tone: 'tip', t: `Im Schnitt ${int(st.avg30)} Schritte am Tag. Schon 2.000 mehr gehen in Studien mit einem niedrigeren Risiko einher.` })
    if (weak != null) advice.push({ tone: 'tip', t: `${DAYS[weak]} ist dein ruhigster Tag. Ein fester Spaziergang hilft.` })
  }
  const facts: [string, string, string][] = [
    ['Ziel erreicht', st.hit != null ? `${Math.round(st.hit * 100)} %` : '–', `${st.hitN} von ${st.n30} Tagen`],
    ['Diese Woche', int(st.sums.week), ''],
    ['Dieser Monat', int(st.sums.month), ''],
    ['Dieses Jahr', int(st.sums.year), ''],
  ]
  return (
    <>
      <Card title={today ? 'Heute' : 'An diesem Tag'} info={<><p>Gezählt wird der höhere Wert aus Intervals.icu und Health Connect.</p>{km != null && <p>Die Strecke ist grob geschätzt: Körpergröße mal 0,414 als Schrittlänge. Das ist eine Faustregel, keine Messung.</p>}</>}>
        <div className="flex flex-wrap items-baseline justify-between gap-x-3">
          <p><span className="num text-2xl">{v != null ? int(v) : '–'}</span> <span className="text-[13px] text-label">von {int(goal)}</span></p>
          {km != null && <p className="text-[13px] text-label">etwa <span className="num text-text">{nb(`${km.toFixed(1).replace('.', ',')} km`)}</span></p>}
        </div>
        <div className="mt-2 h-2 overflow-hidden rounded-full bg-line" aria-hidden><div className="h-full rounded-full" style={{ width: `${Math.min(100, ((v ?? 0) / goal) * 100)}%`, background: colors.strain2 }} /></div>
        {v != null && <p className="mt-1.5 text-[13px] text-label">{v >= goal ? 'Tagesziel erreicht.' : `Noch ${int(goal - v)} bis zum Tagesziel.`}{st.streak >= 2 ? ` ${st.streak} Tage in Folge geschafft.` : ''}</p>}
        {known && (
          <div className="mt-3 border-t border-line pt-2.5">
            <p className="text-[13px]"><span className="text-label">Aktivste Stunde: </span>{top} bis {top + 1} Uhr mit <span className="num">{int(known[top]!)}</span> Schritten</p>
            <div className="mt-2 flex h-16 items-end gap-[2px]" role="img" aria-label="Schritte je Stunde">
              {known.map((x, i) => <span key={i} className="tone flex-1 rounded-t-[1.5px]" style={{ height: x ? `${Math.max(4, (x / max) * 100)}%` : 2, background: x ? fadeY(colors.strain2) : colors.line, opacity: today && i > h ? 0.4 : 1 }} />)}
            </div>
            <div className="mt-1 flex justify-between text-[11px] text-label" aria-hidden>{['0 Uhr', '6', '12', '18', '24'].map((t) => <span key={t}>{t}</span>)}</div>
          </div>
        )}
      </Card>
      <Card title="Im Überblick" info={<p>{today ? 'Der laufende Tag zählt beim Schnitt oben und beim Ziel noch nicht mit, bei den Summen schon.' : 'Gerechnet bis zum gewählten Tag.'}</p>}>
        <div className="grid grid-cols-2 gap-x-2 gap-y-3">
          {facts.map(([k, x, sub]) => (
            <div key={k}>
              <p className="text-[12px] text-label">{k}</p>
              <p className="num text-[17px] leading-tight whitespace-nowrap">{x}</p>
              {sub && <p className="text-[12px] text-label">{sub}</p>}
            </div>
          ))}
        </div>
        {st.best && <p className="mt-3 border-t border-line pt-2.5 text-[13px]"><span className="text-label">Bester Tag der letzten 12 Monate: </span><span className="num">{int(st.best.v)}</span> am {dmy(st.best.date)}</p>}
      </Card>
      {wd?.every((x) => x != null) && (
        <Card title="Schritte nach Wochentag">
          <div className="flex items-end gap-1.5">
            {wd.map((x, i) => (
              <div key={DAYS[i]} className="flex min-w-0 flex-1 flex-col items-center gap-1">
                <span className="num text-[12px]">{(x! / 1000).toFixed(1).replace('.', ',')}</span>
                <div className="w-full rounded-t-[1.5px]" style={{ height: Math.max(4, (x! / Math.max(...wd.map((q) => q!), 1)) * 52), background: i === weak ? colors.recYellow : colors.strain2 }} />
                <span className="text-[12px] text-label">{DAYS[i].slice(0, 2)}</span>
              </div>
            ))}
          </div>
          <p className="mt-2 text-[12px] text-label">Schnitt der letzten 90 Tage in Tausend</p>
        </Card>
      )}
      <AdviceCard list={advice} />
      <div {...go('kcal')} className="card flex min-h-11 cursor-pointer items-center justify-between px-3.5 py-2.5 text-[13.5px] font-semibold active:opacity-90">Kalorien durch Bewegung<ChevronRight size={16} className="text-label" aria-hidden /></div>
    </>
  )
}
