/** Kleiner Ereignisbus für Aktionen aus Deep Links, Kachel, Shortcuts und Benachrichtigungen */
export type OpenTarget = 'morning' | 'add' | 'journal' | 'goals' | 'review' | 'settings' | 'coach'
export const openUi = (t: OpenTarget) => window.dispatchEvent(new CustomEvent<OpenTarget>('fh:open', { detail: t }))
export function onOpenUi(t: OpenTarget, fn: () => void): () => void {
  const h = (e: Event) => (e as CustomEvent<OpenTarget>).detail === t && fn()
  window.addEventListener('fh:open', h)
  return () => window.removeEventListener('fh:open', h)
}
