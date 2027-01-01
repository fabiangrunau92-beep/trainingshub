import { useShallow } from 'zustand/react/shallow'
import { useEffect, useState } from 'react'
import { isoDay } from '../api/intervals'
import { success } from '../lib/haptics'
import { emptyEntry, HABITS, useJournal, type JournalEntry } from '../store/journalStore'
import { useUi } from '../store/uiStore'
import { Sheet } from './Sheet'

const FEEL = ['Erschöpft', 'Müde', 'Normal', 'Gut', 'Power']

function Scale({ label, value, onChange, names }: { label: string; value: number | null; onChange: (v: number) => void; names?: string[] }) {
  return (
    <fieldset className="mb-4">
      <legend className="label mb-2">{label}</legend>
      <div className="grid grid-cols-5 gap-1.5">
        {[1, 2, 3, 4, 5].map((v) => (
          <button
            key={v}
            type="button"
            aria-pressed={value === v}
            onClick={() => onChange(v)}
            className={`min-h-11 rounded-xl border text-xs font-semibold ${value === v ? 'border-text bg-text text-bg' : 'border-line text-text'}`}
          >
            {names ? names[v - 1] : v}
          </button>
        ))}
      </div>
    </fieldset>
  )
}

/** Journal + Morning-Check-in für den gewählten Tag */
export function JournalSheet() {
  const { journalOpen, setJournalOpen, date } = useUi(useShallow((s) => ({ journalOpen: s.journalOpen, setJournalOpen: s.setJournalOpen, date: s.date })))
  const day = isoDay(date)
  return (
    <Sheet open={journalOpen} onClose={() => setJournalOpen(false)} title={`Journal · ${date.toLocaleDateString('de-DE', { day: 'numeric', month: 'short' })}`}>
      <JournalForm key={day} day={day} />
    </Sheet>
  )
}

const SHARED = 'fh-shared-text'
/** Eintrag des Tages; ein aus einer anderen App geteilter Text (native/native.ts) steht am Ende der Notiz */
function startEntry(day: string): JournalEntry {
  return withShared(useJournal.getState().entries[day] ?? emptyEntry, sessionStorage.getItem(SHARED))
}
const withShared = (e: JournalEntry, text: string | null): JournalEntry => (text ? { ...e, note: [e.note, text].filter(Boolean).join('\n') } : e)

/** wird beim Öffnen neu gemountet → Startwerte aus dem Speicher */
function JournalForm({ day }: { day: string }) {
  const { setJournalOpen, notify } = useUi(useShallow((s) => ({ setJournalOpen: s.setJournalOpen, notify: s.notify })))
  const save = useJournal((s) => s.save)
  const [e, setE] = useState<JournalEntry>(() => startEntry(day))
  useEffect(() => {
    sessionStorage.removeItem(SHARED)
    // während das Journal offen ist: an den Entwurf anhängen
    const more = () => {
      const text = sessionStorage.getItem(SHARED)
      sessionStorage.removeItem(SHARED)
      setE((x) => withShared(x, text))
    }
    window.addEventListener('fh-shared', more)
    return () => window.removeEventListener('fh-shared', more)
  }, [])
  const set = (p: Partial<JournalEntry>) => setE((x) => ({ ...x, ...p }))
  return (
    <>
      <Scale label="Wie fühlst du dich heute morgen?" value={e.feeling} onChange={(feeling) => set({ feeling })} names={FEEL} />
      <Scale label="Stress gestern (1 = kaum, 5 = sehr)" value={e.stress} onChange={(stress) => set({ stress })} />
      <fieldset className="mb-4">
        <legend className="label mb-2">Gestern Abend</legend>
        <div className="grid grid-cols-2 gap-1.5">
          {HABITS.map((h) => (
            <button
              key={h.key}
              type="button"
              aria-pressed={e[h.key]}
              onClick={() => set({ [h.key]: !e[h.key] })}
              className={`min-h-11 rounded-xl border px-2 text-sm ${e[h.key] ? 'border-text bg-text text-bg font-semibold' : 'border-line'}`}
            >
              {h.label}
            </button>
          ))}
        </div>
      </fieldset>
      <label className="label mb-2 block" htmlFor="jnote">Notiz</label>
      <textarea
        id="jnote"
        rows={3}
        value={e.note}
        onChange={(ev) => set({ note: ev.target.value })}
        className="mb-4 w-full rounded-xl border border-line bg-bg p-3 text-sm outline-none focus:border-text"
      />
      <button
        type="button"
        className="min-h-12 w-full rounded-xl bg-text font-semibold text-bg"
        onClick={() => {
          save(day, e)
          success()
          setJournalOpen(false)
          notify('Journal gespeichert')
        }}
      >
        Speichern
      </button>
    </>
  )
}
