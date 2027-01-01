import { useId, useState, type FormEvent } from 'react'
import { ArrowRight, ChevronRight, Search, X } from 'lucide-react'
import { isoDay } from '../../api/intervals'
import { useIntervals } from '../../api/queries'
import { useToday } from '../../lib/clock'
import { tick } from '../../lib/haptics'
import { useUi } from '../../store/uiStore'
import { colors } from '../../theme/tokens'
import { ask, ASK_EXAMPLES, type AskAnswer, type AskFail, type AskHit } from '../../utils/ask'
import { Card } from '../Card'

const dmy = (d: string) => new Date(d + 'T12:00:00').toLocaleDateString('de-DE', { day: 'numeric', month: 'short', year: 'numeric' })
const MANY = 12
const HITS = 3
const CHIPS = 4

function Hit({ h }: { h: AskHit }) {
  const open = useUi((s) => s.openWorkout)
  const inner = (
    <>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm font-semibold">{h.name}</span>
        <span className="block text-xs text-label">{dmy(h.date)}</span>
      </span>
      <span className="num shrink-0 text-sm">{h.value}</span>
    </>
  )
  const { id } = h
  if (!id) return <li className="flex min-h-12 items-center gap-2 py-2">{inner}</li>
  return (
    <li>
      <button type="button" onClick={() => (tick(), open(id))} className="flex min-h-12 w-full items-center gap-2 py-2 text-left active:bg-line/40">
        {inner}
        <ChevronRight size={16} className="shrink-0 text-label" aria-hidden />
      </button>
    </li>
  )
}

function Bars({ bars }: { bars: AskAnswer['bars'] }) {
  const max = Math.max(...bars.map((b) => b.v ?? 0), 0) || 1
  return (
    <dl className="mt-3 grid grid-cols-[auto_1fr_auto] items-center gap-x-2.5 gap-y-1.5 text-[13px]">
      {bars.map((b) => (
        <div key={b.label} className="contents">
          <dt className={b.hi ? 'font-semibold' : 'text-label'}>{b.label}</dt>
          <dd className="h-2.5 rounded-sm bg-line/60" aria-hidden>
            <span className="block h-full rounded-sm" style={{ width: `${Math.max(b.v ? 2 : 0, ((b.v ?? 0) / max) * 100)}%`, background: b.hi ? colors.strain2 : colors.label }} />
          </dd>
          <dd className={`num text-right ${b.hi ? '' : 'text-label'}`}>{b.show.slice(b.show.lastIndexOf(': ') + 1).trim()}</dd>
        </div>
      ))}
    </dl>
  )
}

/** viele Gruppen (z. B. 36 Monate): schmale Säulen, Antippen zeigt den Wert */
function Columns({ bars }: { bars: AskAnswer['bars'] }) {
  const hi = bars.findIndex((b) => b.hi)
  const first = hi < 0 ? bars.length - 1 : hi
  const [pick, setSel] = useState<number | null>(null)
  // neue Daten können weniger Säulen haben
  const sel = pick != null && pick < bars.length ? pick : first
  const max = Math.max(...bars.map((b) => b.v ?? 0), 0) || 1
  return (
    <div className="mt-3">
      <p className="num text-[13px]">{bars[sel].show}</p>
      <div className="mt-1 flex h-24 border-b border-line">
        {bars.map((b, i) => (
          <button key={i} type="button" aria-label={b.show} aria-pressed={i === sel} onClick={() => (tick(), setSel(i))} className="flex min-w-0 flex-1 items-end px-px">
            <span className="block w-full rounded-t-[1.5px]" style={{ height: `${b.v ? Math.max(3, (b.v / max) * 100) : 0}%`, background: b.hi ? colors.strain2 : i === sel ? colors.text : colors.label, opacity: b.hi || i === sel ? 1 : 0.55 }} />
          </button>
        ))}
      </div>
    </div>
  )
}

function Answer({ a, q }: { a: AskAnswer; q: string }) {
  const [all, setAll] = useState(false)
  const hits = all ? a.hits : a.hits.slice(0, HITS)
  return (
    <div className="mt-4" aria-live="polite">
      <p className="mb-2 text-[13px] leading-snug text-label">{q}</p>
      <p className="num text-4xl leading-none">
        {a.big}
        {a.unit && <span className="ml-1.5 text-lg text-label">{a.unit}</span>}
      </p>
      {a.text && <p className="mt-2 text-[15px] leading-relaxed">{a.text}</p>}
      {a.bars.length > MANY ? <Columns bars={a.bars} /> : a.bars.length > 1 && <Bars bars={a.bars} />}
      {hits.length > 0 && <ul className="mt-3 divide-y divide-line border-t border-line">{hits.map((h, i) => <Hit key={`${h.id ?? h.date}-${i}`} h={h} />)}</ul>}
      {a.hits.length > HITS && !all && (
        <button type="button" onClick={() => (tick(), setAll(true))} className="min-h-11 w-full text-left text-[13px] font-semibold text-label">
          Alle {a.hits.length} zeigen
        </button>
      )}
      {a.notes.map((n) => <p key={n} className="mt-2 text-[13px] leading-snug text-label">{n}</p>)}
      <p className="mt-3 text-[12px] leading-snug text-label">
        So verstanden: {a.understood.join(' · ')}
        {a.ignored.length > 0 && ` (ohne ${a.ignored.map((w) => `„${w}“`).join(', ')})`}
      </p>
    </div>
  )
}

/** Eine Frage in eigenen Worten, Antwort aus der ganzen Historie gerechnet (utils/ask, kein Sprachmodell) */
export function AskCard() {
  const { data } = useIntervals()
  const id = useId()
  const today = isoDay(useToday())
  const [q, setQ] = useState('')
  const [asked, setAsked] = useState('')
  const [from, setFrom] = useState(() => Math.floor(Date.parse(today) / 86400000) % ASK_EXAMPLES.length)
  const [r, setR] = useState<AskAnswer | AskFail | null>(null)
  const run = (text: string, force = false) => {
    if (!data || !text.trim()) return
    tick()
    setQ(text)
    setAsked(text)
    setR(ask(text, data, isoDay(new Date()), force))
  }
  const submit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    e.currentTarget.querySelector('input')?.blur()
    run(q)
  }
  const chips = Array.from({ length: CHIPS }, (_, i) => ASK_EXAMPLES[(from + i) % ASK_EXAMPLES.length])
  return (
    <div data-ask>
      <Card title="Frag deine Daten">
        <form onSubmit={submit} className="flex min-h-12 items-center gap-2 rounded-md border border-line bg-bg pl-3 focus-within:border-label">
          <Search size={16} className="shrink-0 text-label" aria-hidden />
          <label htmlFor={id} className="sr-only">Deine Frage</label>
          <input id={id} value={q} onChange={(e) => setQ(e.target.value)} enterKeyHint="search" autoComplete="off" maxLength={120} placeholder="Wie weit bin ich 2026 gefahren?" className="min-w-0 flex-1 bg-transparent py-2 text-[15px] outline-none placeholder:text-label" />
          {q && (
            <button type="button" aria-label="Frage löschen" onClick={() => (tick(), setQ(''), setAsked(''), setR(null))} className="grid size-11 shrink-0 place-items-center text-label">
              <X size={16} />
            </button>
          )}
          <button type="submit" aria-label="Antwort zeigen" disabled={!q.trim() || !data} className="grid size-11 shrink-0 place-items-center rounded-md bg-text text-bg disabled:opacity-40">
            <ArrowRight size={18} />
          </button>
        </form>
        {r?.ok && <Answer key={asked} a={r} q={asked} />}
        {r && !r.ok && (
          <div className="mt-3" aria-live="polite">
            <p className="text-[15px] leading-relaxed">{r.text}</p>
            {r.unknown && (
              <button type="button" onClick={() => run(asked, true)} className="mt-2 min-h-11 rounded-md border border-line px-3 text-left text-[13px] font-semibold">
                Ohne {r.unknown.map((w) => `„${w}“`).join(', ')} rechnen
              </button>
            )}
          </div>
        )}
        <div className="mt-3 border-t border-line pt-2">
          <div className="flex items-center justify-between">
            <p className="text-[12px] text-label">{r ? 'Frag weiter' : 'Zum Beispiel'}</p>
            <button type="button" onClick={() => (tick(), setFrom(from + CHIPS))} className="min-h-10 px-1 text-[12px] font-semibold text-label">
              andere
            </button>
          </div>
          <ul className="divide-y divide-line">
            {chips.map((c) => (
              <li key={c}>
                <button type="button" disabled={!data} onClick={() => run(c)} className="min-h-11 w-full py-2 text-left text-[14px] leading-snug active:bg-line/40">
                  {c}
                </button>
              </li>
            ))}
          </ul>
        </div>
      </Card>
    </div>
  )
}
