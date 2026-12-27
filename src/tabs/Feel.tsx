import { Check, Pencil, Plus, RotateCcw, Trash2, X } from 'lucide-react'
import { useState } from 'react'
import { useIntervals } from '../api/queries'
import { Card, Skeleton } from '../components/Card'
import { AdviceCard } from '../components/extras/Advice'
import { AnswerForm, AskCard, FeelCard, PartsCard } from '../components/feel/FeelParts'
import { FEEL_COLOR, FEEL_FILL, LEVEL_FILL } from '../components/feel/look'
import { CausesCard, CourseCard, ProfilesCard, ScoreCard, TopicsCard } from '../components/feel/Patterns'
import { AdviceCheckCard, FollowUp, SimilarCard } from '../components/feel/Learned'
import { useFeelNow, useProfileFacts, type FeelNow } from '../components/feel/useFeel'
import { Fold, Rows } from '../components/Findings'
import { Sections } from '../components/Sections'
import { SubTabs } from '../components/SubTabs'
import { success, tick } from '../lib/haptics'
import { useFeelLog } from '../store/feelStore'
import { isTodaySelected, useUi } from '../store/uiStore'
import { colors } from '../theme/tokens'
import { BIG, type Big } from '../utils/bigQuestions'
import { PAIN_ON, spotName, topicOf, TOPICS, type Answer, type TopicId } from '../utils/feelAsk'
import { atMin, estimate, FEEL_T, FEEL_V, situation, type Tap } from '../utils/feelModel'
import type { Fact, Group } from '../utils/profile'
import { localDay } from '../utils/shifts'

type Sub = 'now' | 'add' | 'pattern' | 'me'
const clock = (t: number) => new Date(t).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' })
const when = (t: number) => `${new Date(t).toLocaleDateString('de-DE', { weekday: 'short', day: 'numeric', month: 'numeric' })} ${clock(t)}`

/** Tag als Bild: Linie = Schätzung je Stunde, Punkte = Eingaben */
function DayCard({ n }: { n: FeelNow }) {
  const remove = useFeelLog((s) => s.remove)
  const day = localDay(n.now)
  const t0 = atMin(day, 0)
  const x = (t: number) => ((t - t0) / 864e5) * 100
  const y = (v: number) => 92 - ((v - 1) / 4) * 84
  const from = Math.min(n.now, n.now - n.e.s.awakeH * 36e5)
  const line: string[] = []
  for (let t = Math.max(t0, from); t < n.now; t += 36e5) line.push(`${x(t).toFixed(1)},${y(estimate(n.b.model, situation(n.b.ctx, t)).value).toFixed(1)}`)
  line.push(`${x(n.now).toFixed(1)},${y(n.e.value).toFixed(1)}`)
  return (
    <Card title="Dein Tag">
      <div className="flex gap-2">
        <div className="flex h-32 flex-col justify-between py-0.5 text-[12px] leading-none text-label" aria-hidden><span>Power</span><span>Normal</span><span>Erschöpft</span></div>
        <div className="min-w-0 flex-1">
          <div className="relative h-32 border-b border-line" role="img" aria-label={`Schätzung über den Tag, jetzt ${FEEL_T[n.e.id]}. ${n.today.length} eigene Eingaben.`}>
            <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="absolute inset-0 h-full w-full" aria-hidden>
              {[1, 3, 5].map((v) => <line key={v} x1="0" x2="100" y1={y(v)} y2={y(v)} stroke={colors.line} strokeDasharray="2 2" vectorEffect="non-scaling-stroke" />)}
              <polyline points={line.join(' ')} fill="none" stroke={colors.label} strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
            </svg>
            {n.today.map((p) => (
              <span key={p.t} className="absolute h-3.5 w-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2" style={{ left: `${x(p.t)}%`, top: `${y(FEEL_V[p.k] ?? 2)}%`, background: FEEL_FILL[p.k], borderColor: colors.card }} />
            ))}
          </div>
          <div className="mt-1 flex justify-between text-[12px] text-label" aria-hidden><span>0</span><span>6</span><span>12</span><span>18</span><span>24</span></div>
        </div>
      </div>
      <p className="mt-1 text-[12px] leading-snug text-label">Linie: meine Schätzung seit dem Aufstehen. Punkte: deine Eingaben{n.today.some((p) => p.k === 'stressed') ? ', „Gestresst“ hat keine eigene Höhe' : ''}.</p>
      {n.today.length > 0 && (
        <ul className="mt-2 divide-y divide-line">
          {n.today.slice(-6).reverse().map((p) => <TapRow key={p.t} p={p} remove={remove} />)}
        </ul>
      )}
    </Card>
  )
}

function TapRow({ p, remove }: { p: Tap; remove: (t: number) => void }) {
  return (
    <li className="flex min-h-11 items-center gap-2.5 text-[13.5px]">
      <span className="num shrink-0 text-label">{clock(p.t)}</span>
      <span className="min-w-0 flex-1">
        <span className="font-semibold" style={{ color: FEEL_COLOR[p.k] }}>{FEEL_T[p.k]}</span>
        {p.g && <span className="text-[12px] text-label"> · {p.g === p.k ? 'richtig geschätzt' : `geschätzt: ${FEEL_T[p.g]}`}</span>}
      </span>
      <button type="button" aria-label={`Eingabe ${clock(p.t)} löschen`} onClick={() => (tick(), remove(p.t))} className="-mr-2 grid h-11 w-11 shrink-0 place-items-center text-label"><Trash2 size={15} /></button>
    </li>
  )
}

function Now({ n }: { n: FeelNow }) {
  return (
    <Sections
      page="feel-now"
      items={[
        { id: 'ask', title: 'Wie fühlst du dich?', node: <FeelCard /> },
        { id: 'tips', title: 'Was du tun kannst', node: <AdviceCard title="Was du tun kannst" list={n.tips} max={3} /> },
        // höchstens eine Frage auf einmal
        n.b.advice.pending ? { id: 'question', title: 'Nachgefragt', node: <FollowUp b={n.b} /> } : n.ask && { id: 'question', title: 'Kurze Frage', node: <AskCard ask={n.ask} /> },
        { id: 'parts', title: 'Woran es liegen könnte', node: <PartsCard n={n} /> },
        { id: 'similar', title: 'Tage wie heute', node: <SimilarCard n={n} /> },
        { id: 'day', title: 'Dein Tag', node: <DayCard n={n} /> },
      ]}
    />
  )
}

/** Alle Themen; je Zeile steht die Antwort von heute */
function TopicCard({ group }: { group: 'Körper' | 'Kopf' }) {
  const answers = useFeelLog((s) => s.answers)
  const [open, setOpen] = useState<TopicId | null>(null)
  const [today] = useState(() => localDay(Date.now()))
  return (
    <Card title={group}>
      <ul className="-my-1 divide-y divide-line">
        {TOPICS.filter((x) => x.group === group).map((x) => {
          const a = answers.findLast((q) => q.q === x.id && localDay(q.t) === today)
          const on = open === x.id
          return (
            <li key={x.id}>
              <button type="button" data-topic={x.id} aria-expanded={on} onClick={() => (tick(), setOpen(on ? null : x.id))} className="flex min-h-12 w-full items-center gap-2.5 py-1.5 text-left">
                <span className="min-w-0 flex-1 text-[14px] font-semibold">{x.t}</span>
                {a && <span className="flex min-w-0 items-center gap-1.5 text-right text-[13px] text-label"><span className="h-2 w-2 shrink-0 rounded-full" style={{ background: LEVEL_FILL[a.v] }} aria-hidden />{a.at ? `${spotName(a.at)}, ${x.o[a.v].toLowerCase()}` : x.o[a.v]}</span>}
                {on ? <X size={16} className="shrink-0 text-label" aria-hidden /> : a ? <Pencil size={14} className="shrink-0 text-label" aria-hidden /> : <Plus size={16} className="shrink-0 text-label" aria-hidden />}
              </button>
              {on && (
                <div className="pb-3">
                  <p className="mb-2 text-[13.5px] text-label">{x.q}</p>
                  <AnswerForm id={x.id} done={() => setOpen(null)} />
                </div>
              )}
            </li>
          )
        })}
      </ul>
    </Card>
  )
}

function LogCard() {
  const { answers, log, unanswer, remove } = useFeelLog()
  const [n, setN] = useState(8)
  const all: { t: number; key: string; name: string; v: string; fill: string; del: () => void }[] = [
    ...log.slice(-n).map((p) => ({ t: p.t, key: `f${p.t}`, name: 'Gefühl', v: FEEL_T[p.k], fill: FEEL_FILL[p.k], del: () => remove(p.t) })),
    ...answers.slice(-n).map((a: Answer) => ({ t: a.t, key: `${a.q}${a.t}${a.at ?? ''}`, name: a.at ? spotName(a.at) : topicOf(a.q).t, v: `${topicOf(a.q).o[a.v]}${a.on ? `, ${PAIN_ON.find((o) => o.id === a.on)!.s}` : ''}`, fill: LEVEL_FILL[a.v], del: () => unanswer(a) })),
  ].sort((a, b) => b.t - a.t)
  if (!all.length) return null
  return (
    <Card title="Deine letzten Eingaben">
      <ul className="-my-1 divide-y divide-line">
        {all.slice(0, n).map((x) => (
          <li key={x.key} className="flex min-h-12 items-center gap-2.5 py-1 text-[13.5px]">
            <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: x.fill }} aria-hidden />
            <span className="min-w-0 flex-1 leading-snug"><b className="font-semibold">{x.name}:</b> {x.v}<span className="block text-[12px] text-label">{when(x.t)}</span></span>
            <button type="button" aria-label={`${x.name} vom ${when(x.t)} löschen`} onClick={() => (tick(), x.del())} className="-mr-2 grid h-11 w-11 shrink-0 place-items-center text-label"><Trash2 size={15} /></button>
          </li>
        ))}
      </ul>
      {log.length + answers.length > n && <button type="button" onClick={() => setN(n + 20)} className="mt-2 min-h-11 text-[13px] font-semibold text-label">Ältere zeigen</button>}
    </Card>
  )
}

function Add({ n }: { n: FeelNow }) {
  return (
    <Sections
      page="feel-add"
      items={[
        n.ask && { id: 'question', title: 'Kurze Frage', node: <AskCard ask={n.ask} /> },
        { id: 'body', title: 'Körper', node: <TopicCard group="Körper" /> },
        { id: 'head', title: 'Kopf', node: <TopicCard group="Kopf" /> },
        { id: 'log', title: 'Letzte Eingaben', node: <LogCard /> },
      ]}
    />
  )
}

const GROUPS: Group[] = ['Training', 'Körper und Schlaf', 'Dienst', 'Gefühl']

function FactRow({ f }: { f: Fact }) {
  const mine = useFeelLog((s) => s.said[f.id])
  const say = useFeelLog((s) => s.say)
  const btn = 'grid h-11 w-10 shrink-0 place-items-center rounded-md'
  return (
    <li className="flex items-start gap-1 py-1.5" data-know={f.id}>
      <span className="min-w-0 flex-1 py-1.5 text-[14px] leading-snug">{f.t}<span className="mt-0.5 block text-[12px] text-label">{f.base}</span></span>
      <button type="button" aria-label="Stimmt" aria-pressed={mine === 1} onClick={() => (success(), say(f.id, mine === 1 ? null : 1))} className={btn} style={{ color: mine === 1 ? colors.recGreen : colors.label }}><Check size={18} strokeWidth={mine === 1 ? 3 : 2} /></button>
      <button type="button" aria-label="Stimmt nicht" onClick={() => (tick(), say(f.id, -1))} className={`${btn} -mr-2 text-label`}><X size={18} /></button>
    </li>
  )
}

const STATE = { clear: { t: 'aus deinen Daten', c: colors.recGreen }, none: { t: 'kein klarer Unterschied', c: colors.label }, open: { t: 'noch offen', c: colors.recYellow } } as const

/** Fünf Fragen: Antwort aus den Daten; solange sie fehlt, die eigene Einschätzung */
function BigCard({ list }: { list: Big[] }) {
  const own = useFeelLog((s) => s.own)
  const setOwn = useFeelLog((s) => s.setOwn)
  return (
    <Card title="Fünf Fragen über dich">
      <ul className="-my-3 divide-y divide-line">
        {list.map((x) => {
          const q = BIG.find((b) => b.id === x.id)!
          const mine = own[x.id]
          return (
            <li key={x.id} data-big={x.id} className="py-3">
              <p className="text-[15px] leading-snug font-semibold">{q.q}</p>
              <p className="mt-0.5 text-[12px] font-semibold" style={{ color: STATE[x.state].c }}>{STATE[x.state].t}</p>
              <p className="mt-1 text-[14px] leading-snug">{x.t}</p>
              {mine != null && (
                <p className="flex items-center gap-2 text-[13px] text-label">
                  <span className="min-w-0 flex-1">Deine Einschätzung: {q.o[mine]}</span>
                  <button type="button" onClick={() => (tick(), setOwn(x.id, null))} className="min-h-11 shrink-0 text-[12px] underline">Ändern</button>
                </p>
              )}
              {mine == null && x.state !== 'clear' && (
                <div className="mt-2.5">
                  <p className="mb-1.5 text-[13px] text-label">{q.ask}</p>
                  <div className="grid grid-cols-2 gap-1.5">
                    {q.o.map((t, k) => <button key={t} type="button" onClick={() => (success(), setOwn(x.id, k))} className="min-h-11 rounded-md border border-line px-2 py-1.5 text-[13px] leading-tight font-semibold active:bg-line">{t}</button>)}
                  </div>
                </div>
              )}
              {x.rows.length > 0 && (
                <div className="mt-2.5">
                  <Fold id={`big-${x.id}`} title="Zahlen dazu" text={x.base}>
                    <Rows rows={x.rows} />
                    {x.id !== 'duty' && <p className="mt-2 text-[12px] text-label">{x.id === 'signs' ? 'Links die drei Tage vor schlechten Tagen, rechts die übrigen. ' : ''}HRV und Ruhepuls gegen deinen Schnitt: 0 ist normal, −1 eine übliche Schwankung {x.id === 'signs' ? 'darunter' : 'schlechter'}.</p>}
                  </Fold>
                </div>
              )}
            </li>
          )
        })}
      </ul>
    </Card>
  )
}

function Me() {
  const p = useProfileFacts()
  const say = useFeelLog((s) => s.say)
  if (!p) return <Skeleton className="h-60" />
  const groups = GROUPS.map((g) => ({ g, l: p.facts.filter((f) => f.group === g) })).filter((x) => x.l.length)
  return (
    <Sections
      page="feel-me"
      items={[
        {
          id: 'head',
          title: 'Das weiß ich über dich',
          node: (
            <Card title="Das weiß ich über dich">
              <p className="text-[15px] leading-snug font-semibold">{p.facts.length} {p.facts.length === 1 ? 'Aussage' : 'Aussagen'} aus {p.acts.toLocaleString('de-DE')} Einheiten{p.since ? ` seit ${p.since.slice(0, 4)}` : ''}, deinem Schlaf, deinen Diensten und deinen Eingaben.</p>
              <p className="mt-1.5 text-[13px] leading-snug text-label">Tippe den Haken, wenn es stimmt, und das Kreuz, wenn nicht. Was nicht stimmt, zeige und nutze ich nicht mehr.</p>
            </Card>
          ),
        },
        { id: 'big', title: 'Fünf Fragen über dich', node: <BigCard list={p.big} /> },
        ...groups.map(({ g, l }) => ({ id: g, title: g, node: <Card title={g}><ul className="-my-1.5 divide-y divide-line">{l.map((f) => <FactRow key={f.id} f={f} />)}</ul></Card> })),
        p.gaps.length > 0 && { id: 'gaps', title: 'Das weiß ich noch nicht', node: <Card title="Das weiß ich noch nicht"><Rows rows={p.gaps.map((x) => [x.t, x.need])} /></Card> },
        p.no.length > 0 && {
          id: 'no',
          title: 'Von dir verworfen',
          node: (
            <Card title="Von dir verworfen">
              <ul className="-my-1 divide-y divide-line">
                {p.no.map((f) => (
                  <li key={f.id} className="flex items-center gap-2 py-1.5 text-[13.5px] leading-snug text-label">
                    <span className="min-w-0 flex-1">{f.t}</span>
                    <button type="button" aria-label="Doch richtig" onClick={() => (tick(), say(f.id, null))} className="-mr-2 grid h-11 w-11 shrink-0 place-items-center"><RotateCcw size={16} /></button>
                  </li>
                ))}
              </ul>
            </Card>
          ),
        },
      ]}
    />
  )
}

/** Reiter „Gefühl“: Schätzung und Eingabe, Fragen, Muster und was die App über dich weiß */
export function Feel() {
  const [sub, setSub] = useState<Sub>('now')
  const n = useFeelNow()
  const q = useIntervals()
  const isToday = useUi((s) => isTodaySelected(s.date))
  return (
    <div className="space-y-3">
      <SubTabs value={sub} options={[{ v: 'now', t: 'Jetzt' }, { v: 'add', t: 'Eintragen' }, { v: 'pattern', t: 'Muster' }, { v: 'me', t: 'Über dich' }]} onChange={setSub} />
      {!isToday && <p className="px-1 text-[13px] text-label">Hier geht es immer um heute, egal welcher Tag oben gewählt ist.</p>}
      {!n && (q.isPending && q.fetchStatus === 'fetching' ? <Skeleton className="h-60" /> : <Card><p className="text-sm text-label">Sobald deine Daten aus Intervals geladen sind, schätze ich hier dein Gefühl.</p></Card>)}
      {n && sub === 'now' && <Now n={n} />}
      {n && sub === 'add' && <Add n={n} />}
      {n && sub === 'pattern' && (
        <Sections
          page="feel-pattern"
          items={[
            { id: 'score', title: 'Trefferquote', node: <ScoreCard /> },
            { id: 'causes', title: 'Was dein Gefühl beeinflusst', node: <CausesCard b={n.b} /> },
            { id: 'course', title: 'Dein Tagesverlauf', node: <CourseCard b={n.b} /> },
            { id: 'topics', title: 'Beschwerden und Kopf', node: <TopicsCard b={n.b} /> },
            { id: 'profiles', title: 'So sehen diese Tage aus', node: <ProfilesCard b={n.b} /> },
            { id: 'advice', title: 'Haben meine Ratschläge geholfen?', node: <AdviceCheckCard b={n.b} /> },
          ]}
        />
      )}
      {n && sub === 'me' && <Me />}
    </div>
  )
}
