import { useState } from 'react'
import { NotebookPen, Scale, Smile, Sunrise } from 'lucide-react'
import { putWellness, isoDay } from '../api/intervals'
import { queryClient } from '../api/queries'
import { tick } from '../lib/haptics'
import { useSettings } from '../store/settingsStore'
import { useUi } from '../store/uiStore'
import { Sheet } from './Sheet'
import { WeightField } from './WeightField'

type Mode = 'menu' | 'weight' | 'feel'

/** Intervals-Skalen 1 (sehr gut/niedrig) … 4 (schlecht/hoch) */
const FEEL: { k: 'fatigue' | 'soreness' | 'stress' | 'mood' | 'motivation'; t: string; o: string[] }[] = [
  { k: 'fatigue', t: 'Müdigkeit', o: ['frisch', 'normal', 'müde', 'erschöpft'] },
  { k: 'soreness', t: 'Muskelkater', o: ['keiner', 'leicht', 'deutlich', 'stark'] },
  { k: 'stress', t: 'Stress', o: ['niedrig', 'normal', 'hoch', 'extrem'] },
  { k: 'mood', t: 'Stimmung', o: ['super', 'gut', 'okay', 'mies'] },
  { k: 'motivation', t: 'Motivation', o: ['hoch', 'gut', 'mittel', 'niedrig'] },
]

/** Plus-Menü: Gewicht, Befinden, Journal, Check-in – Werte gehen nach Intervals.icu */
export function QuickAdd({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [mode, setMode] = useState<Mode>('menu')
  const setJournalOpen = useUi((s) => s.setJournalOpen)
  const close = () => (setMode('menu'), onClose())
  const items = [
    { Icon: Scale, t: 'Gewicht', d: 'in Intervals speichern', go: () => setMode('weight') },
    { Icon: Smile, t: 'Befinden', d: 'Müdigkeit, Stress, Stimmung', go: () => setMode('feel') },
    { Icon: NotebookPen, t: 'Journal', d: 'Gewohnheiten, Notiz', go: () => (close(), setJournalOpen(true)) },
    { Icon: Sunrise, t: 'Check-in', d: 'Wie fühlst du dich?', go: () => (close(), setJournalOpen(true)) },
  ]
  return (
    <Sheet open={open} onClose={close} title={mode === 'weight' ? 'Gewicht' : mode === 'feel' ? 'Befinden heute' : 'Eintragen'}>
      {mode === 'menu' && (
        <div className="grid grid-cols-2 gap-2">
          {items.map(({ Icon, t, d, go }) => (
            <button key={t} type="button" onClick={() => (tick(), go())} className="flex min-h-20 flex-col items-start gap-1 rounded-xl border border-line p-3 text-left active:bg-line">
              <Icon size={18} className="text-label" />
              <span className="text-sm font-semibold">{t}</span>
              <span className="text-[11px] text-label">{d}</span>
            </button>
          ))}
        </div>
      )}
      {mode === 'weight' && (
        <div className="flex flex-col items-center gap-2 py-4">
          <WeightField big />
          <p className="text-[11px] text-label">Intervals</p>
        </div>
      )}
      {mode === 'feel' && <Feel onDone={close} />}
    </Sheet>
  )
}

function Feel({ onDone }: { onDone: () => void }) {
  const notify = useUi((s) => s.notify)
  const [v, setV] = useState<Record<string, number>>({})
  const [busy, setBusy] = useState(false)
  const save = async () => {
    const { apiKey, athleteId } = useSettings.getState()
    setBusy(true)
    try {
      await putWellness(apiKey, athleteId, isoDay(new Date()), v)
      await queryClient.invalidateQueries({ queryKey: ['intervals'] })
      notify('In Intervals.icu gespeichert')
      onDone()
    } catch {
      notify('Speichern fehlgeschlagen')
    } finally {
      setBusy(false)
    }
  }
  return (
    <div className="space-y-3">
      {FEEL.map((f) => (
        <div key={f.k}>
          <p className="mb-1 text-xs text-label">{f.t}</p>
          <div className="grid grid-cols-4 gap-1">
            {f.o.map((o, i) => (
              <button
                key={o}
                type="button"
                aria-pressed={v[f.k] === i + 1}
                onClick={() => (tick(), setV({ ...v, [f.k]: i + 1 }))}
                className={`min-h-10 rounded-lg border text-xs ${v[f.k] === i + 1 ? 'border-text bg-text text-bg font-semibold' : 'border-line'}`}
              >
                {o}
              </button>
            ))}
          </div>
        </div>
      ))}
      <button type="button" disabled={busy || !Object.keys(v).length} onClick={() => void save()} className="min-h-12 w-full rounded-xl bg-text font-semibold text-bg disabled:opacity-40">
        {busy ? 'Speichert …' : 'Speichern'}
      </button>
    </div>
  )
}
