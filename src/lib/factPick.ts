/**
 * Auswahl für Lumos Wissen: zuerst noch nie gezeigte Einträge, davon bevorzugt solche, die zur Lage passen.
 * Sind alle gezeigt, kommt der am längsten nicht gezeigte. Je Tag und Platz bleibt die Auswahl stehen,
 * am nächsten Tag kommt immer ein anderer. Kein Eintrag steht am selben Tag an zwei Plätzen.
 * Auf Plätzen mit Wunschthemen (WISH) kommt etwa jedes zweite Mal zuerst eines davon, sonst kämen Einträge
 * ohne passende Lage kaum an die Reihe.
 */
import { FACTS, type Fact, type FactTopic, type FactWhen } from './facts'

export interface FactData {
  sleepH?: number | null
  sleepGoalH?: number | null
  debtH?: number | null
  hrvDeltaPct?: number | null
  rhr?: number | null
  rhrDelta?: number | null
  recovery?: number | null
  acwr?: number | null
  ctl?: number | null
  vdot?: number | null
  steps?: number | null
  /** höchstens zwei Tage alte Einheiten, neueste zuerst; day: 'heute' | 'gestern' | 'vorgestern' */
  acts?: { sport: 'run' | 'ride' | 'strength'; min: number; day: string }[]
  shift?: 'frueh' | 'tag' | 'spaet' | 'nacht' | null
  afterNight?: boolean
  temp?: number | null
  hour?: number
}

const hm = (h: number) => {
  const m = Math.round(h * 60)
  return `${Math.floor(m / 60)}:${String(m % 60).padStart(2, '0')}`
}
const de = (v: number, d = 1) => v.toFixed(d).replace('.', ',')
const act = (f: FactData, s: 'run' | 'ride' | 'strength') => f.acts?.find((a) => a.sport === s)

/** Satz zu den eigenen Daten, wenn die Lage zutrifft, sonst null */
export const WHEN: Record<FactWhen, (f: FactData) => string | null> = {
  short: (f) => (f.sleepH != null && f.sleepGoalH && f.sleepH < f.sleepGoalH - 0.75 ? `Letzte Nacht waren es bei dir ${hm(f.sleepH)} h, dein Ziel sind ${hm(f.sleepGoalH)} h.` : null),
  slept: (f) => (f.sleepH != null && f.sleepGoalH && f.sleepH >= f.sleepGoalH - 0.25 ? `Letzte Nacht hast du ${hm(f.sleepH)} h geschlafen und dein Ziel erreicht.` : null),
  debt: (f) => (f.debtH != null && f.debtH >= 1.5 ? `In den letzten 7 Nächten fehlen dir zusammen ${hm(f.debtH)} h.` : null),
  night: (f) => (f.shift === 'nacht' ? 'Du hast heute Nachtdienst.' : f.afterNight ? 'Du kommst aus dem Nachtdienst.' : null),
  early: (f) => (f.shift === 'frueh' ? 'Du hast heute Frühdienst.' : null),
  evening: (f) => (f.hour != null && f.hour >= 17 ? 'Das passt für heute Abend.' : null),
  hrvUp: (f) => (f.hrvDeltaPct != null && f.hrvDeltaPct >= 5 ? `Deine HRV liegt ${Math.round(f.hrvDeltaPct)} % über deinem Schnitt.` : null),
  hrvDown: (f) => (f.hrvDeltaPct != null && f.hrvDeltaPct <= -5 ? `Deine HRV liegt ${Math.round(-f.hrvDeltaPct)} % unter deinem Schnitt.` : null),
  rhr: (f) => (f.rhr != null ? `Dein Ruhepuls liegt heute bei ${Math.round(f.rhr)}.` : null),
  rhrUp: (f) => (f.rhrDelta != null && f.rhrDelta >= 3 ? `Dein Ruhepuls liegt ${Math.round(f.rhrDelta)} Schläge über deinem Schnitt.` : null),
  recLow: (f) => (f.recovery != null && f.recovery < 34 ? `Dein Erholungswert liegt heute bei ${Math.round(f.recovery)} %.` : null),
  recHigh: (f) => (f.recovery != null && f.recovery >= 67 ? `Dein Erholungswert liegt heute bei ${Math.round(f.recovery)} %.` : null),
  loadHigh: (f) => (f.acwr != null && f.acwr > 1.3 ? `Deine letzten 7 Tage waren deutlich mehr als gewohnt (Belastungsquote ${de(f.acwr)}).` : null),
  loadLow: (f) => (f.acwr != null && f.acwr < 0.8 ? `Deine letzten 7 Tage waren ruhiger als gewohnt (Belastungsquote ${de(f.acwr)}).` : null),
  loadOk: (f) => (f.acwr != null && f.acwr >= 0.8 && f.acwr <= 1.3 ? `Du baust gerade gleichmäßig auf (Belastungsquote ${de(f.acwr)}).` : null),
  ran: (f) => { const a = act(f, 'run'); return a ? `Du bist ${a.day} ${Math.round(a.min)} Minuten gelaufen.` : null },
  rode: (f) => { const a = act(f, 'ride'); return a ? `Du bist ${a.day} ${Math.round(a.min)} Minuten Rad gefahren.` : null },
  lifted: (f) => { const a = act(f, 'strength'); return a ? `Du hast ${a.day} ${Math.round(a.min)} Minuten Kraft trainiert.` : null },
  long: (f) => { const a = f.acts?.find((x) => x.min >= 80); return a ? `Deine Einheit ${a.day === 'heute' ? 'heute' : `von ${a.day}`} dauerte ${Math.round(a.min)} Minuten.` : null },
  steps: (f) => (f.steps != null && f.steps >= 8000 ? `Gestern waren es bei dir ${Math.round(f.steps).toLocaleString('de-DE')} Schritte.` : null),
  stepsLow: (f) => (f.steps != null && f.steps < 6000 ? `Gestern waren es bei dir ${Math.round(f.steps).toLocaleString('de-DE')} Schritte.` : null),
  warm: (f) => (f.temp != null && f.temp >= 22 ? `Bei dir sind es gerade ${Math.round(f.temp)} °C.` : null),
  cold: (f) => (f.temp != null && f.temp <= 4 ? `Bei dir sind es gerade ${String(Math.round(f.temp)).replace('-', '−')} °C.` : null),
  ctl: (f) => (f.ctl != null && f.ctl > 0 ? `Dein Fitnesswert liegt bei ${Math.round(f.ctl)}.` : null),
  vdot: (f) => (f.vdot != null ? `Dein Laufwert (VDOT) liegt bei ${de(f.vdot)}.` : null),
}

/** Lagen, die fast immer zutreffen, zählen weniger als seltene */
const WEAK: FactWhen[] = ['rhr', 'ctl', 'vdot', 'loadOk', 'evening']

export function personal(x: Fact, f: FactData | null): string | null {
  if (!f) return null
  // auffällige Lage zuerst, nicht die, die immer zutrifft
  const w = [...(x.when ?? [])].sort((a, b) => +WEAK.includes(a) - +WEAK.includes(b))
  for (const k of w) {
    const t = WHEN[k](f)
    if (t) return t
  }
  return null
}

const score = (x: Fact, f: FactData | null) => {
  if (!f) return 0
  const hit = (x.when ?? []).filter((k) => WHEN[k](f))
  return hit.some((k) => !WEAK.includes(k)) ? 2 : hit.length ? 1 : 0
}

export interface FactLog {
  /** laufende Nummer der letzten Anzeige je Eintrag */
  seen: Record<string, number>
  n: number
  day: string
  /** heutige Auswahl je Platz */
  slots: Record<string, string>
  /** Auswahl des vorigen Tages, wird heute nicht wiederholt */
  prev?: string[]
}
export const EMPTY_LOG: FactLog = { seen: {}, n: 0, day: '', slots: {} }

/** Themen, die Fabian sich gewünscht hat und zu denen selten eine Lage passt */
export const WISH: FactTopic[] = ['health', 'supp', 'mental', 'skin', 'aging']
const wished = (x: Fact) => x.tp.some((t) => WISH.includes(t))

const hash = (t: string) => {
  let h = 7
  for (const c of t) h = (h * 33 + c.charCodeAt(0)) >>> 0
  return h
}

/** Eintrag für einen Platz; `next` erzwingt einen neuen. Gibt auch die gemerkte Tagesauswahl zurück. */
export function pickFact(log: FactLog, slot: string, topics: FactTopic[] | null, f: FactData | null, day: string, next = false): { fact: Fact; log: FactLog } {
  const base = log.day === day ? log : { ...log, day, slots: {}, prev: Object.values(log.slots) }
  const cur = FACTS.find((x) => x.id === base.slots[slot])
  if (cur && !next) return { fact: cur, log: base }
  const taken = new Set([...Object.values(base.slots), ...(base.prev ?? [])])
  const all = FACTS.filter((x) => !topics || x.tp.some((t) => topics.includes(t)))
  const free = all.filter((x) => !taken.has(x.id))
  const pool = free.length ? free : all
  const wish = (!topics || topics.some((t) => WISH.includes(t))) && hash(`${day}${slot}${next ? base.n : ''}`) % 2 === 0
  const fact = [...pool].sort((a, b) => {
    const sa = base.seen[a.id] ?? 0
    const sb = base.seen[b.id] ?? 0
    // nie gezeigte zuerst, unter ihnen passende; danach nach Alter der letzten Anzeige
    if (!sa !== !sb) return sa ? 1 : -1
    if (sa && sb) return sa - sb
    if (wish && wished(a) !== wished(b)) return wished(a) ? -1 : 1
    return score(b, f) - score(a, f) || hash(a.id + day) - hash(b.id + day)
  })[0]
  return { fact, log: { ...base, slots: { ...base.slots, [slot]: fact.id } } }
}

/** Als gezeigt vermerken. Erst aufrufen, wenn der Eintrag wirklich auf dem Bildschirm war: Reiter werden vorab geladen. */
export const markSeen = (log: FactLog, id: string): FactLog => ({ ...log, n: log.n + 1, seen: { ...log.seen, [id]: log.n + 1 } })
