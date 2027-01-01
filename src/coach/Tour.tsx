import { AnimatePresence, motion } from 'framer-motion'
import { useEffect, useRef, useState } from 'react'
import { LumoFace } from '../components/lumo/LumoFace'
import { keepTab } from '../components/Sheet'
import { useBack } from '../lib/back'
import { tick } from '../lib/haptics'
import type { LumoMood } from '../lib/lumo'

const KEY = 'fh-tour-v1'
const STEPS: { t: string; d: string; mood: LumoMood }[] = [
  { t: 'Willkommen im Fitness Hub', d: 'Jeder Wert wird eingeordnet, immer im Vergleich mit dir selbst. Alles läuft auf deinem Handy, auch ohne Internet.', mood: 'cheer' },
  { t: 'Antippen öffnet die Analyse', d: 'Jedes Training und jeder Wert hat Reiter: zuerst die Einschätzung in Worten, daneben Kurven, Vergleich und alle Einzelwerte. Tippst du auf einen Tag in der Kurve, öffnet sich das Training dieses Tages.', mood: 'happy' },
  { t: 'Seiten nach deinem Geschmack', d: 'Unten auf jeder Seite steht „Seite anpassen“. Dort ziehst du Abschnitte am Griff an ihren Platz oder blendest sie aus. Auf der Startseite geht das über den Stift.', mood: 'think' },
  { t: 'Deine Figur zeigt deinen Stand', d: 'Sie entwickelt sich in 12 Stufen mit deiner Gesamtfitness. Krankheit und Pausen werden berücksichtigt.', mood: 'cheer' },
]

/** Kurze Führung beim ersten Start (einmalig, überspringbar) */
export function Tour() {
  const [step, setStep] = useState(() => {
    try {
      return localStorage.getItem(KEY) ? -1 : 0
    } catch {
      return -1
    }
  })
  const done = () => {
    try {
      localStorage.setItem(KEY, '1')
    } catch {
      /* egal */
    }
    setStep(-1)
  }
  const s = STEPS[step]
  useBack(!!s, done)
  const box = useRef<HTMLDivElement>(null)
  const open = !!s
  useEffect(() => {
    if (open) box.current?.focus({ preventScroll: true })
  }, [open])
  return (
    <AnimatePresence>
      {s && (
        <motion.div ref={box} tabIndex={-1} onKeyDown={keepTab} className="fixed inset-0 z-50 flex items-end justify-center outline-none bg-black/60 p-4 pb-[calc(env(safe-area-inset-bottom)+1.5rem)] sm:items-center" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} role="dialog" aria-modal="true" aria-label="Kurze Führung">
          <motion.div key={step} className="card w-full max-w-sm p-5 text-center" initial={{ y: 30, opacity: 0 }} animate={{ y: 0, opacity: 1 }}>
            <div className="flex justify-center">
              <LumoFace size={96} mood={s.mood} />
            </div>
            <p className="mt-2 text-lg font-bold">{s.t}</p>
            <p className="mt-1.5 text-[14px] leading-snug text-label">{s.d}</p>
            <div className="mt-4 flex justify-center gap-1.5" aria-hidden>
              {STEPS.map((_, i) => (
                <span key={i} className={`h-1.5 rounded-full ${i === step ? 'w-5 bg-text' : 'w-1.5 bg-line'}`} />
              ))}
            </div>
            <div className="mt-4 flex gap-2">
              <button type="button" onClick={() => (tick(), done())} className="min-h-11 flex-1 rounded-lg border border-line text-sm text-label">
                Überspringen
              </button>
              <button type="button" onClick={() => (tick(), step + 1 < STEPS.length ? setStep(step + 1) : done())} className="min-h-11 flex-1 rounded-lg bg-text text-sm font-semibold text-bg">
                {step + 1 < STEPS.length ? 'Weiter' : 'Starten'}
              </button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  )
}
