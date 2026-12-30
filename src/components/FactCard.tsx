import { useToday } from '../lib/clock'
import { ChevronRight, ExternalLink } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { isoDay } from '../api/intervals'
import { useDaily, useIntervals } from '../api/queries'
import { personal, type FactData } from '../lib/factPick'
import { FACTS, KIND_TEXT, TOPIC_LABEL, type FactTopic } from '../lib/facts'
import { tick } from '../lib/haptics'
import { useTonight } from '../lib/useTonight'
import { useFacts } from '../store/factStore'
import { useSettings } from '../store/settingsStore'
import { isTodaySelected, useUi } from '../store/uiStore'
import { addDaysIso } from '../utils/biometricsEngine'
import { SPORT_RE, type SportId } from '../utils/sport'
import { nb } from '../utils/nb'
import { Card } from './Card'
import { useNowWeather } from './extras/hooks'
import { useLumoFacts } from './lumo/useLumo'
import { Sheet } from './Sheet'

/** Tageswerte für die Auswahl; null, solange die Daten noch laden */
function useFactData(): FactData | null {
  const date = useUi((s) => s.date)
  const l = useLumoFacts('run')
  const rows = useDaily(date, 2)
  const acts = useIntervals().data?.activities
  const t = useTonight()
  const w = useNowWeather()
  return useMemo(() => {
    if (!l) return null
    const day = isoDay(date)
    const names: Record<string, string> = { [day]: 'heute', [addDaysIso(day, -1)]: 'gestern', [addDaysIso(day, -2)]: 'vorgestern' }
    const list = (acts ?? [])
      .filter((a) => names[a.date] && a.durationSec)
      .sort((a, b) => (a.start < b.start ? 1 : -1))
      .flatMap((a) => {
        const sport = (Object.keys(SPORT_RE) as SportId[]).find((k) => SPORT_RE[k].test(a.type))
        return sport ? [{ sport, min: (a.durationSec ?? 0) / 60, day: names[a.date] }] : []
      })
    return {
      sleepH: l.sleepH, sleepGoalH: l.sleepGoalH, debtH: l.debtH, hrvDeltaPct: l.hrvDeltaPct, rhrDelta: l.rhrDelta,
      recovery: l.recovery, acwr: l.acwr, ctl: l.ctl, vdot: l.vdot, hour: l.hour,
      rhr: rows.at(-1)?.rhr, steps: rows.at(-2)?.steps, acts: list,
      shift: t?.shift.today?.kind ?? null, afterNight: !!t?.shift.afterNight, temp: w?.temp,
    }
  }, [l, rows, acts, t, w, date])
}

/** Wissen des Tages: Studie oder Grundwissen, passend zu Seite und Tageswerten. Tippen öffnet Quelle und weitere Einträge. */
export function FactCard({ slot, topics = null }: { slot: string; topics?: FactTopic[] | null }) {
  const on = useSettings((s) => s.facts)
  const date = useUi((s) => s.date)
  const today = isTodaySelected(date)
  const data = useFactData()
  const day = isoDay(useToday())
  const id = useFacts((s) => (s.log.day === day ? s.log.slots[slot] : undefined))
  const choose = useFacts((s) => s.choose)
  const seen = useFacts((s) => s.seen)
  const [open, setOpen] = useState(false)
  const box = useRef<HTMLDivElement>(null)
  const x = FACTS.find((f) => f.id === id)
  const ready = data != null
  useEffect(() => {
    // erst wählen, wenn die Tageswerte da sind, damit der Eintrag zur Lage passt
    if (on && today && ready && !x) choose(slot, topics, data, day)
  }, [on, today, ready, x, choose, slot, topics, data, day])
  const xid = on ? x?.id : undefined
  useEffect(() => {
    if (!xid || !box.current) return
    const io = new IntersectionObserver((e) => e.some((v) => v.isIntersecting) && (seen(xid), io.disconnect()), { threshold: 0.6 })
    io.observe(box.current)
    return () => io.disconnect()
  }, [xid, seen])
  if (!on || !x) return null
  const own = today ? personal(x, data) : null
  const s = x.src
  const next = () => (tick(), choose(slot, topics, today ? data : null, day, true))
  return (
    <div ref={box} data-fact={slot}>
      <Card title={`Wissen · ${TOPIC_LABEL[x.tp[0]]}`} action={<ChevronRight size={16} className="text-label" aria-hidden />} onClick={() => (tick(), setOpen(true))}>
        <p className="text-[14px] leading-snug">{nb(x.t)}</p>
        {own && <p className="mt-1.5 text-[13px] leading-snug text-label">{nb(own)}</p>}
        <p className="mt-2 text-[12px] leading-snug text-label">{s ? `${s.by} ${s.y}, ${s.j}` : 'Grundwissen'}</p>
      </Card>
      <Sheet open={open} onClose={() => setOpen(false)} title="Wissen">
        <p className="label">{x.tp.map((t) => TOPIC_LABEL[t]).join(' · ')}</p>
        <p className="mt-2 text-[16px] leading-relaxed">{nb(x.t)}</p>
        {own && (
          <div className="mt-3 border-l-2 border-text/40 pl-3">
            <p className="label">Bei dir</p>
            <p className="mt-0.5 text-sm leading-snug">{nb(own)}</p>
          </div>
        )}
        {s ? (
          <div className="mt-4 border-t border-line pt-3 text-[13px] leading-snug">
            <p className="font-semibold">{s.by}, {s.y}</p>
            <p className="text-label">{s.j}</p>
            <p className="mt-1.5 text-label">{KIND_TEXT[s.kind]}</p>
            {s.how && <p className="mt-0.5 text-label">Umfang: {s.how}</p>}
          </div>
        ) : (
          <p className="mt-4 border-t border-line pt-3 text-[13px] text-label">Grundwissen aus der Sport- und Schlafmedizin</p>
        )}
        <div className="mt-4 flex flex-wrap gap-2">
          <button type="button" onClick={next} className="min-h-11 flex-1 whitespace-nowrap rounded-md bg-text px-4 text-sm font-semibold text-bg">Nächster Eintrag</button>
          {s && (
            <a href={`https://doi.org/${s.doi}`} target="_blank" rel="noreferrer" className="flex min-h-11 flex-1 items-center justify-center gap-2 whitespace-nowrap rounded-md border border-line px-4 text-sm font-semibold">
              Studie öffnen <ExternalLink size={15} aria-hidden />
            </a>
          )}
        </div>
      </Sheet>
    </div>
  )
}
