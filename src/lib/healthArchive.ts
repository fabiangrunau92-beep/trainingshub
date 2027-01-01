/** Werte aus Health Connect laufend in den dauerhaften Speicher (lib/archive) übernehmen und ältere beim Start dazuholen */
import { localFrom, useHealth } from '../store/healthStore'
import type { HoursByDay } from '../utils/dayHours'
import { putDays, readDays, type DayRec } from './archive'

type Part = Pick<ReturnType<typeof useHealth.getState>, 'sleeps' | 'daily'> & { hours: HoursByDay }

/** Tage, an denen sich gegenüber `old` etwas geändert hat */
export function changedDays(s: Part, old?: Part): DayRec[] {
  const out = new Map<string, DayRec>()
  const at = (d: string) => out.get(d) ?? (out.set(d, { d }), out.get(d)!)
  if (s.sleeps !== old?.sleeps) {
    const was = new Set(old?.sleeps)
    for (const x of s.sleeps) if (!was.has(x)) at(x.date).sleep = x
  }
  if (s.daily !== old?.daily) for (const [d, v] of Object.entries(s.daily)) if (v !== old?.daily[d]) at(d).daily = v
  if (s.hours !== old?.hours) for (const [d, v] of Object.entries(s.hours)) if (v !== old?.hours[d]) at(d).hours = v
  return [...out.values()]
}

let started = false
export async function startHealthArchive(): Promise<void> {
  if (started) return
  started = true
  let saved: Part | undefined
  let busy = false
  let timer: ReturnType<typeof setTimeout> | null = null
  const flush = async () => {
    timer = null
    if (busy) return
    busy = true
    const now = useHealth.getState()
    try {
      await putDays(changedDays(now, saved))
      saved = now
    } catch (e) {
      console.warn('FH-ARCHIV', e)
    }
    busy = false
    // währenddessen kam Neues dazu
    if (saved && useHealth.getState() !== now) later()
  }
  const later = () => void (timer ??= setTimeout(() => void flush(), 1500))
  useHealth.subscribe((s, o) => {
    if (s.sleeps !== o.sleeps || s.daily !== o.daily || s.hours !== o.hours) later()
  })
  later()
  const old = await readDays(localFrom()).catch(() => [] as DayRec[])
  if (old.length) useHealth.getState().addOld(old)
}
