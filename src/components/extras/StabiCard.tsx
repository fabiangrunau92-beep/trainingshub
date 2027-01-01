import { useToday } from '../../lib/clock'
import { useMemo, useState } from 'react'
import { Play, Shuffle } from 'lucide-react'
import { isoDay } from '../../api/intervals'
import { useIntervals } from '../../api/queries'
import { tick } from '../../lib/haptics'
import { useExtras } from '../../store/extrasStore'
import { useGearStore } from '../../store/gearStore'
import { useStabi } from '../../store/stabiStore'
import { colors } from '../../theme/tokens'
import { addDaysIso } from '../../utils/biometricsEngine'
import { fit, FOCUS, kitOf, mainFocus, PART, routine, type Exercise, type Focus, type Part } from '../../utils/stabi'
import { Card } from '../Card'
import { Segmented } from '../Segmented'
import { StabiFigure } from './StabiFigure'
import { StabiPlayer } from './StabiPlayer'

const OPTIONS = (['knee', 'hip', 'shoulder'] as const).map((v) => ({ v, t: FOCUS[v].t }))
const SOURCE: Record<Exclude<Focus, 'base'>, string> = {
  knee: 'Leitlinie Willy 2019',
  hip: 'Konrad 2021, Dehnen der Hüftbeuger',
  shoulder: 'Übersicht 2022 zur Schwimmerschulter',
}

function Row({ ex }: { ex: Exercise }) {
  const kits = useGearStore((s) => s.kits), x = fit(ex, kits)
  const [open, setOpen] = useState(false)
  return (
    <li>
      <button type="button" aria-expanded={open} onClick={() => (tick(), setOpen(!open))} className="flex min-h-14 w-full items-center gap-3 py-1.5 text-left active:bg-line/40">
        <StabiFigure ex={ex} kit={kitOf(ex, kits)} move={open} className={open ? 'h-20 w-24 shrink-0' : 'h-11 w-14 shrink-0'} />
        <span className="min-w-0 flex-1">
          <span className="block text-sm font-semibold">{x.name}</span>
          {open ? <span className="block text-[13px] leading-snug text-label">{x.how}</span> : ex.sided && <span className="block text-xs text-label">je Seite</span>}
        </span>
      </button>
    </li>
  )
}

/** Stabi und Mobility: 15 Minuten, mit deinen Hilfsmitteln aus den Einstellungen; Schwerpunkt nach der Sportart der letzten 4 Wochen */
export function StabiCard() {
  const { data } = useIntervals()
  const phase = useExtras((s) => s.phase?.kind)
  const all = useStabi((s) => s.done)
  const done = useMemo(() => all.filter((d) => !d.part && d.focus !== 'power'), [all])
  const total = useStabi((s) => s.total ?? s.done.length)
  const today = isoDay(useToday())
  const auto = useMemo(() => mainFocus(data?.activities ?? [], today), [data, today])
  const [own, setOwn] = useState<Exclude<Focus, 'base'> | null>(null)
  const [extra, setExtra] = useState(0)
  // beim Start festgehalten: neue Daten ändern die laufende Routine nicht
  const [play, setPlay] = useState<{ focus: Focus; steps: ReturnType<typeof routine>['steps'] } | null>(null)
  const focus = own ?? (auto === 'base' ? null : auto) ?? 'hip'
  // nach jeder beendeten Routine kommen beim nächsten Mal andere Übungen; während sie läuft, bleibt der Ablauf stehen
  const [seed, setSeed] = useState(total)
  const r = useMemo(() => routine(focus, seed + extra), [focus, seed, extra])
  const month = done.filter((d) => d.date > addDaysIso(today, -28))
  const last = done.at(-1)
  const f = FOCUS[focus]
  return (
    <Card title="Stabi und Mobility">
      <Segmented label="Schwerpunkt" value={focus} options={OPTIONS} onChange={setOwn} />
      <p className="mt-3 text-sm leading-snug">{f.why}</p>
      {auto === focus && <p className="mt-1 text-[13px] text-label">Passt zu dir: {f.sport} war in den letzten 4 Wochen dein Hauptsport.</p>}
      {(phase === 'sick' || phase === 'injured') && (
        <p className="mt-2 text-[13px] leading-snug" style={{ color: colors.recYellow }}>
          {phase === 'sick' ? 'Du bist als krank eingetragen. Warte mit der Routine, bis du wieder gesund bist.' : 'Du bist als verletzt eingetragen. Lass Übungen weg, die die Stelle belasten.'}
        </p>
      )}
      <div className="mt-3 flex gap-2">
        <button type="button" onClick={() => (tick(), setPlay({ focus, steps: r.steps }))} className="flex min-h-12 flex-1 items-center justify-center gap-2 rounded-lg bg-text px-3 text-sm font-semibold text-bg active:opacity-80">
          <Play size={17} aria-hidden /> 15 Minuten starten
        </button>
        <button type="button" onClick={() => (tick(), setExtra(extra + 1))} className="grid min-h-12 w-14 shrink-0 place-items-center rounded-lg border border-line active:bg-line" aria-label="Andere Übungen">
          <Shuffle size={18} />
        </button>
      </div>
      {last && (
        <p className="mt-2 text-[13px] text-label">
          Zuletzt am {last.date.slice(8, 10)}.{last.date.slice(5, 7)}. · <span className="num">{month.length}</span>-mal in 4 Wochen
        </p>
      )}
      {(['mob', 'str', 'flex'] as Part[]).map((p) => (
        <div key={p} className="mt-4">
          <h3 className="label">
            {PART[p]}
            {p === 'str' ? ' · 2 Runden' : ''}
          </h3>
          <ul className="divide-y divide-line">
            {r[p].map((ex) => (
              <Row key={ex.id} ex={ex} />
            ))}
          </ul>
        </div>
      ))}
      <p className="mt-3 text-[13px] leading-snug text-label">
        Je Übung 40 Sekunden, 10 Sekunden zum Wechseln. Bei stechendem Schmerz aufhören; bleibt er länger, ärztlich abklären lassen. Quelle: {SOURCE[focus]}.
      </p>
      {play && (
        <StabiPlayer
          steps={play.steps}
          focus={play.focus}
          onClose={() => {
            setPlay(null)
            if (total === seed) return
            setSeed(total)
            setExtra(0)
          }}
        />
      )}
    </Card>
  )
}
