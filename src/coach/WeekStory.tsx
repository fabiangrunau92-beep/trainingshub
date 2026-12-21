import { useMemo } from 'react'
import { isoDay } from '../api/intervals'
import { useDaily, useIntervals } from '../api/queries'
import { LumoFace } from '../components/lumo/LumoFace'
import { de1, hm, typeDe } from '../lib/format'
import { useUi } from '../store/uiStore'
import { addDaysIso } from '../utils/biometricsEngine'
import { monday } from '../utils/sport'

const WD = ['Sonntag', 'Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag']
const avg = (l: (number | null)[]) => {
  const v = l.filter((x): x is number => x != null)
  return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null
}

/** Wochenrückblick als kurze Geschichte, erzählt vom Trainerschaf */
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
    const top = [...acts].sort((a, b) => (b.load ?? 0) - (a.load ?? 0))[0]
    const out: string[] = []
    out.push(acts.length ? `${days === 7 ? 'Diese Woche' : `In den ${days} Tagen seit Montag`} warst du ${acts.length}-mal aktiv: ${hm(h)} h${km >= 1 ? ` und ${de1(km)} km` : ''}.` : `Seit Montag gab es noch kein Training.`)
    if (hp > 0 && acts.length) {
      const d = Math.round(((h - hp) / hp) * 100)
      out.push(Math.abs(d) < 10 ? 'Das ist etwa so viel wie in der gleichen Zeit letzte Woche.' : d > 0 ? `Das sind ${d} % mehr als im gleichen Zeitraum letzte Woche.` : `Das sind ${-d} % weniger als im gleichen Zeitraum letzte Woche.`)
    }
    if (top) out.push(`Dein Höhepunkt: ${top.name || typeDe(top.type)} am ${WD[new Date(top.date + 'T12:00:00').getDay()]} mit ${hm(top.durationSec)} h.`)
    if (rec != null) out.push(`Deine Erholung lag im Schnitt bei ${Math.round(rec)} %${recP != null ? (Math.abs(rec - recP) < 3 ? ', so wie in der Vorwoche' : rec > recP ? `, ${Math.round(rec - recP)} Punkte besser als in der Vorwoche` : `, ${Math.round(recP - rec)} Punkte schwächer als in der Vorwoche`) : ''}.`)
    if (sl != null) out.push(`Geschlafen hast du im Schnitt ${hm(sl * 3600)} h.`)
    if (ctl0 != null && ctl1 != null && Math.abs(ctl1 - ctl0) >= 0.5) out.push(`Deine Fitness ist um ${ctl1 > ctl0 ? '+' : '−'}${de1(Math.abs(ctl1 - ctl0))} Punkte ${ctl1 > ctl0 ? 'gestiegen' : 'gesunken'}.`)
    const fazit = !acts.length ? 'Ein ruhiger Start. Auch Pausen gehören zum Plan.' : rec != null && rec < 40 && hp > 0 && h > hp ? 'Viel Arbeit bei wenig Erholung. Gönn dir in den nächsten Tagen bewusst Ruhe.' : rec != null && rec >= 60 ? 'Eine starke Woche: Training und Erholung passen zusammen.' : 'Eine solide Woche. Weiter so, Schritt für Schritt.'
    return { out, fazit, mood: !acts.length ? 'calm' : rec != null && rec < 40 ? 'tired' : 'cheer' } as const
  }, [all, rows, end])
  return (
    <div className="card p-3.5">
      <p className="label mb-1.5">Deine Woche als Geschichte</p>
      <div className="flex items-start gap-3">
        <div className="shrink-0">
          <LumoFace size={52} mood={story.mood} lively={false} />
        </div>
        <p className="min-w-0 text-[13.5px] leading-snug">
          {story.out.join(' ')} <span className="font-semibold">{story.fazit}</span>
        </p>
      </div>
    </div>
  )
}
