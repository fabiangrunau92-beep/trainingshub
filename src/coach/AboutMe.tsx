import { ChevronDown, RotateCcw, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { useIntervals } from '../api/queries'
import { Card, Skeleton } from '../components/Card'
import { HabitCard, OldNotesCard } from '../components/feel/Evening'
import { AdviceCheckCard } from '../components/feel/Learned'
import { FEEL_FILL, LEVEL_FILL } from '../components/feel/look'
import { CausesCard, CourseCard, ProfilesCard, TopicsCard } from '../components/feel/Patterns'
import { useFeelBrain, useProfileFacts } from '../components/feel/useFeel'
import { Rows } from '../components/Findings'
import { Sections } from '../components/Sections'
import { success, tick } from '../lib/haptics'
import { useCoachStore } from '../store/coachStore'
import { useFeelLog } from '../store/feelStore'
import { EVENINGS, eveningOf, HABITS, useJournal } from '../store/journalStore'
import { colors } from '../theme/tokens'
import { BIG, type Big } from '../utils/bigQuestions'
import { PAIN_ON, spotName, topicOf, type Answer } from '../utils/feelAsk'
import { FEEL_T } from '../utils/feelModel'
import { nb } from '../utils/nb'
import type { Fact, Group } from '../utils/profile'
import { MEMO_KIND } from './about'
import type { CoachNow } from './coachNow'

const clock = (t: number) => new Date(t).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' })
const when = (t: number) => `${new Date(t).toLocaleDateString('de-DE', { weekday: 'short', day: 'numeric', month: 'numeric' })} ${clock(t)}`
const dm = (d: string) => `${+d.slice(8)}.${+d.slice(5, 7)}.${d.slice(0, 4)}`
const btn = 'min-h-11 rounded-md border border-line px-3 text-[13px] font-semibold active:bg-line/60'

function LogCard() {
  const { answers, log, unanswer, remove } = useFeelLog()
  const { entries, answer, dropMorning } = useJournal()
  const late = Object.entries(entries).filter(([, e]) => e.evening != null).sort(([, a], [, b]) => a.evening! - b.evening!)
  const dawn = Object.entries(entries).filter(([, e]) => Object.keys(e.asked ?? {}).length).sort(([a], [b]) => a.localeCompare(b))
  const [n, setN] = useState(8)
  const all: { t: number; key: string; name: string; v: string; fill: string; del: () => void; day?: boolean }[] = [
    ...log.slice(-n).map((p) => ({ t: p.t, key: `f${p.t}`, name: 'Gefühl', v: FEEL_T[p.k], fill: FEEL_FILL[p.k], del: () => remove(p.t) })),
    ...answers.slice(-n).map((a: Answer) => ({ t: a.t, key: `${a.q}${a.t}${a.at ?? ''}`, name: a.at ? spotName(a.at) : topicOf(a.q).t, v: `${topicOf(a.q).o[a.v]}${a.on ? `, ${PAIN_ON.find((o) => o.id === a.on)!.s}` : ''}`, fill: LEVEL_FILL[a.v], del: () => unanswer(a) })),
    ...late.slice(-n).map(([d, e]) => ({ t: e.evening!, key: `e${d}`, name: 'Alkohol, spätes Essen', v: EVENINGS[eveningOf(e)!].t, fill: colors.label, del: () => answer(d, null) })),
    ...dawn.slice(-n).map(([d, e]) => ({ t: new Date(`${d}T08:00:00`).getTime(), key: `m${d}`, name: 'Morgen-Abfrage', v: HABITS.filter((h) => e.asked![h.key] != null).map((h) => `${h.label} ${e.asked![h.key] ? 'ja' : 'nein'}`).join(', '), fill: colors.label, del: () => dropMorning(d), day: true })),
  ].sort((a, b) => b.t - a.t)
  if (!all.length) return null
  return (
    <Card title="Deine letzten Eingaben">
      <ul className="-my-1 divide-y divide-line">
        {all.slice(0, n).map((x) => (
          <li key={x.key} className="flex min-h-12 items-center gap-2.5 py-1 text-[13.5px]">
            <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: x.fill }} aria-hidden />
            <span className="min-w-0 flex-1 leading-snug"><b className="font-semibold">{x.name}:</b> {x.v}<span className="block text-[12px] text-label">{x.day ? when(x.t).replace(/ [^ ]*$/, '') : when(x.t)}</span></span>
            <button type="button" aria-label={`${x.name} vom ${when(x.t)} löschen`} onClick={() => (tick(), x.del())} className="-mr-2 grid h-11 w-11 shrink-0 place-items-center text-label"><Trash2 size={15} /></button>
          </li>
        ))}
      </ul>
      {log.length + answers.length + late.length + dawn.length > n && <button type="button" onClick={() => setN(n + 20)} className="mt-2 min-h-11 text-[13px] font-semibold text-label">Ältere zeigen</button>}
    </Card>
  )
}

const GROUPS: Group[] = ['Training', 'Körper und Schlaf', 'Dienst', 'Gefühl']

function FactRow({ f }: { f: Fact }) {
  return (
    <li className="py-3 text-[14px] leading-snug" data-know={f.id}>
      {f.t}
      <span className="mt-0.5 block text-[12px] text-label">{f.base}</span>
    </li>
  )
}

const STATE = { clear: { t: 'aus deinen Daten', c: colors.recGreen }, none: { t: 'kein klarer Unterschied', c: colors.label }, open: { t: 'noch offen', c: colors.recYellow } } as const

/** Fünf Fragen: sichtbar ist nur die klare Antwort, Antippen zeigt Zahlen und die eigene Einschätzung */
function BigCard({ list }: { list: Big[] }) {
  const own = useFeelLog((s) => s.own)
  const setOwn = useFeelLog((s) => s.setOwn)
  const [open, setOpen] = useState<string | null>(null)
  return (
    <Card title="Fünf Fragen über dich">
      <ul className="-my-1 divide-y divide-line">
        {list.map((x) => {
          const q = BIG.find((b) => b.id === x.id)!
          const mine = own[x.id], on = open === x.id
          return (
            <li key={x.id} data-big={x.id}>
              <button type="button" aria-expanded={on} onClick={() => (tick(), setOpen(on ? null : x.id))} className="flex min-h-12 w-full items-center gap-2 py-3 text-left active:bg-line/40">
                <span className="min-w-0 flex-1">
                  <span className="block text-[14px] leading-snug font-semibold">{q.q}</span>
                  {on || x.state !== 'clear' ? <span className="mt-0.5 block text-[12px] font-semibold" style={{ color: STATE[x.state].c }}>{STATE[x.state].t}</span> : <span className="mt-1 block text-[14px] leading-snug">{x.t}</span>}
                </span>
                <ChevronDown size={16} className={`shrink-0 text-label ${on ? 'rotate-180' : ''}`} aria-hidden />
              </button>
              {on && (
                <div className="space-y-2.5 pb-3.5">
                  <p className="text-[14px] leading-snug">{x.t}</p>
                  {mine != null && (
                    <p className="flex items-center gap-2 text-[13px] text-label">
                      <span className="min-w-0 flex-1">Deine Einschätzung: {q.o[mine]}</span>
                      <button type="button" onClick={() => (tick(), setOwn(x.id, null))} className="min-h-11 shrink-0 text-[12px] underline">Ändern</button>
                    </p>
                  )}
                  {mine == null && x.state !== 'clear' && (
                    <div>
                      <p className="mb-1.5 text-[13px] text-label">{q.ask}</p>
                      <div className="grid grid-cols-2 gap-1.5">
                        {q.o.map((t, k) => <button key={t} type="button" onClick={() => (success(), setOwn(x.id, k))} className="min-h-11 rounded-md border border-line px-2 py-1.5 text-[13px] leading-tight font-semibold active:bg-line">{t}</button>)}
                      </div>
                    </div>
                  )}
                  {x.rows.length > 0 && (
                    <div className="panel px-3 py-2.5 text-[13px] leading-snug">
                      <p className="mb-1.5 text-label">{x.base}</p>
                      <Rows rows={x.rows} />
                      {x.id !== 'duty' && <p className="mt-2 text-[12px] text-label">{x.id === 'signs' ? 'Links die drei Tage vor schlechten Tagen, rechts die übrigen. ' : ''}HRV und Ruhepuls gegen deinen Schnitt: 0 ist normal, −1 eine übliche Schwankung {x.id === 'signs' ? 'darunter' : 'schlechter'}.</p>}
                    </div>
                  )}
                </div>
              )}
            </li>
          )
        })}
      </ul>
    </Card>
  )
}

/** Erkenntnisse aus den eigenen Daten, löschbar */
function LearnedCard() {
  const s = useCoachStore()
  const live = s.insights.filter((x) => !s.banned.includes(x.id)), cur = live.filter((x) => !x.old), old = live.filter((x) => x.old)
  return (
      <Card title="Das habe ich über dich gelernt" info={<p>Eine Erkenntnis steht hier erst, wenn genug deiner eigenen Tage oder Einheiten dafür sprechen. Jeden Tag mit neuen Daten wird sie neu geprüft. Löschst du eine, benutze ich sie auch beim Planen nicht mehr.</p>}>
        {cur.length ? (
          <ul className="-mt-1 divide-y divide-line">
            {cur.map((x) => (
              <li key={x.id} className="flex items-start gap-1 py-3">
                <div className="min-w-0 flex-1"><p className="text-[15px] leading-normal">{nb(x.t)}</p><p className="mt-1 text-[12px] leading-snug text-label">{nb(x.base)}. Seit {dm(x.since)}, geprüft am {dm(x.checked)}.</p></div>
                <button type="button" onClick={() => (tick(), s.ban(x.id))} aria-label="Erkenntnis löschen" className="grid size-11 shrink-0 place-items-center rounded-full text-label active:bg-line"><Trash2 size={17} /></button>
              </li>
            ))}
          </ul>
        ) : <p className="text-[15px] leading-normal">Noch hat sich nichts klar genug gezeigt. Mit mehr Trainingstagen und deinen Rückmeldungen nach den Einheiten wird das besser.</p>}
        {old.length > 0 && <p className="border-t border-line pt-3 text-[13px] leading-snug text-label">Hält den neuen Daten nicht mehr stand: {old.map((x) => x.t).join(' ')}</p>}
      </Card>
  )
}

function NotesCard({ now }: { now: CoachNow | null }) {
  const s = useCoachStore()
  const notes = Object.values(s.notes).filter((n) => !n.skip).sort((a, b) => b.t - a.t)
  const nameOf = (id: string) => now?.data?.activities.find((a) => a.id === id)?.name || 'Einheit'
  if (!notes.length) return null
  return (
        <Card title="Deine Rückmeldungen">
          <p className="text-[14px] leading-normal">Du hast {notes.length === 1 ? 'eine Einheit' : `${notes.length} Einheiten`} bewertet.</p>
          <ul className="mt-1 divide-y divide-line">{notes.slice(0, 5).map((n) => <li key={n.id} className="flex items-center gap-2"><p className="min-w-0 flex-1 truncate text-[13px]">{nameOf(n.id)} <span className="text-label">{dm(n.day)}</span></p><button type="button" onClick={() => (tick(), s.dropNote(n.id))} aria-label="Rückmeldung löschen" className="grid size-11 shrink-0 place-items-center rounded-full text-label active:bg-line"><Trash2 size={17} /></button></li>)}</ul>
        </Card>
  )
}

/** ausdrücklich zum Merken Gesagtes, einzeln löschbar */
function MemoCard() {
  const { memos, dropMemo } = useCoachStore()
  if (!memos.length) return null
  return (
    <Card title="Das hast du mir gesagt" info={<p>Schreib dem Coach „Merk dir, dass …“, „Ich mag …“ oder „Mein Ziel ist …“. Steht eine Sportart im Plan, die du nicht magst, bietet er dir einen Tausch an.</p>}>
      <ul className="-my-1 divide-y divide-line">
        {[...memos].reverse().map((m) => (
          <li key={m.t} className="flex min-h-12 items-center gap-2 py-1">
            <p className="min-w-0 flex-1 text-[14px] leading-snug wrap-anywhere">{m.text}<span className="block text-[12px] text-label">{MEMO_KIND[m.kind]}, {when(m.t)}</span></p>
            <button type="button" aria-label="Notiz löschen" onClick={() => (tick(), dropMemo(m.t))} className="-mr-2 grid size-11 shrink-0 place-items-center text-label"><Trash2 size={15} /></button>
          </li>
        ))}
      </ul>
    </Card>
  )
}

function MemoryCard() {
  const s = useCoachStore()
  const [sure, setSure] = useState(false)
  const gone = s.insights.filter((x) => s.banned.includes(x.id))
  return (
    <div className="space-y-3">
      {gone.length > 0 && (
        <Card title="Gelöschte Erkenntnisse">
          <ul className="-mt-1 divide-y divide-line">{gone.map((x) => <li key={x.id} className="flex items-center gap-2 py-2"><p className="min-w-0 flex-1 text-[13px] leading-snug text-label">{x.t}</p><button type="button" onClick={() => (tick(), s.allow(x.id))} className={`shrink-0 ${btn}`}>Zurückholen</button></li>)}</ul>
        </Card>
      )}
      <Card title="Was ich mir merke">
        <p className="text-[14px] leading-normal">Gespräch, Rückmeldungen, Planänderungen und Erkenntnisse liegen nur auf diesem Handy und in deinem Backup.</p>
        <label className="mt-2 flex min-h-12 items-center justify-between gap-3 text-[14px]">
          Gespräch nach dem Schließen behalten
          <input type="checkbox" checked={s.keepChat} onChange={(e) => (tick(), s.setKeepChat(e.target.checked))} className="size-6 accent-[var(--color-rec-green)]" />
        </label>
        <div className="mt-2 grid gap-2">
          <button type="button" disabled={!s.chat.length} onClick={() => (tick(), s.clearChat())} className={`${btn} disabled:opacity-40`}>Gespräch löschen</button>
          <button type="button" onClick={() => (tick(), sure ? (s.forget(), setSure(false)) : setSure(true))} className={btn} style={sure ? { borderColor: colors.danger, color: colors.danger } : undefined}>{sure ? 'Wirklich alles löschen? Noch einmal tippen' : 'Alles vergessen'}</button>
        </div>
      </Card>
    </div>
  )
}

const CH = [
  { id: 'know', title: 'Was weiß ich über dich?' },
  { id: 'feel', title: 'Was zeigen deine Antworten?', lead: 'Was du mir sagst, verglichen mit Schlaf, Training, Dienst und Erholung.' },
  { id: 'keep', title: 'Was merke ich mir?' },
]

/** Coach › Über dich: Gelerntes, Gründe für dein Gefühl und alles Gespeicherte an einer Stelle */
export function AboutMe({ now }: { now: CoachNow | null }) {
  const p = useProfileFacts()
  const b = useFeelBrain()
  const say = useFeelLog((s) => s.say)
  const q = useIntervals()
  if (!p || !b) return q.isPending && q.fetchStatus === 'fetching' ? <Skeleton className="h-60" /> : <Card><p className="text-sm text-label">Sobald deine Daten aus Intervals geladen sind, steht hier, was ich über dich gelernt habe.</p></Card>
  const groups = GROUPS.map((g) => ({ g, l: p.facts.filter((f) => f.group === g) })).filter((x) => x.l.length)
  return (
    <Sections
      page="coach-me"
      chapters={CH}
      items={[
        { id: 'learned', ch: 'know', title: 'Das habe ich über dich gelernt', node: <LearnedCard /> },
        { id: 'big', ch: 'know', title: 'Fünf Fragen über dich', node: <BigCard list={p.big} /> },
        ...groups.map(({ g, l }) => ({ id: g, ch: 'know', title: g, more: true, hint: `${l.length} ${l.length === 1 ? 'Aussage' : 'Aussagen'} aus deinen Daten`, node: <Card title={g}><ul className="-my-3 divide-y divide-line">{l.map((f) => <FactRow key={f.id} f={f} />)}</ul></Card> })),
        p.gaps.length > 0 && { id: 'gaps', ch: 'know', title: 'Das weiß ich noch nicht', more: true, hint: 'Was mir dafür fehlt', node: <Card title="Das weiß ich noch nicht"><Rows rows={p.gaps.map((x) => [x.t, x.need])} /></Card> },
        { id: 'causes', ch: 'feel', title: 'Was dein Gefühl beeinflusst', node: <CausesCard b={b} /> },
        { id: 'topics', ch: 'feel', title: 'Beschwerden und Kopf', more: true, node: <TopicsCard b={b} /> },
        { id: 'profiles', ch: 'feel', title: 'So sehen diese Tage aus', hint: 'gute und schlechte Tage im Vergleich', more: true, node: <ProfilesCard b={b} /> },
        { id: 'habits', ch: 'feel', title: 'Gewohnheiten und Erholung', hint: 'was Alkohol oder spätes Essen ausmacht', more: true, node: <HabitCard /> },
        { id: 'course', ch: 'feel', title: 'Dein Tagesverlauf', hint: 'dein Gefühl über den Tag', more: true, node: <CourseCard b={b} /> },
        { id: 'advice', ch: 'feel', title: 'Haben meine Ratschläge geholfen?', more: true, node: <AdviceCheckCard b={b} /> },
        { id: 'memos', ch: 'keep', title: 'Das hast du mir gesagt', node: <MemoCard /> },
        { id: 'notes', ch: 'keep', title: 'Deine Rückmeldungen', node: <NotesCard now={now} /> },
        { id: 'log', ch: 'keep', title: 'Deine letzten Eingaben', hint: 'ansehen oder löschen', more: true, node: <LogCard /> },
        { id: 'oldnotes', ch: 'keep', title: 'Frühere Notizen', node: <OldNotesCard /> },
        p.no.length > 0 && {
          id: 'no',
          ch: 'keep',
          title: 'Von dir ausgeblendet',
          node: (
            <Card title="Von dir ausgeblendet">
              <ul className="-my-1 divide-y divide-line">
                {p.no.map((f) => (
                  <li key={f.id} className="flex items-center gap-2 py-1.5 text-[13.5px] leading-snug text-label">
                    <span className="min-w-0 flex-1">{f.t}</span>
                    <button type="button" aria-label="Wieder anzeigen" onClick={() => (tick(), say(f.id, null))} className="-mr-2 grid h-11 w-11 shrink-0 place-items-center"><RotateCcw size={16} /></button>
                  </li>
                ))}
              </ul>
            </Card>
          ),
        },
        { id: 'memory', ch: 'keep', title: 'Gespeichertes löschen', hint: 'was nur auf diesem Handy liegt', more: true, node: <MemoryCard /> },
      ]}
    />
  )
}
