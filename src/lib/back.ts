/**
 * Zurück-Taste und Zurück-Geste von Android (am Rechner: Escape). Jedes offene Blatt meldet sich hier an;
 * „Zurück“ schließt immer nur das oberste. Ohne diese Anmeldung tut die Taste in der App gar nichts.
 */
import { useEffect, useRef } from 'react'
import { useUi } from '../store/uiStore'

type Entry = { close: () => void }
const stack: Entry[] = []

export function pushBack(close: () => void): () => void {
  const e = { close }
  stack.push(e)
  return () => {
    const i = stack.indexOf(e)
    if (i >= 0) stack.splice(i, 1)
  }
}

/** Oberstes Blatt schließen; false = es ist keins offen */
export function closeTop(): boolean {
  const top = stack.at(-1)
  if (!top) return false
  // offene Eingabefelder speichern beim Verlassen
  if (typeof document !== 'undefined') (document.activeElement as HTMLElement | null)?.blur?.()
  top.close()
  return true
}

/** Zurück-Taste: Blatt schließen, sonst zur Startseite; false = App darf in den Hintergrund */
export function goBack(): boolean {
  if (closeTop()) return true
  const ui = useUi.getState()
  if (ui.tab === 'overview') return false
  ui.setTab('overview')
  return true
}

export function useBack(open: boolean, close: () => void) {
  const ref = useRef(close)
  useEffect(() => {
    ref.current = close
  })
  useEffect(() => (open ? pushBack(() => ref.current()) : undefined), [open])
}

if (typeof window !== 'undefined') window.addEventListener('keydown', (e) => e.key === 'Escape' && closeTop())
