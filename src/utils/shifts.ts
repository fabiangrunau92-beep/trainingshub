/**
 * Dienste aus dem Handy-Kalender erkennen und für Schlaf, Koffein, Training und Erholung nutzen.
 * Erkannt werden Termine mit „Dienst“/„Schicht“ im Titel (Früh-, Spät-, Z-, Nachtdienst …),
 * keine ganztägigen Termine und keine Dienstplan-Erinnerungen.
 *
 * Wissenschaft:
 * - Nachtdienst verschiebt die innere Uhr: Ruhepuls steigt, HRV (Vagus) sinkt, ohne dass man
 *   „schlecht erholt“ ist (Morris et al. 2016, PNAS 113:E1402).
 * - Schlaf nach dem Nachtdienst möglichst bald und dunkel, Vorschlaf (Nap) vor dem Dienst
 *   verbessert zusammen mit Koffein die Wachheit (Schweitzer et al. 2006, Sleep 29:39; Åkerstedt 2003, Occup Med 53:89).
 * - Koffein: letzte Tasse ≥ 6 h vor dem Schlaf, auch nach dem Nachtdienst (Drake et al. 2013, J Clin Sleep Med 9:1195).
 */
export type ShiftKind = 'frueh' | 'tag' | 'spaet' | 'nacht'
export interface CalEvent {
  title: string
  begin: number
  end: number
  allDay?: boolean
}
export interface Shift {
  /** lokaler Tag des Dienstbeginns (YYYY-MM-DD) */
  day: string
  kind: ShiftKind
  title: string
  start: number
  end: number
}

/** Vorbereitung + Arbeitsweg vor Dienstbeginn (Planungswert, im Text genannt) */
export const PREP_MIN = 60
/** nach dem Nachtdienst: Heimweg bis ins Bett */
export const HOME_MIN = 45
export const NAP_MIN = 90

export const KIND_LABEL: Record<ShiftKind, string> = { frueh: 'Frühdienst', tag: 'Tagdienst', spaet: 'Spätdienst', nacht: 'Nachtdienst' }

const pad = (n: number) => String(n).padStart(2, '0')
export const localDay = (ms: number) => {
  const d = new Date(ms)
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}
/** Uhrzeit in Minuten seit 0 Uhr von `day`, nach Mitternacht über 1440. Zählt die Uhr, nicht die Dauer: stimmt auch bei der Zeitumstellung */
export const clockMin = (ms: number, day: string) => {
  const d = new Date(ms)
  return Math.round((Date.parse(localDay(ms)) - Date.parse(day)) / 864e5) * 1440 + d.getHours() * 60 + d.getMinutes()
}
export const minOfDay = (ms: number) => {
  const d = new Date(ms)
  return d.getHours() * 60 + d.getMinutes()
}

const SHIFT_RE = /dienst|schicht/i
const NOT_RE = /dienstplan|plan\b|optionen|besprechung|faxen|e-?mail|urlaub|frei\b/i

export function classify(e: CalEvent): Shift | null {
  if (e.allDay || !e.title || !SHIFT_RE.test(e.title) || NOT_RE.test(e.title)) return null
  const dur = (e.end - e.begin) / 3600000
  if (dur < 3 || dur > 14) return null
  const t = e.title
  const s = minOfDay(e.begin)
  const crosses = localDay(e.end) !== localDay(e.begin)
  let kind: ShiftKind
  if (/nacht/i.test(t) || /^n[\s-]*dienst/i.test(t) || crosses) kind = 'nacht'
  else if (/früh|frueh/i.test(t) || /^f[\s-]*dienst/i.test(t)) kind = 'frueh'
  else if (/spät|spaet/i.test(t) || /^s[\s-]*dienst/i.test(t)) kind = 'spaet'
  else kind = s < 7 * 60 ? 'frueh' : s >= 11 * 60 ? 'spaet' : 'tag'
  return { day: localDay(e.begin), kind, title: t.trim(), start: e.begin, end: e.end }
}

export function toShifts(events: CalEvent[]): Shift[] {
  const out = events.map(classify).filter((s): s is Shift => s != null)
  out.sort((a, b) => a.start - b.start)
  return out.filter((s, i) => i === 0 || s.start !== out[i - 1].start)
}

export const shiftOn = (shifts: Shift[], day: string) => shifts.find((s) => s.day === day) ?? null
/** Nachtdienst, der am Morgen von `day` endete */
export const nightEndingOn = (shifts: Shift[], day: string) => shifts.find((s) => s.kind === 'nacht' && localDay(s.end) === day) ?? null

/**
 * Weckzeit für einen Diensttag: Dienstbeginn − Vorbereitung. Liegt der Dienst so spät,
 * dass man normal ausschlafen kann, gilt der Morgen als frei (null).
 */
export function wakeForShift(s: Shift, usualWakeMin: number): number | null {
  if (s.kind === 'nacht') return null
  const w = minOfDay(s.start) - PREP_MIN
  return w > usualWakeMin + 60 ? null : w
}

export interface NightPlan {
  bedMin: number
  wakeMin: number
  napMin: number
  needMin: number
}
/** Schlaf am Tag nach dem Nachtdienst + Vorschlaf vor dem nächsten */
export function nightPlan(s: Shift, needH: number): NightPlan {
  const bedMin = (minOfDay(s.end) + HOME_MIN) % 1440
  const needMin = Math.round(needH * 60)
  return { bedMin, wakeMin: (bedMin + needMin + 15) % 1440, napMin: (minOfDay(s.start) - PREP_MIN - NAP_MIN + 1440) % 1440, needMin }
}

/** Mittlere Erholung an Tagen nach Nachtdiensten – nur eigene Historie */
export function afterNightStats(shifts: Shift[], rec: (day: string) => number | null, exceptDay?: string): { n: number; avg: number | null } {
  const vals: number[] = []
  for (const s of shifts) {
    if (s.kind !== 'nacht') continue
    const d = localDay(s.end)
    if (d === exceptDay) continue
    const v = rec(d)
    if (v != null) vals.push(v)
  }
  return { n: vals.length, avg: vals.length ? vals.reduce((a, b) => a + b, 0) / vals.length : null }
}

/** Aufstehzeit (Minute des Tages) an `day`: nach Nachtdienst Ende des Tagschlafs, sonst Dienst oder übliche Zeit */
export function wakeOn(shifts: Shift[], day: string, usualWakeMin: number, needH: number): number {
  const night = nightEndingOn(shifts, day)
  if (night) return nightPlan(night, needH).wakeMin
  const s = shiftOn(shifts, day)
  return (s && wakeForShift(s, usualWakeMin)) ?? usualWakeMin
}

/** Minute des Morgen-Abrufs je Datum für die nächsten zwei Wochen (45 min nach dem Aufstehen) */
export function fetchDays(shifts: Shift[], now: Date, usualWakeMin: number, needH: number): Record<string, number> {
  return Object.fromEntries(
    Array.from({ length: 14 }, (_, i) => {
      const day = localDay(new Date(now.getFullYear(), now.getMonth(), now.getDate() + i).getTime())
      return [day, Math.min(23 * 60, wakeOn(shifts, day, usualWakeMin, needH) + 45)]
    }),
  )
}

/** Minute des nächsten Morgen-Abrufs: 45 min nach dem Aufstehen, heute oder (wenn vorbei) morgen */
export function nextFetchMin(shifts: Shift[], now: Date, usualWakeMin: number, needH: number): number {
  const at = (offset: number) => {
    const d = new Date(now)
    d.setDate(d.getDate() + offset)
    return Math.min(23 * 60, wakeOn(shifts, localDay(d.getTime()), usualWakeMin, needH) + 45)
  }
  const today = at(0)
  // der native Planer nimmt „heute“ nur, wenn die Zeit mehr als eine Minute entfernt ist
  return today > now.getHours() * 60 + now.getMinutes() + 1 ? today : at(1)
}
