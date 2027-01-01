import { go } from '../../lib/go'
import { ChevronRight, Shuffle } from 'lucide-react'
import { useMemo, useState } from 'react'
import { isoDay } from '../../api/intervals'
import { useDayMetrics, useIntervals } from '../../api/queries'
import { de1, hm, typeDe } from '../../lib/format'
import { tick } from '../../lib/haptics'
import { useLook } from '../../store/lookStore'
import { isTodaySelected, useUi } from '../../store/uiStore'
import { colors, recoveryColor } from '../../theme/tokens'
import { agoText, findDay } from '../../utils/archive'
import type { DayMetrics } from '../../utils/biometricsEngine'
import { clash, type Side } from '../../utils/clash'
import { newsSince, sinceText, type NewsKey } from '../../utils/lastLook'
import { nb } from '../../utils/nb'
import { Card } from '../Card'
import { ActRow } from './YearAgoCard'

const NAME: Record<NewsKey, string> = { sleep: 'Schlaf', recovery: 'Erholung', hrv: 'HRV', rhr: 'Ruhepuls' }
const show = (k: NewsKey, v: number) => (k === 'sleep' ? `${hm(v)} h` : k === 'recovery' ? `${Math.round(v)} %` : `${Math.round(v)} ${k === 'hrv' ? 'ms' : 'bpm'}`)

/** Startseite: was seit dem vorigen Öffnen dazukam; ohne Neues bleibt die Karte weg */
export function LastLookCard() {
  const date = useUi((s) => s.date)
  const open = useUi((s) => s.openWorkout)
  const base = useLook((s) => s.base)
  const { data } = useIntervals()
  const m = useDayMetrics(date)
  const day = isoDay(date)
  const n = useMemo(() => (base && data ? newsSince(base, day, m, data.activities) : null), [base, data, day, m])
  if (!isTodaySelected(date) || !base || !n || !(n.acts.length + n.values.length)) return null
  return (
    <div data-look>
      <Card title="Seit deinem letzten Blick" info={<p>Verglichen wird mit dem Stand, als du die App zuletzt offen hattest. HRV und Ruhepuls stehen nur hier, wenn sie neu sind oder sich um mehr als deine übliche Schwankung verändert haben.</p>}>
        <p className="-mt-2 text-[12px] text-label">{sinceText(base.t, day)}</p>
        {n.values.length > 0 && (
          <dl className="mt-2 flex flex-wrap gap-x-5 gap-y-1.5">
            {n.values.map((v) => {
              const d = v.was == null ? 0 : Math.round(v.now) - Math.round(v.was)
              return (
                <div key={v.k} {...go(v.k === 'sleep' ? 'sleepH' : v.k)}>
                  <dt className="text-[12px] text-label">{NAME[v.k]}</dt>
                  <dd className="num text-[16px] whitespace-nowrap">{nb(show(v.k, v.now))}{d !== 0 && <span className="ml-1.5 text-[12px] text-label">{d > 0 ? '+' : '−'}{Math.abs(d)}</span>}</dd>
                </div>
              )
            })}
          </dl>
        )}
        {n.acts.length > 0 && (
          <button type="button" onClick={() => (tick(), open(n.acts[0].id))} className="mt-1 -mb-2 flex min-h-11 w-full items-center gap-2 text-left text-[14px] active:bg-line/40">
            <span className="min-w-0 flex-1 leading-snug">Neu: {typeDe(n.acts[0].type)}{n.acts[0].distanceM ? `, ${nb(`${de1(n.acts[0].distanceM / 1000)} km`)}` : n.acts[0].durationSec ? `, ${nb(`${hm(n.acts[0].durationSec)} h`)}` : ''}{n.acts.length > 1 && ` und ${n.acts.length - 1} weitere ${n.acts.length === 2 ? 'Einheit' : 'Einheiten'}`}</span>
            <ChevronRight size={16} className="shrink-0 text-label" aria-hidden />
          </button>
        )}
      </Card>
    </div>
  )
}

const LABEL: Record<Side['k'], string> = { hrv: 'HRV', rhr: 'Ruhepuls', recovery: 'Erholung', sleep: 'Schlaf' }
function sideText(s: Side, m: DayMetrics): { v: string; t: string; c: string } {
  const c = s.good ? colors.recGreen : colors.recYellow
  if (s.k === 'hrv') return { v: `${Math.round(m.hrv!)} ms`, t: `${s.good ? 'höher' : 'niedriger'} als sonst, üblich sind etwa ${Math.round(m.hrvBase!.mean)}`, c }
  if (s.k === 'rhr') return { v: `${Math.round(m.restingHR!)} bpm`, t: `${s.good ? 'niedriger' : 'höher'} als sonst, üblich sind etwa ${Math.round(m.rhrBase!.mean)}`, c }
  if (s.k === 'recovery') return { v: `${Math.round(m.recovery!)} %`, t: 'im grünen Bereich', c: recoveryColor(m.recovery!) }
  return { v: `${hm(m.sleepSecs)} h`, t: `nur ${Math.round(m.sleepPct!)} % deines Bedarfs`, c }
}

/** Startseite: nur an Tagen, an denen zwei Werte klar in verschiedene Richtungen zeigen */
export function ClashCard() {
  const date = useUi((s) => s.date)
  const m = useDayMetrics(date)
  const c = clash(m)
  if (!c || !m) return null
  return (
    <div data-clash>
      <Card title="Zwei Werte widersprechen sich" info={<><p>Die Karte erscheint, wenn ein Wert klar besser und ein anderer klar schlechter ist als sonst. Als auffällig gilt mehr als deine übliche Schwankung der letzten 30 Tage, beim Schlaf weniger als 70 % deines Bedarfs.</p><p>In einer Übersicht über viele Studien zeigte das eigene Befinden die Trainingsbelastung empfindlicher als Messwerte (Saw 2016).</p></>}>
        <div className="grid grid-cols-2 gap-2">
          {[c.good, c.bad].map((s) => {
            const x = sideText(s, m)
            return (
              <div key={s.k} className="min-w-0 rounded-md border-l-2 bg-line/50 px-3 py-2" style={{ borderColor: x.c }}>
                <p className="text-[12px] text-label">{LABEL[s.k]}</p>
                <p className="num text-lg leading-tight">{nb(x.v)}</p>
                <p className="mt-0.5 text-[12px] leading-snug text-label">{x.t}</p>
              </div>
            )
          })}
        </div>
        <p className="mt-2.5 text-[14px] leading-snug">Welcher Wert {isTodaySelected(date) ? 'heute' : 'an diesem Tag'} recht hat, kann ich nicht sagen, denn ein einzelner Morgen reicht dafür nicht.{isTodaySelected(date) && ' Achte deshalb vor allem darauf, wie du dich fühlst.'}</p>
      </Card>
    </div>
  )
}

/** Startseite: ein zufälliger Trainingstag aus der ganzen Historie */
export function FindCard() {
  const date = useUi((s) => s.date)
  const { data } = useIntervals()
  const [step, setStep] = useState(0)
  const day = isoDay(date)
  const f = useMemo(() => (data ? findDay(data.activities, data.wellness, day, step) : null), [data, day, step])
  if (!f) return null
  const label = new Date(f.day + 'T12:00:00').toLocaleDateString('de-DE', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })
  return (
    <div data-find>
      <Card title="Fundstück aus deinem Archiv" info={<p>Der Tag ist zufällig gewählt und mindestens zwei Monate alt. Er wurde nicht danach ausgesucht, ob er wichtig war.</p>}>
        <p className="-mt-2 text-[12px] text-label">{label}, {agoText(f.day, day)}</p>
        <ul><ActRow a={f.act} /></ul>
        <p className="text-[14px] leading-snug">{[
          f.rank && (f.rank.at === 1 ? `Das ist nach Strecke deine längste von ${f.rank.of} Einheiten dieser Art.` : `Das ist nach Strecke Platz ${f.rank.at} von ${f.rank.of} Einheiten dieser Art.`),
          f.more > 0 && `An dem Tag ${f.more === 1 ? 'kam noch eine Einheit' : `kamen noch ${f.more} Einheiten`} dazu.`,
          f.ctl != null && `Du hattest damals ${Math.round(f.ctl)} ${Math.round(f.ctl) === 1 ? 'Fitnesspunkt' : 'Fitnesspunkte'}.`,
        ].filter(Boolean).join(' ')}</p>
        <button type="button" onClick={() => (tick(), setStep(step + 1))} className="mt-2 flex min-h-11 w-full items-center justify-center gap-2 rounded-md border border-line px-3 text-[13px] font-semibold active:bg-line/60"><Shuffle size={15} aria-hidden />Noch eins</button>
      </Card>
    </div>
  )
}
