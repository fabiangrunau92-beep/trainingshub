/** Kleiner Ereignisbus für Aktionen aus Deep Links, Kachel, Shortcuts und Benachrichtigungen */
export type OpenTarget = 'morning' | 'add' | 'journal' | 'goals' | 'body' | 'review' | 'settings' | 'coach'
const ears = new Map<OpenTarget, Set<() => void>>()
/** beim Kaltstart ist die Seite oft noch nicht da: kurz aufheben und zustellen, sobald sie sich meldet */
const WAIT_MS = 15000
let waiting: { t: OpenTarget; at: number } | null = null

export function openUi(t: OpenTarget) {
  const l = ears.get(t)
  if (l?.size) {
    waiting = null
    l.forEach((fn) => fn())
  } else waiting = { t, at: Date.now() }
}
export function onOpenUi(t: OpenTarget, fn: () => void): () => void {
  const l = ears.get(t) ?? new Set()
  ears.set(t, l.add(fn))
  if (waiting?.t === t) {
    const fresh = Date.now() - waiting.at < WAIT_MS
    waiting = null
    if (fresh) fn()
  }
  return () => void l.delete(fn)
}
