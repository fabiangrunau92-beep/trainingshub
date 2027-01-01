import { useMemo } from 'react'
import { isoDay } from '../api/intervals'
import { useDaily, useIntervals } from '../api/queries'
import { de1, hm, typeDe } from '../lib/format'
import { useUi } from '../store/uiStore'
import { activityLoad, addDaysIso } from '../utils/biometricsEngine'
import { nb } from '../utils/nb'
import { monday } from '../utils/sport'

const WD = ['Sonntag', 'Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag']
const avg = (l: (number | null)[]) => {
  const v = l.filter((x): x is number => x != null)
  return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null
}

/** Wochenrückblick als kurze Geschichte, erzählt vom Datentrainer */
export function WeekStory() {
  const date = useUi((s) => s.date)
  const end = isoDay(date)
  const all = useIntervals().data?.activities
  const rows = useDaily(date, 14)
  const story = useMemo(() => {
    const mon = monday(end)
    const days = Math.round((Date.parse(end) - Date.parse(mon)) / 864e5) + 1
    const pm = addDaysIso(mon, -7)
    const pe = addDaysIso(end, -7)
    const acts = (all ?? []).filter((a) => a.date >= mon && a.date <= end)
    const prev = (all ?? []).filter((a) => a.date >= pm && a.date <= pe)
    const h = acts.reduce((s, a) => s + (a.durationSec ?? 0), 0)
    const km = acts.reduce((s, a) => s + (a.distanceM ?? 0), 0) / 1000
    const hp = prev.reduce((s, a) => s + (a.durationSec ?? 0), 0)
    const cur = rows.filter((r) => r.date >= mon)
    const old = rows.filter((r) => r.date >= pm && r.date <= pe)
    const rec = avg(cur.map((r) => r.recovery))
    const recP = avg(old.map((r) => r.recovery))
    const sl = avg(cur.map((r) => r.sleepH))
    const ctl0 = rows.find((r) => r.date >= addDaysIso(mon, -1))?.ctl
    const ctl1 = rows.at(-1)?.ctl
    // nur mit bekannter Last und Dauer vergleichen, sonst zählte eine Lücke als 0
    const loads = acts.map((a) => ({ a, l: activityLoad(a) }))
    const top = loads.every((x) => x.l != null) ? loads.sort((x, y) => y.l! - x.l!)[0]?.a : undefined
    const timed = [...acts, ...prev].every((a) => a.durationSec != null)
    const out: string[] = []
    out.push(acts.length ? `${days === 1 ? 'Heute' : 'Seit Montag'} hast du ${acts.length === 1 ? 'einmal' : `${acts.length}-mal`} trainiert, zusammen ${hm(h)} h${km >= 1 ? ` und ${de1(km)} km` : ''}.` : 'Seit Montag gab es noch kein Training.')
    if (timed && hp > 0 && acts.length) {
      const d = Math.round(((h - hp) / hp) * 100)
      out.push(Math.abs(d) < 10 ? 'Das ist etwa so viel wie in der gleichen Zeit letzte Woche.' : d > 0 ? `Das sind ${d} % mehr als im gleichen Zeitraum letzte Woche.` : `Das sind ${-d} % weniger als im gleichen Zeitraum letzte Woche.`)
    }
    if (top && acts.length > 1) out.push(`Am meisten gefordert hat dich „${top.name || typeDe(top.type)}“ am ${WD[new Date(top.date + 'T12:00:00').getDay()]}${top.durationSec ? ` mit ${hm(top.durationSec)} h` : ''}.`)
    if (rec != null) out.push(`Dein Erholungswert lag im Schnitt bei ${Math.round(rec)} %${recP != null ? (Math.abs(rec - recP) < 3 ? ', so wie in der Vorwoche' : rec > recP ? `, ${Math.round(rec - recP)} Punkte besser als in der Vorwoche` : `, ${Math.round(recP - rec)} Punkte schwächer als in der Vorwoche`) : ''}.`)
    if (sl != null) out.push(`Geschlafen hast du im Schnitt ${hm(sl * 3600)} h.`)
    if (ctl0 != null && ctl1 != null && Math.abs(ctl1 - ctl0) >= 0.5) out.push(`Deine Fitness ist um ${de1(Math.abs(ctl1 - ctl0))} Punkte ${ctl1 > ctl0 ? 'gestiegen' : 'gesunken'}.`)
    const fazit = !acts.length ? 'Auch Pausen gehören dazu.' : rec != null && rec < 40 && timed && hp > 0 && h > hp ? 'Das war mehr Training als sonst bei niedrigem Erholungswert. In den nächsten Tagen wäre etwas Ruhe sinnvoll.' : rec != null && rec >= 60 ? 'Du hast trainiert, und dein Erholungswert ist dabei gut geblieben.' : ''
    return { out, fazit }
  }, [all, rows, end])
  return (
    <div className="card px-3.5 py-3">
      <p className="label mb-1.5">Wochenrückblick</p>
      <p className="min-w-0 text-[13.5px] leading-snug">
        {nb(story.out.join(' '))} <span className="font-semibold">{story.fazit}</span>
      </p>
    </div>
  )
}
