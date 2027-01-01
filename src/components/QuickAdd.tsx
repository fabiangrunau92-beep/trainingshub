import { useRef, useState } from 'react'
import { Coffee, HeartPulse, MessageCircle, Salad, Scale, Smile, SmilePlus, Activity } from 'lucide-react'
import { useSmart } from '../store/smartStore'
import { PhasePicker } from './extras/Phase'
import { putWellness, isoDay } from '../api/intervals'
import { queryClient } from '../api/queries'
import { tick } from '../lib/haptics'
import { useSettings } from '../store/settingsStore'
import { useUi } from '../store/uiStore'
import { parseNum, within } from '../utils/num'
import { Sheet } from './Sheet'
import { WeightField } from './WeightField'

type Mode = 'menu' | 'weight' | 'feel' | 'body' | 'food'

/** Intervals-Skalen 1 (sehr gut/niedrig) … 4 (schlecht/hoch) */
const FEEL: { k: 'fatigue' | 'soreness' | 'stress' | 'mood' | 'motivation'; t: string; o: string[] }[] = [
  { k: 'fatigue', t: 'Müdigkeit', o: ['frisch', 'normal', 'müde', 'erschöpft'] },
  { k: 'soreness', t: 'Muskelkater', o: ['keiner', 'leicht', 'deutlich', 'stark'] },
  { k: 'stress', t: 'Stress', o: ['niedrig', 'normal', 'hoch', 'extrem'] },
  { k: 'mood', t: 'Stimmung', o: ['super', 'gut', 'okay', 'mies'] },
  { k: 'motivation', t: 'Motivation', o: ['hoch', 'gut', 'mittel', 'niedrig'] },
  { k: 'injury' as 'mood', t: 'Verletzung', o: ['keine', 'leicht', 'spürbar', 'stark'] },
  { k: 'hydration' as 'mood', t: 'Getrunken', o: ['viel', 'gut', 'wenig', 'kaum'] },
]

interface NumDef {
  k: string
  t: string
  unit: string
  /** plausibler Bereich, damit ein Tippfehler nicht bei Intervals.icu landet */
  r: readonly [number, number]
}
const BODY: NumDef[] = [
  { k: 'systolic', t: 'Blutdruck systolisch', unit: 'mmHg', r: [60, 260] },
  { k: 'diastolic', t: 'Blutdruck diastolisch', unit: 'mmHg', r: [30, 160] },
  { k: 'bodyFat', t: 'Körperfett', unit: '%', r: [3, 60] },
  { k: 'abdomen', t: 'Bauchumfang', unit: 'cm', r: [40, 200] },
  { k: 'bloodGlucose', t: 'Blutzucker', unit: 'mmol/l', r: [1, 35] },
  { k: 'lactate', t: 'Laktat', unit: 'mmol/l', r: [0.3, 30] },
]
const FOOD: NumDef[] = [
  { k: 'kcalConsumed', t: 'Gegessen', unit: 'kcal', r: [50, 15000] },
  { k: 'carbohydrates', t: 'Kohlenhydrate', unit: 'g', r: [1, 2000] },
  { k: 'protein', t: 'Eiweiß', unit: 'g', r: [1, 600] },
  { k: 'fatTotal', t: 'Fett', unit: 'g', r: [1, 600] },
]

/** Plus-Menü: Coach fragen oder etwas eintragen (Gewicht, Befinden, Gefühl) – Werte gehen nach Intervals.icu */
export function QuickAdd({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [mode, setMode] = useState<Mode>('menu')
  const openFeel = useUi((s) => s.openFeel)
  const openCoach = useUi((s) => s.openCoach)
  const visit = useRef(0)
  const close = () => {
    visit.current++
    setMode('menu')
    onClose()
  }
  /** beim Speichern merken, welches Blatt offen war: Ist es inzwischen zu, schließt die Antwort kein neues */
  const begin = () => {
    const v = visit.current
    return () => v === visit.current && close()
  }
  const addCoffee = useSmart((s) => s.addCoffee)
  const notify = useUi((s) => s.notify)
  const [phase, setPhase] = useState(false)
  const items = [
    { Icon: MessageCircle, t: 'Coach fragen', d: 'zu Training, Schlaf, Erholung', go: () => (close(), openCoach('chat')) },
    { Icon: Scale, t: 'Gewicht', d: 'in Intervals speichern', go: () => setMode('weight') },
    { Icon: Smile, t: 'Befinden', d: 'Müdigkeit, Stress, Stimmung', go: () => setMode('feel') },
    { Icon: SmilePlus, t: 'Gefühl', d: 'sag es deinem Coach', go: () => (close(), openFeel()) },
    { Icon: HeartPulse, t: 'Körperwerte', d: 'Blutdruck, Körperfett, Bauch', go: () => setMode('body') },
    { Icon: Salad, t: 'Ernährung', d: 'kcal, Kohlenhydrate, Eiweiß', go: () => setMode('food') },
    { Icon: Coffee, t: 'Kaffee', d: 'ein Tipp, für die Koffein-Uhr', go: () => (addCoffee(80), notify('Kaffee notiert'), close()) },
    { Icon: Activity, t: 'Phase', d: 'krank, verletzt, Urlaub …', go: () => (close(), setPhase(true)) },
  ]
  return (
    <>
    <Sheet open={open} onClose={close} title={mode === 'weight' ? 'Gewicht' : mode === 'feel' ? 'Befinden heute' : mode === 'body' ? 'Körperwerte heute' : mode === 'food' ? 'Ernährung heute' : 'Fragen oder eintragen'}>
      {mode === 'menu' && (
        <div className="grid grid-cols-2 gap-2">
          {items.map(({ Icon, t, d, go }) => (
            <button key={t} type="button" onClick={() => (tick(), go())} className="flex min-h-20 flex-col items-start gap-1 rounded-xl border border-line p-3 text-left active:bg-line">
              <Icon size={18} className="text-label" />
              <span className="text-sm font-semibold">{t}</span>
              <span className="text-xs text-label">{d}</span>
            </button>
          ))}
        </div>
      )}
      {mode === 'weight' && (
        <div className="flex flex-col items-center gap-2 py-4">
          <WeightField big />
          <p className="text-xs text-label">Intervals</p>
        </div>
      )}
      {mode === 'feel' && <Feel begin={begin} />}
      {mode === 'body' && <Nums defs={BODY} begin={begin} />}
      {mode === 'food' && <Nums defs={FOOD} begin={begin} />}
    </Sheet>
    <PhasePicker open={phase} onClose={() => setPhase(false)} />
    </>
  )
}

async function saveWellness(v: Record<string, number | string | null>, notify: (m: string) => void): Promise<boolean> {
  const { apiKey, athleteId } = useSettings.getState()
  try {
    await putWellness(apiKey, athleteId, isoDay(new Date()), v)
    await queryClient.invalidateQueries({ queryKey: ['intervals'] })
    notify('In Intervals.icu gespeichert')
    return true
  } catch {
    notify('Speichern fehlgeschlagen')
    return false
  }
}

function Nums({ defs, begin }: { defs: NumDef[]; begin: () => () => void }) {
  const notify = useUi((s) => s.notify)
  const [v, setV] = useState<Record<string, string>>({})
  const [busy, setBusy] = useState(false)
  const filled = defs.filter((d) => v[d.k]?.trim())
  const save = async () => {
    const bad = filled.find((d) => !within(parseNum(v[d.k]), d.r))
    if (bad) return notify(`${bad.t}: bitte ${String(bad.r[0]).replace('.', ',')} bis ${bad.r[1].toLocaleString('de-DE')} ${bad.unit} eintragen`)
    const onDone = begin()
    setBusy(true)
    if (await saveWellness(Object.fromEntries(filled.map((d) => [d.k, parseNum(v[d.k])])), notify)) onDone()
    setBusy(false)
  }
  return (
    <div className="space-y-2">
      {defs.map((d) => (
        <label key={d.k} className="grid grid-cols-[1fr_110px_56px] items-center gap-2 text-sm">
          <span>{d.t}</span>
          <input inputMode="decimal" disabled={busy} value={v[d.k] ?? ''} onChange={(e) => setV({ ...v, [d.k]: e.target.value })} className="num min-h-11 rounded-md border border-line bg-transparent px-2 text-right" aria-label={d.t} />
          <span className="text-xs text-label">{d.unit}</span>
        </label>
      ))}
      <button type="button" disabled={busy || !filled.length} onClick={() => void save()} className="mt-2 min-h-12 w-full rounded-xl bg-text font-semibold text-bg disabled:opacity-40">
        {busy ? 'Speichert …' : 'In Intervals speichern'}
      </button>
    </div>
  )
}

function Feel({ begin }: { begin: () => () => void }) {
  const notify = useUi((s) => s.notify)
  const [v, setV] = useState<Record<string, number>>({})
  const [busy, setBusy] = useState(false)
  const save = async () => {
    const { apiKey, athleteId } = useSettings.getState()
    const onDone = begin()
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
                disabled={busy}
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
