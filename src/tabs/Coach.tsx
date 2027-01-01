import { ChevronDown, MessageCircle } from 'lucide-react'
import { useId, useState } from 'react'
import { AboutMe } from '../coach/AboutMe'
import { ask, Starters } from '../coach/CoachPage'
import type { Area, Finding } from '../coach/coachEngine'
import { useCoachNow, type CoachNow } from '../coach/coachNow'
import { STARTERS } from '../coach/dialog'
import { FeedbackCard } from '../coach/Feedback'
import { SOURCES } from '../coach/sources'
import { groundOf, guard } from '../coach/validate'
import { brief, explain, greeting, proof, say } from '../coach/voice'
import { RideCard } from '../coach/RideCard'
import { PlanCalendar } from '../coach/PlanCalendar'
import { Card } from '../components/Card'
import { PhaseQuick } from '../components/extras/Phase'
import { FeelCard } from '../components/feel/FeelParts'
import { LumoFace } from '../components/lumo/LumoFace'
import { useLumoLook } from '../components/lumo/useLook'
import { InfoButton, InfoPanel } from '../components/Info'
import { Sections } from '../components/Sections'
import { SubTabs } from '../components/SubTabs'
import { useHour } from '../lib/clock'
import { tick } from '../lib/haptics'
import { useSettings } from '../store/settingsStore'
import { isTodaySelected, useUi } from '../store/uiStore'
import { alpha, colors } from '../theme/tokens'
import { nb } from '../utils/nb'

const TONE = { good: colors.recGreen, info: colors.strain2, warn: colors.recYellow }
const AREA: Record<Area, string> = { daten: 'Daten', körper: 'Körper', schlaf: 'Schlaf', belastung: 'Belastung', leistung: 'Leistung', ziel: 'Ziel' }

/** Reiter Coach: Einschätzung, seine Fragen an dich und der Wochenplan; daneben alles, was er über dich weiß */
export function Coach() {
  const now = useCoachNow((s) => s.now)
  const sub = useUi((s) => s.coachSub)
  const setSub = useUi((s) => s.setCoachSub)
  const isToday = useUi((s) => isTodaySelected(s.date))
  return (
    <div className="space-y-3" data-plan>
      <SubTabs value={sub} onChange={setSub} options={[{ v: 'now', t: 'Deine Woche' }, { v: 'me', t: 'Über dich' }]} />
      {!isToday && <p className="px-1 text-[13px] text-label">Hier geht es immer um heute und die nächsten sieben Tage, egal welcher Tag oben gewählt ist.</p>}
      {sub === 'me' ? <AboutMe now={now} /> : !now ? <Card><p className="text-sm text-label">Ich lade noch deine Daten. Ohne Verbindung zu Intervals und ohne gespeicherte Werte kann ich dich nicht einschätzen.</p></Card> : <Now now={now} />}
    </div>
  )
}

function Now({ now }: { now: CoachNow }) {
  const open = useUi((s) => s.openCoach)
  const b = brief(now.p, now.w)
  const more = now.p.findings.filter((f) => !b.used.includes(f.id)).slice(0, 5)
  return (
    <Sections
      page="coach"
      items={[
        { id: 'hero', title: 'Einschätzung', node: <Hero now={now} /> },
        { id: 'feedback', title: 'Rückmeldung zur letzten Einheit', node: <FeedbackCard /> },
        { id: 'feel', title: 'Wie fühlst du dich?', node: <FeelCard /> },
        { id: 'week', title: 'Trainingskalender', node: <PlanCalendar now={now} /> },
        { id: 'ride', title: 'Am Rad besser werden', node: <RideCard now={now} /> },
        more.length > 0 && { id: 'more', title: 'Was mir sonst auffällt', node: <Card title="Was mir sonst auffällt" className="pb-1"><div className="-mt-1 divide-y divide-line">{more.map((f) => <Row key={f.id} f={f} now={now} />)}</div></Card> },
        { id: 'ask', title: 'Worüber sollen wir reden?', node: <Card title="Worüber sollen wir reden?"><Starters list={STARTERS.slice(1, 5)} onPick={(q) => (ask(q, now), open('chat'))} /></Card> },
      ]}
    />
  )
}

/** Der Coach spricht: Figur, Sprechblase und der Weg ins Gespräch */
function Hero({ now }: { now: CoachNow }) {
  const { p, w } = now
  const hour = useHour()
  const name = useSettings((s) => s.manual.name)
  const lumo = useSettings((s) => s.lumo)
  const look = useLumoLook('home')
  const open = useUi((s) => s.openCoach)
  const [info, setInfo] = useState(false)
  const id = useId()
  const b = brief(p, w)
  const used = p.findings.filter((f) => b.used.includes(f.id))
  const warn = used.some((f) => f.tone === 'warn')
  const tone = warn ? 'think' : w.days[0].done || used.some((f) => f.tone === 'good') ? 'cheer' : 'happy'
  const c = warn ? colors.recYellow : colors.recGreen
  return (
    <section className="card overflow-hidden">
      <div className="flex items-end gap-2 px-4 pt-4" style={{ background: `linear-gradient(180deg, ${alpha(c, 20)}, ${alpha(c, 4)})` }}>
        <div className="min-w-0 flex-1 self-center pb-4">
          <div className="flex items-center"><p className="text-[13px] text-label">{greeting(hour, name || null).replace(/\.$/, '')}</p><InfoButton of="Einschätzung" open={info} id={id} onClick={() => setInfo(!info)} /></div>
          <p className="headline text-[22px] leading-tight font-bold">{b.head}</p>
        </div>
        {lumo && <div className="-mb-1 shrink-0"><LumoFace mood={tone} size={112} outfit={look.outfit} extra={look.extra} spot="coach" /></div>}
      </div>
      <div className="border-t border-line p-4">
        {info && <InfoPanel id={id} className="mb-3"><DataOf list={used} /></InfoPanel>}
        <div className="space-y-2 text-[15px] leading-relaxed">{b.text.map((t) => <p key={t}>{nb(t)}</p>)}</div>
        <button type="button" data-chat onClick={() => (tick(), open('chat'))} className="mt-4 flex min-h-12 w-full items-center justify-center gap-2 rounded-lg bg-text px-3 text-[14px] font-semibold text-bg active:opacity-80"><MessageCircle size={17} aria-hidden />Mit mir reden</button>
        <PhaseQuick />
      </div>
    </section>
  )
}

function DataOf({ list }: { list: Finding[] }) {
  if (!list.length) return <p>Heute stützt sich die Einschätzung auf deinen Wochenplan, einzelne Werte fallen nicht auf.</p>
  return <>{list.map((f) => <p key={f.id}><b>{AREA[f.area]}:</b> {proof(f).slice(0, 4).join(' ')}</p>)}</>
}

/** Beobachtung, antippen zeigt Grund und Grundlage */
function Row({ f, now }: { f: Finding; now: CoachNow }) {
  const [open, setOpen] = useState(false)
  const id = useId()
  const g = groundOf(now.p), line = guard(say(f, now.p.day), g), more = open ? guard(explain(f, now.p), g) : line
  return (
    <div>
      <button type="button" aria-expanded={open} aria-controls={id} onClick={() => (tick(), setOpen(!open))} className="flex min-h-12 w-full items-start gap-2 py-3 text-left">
        <span className="min-w-0 flex-1">
          <span className="mb-0.5 flex items-center gap-1.5 text-[12px] font-semibold text-label"><span className="size-2 rounded-full" style={{ background: TONE[f.tone] }} aria-hidden />{AREA[f.area]}</span>
          <span className="block text-[14px] leading-relaxed">{nb(line)}</span>
        </span>
        <ChevronDown size={16} className={`mt-1 shrink-0 text-label transition-transform ${open ? 'rotate-180' : ''}`} aria-hidden />
      </button>
      {open && (
        <div id={id} className="info-in mb-3 space-y-1.5 rounded-lg bg-line/40 px-3 py-2.5 text-[13px] leading-snug">
          {more !== line && <p>{nb(more)}</p>}
          {proof(f).map((x) => <p key={x} className="text-label">{nb(x)}</p>)}
          {f.claim.sources.length > 0 && <p className="text-[12px] text-label [overflow-wrap:anywhere]">Studien dazu: {f.claim.sources.map((k) => `${SOURCES[k].by} (doi ${SOURCES[k].doi})`).join(', ')}</p>}
        </div>
      )}
    </div>
  )
}
