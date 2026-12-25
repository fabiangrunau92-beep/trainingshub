import { isoDay } from '../api/intervals'
import { hm } from '../lib/format'
import { useHealth } from '../store/healthStore'
import { useUi } from '../store/uiStore'
import { toClock } from '../utils/sleepPlan'
import { Card } from './Card'

/** Schlaf in 24 Stunden: Hauptschlaf + Nickerchen/Tagschlaf aus Health Connect (nur wenn es welche gab) */
export function Sleep24Card() {
  const date = useUi((s) => s.date)
  const day = isoDay(date)
  const s = useHealth((x) => x.sleeps.find((y) => y.date === day))
  if (!s || !s.napMin) return null
  const rows: [string, string][] = [
    ['Hauptschlaf', `${hm(s.min * 60)} h · ${toClock(s.startMin)} bis ${toClock(s.endMin)}`],
    [s.napCount === 1 ? 'Nickerchen' : `${s.napCount} Nickerchen`, `${hm(s.napMin * 60)} h`],
  ]
  return (
    <Card title="Schlaf in 24 Stunden">
      <ul className="space-y-1.5 text-sm">
        {rows.map(([k, v]) => (
          <li key={k} className="flex justify-between gap-2">
            <span className="text-label">{k}</span>
            <span className="num text-right">{v}</span>
          </li>
        ))}
      </ul>
      <div className="mt-2 flex justify-between border-t border-line pt-2 text-sm font-semibold">
        <span>Gesamt</span>
        <span className="num">{hm((s.min + s.napMin) * 60)} h</span>
      </div>
      <p className="mt-2 text-[12px] leading-snug text-label">Aus Health Connect. Nickerchen helfen nach Nacht- und Frühdiensten. Das Schlafkonto rechnet weiter mit dem Schlaf aus Intervals.</p>
    </Card>
  )
}
