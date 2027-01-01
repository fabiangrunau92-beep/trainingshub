/**
 * Hinweise des Coaches als Mitteilung. Nur, was wirklich auffällt: höchstens einer am Tag, jede Art höchstens alle
 * fünf Tage. Geplant wird beim letzten Öffnen der App, deshalb nennt jeder Text den Stand ehrlich („gestern“).
 */
import type { Picture } from './coachEngine'
import { has } from './coachEngine'
import { atLeast } from './claim'
import { isHardKind } from './sessions'
import { groundOf, guard } from './validate'
import type { WeekPlan } from './weekPlan'

export const NOTICE_IDS = ['signs3', 'loadhigh', 'nights', 'regen', 'up', 'flat', 'chance'] as const
export type NoticeId = (typeof NOTICE_IDS)[number]
/** Mindestabstand derselben Art in Tagen; Entwicklungen ändern sich langsam */
const WAIT: Record<NoticeId, number> = { signs3: 5, loadhigh: 5, nights: 5, regen: 10, up: 21, flat: 28, chance: 5 }

/** Mitteilungen gibt es nur ab „erste Hinweise“, bloß Beobachtetes meldet sich nicht von selbst */
const firm = (p: Picture, id: NoticeId) => { const f = has(p, id); return !!f && atLeast(f.claim.level, 'emerging') }

export function coachNotice(p: Picture, w: WeekPlan, told: Record<string, string>, target: string): { nr: number; id: NoticeId; title: string; body: string } | null {
  const tomorrow = w.days[1]
  const text: Record<NoticeId, () => [string, string] | null> = {
    signs3: () => (firm(p, 'signs3') ? ['Gönn dir etwas Ruhe', 'Bis gestern lagen HRV und Ruhepuls drei Tage lang schlechter als bei dir üblich. Schau vor dem Training kurz auf deine Werte von heute.'] : null),
    loadhigh: () => (has(p, 'loadhigh')?.v.danger && firm(p, 'loadhigh') ? ['Deine Trainingslast ist stark gestiegen', 'Bis gestern war es deutlich mehr, als du gewohnt bist. Ich würde heute einen lockeren oder freien Tag machen.'] : null),
    nights: () => (firm(p, 'nights') ? ['Dein Schlaf kommt zu kurz', 'Bis gestern waren es mehrere kurze Nächte hintereinander. Plan heute, wenn möglich, etwas mehr Zeit zum Schlafen ein.'] : null),
    regen: () => (w.period === 'regen' ? ['Zeit für eine leichtere Woche', 'Du hast mehrere volle Wochen hinter dir. Ich habe die nächsten Tage leichter geplant.'] : null),
    up: () => (firm(p, 'up') ? ['Es geht wahrscheinlich voran', 'Bei gleichem Puls leistest du mehr als in den Monaten davor. Die Einzelheiten stehen beim Coach.'] : null),
    flat: () => (has(p, 'flat')?.v.brake && firm(p, 'flat') ? ['Deine Leistung ist gleich geblieben', 'Bei gleichem Puls sehe ich seit einigen Wochen kaum einen Unterschied. Eine mögliche Idee dazu steht beim Coach.'] : null),
    chance: () => (tomorrow && tomorrow.date === target && isHardKind(tomorrow.kind) && p.readiness?.level === 'high' ? ['Heute passt eine harte Einheit', `Geplant ist ${tomorrow.title}, ${tomorrow.minutes} Minuten. Wenn du gut geschlafen hast und dich frisch fühlst, leg los.`] : null),
  }
  for (const [nr, id] of NOTICE_IDS.entries()) {
    const last = told[id]
    // derselbe Zieltag: schon so geplant, beim Neuplanen behalten
    if (last && last !== target && (Date.parse(target) - Date.parse(last)) / 864e5 < WAIT[id]) continue
    const t = text[id]()
    if (t) return { nr, id, title: t[0], body: guard(t[1], groundOf(p)) }
  }
  return null
}
