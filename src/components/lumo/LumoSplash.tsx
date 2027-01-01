import { useEffect, useState } from 'react'
import { useIsFetching } from '@tanstack/react-query'
import { LumoFace } from './LumoFace'

const LINES = ['Lumo wacht auf …', 'Brille putzen …', 'Daten holen …', 'Kurven glätten …']

/** Startbild: Lumo in einer Haltung, bis die Daten geladen sind (mind. 1,2 s, höchstens 9 s). Tippen überspringt. */
export function LumoSplash() {
  const [show, setShow] = useState(() => !sessionStorage.getItem('fh-splash'))
  const [line] = useState(() => LINES[Math.floor(Math.random() * LINES.length)])
  const fetching = useIsFetching({ queryKey: ['intervals'] })
  const [minDone, setMinDone] = useState(false)
  useEffect(() => {
    if (!show) return
    sessionStorage.setItem('fh-splash', '1')
    const m = setTimeout(() => setMinDone(true), 1200)
    const max = setTimeout(() => setShow(false), 9000)
    return () => (clearTimeout(m), clearTimeout(max))
  }, [show])
  // fertig: Mindestzeit vorbei, nichts lädt mehr, dann zwei ruhige Bilder abwarten
  useEffect(() => {
    if (!show || !minDone || fetching > 0) return
    let r2 = 0
    const r1 = requestAnimationFrame(() => (r2 = requestAnimationFrame(() => setShow(false))))
    return () => (cancelAnimationFrame(r1), cancelAnimationFrame(r2))
  }, [show, minDone, fetching])
  if (!show) return null
  return (
    <div className="fixed inset-0 z-[80] grid place-items-center page-bg" onClick={() => setShow(false)} aria-label="Fitness Hub startet" role="status">
      <div className="flex flex-col items-center">
        <LumoFace mood="happy" size={150} spot="start" />
        <p className="mt-5 text-[13px] font-bold tracking-[0.3em] text-text">FITNESS HUB</p>
        <p className="mt-1 text-[13px] text-label">{line}</p>
        {/* Tippen geht überall; der Knopf ist für Tastatur und Vorlesehilfe */}
        <button type="button" onClick={() => setShow(false)} className="sr-only focus:not-sr-only focus:mt-3 focus:rounded-md focus:border focus:border-line focus:px-3 focus:py-2 focus:text-[13px]">Überspringen</button>
      </div>
    </div>
  )
}
