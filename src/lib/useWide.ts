import { useSyncExternalStore } from 'react'

/** Quermodus oder aufgeklapptes Fold/Tablet: Diagramme zeigen mehr Details */
const Q = '(orientation: landscape) and (min-height: 300px), (min-width: 720px)'
const mq = typeof window !== 'undefined' && window.matchMedia ? window.matchMedia(Q) : null
const sub = (cb: () => void) => {
  mq?.addEventListener('change', cb)
  return () => mq?.removeEventListener('change', cb)
}
export function useWide(): boolean {
  return useSyncExternalStore(sub, () => !!mq?.matches, () => false)
}
