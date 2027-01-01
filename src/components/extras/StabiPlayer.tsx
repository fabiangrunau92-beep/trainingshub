import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Check, Pause, Play, SkipBack, SkipForward, Volume2, VolumeX, X } from 'lucide-react'
import { KeepAwake } from '@capacitor-community/keep-awake'
import { TextToSpeech } from '@capacitor-community/text-to-speech'
import { useIntervals } from '../../api/queries'
import { useBack } from '../../lib/back'
import { success, tick } from '../../lib/haptics'
import { useGearStore } from '../../store/gearStore'
import { useStabi, type StabiDone } from '../../store/stabiStore'
import { useUi } from '../../store/uiStore'
import { colors } from '../../theme/tokens'
import { MIN_SEC, ownId } from '../../utils/ownSessions'
import { fit, FOCUS, kitOf, PART, type Step } from '../../utils/stabi'
import { StabiFigure } from './StabiFigure'

const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`
const quiet = () => {}
const hush = () => void TextToSpeech.stop().catch(quiet)
const label = (s: Step) => `${s.ex.name}${s.side ? `, ${s.side}` : ''}`

const local = (ms: number) => { const d = new Date(ms); return new Date(ms - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 19) }

/** Geführter Ablauf: Zeit zum Wechseln, dann die Übung. Die Zeit läuft nach der Uhr, nicht nach Takten, und bleibt so genau. Gezählt wird nur, was wirklich lief */
export function StabiPlayer({ steps: raw, focus, name, onClose }: { steps: Step[]; focus: StabiDone['focus']; name?: string; onClose: (finished: boolean) => void }) {
  const kits = useGearStore((s) => s.kits)
  const steps = useMemo(() => raw.map((s) => ({ ...s, src: s.ex, ex: fit(s.ex, kits) })), [raw, kits])
  const from = useMemo(() => steps.reduce<number[]>((l, s) => [...l, l[l.length - 1] + s.prep + s.work], [0]), [steps])
  const total = from[steps.length]
  const { voice, setVoice, add } = useStabi()
  const notify = useUi((s) => s.notify)
  const { data } = useIntervals()
  const [began] = useState(() => Date.now())
  const [run, setRun] = useState(() => ({ at: began, base: 0, on: true, active: 0 }))
  const [now, setNow] = useState(began)
  const went = run.on ? Math.min(total - run.base, Math.max(0, now - run.at) / 1000) : 0
  const t = run.base + went, active = run.active + went
  const end = t >= total
  const i = end ? steps.length - 1 : from.findIndex((_, k) => t < from[k + 1])
  const cur = steps[i]
  const inStep = t - from[i]
  const prep = inStep < cur.prep
  const left = Math.ceil(prep ? cur.prep - inStep : cur.prep + cur.work - inStep)
  /** mindestens zwei Drittel wirklich gemacht */
  const counts = active >= (total * 2) / 3
  const id = local(began), own = data?.activities.find((a) => a.id === ownId(id))

  const saved = useRef(false)
  const save = useCallback((sec: number, full: boolean) => {
    if (saved.current) return false
    saved.current = true
    if (sec < MIN_SEC) return false
    const start = local(began)
    add({ date: start.slice(0, 10), focus, start, sec: Math.round(sec), span: Math.max(Math.round(sec), Math.round((Date.now() - began) / 1000)), ...(name ? { name } : {}), ...(full ? {} : { part: true as const }) })
    return true
  }, [add, began, focus, name])
  const close = () => {
    if (!end && save(active, counts)) notify(`${Math.round(active / 60)} min gezählt`)
    onClose(end || counts)
  }

  useEffect(() => {
    if (!run.on || end) return
    const k = setInterval(() => setNow(Date.now()), 200)
    return () => clearInterval(k)
  }, [run.on, end])

  // Bildschirm bleibt an, solange der Ablauf offen ist
  useEffect(() => {
    void KeepAwake.keepAwake().catch(quiet)
    return () => {
      void KeepAwake.allowSleep().catch(quiet)
      hush()
    }
  }, [])

  const cue = end ? 'end' : `${i}${prep ? 'p' : 'w'}`
  const said = useRef('')
  useEffect(() => {
    if (said.current === cue) return
    said.current = cue
    if (cue === 'end') {
      success()
      save(active, counts)
    } else tick()
    if (voice) void TextToSpeech.speak({ text: cue === 'end' ? (counts ? 'Geschafft.' : 'Beendet.') : prep ? label(cur) : 'Los.', lang: 'de-DE' }).catch(quiet)
  }, [cue, counts, active, save, voice, prep, cur])

  useBack(true, close)

  const seek = (to: number) => {
    tick()
    const at = Date.now()
    setNow(at)
    setRun({ at, base: to, on: run.on, active })
  }
  const toggle = () => {
    tick()
    const at = Date.now()
    setNow(at)
    setRun({ at, base: t, on: !run.on, active })
    if (run.on) hush()
  }
  const next = steps[i + 1]
  const parts = useMemo(() => steps.map((s) => s.ex.part), [steps])
  const round = 'grid h-14 w-14 shrink-0 place-items-center rounded-full border border-line active:bg-line disabled:opacity-30'

  return createPortal(
    <div role="dialog" aria-modal="true" aria-label={focus === 'power' ? 'Krafttraining' : 'Stabi-Routine'} className="fixed inset-0 z-[70] overflow-y-auto bg-bg text-text" style={{ paddingTop: 'env(safe-area-inset-top)', paddingBottom: 'env(safe-area-inset-bottom)' }} onClick={(e) => e.stopPropagation()} onTouchStart={(e) => e.stopPropagation()}>
      <div className="mx-auto flex min-h-full max-w-xl flex-col gap-3 p-4">
        <div className="flex items-center gap-2">
          <div className="min-w-0 flex-1">
            <p className="label">{end ? 'Fertig' : focus === 'power' ? (cur.round ? 'Kraft' : 'Aufwärmen') : PART[cur.ex.part]}{!end && cur.round ? ` · ${focus === 'power' ? 'Satz' : 'Runde'} ${cur.round} von ${cur.of}` : ''}</p>
            <p className="text-[13px] text-label">
              {name ?? (focus === 'power' ? 'Krafttraining' : FOCUS[focus].t)} · noch <span className="num">{clock(total - t)}</span> min
            </p>
          </div>
          <button type="button" onClick={() => (tick(), voice && hush(), setVoice(!voice))} className="grid h-11 w-11 place-items-center rounded-full active:bg-line" aria-label="Ansage" aria-pressed={voice}>
            {voice ? <Volume2 size={20} /> : <VolumeX size={20} />}
          </button>
          <button type="button" onClick={close} className="grid h-11 w-11 place-items-center rounded-full active:bg-line" aria-label="Routine beenden">
            <X size={22} />
          </button>
        </div>
        <div className="flex gap-[3px]" aria-hidden>
          {parts.map((p, k) => (
            <span key={k} className={`h-1.5 flex-1 overflow-hidden rounded-full bg-line ${k > 0 && parts[k - 1] !== p && steps.length < 24 ? 'ml-1.5' : ''}`}>
              <span className="block h-full rounded-full" style={{ width: `${Math.max(0, Math.min(1, (t - from[k]) / (from[k + 1] - from[k]))) * 100}%`, background: colors.strain }} />
            </span>
          ))}
        </div>
        {end ? (
          <div className="flex flex-1 flex-col items-center justify-center gap-3 text-center">
            {counts && <Check size={56} style={{ color: colors.recGreen }} aria-hidden />}
            <p className="text-2xl font-bold">{counts ? 'Geschafft' : 'Beendet'}</p>
            <p className="text-sm text-label">{active < MIN_SEC ? 'Fast alles übersprungen, deshalb zählt nichts.' : counts ? 'Zählt für heute und für deine Woche.' : 'Viel übersprungen. Die Zeit zählt, die Einheit gilt aber nicht als gemacht.'}</p>
            {active >= MIN_SEC && <dl data-result className="flex justify-center gap-7">{([[`${Math.round(active / 60)}`, 'Minuten'], own?.kcal ? [`${own.kcal}`, 'Kalorien'] : null, own?.load ? [`${own.load}`, 'Belastung'] : null] as ([string, string] | null)[]).filter((x) => x != null).map(([v, l]) => <div key={l} className="flex flex-col-reverse"><dt className="text-[13px] text-label">{l}</dt><dd className="num text-2xl">{v}</dd></div>)}</dl>}
            {own && <p className="text-[13px] text-label">geschätzt</p>}
            <button type="button" onClick={close} className="mt-2 min-h-12 w-full max-w-xs rounded-lg bg-text font-semibold text-bg active:opacity-80">
              Schließen
            </button>
          </div>
        ) : (
          <>
            <StabiFigure key={cur.src.id} ex={cur.src} kit={kitOf(cur.src, kits)} mirror={cur.side === 'rechts'} move className="mx-auto min-h-0 w-full max-w-[min(100%,46vh)] flex-1" />
            <div className="text-center">
              <p className="text-[13px] font-semibold" style={{ color: colors.strain }}>{prep ? 'Gleich' : 'Jetzt'}{cur.side ? ` · ${cur.side}` : ''}</p>
              <p className="text-xl leading-tight font-bold">{cur.ex.name}</p>
              <p className="num mt-1 text-6xl leading-none" style={{ color: prep ? colors.label : colors.text }}>{left}</p>
              <p className="mx-auto mt-2 min-h-16 max-w-md text-sm leading-snug">{cur.ex.how}</p>
            </div>
            <p className="text-center text-[13px] text-label">{next ? `Danach: ${label(next)}` : 'Letzte Übung'}</p>
            <div className="flex items-center justify-center gap-5 pb-2">
              <button type="button" className={round} disabled={i === 0 && inStep < 1} onClick={() => seek(inStep > cur.prep || i === 0 ? from[i] : from[i - 1])} aria-label="Zurück">
                <SkipBack size={22} />
              </button>
              <button type="button" className="grid h-18 w-18 place-items-center rounded-full bg-text text-bg active:opacity-80" onClick={toggle} aria-label={run.on ? 'Pause' : 'Weiter'}>
                {run.on ? <Pause size={30} /> : <Play size={30} />}
              </button>
              <button type="button" className={round} onClick={() => seek(from[i + 1])} aria-label="Nächste Übung">
                <SkipForward size={22} />
              </button>
            </div>
          </>
        )}
      </div>
    </div>,
    document.body,
  )
}
