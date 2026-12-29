/**
 * Eine Uhr für die ganze App. Android hält die App oft über Nacht im Speicher: Ohne sie blieben „heute“, Begrüßung,
 * Widgets und Mitteilungen auf dem Tag stehen, an dem die App zuletzt neu gestartet wurde.
 * Neu gestellt wird beim Zurückkommen und zur vollen Stunde (ein Zeitgeber je Stunde, schont den Akku).
 */
import { useEffect, useState } from 'react'
import { create } from 'zustand'
import { useUi } from '../store/uiStore'
import { localDay } from '../utils/shifts'

const startOf = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate())
interface Clock {
  /** Stand zur letzten vollen Stunde oder Rückkehr */
  now: Date
  /** heute, 0 Uhr; dasselbe Objekt, solange der Tag gleich bleibt */
  day: Date
}
const first = new Date()
export const useClock = create<Clock>(() => ({ now: first, day: startOf(first) }))

/** Uhr stellen; `back` = zurück aus dem Hintergrund: an einem neuen Tag immer heute zeigen */
export function setClock(back = false, now = new Date()) {
  const old = useClock.getState()
  const fresh = localDay(now.getTime()) !== localDay(old.day.getTime())
  if (!fresh && now.getHours() === old.now.getHours()) return
  useClock.setState({ now, day: fresh ? startOf(now) : old.day })
  if (!fresh) return
  // wer gerade einen anderen Tag ansieht, wird um Mitternacht nicht weggerissen
  const ui = useUi.getState()
  if (back || localDay(ui.date.getTime()) === localDay(old.day.getTime())) ui.resetDate()
}

export function startClock(): () => void {
  let id: ReturnType<typeof setTimeout> | undefined
  const next = () => {
    clearTimeout(id)
    const d = new Date()
    id = setTimeout(() => (setClock(), next()), (60 - d.getMinutes()) * 60000 - d.getSeconds() * 1000 + 500)
  }
  const back = () => {
    if (document.visibilityState !== 'visible') return
    setClock(true)
    next()
  }
  document.addEventListener('visibilitychange', back)
  next()
  return () => {
    clearTimeout(id)
    document.removeEventListener('visibilitychange', back)
  }
}

/** heutiger Tag; wechselt um Mitternacht oder beim Zurückkommen */
export const useToday = () => useClock((s) => s.day)
export const useHour = () => useClock((s) => s.now.getHours())
/** Zeitpunkt, höchstens eine Stunde alt */
export const useClockNow = () => useClock((s) => s.now)

/** Zeitpunkt auf die Minute genau, nur für Karten mit laufender Uhrzeit; ruht im Hintergrund */
export function useMinute(): number {
  const [t, setT] = useState(() => Date.now())
  useEffect(() => {
    const go = () => document.visibilityState === 'visible' && setT(Date.now())
    const id = setInterval(go, 60000)
    document.addEventListener('visibilitychange', go)
    return () => {
      clearInterval(id)
      document.removeEventListener('visibilitychange', go)
    }
  }, [])
  return t
}
