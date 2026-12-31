/**
 * Puls je Stunde als kurzer Text für ein eigenes Feld in Intervals.icu (Übertragung zwischen zwei Handys):
 * 24 × 2 Hexadezimalziffern (Stunde 0–23), „--“ = nicht gemessen. Gleiches Format in FhPulseWorker.java.
 */
import type { HoursByDay } from './dayHours'

/** Kürzel des Feldes in Intervals (Buchstaben und Ziffern, beginnt groß) */
export const PULSE_FIELD = 'FhPuls'

const ok = (v: number | null | undefined): v is number => v != null && v >= 25 && v <= 240

export const encodePulse = (hr: (number | null)[]): string => Array.from({ length: 24 }, (_, h) => (ok(hr[h]) ? Math.round(hr[h]).toString(16).padStart(2, '0') : '--')).join('')

/** null = kein gültiger Eintrag */
export function decodePulse(s: unknown): (number | null)[] | null {
  if (typeof s !== 'string' || !/^(?:[0-9a-f]{2}|--){24}$/.test(s)) return null
  const l = Array.from({ length: 24 }, (_, h) => {
    const v = parseInt(s.slice(h * 2, h * 2 + 2), 16)
    return ok(v) ? v : null
  })
  return l.some((v) => v != null) ? l : null
}

/** Tage ab `from`, deren Puls sich seit dem letzten Senden geändert hat */
export function pulseToSend(hours: HoursByDay, sent: Record<string, string>, from: string): Record<string, string> {
  const out: Record<string, string> = {}
  for (const [d, x] of Object.entries(hours)) {
    if (d < from || !x.hr.some(ok)) continue
    const c = encodePulse(x.hr)
    if (c !== sent[d]) out[d] = c
  }
  return out
}

/** Puls vom anderen Handy über die eigenen Stunden legen: Wo er einen Wert hat, gilt er */
export function overlayPulse(hours: HoursByDay, remote: Record<string, string>): HoursByDay {
  let out = hours
  for (const [d, c] of Object.entries(remote)) {
    const hr = decodePulse(c)
    if (!hr) continue
    const o = out[d]
    if (o && hr.every((v, h) => v == null || v === o.hr[h])) continue
    if (out === hours) out = { ...hours }
    out[d] = { ...(o ?? { steps: Array(24).fill(null) }), hr: hr.map((v, h) => v ?? o?.hr[h] ?? null) }
  }
  return out
}
