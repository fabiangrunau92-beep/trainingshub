import { useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Check, Pause, Play, SkipBack, SkipForward, Volume2, VolumeX, X } from 'lucide-react'
import { KeepAwake } from '@capacitor-community/keep-awake'
import { TextToSpeech } from '@capacitor-community/text-to-speech'
import { isoDay } from '../../api/intervals'
import { success, tick } from '../../lib/haptics'
import { useStabi } from '../../store/stabiStore'
import { colors } from '../../theme/tokens'
import { FOCUS, PART, PREP, STEP, type Focus, type Step } from '../../utils/stabi'
import { StabiFigure } from './StabiFigure'

const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`
const quiet = () => {}
const hush = () => void TextToSpeech.stop().catch(quiet)
const label = (s: Step) => `${s.ex.name}${s.side ? `, ${s.side}` : ''}`

/** Geführter Ablauf: 10 s Wechsel, 40 s Übung. Die Zeit läuft nach der Uhr, nicht nach Takten, und bleibt so genau */
export function StabiPlayer({ steps, focus, onClose }: { steps: Step[]; focus: Focus; onClose: () => void }) {
  const total = steps.length * STEP
  const { voice, setVoice, add } = useStabi()
  const [run, setRun] = useState(() => ({ at: Date.now(), base: 0, on: true, skipped: 0 }))
  const [now, setNow] = useState(() => Date.now())
  const t = Math.min(total, run.base + (run.on ? Math.max(0, now - run.at) / 1000 : 0))
  const end = t >= total
  const i = Math.min(steps.length - 1, Math.floor(t / STEP))
  const cur = steps[i]
  const inStep = t - i * STEP
  const prep = inStep < PREP
  const left = Math.ceil(prep ? PREP - inStep : STEP - inStep)
  /** mindestens zwei Drittel wirklich gemacht */
  const counts = total - run.skipped >= (total * 2) / 3

  useEffect(() => {
    if (!run.on || end) return
    const id = setInterval(() => setNow(Date.now()), 200)
    return () => clearInterval(id)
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
      if (counts) add(isoDay(new Date()), focus)
    } else tick()
    if (voice) void TextToSpeech.speak({ text: cue === 'end' ? 'Geschafft.' : prep ? label(cur) : 'Los.', lang: 'de-DE' }).catch(quiet)
  }, [cue, counts, add, focus, voice, prep, cur])

  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      e.stopImmediatePropagation()
      onClose()
    }
    window.addEventListener('keydown', k, true)
    return () => window.removeEventListener('keydown', k, true)
  }, [onClose])

  const seek = (to: number) => {
    tick()
    const at = Date.now()
    setNow(at)
    setRun({ at, base: to, on: run.on, skipped: Math.max(0, run.skipped + (to - t)) })
  }
  const toggle = () => {
    tick()
    const at = Date.now()
    setNow(at)
    setRun({ ...run, at, base: t, on: !run.on })
    if (run.on) hush()
  }
  const next = steps[i + 1]
  const parts = useMemo(() => steps.map((s) => s.ex.part), [steps])
  const round = 'grid h-14 w-14 shrink-0 place-items-center rounded-full border border-line active:bg-line disabled:opacity-30'

  return createPortal(
    <div role="dialog" aria-modal="true" aria-label="Stabi-Routine" className="fixed inset-0 z-[70] overflow-y-auto bg-bg text-text" style={{ paddingTop: 'env(safe-area-inset-top)', paddingBottom: 'env(safe-area-inset-bottom)' }} onClick={(e) => e.stopPropagation()} onTouchStart={(e) => e.stopPropagation()}>
      <div className="mx-auto flex min-h-full max-w-xl flex-col gap-3 p-4">
        <div className="flex items-center gap-2">
          <div className="min-w-0 flex-1">
            <p className="label">{end ? 'Fertig' : PART[cur.ex.part]}{!end && cur.round ? ` · Runde ${cur.round} von 2` : ''}</p>
            <p className="text-[13px] text-label">
              {FOCUS[focus].t} · noch <span className="num">{clock(total - t)}</span> min
            </p>
          </div>
          <button type="button" onClick={() => (tick(), voice && hush(), setVoice(!voice))} className="grid h-11 w-11 place-items-center rounded-full active:bg-line" aria-label="Ansage" aria-pressed={voice}>
            {voice ? <Volume2 size={20} /> : <VolumeX size={20} />}
          </button>
          <button type="button" onClick={onClose} className="grid h-11 w-11 place-items-center rounded-full active:bg-line" aria-label="Routine beenden">
            <X size={22} />
          </button>
        </div>
        <div className="flex gap-[3px]" aria-hidden>
          {parts.map((p, k) => (
            <span key={k} className={`h-1.5 flex-1 overflow-hidden rounded-full bg-line ${k > 0 && parts[k - 1] !== p ? 'ml-1.5' : ''}`}>
              <span className="block h-full rounded-full" style={{ width: `${Math.max(0, Math.min(1, t / STEP - k)) * 100}%`, background: colors.strain }} />
            </span>
          ))}
        </div>
        {end ? (
          <div className="flex flex-1 flex-col items-center justify-center gap-3 text-center">
            <Check size={56} style={{ color: colors.recGreen }} aria-hidden />
            <p className="text-2xl font-bold">Routine beendet</p>
            <p className="text-sm text-label">{counts ? 'Sie steht jetzt in deiner Übersicht.' : 'Viel übersprungen, deshalb zählt sie nicht mit.'}</p>
            <button type="button" onClick={onClose} className="mt-2 min-h-12 w-full max-w-xs rounded-lg bg-text font-semibold text-bg active:opacity-80">
              Schließen
            </button>
          </div>
        ) : (
          <>
            <StabiFigure key={cur.ex.id} ex={cur.ex} mirror={cur.side === 'rechts'} move className="mx-auto min-h-0 w-full max-w-[min(100%,46vh)] flex-1" />
            <div className="text-center">
              <p className="text-[13px] font-semibold" style={{ color: colors.strain }}>{prep ? 'Gleich' : 'Jetzt'}{cur.side ? ` · ${cur.side}` : ''}</p>
              <p className="text-xl leading-tight font-bold">{cur.ex.name}</p>
              <p className="num mt-1 text-6xl leading-none" style={{ color: prep ? colors.label : colors.text }}>{left}</p>
              <p className="mx-auto mt-2 min-h-16 max-w-md text-sm leading-snug">{cur.ex.how}</p>
            </div>
            <p className="text-center text-[13px] text-label">{next ? `Danach: ${label(next)}` : 'Letzte Übung'}</p>
            <div className="flex items-center justify-center gap-5 pb-2">
              <button type="button" className={round} disabled={i === 0 && inStep < 1} onClick={() => seek(inStep > PREP || i === 0 ? i * STEP : (i - 1) * STEP)} aria-label="Zurück">
                <SkipBack size={22} />
              </button>
              <button type="button" className="grid h-18 w-18 place-items-center rounded-full bg-text text-bg active:opacity-80" onClick={toggle} aria-label={run.on ? 'Pause' : 'Weiter'}>
                {run.on ? <Pause size={30} /> : <Play size={30} />}
              </button>
              <button type="button" className={round} onClick={() => seek((i + 1) * STEP)} aria-label="Nächste Übung">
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
