import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import { useEffect, useState } from 'react'
import { useIsFetching } from '@tanstack/react-query'
import { LumoFace } from './LumoFace'

const LINES = ['Lumo wacht auf …', 'Wolle sortieren …', 'Daten holen …', 'Gähn. Los geht’s!']

/**
 * Start-Animation: Lumo wacht auf, streckt sich, hüpft – und bleibt, bis die Daten geladen sind und
 * die Seite ruhig steht (mind. 2,8 s, höchstens 9 s). Lieber etwas länger als Ruckeln danach. Tippen überspringt.
 */
export function LumoSplash() {
  const reduce = useReducedMotion()
  const [show, setShow] = useState(() => !reduce && !sessionStorage.getItem('fh-splash'))
  const [step, setStep] = useState(0)
  const [line] = useState(() => LINES[Math.floor(Math.random() * LINES.length)])
  const fetching = useIsFetching({ queryKey: ['intervals'] })
  const [minDone, setMinDone] = useState(false)
  useEffect(() => {
    if (!show) return
    sessionStorage.setItem('fh-splash', '1')
    const a = setTimeout(() => setStep(1), 650)
    const b = setTimeout(() => setStep(2), 1250)
    const m = setTimeout(() => setMinDone(true), 2800)
    const max = setTimeout(() => setShow(false), 9000)
    return () => (clearTimeout(a), clearTimeout(b), clearTimeout(m), clearTimeout(max))
  }, [show])
  // weiter hüpfen, solange geladen wird
  useEffect(() => {
    if (!show || step < 2) return
    const t = setInterval(() => setStep((x) => (x === 2 ? 3 : 2)), 900)
    return () => clearInterval(t)
  }, [show, step >= 2]) // eslint-disable-line react-hooks/exhaustive-deps
  // fertig: Mindestzeit vorbei, nichts lädt mehr, dann zwei ruhige Bilder abwarten
  useEffect(() => {
    if (!show || !minDone || fetching > 0) return
    let r2 = 0
    const r1 = requestAnimationFrame(() => (r2 = requestAnimationFrame(() => setShow(false))))
    return () => (cancelAnimationFrame(r1), cancelAnimationFrame(r2))
  }, [show, minDone, fetching])
  return (
    <AnimatePresence>
      {show && (
        <motion.div
          className="fixed inset-0 z-[80] grid place-items-center bg-[#0A1120]"
          initial={{ opacity: 1 }}
          exit={{ opacity: 0, scale: 1.04 }}
          transition={{ duration: 0.35 }}
          onClick={() => setShow(false)}
          aria-label="Fitness Hub startet"
          role="status"
        >
          <div className="flex flex-col items-center">
            <div className="relative">
              <motion.div className="absolute -bottom-1 left-1/2 h-3 w-20 -translate-x-1/2 rounded-full bg-black/40 blur-[2px]" animate={step >= 2 ? { scaleX: [1, 0.6, 1] } : {}} transition={{ duration: 0.5, repeat: 1 }} />
              <motion.div
                initial={{ y: 30, opacity: 0, scale: 0.8 }}
                animate={step === 0 ? { y: 0, opacity: 1, scale: 1 } : step === 1 ? { scaleX: [1, 1.12, 0.95, 1], scaleY: [1, 0.9, 1.08, 1] } : step === 2 ? { y: [0, -26, 0, -12, 0] } : { y: [0, -18, 0] }}
                transition={{ duration: step === 2 ? 0.8 : 0.5, ease: 'easeOut' }}
                style={{ transformOrigin: '50% 100%' }}
              >
                <LumoFace mood={step === 0 ? 'sleepy' : step === 1 ? 'happy' : 'cheer'} size={120} outfit="headband" extra="none" lively={false} />
              </motion.div>
            </div>
            <motion.p className="mt-5 text-[13px] font-bold tracking-[0.3em] text-white/80" initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.3 }}>
              FITNESS HUB
            </motion.p>
            <motion.p className="mt-1 text-[13px] text-white/55" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.6 }}>
              {line}
            </motion.p>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  )
}
