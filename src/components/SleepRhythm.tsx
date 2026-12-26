import { useMemo } from 'react'
import { isoDay } from '../api/intervals'
import { erasOf, useIntervals } from '../api/queries'
import { hm } from '../lib/format'
import { useHealth } from '../store/healthStore'
import { useShifts } from '../store/shiftStore'
import { useUi } from '../store/uiStore'
import { alpha, colors } from '../theme/tokens'
import { addDaysIso } from '../utils/biometricsEngine'
import { toClock } from '../utils/sleepPlan'
import { perfVerdict, sleepPerf, type SleepPerfRow } from '../utils/sleepPerf'
import { blocksOf, freeShift, groupOn, MIN_PAIRS, regularity, RHYTHM_LABEL, rhythmRows, type RhythmGroup, SRI_MEDIAN } from '../utils/sleepRhythm'
import { Card } from './Card'
import { Fold } from './Findings'

const WD = ['So', 'Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa']
const SHORT: Record<RhythmGroup, string> = { frueh: 'Früh', tag: 'Tag', spaet: 'Spät', nacht: 'Nacht', nach: 'Nacht', frei: 'frei' }
const TONE = { good: colors.recGreen, ok: colors.sleep, warn: colors.recYellow }
const TEXT = {
  good: 'Du schläfst zu sehr ähnlichen Zeiten.',
  ok: 'Deine Schlafzeiten schwanken etwas.',
  warn: 'Deine Schlafzeiten springen stark.',
}
const NIGHTS = 14
const AXIS = [0, 360, 720, 1080]

/** Regelmäßigkeit aus echten Schlafzeiten, Raster der letzten 14 Nächte, übliche Zeiten je Dienstart */
export function SleepRhythmCard() {
  const day = isoDay(useUi((s) => s.date))
  const openSettings = useUi((s) => s.setSettingsOpen)
  const sleeps = useHealth((s) => s.sleeps)
  const { shifts, to } = useShifts()
  const reg = useMemo(() => regularity(sleeps, day), [sleeps, day])
  const rows = useMemo(() => rhythmRows(sleeps, shifts, day, to), [sleeps, shifts, day, to])
  const grid = useMemo(() => {
    const by = new Map(sleeps.map((s) => [s.date, s]))
    const l = Array.from({ length: NIGHTS }, (_, i) => addDaysIso(day, i - NIGHTS + 1)).map((d) => ({ d, s: by.get(d) ?? null, g: groupOn(shifts, d, to) }))
    return l.slice(Math.max(0, l.findIndex((x) => x.s)))
  }, [sleeps, shifts, day, to])
  if (!grid.some((x) => x.s))
    return (
      <Card title="Schlafrhythmus">
        <p className="text-[13px] leading-snug text-label">Hier steht, wie regelmäßig du schläfst und wie sich deine Dienste auf die Schlafzeiten auswirken. Dafür braucht die App Uhrzeiten aus Health Connect, Intervals liefert nur die Dauer.</p>
        <button type="button" onClick={() => openSettings(true)} className="mt-3 min-h-10 rounded-md border border-line px-3 text-sm">
          Einstellungen öffnen
        </button>
        <p className="mt-1.5 text-[12px] text-label">Dort unter System bei Health Connect auf „Verbinden“ tippen.</p>
      </Card>
    )
  const jump = freeShift(rows)
  return (
    <Card title="Schlafrhythmus">
      {reg ? (
        <>
          <p className="num text-4xl leading-none" style={{ color: TONE[reg.tone] }}>
            {reg.score}
            <span className="ml-1.5 text-base text-label">von 100</span>
          </p>
          <p className="mt-1.5 text-[13px] leading-snug">{TEXT[reg.tone]}</p>
        </>
      ) : (
        <p className="text-[13px] leading-snug text-label">Für den Wert der Regelmäßigkeit braucht es {MIN_PAIRS + 1} Nächte in Folge mit Uhrzeiten oder mehrere kürzere Reihen.</p>
      )}
      {jump && Math.abs(jump.min) >= 30 && (
        <p className="mt-2 border-l-2 pl-2.5 text-[13px] leading-snug" style={{ borderColor: Math.abs(jump.min) >= 120 ? colors.recYellow : colors.sleep }}>
          An freien Tagen schläfst du {hm(Math.abs(jump.min) * 60)} h {jump.min > 0 ? 'später' : 'früher'} als vor einem {RHYTHM_LABEL[jump.group]}.{jump.min >= 120 ? ' Bis etwa eine Stunde verkraftet die innere Uhr gut.' : ''}
        </p>
      )}
      <div className="mt-3 space-y-1" role="img" aria-label="Schlafzeiten der letzten Nächte">
        {grid.map(({ d, s, g }) => (
          <div key={d} className="grid grid-cols-[3.25rem_1fr_2.75rem] items-center gap-2 text-[12px] text-label">
            <span className="whitespace-nowrap">{WD[new Date(d + 'T12:00:00Z').getUTCDay()]} {+d.slice(8, 10)}.</span>
            <span className="relative block h-3 overflow-hidden rounded-sm bg-line/50">
              {AXIS.slice(1).map((t) => (
                <span key={t} className="absolute inset-y-0 w-px bg-line" style={{ left: `${(t / 1440) * 100}%` }} />
              ))}
              {s && blocksOf(s).map(([a, b], i) => <span key={i} className="absolute inset-y-0 rounded-sm" style={{ left: `${(a / 1440) * 100}%`, width: `${((b - a) / 1440) * 100}%`, background: i ? alpha(colors.sleep, 55) : colors.sleep }} />)}
            </span>
            <span className="text-right">{g ? SHORT[g] : ''}</span>
          </div>
        ))}
        <div className="grid grid-cols-[3.25rem_1fr_2.75rem] gap-2 text-[12px] text-label" aria-hidden>
          <span />
          <span className="flex">
            {['18', '0', '6', '12'].map((t) => (
              <span key={t} className="flex-1">{t}</span>
            ))}
          </span>
          <span className="text-right">Uhr</span>
        </div>
      </div>
      {rows.length > 0 && (
        <table className="mt-3 w-full border-t border-line text-[13px]">
          <thead>
            <tr className="text-[12px] text-label">
              <th className="pb-1 pt-2.5 text-left font-normal">Dienst</th>
              <th className="pb-1 pt-2.5 text-right font-normal">ins Bett</th>
              <th className="pb-1 pt-2.5 text-right font-normal">wach</th>
              <th className="pb-1 pt-2.5 text-right font-normal">Schlaf</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {rows.map((r) => (
              <tr key={r.group}>
                <td className="py-1.5">{RHYTHM_LABEL[r.group]}</td>
                <td className="num py-1.5 text-right">{toClock(r.bedMin)}</td>
                <td className="num py-1.5 text-right">{toClock(r.wakeMin)}</td>
                <td className="num py-1.5 text-right">{hm(r.sleepMin * 60)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      <div className="mt-3">
        <Fold id="sri" title="So wird gerechnet">
          <p className="text-label">
            Die App prüft für jede Minute, ob du 24 Stunden später wieder im selben Zustand warst, also schlafend oder wach. 100 heißt jeden Tag genau gleich, 0 rein zufällig. {reg ? `Grundlage sind ${reg.pairs} Tagespaare der letzten vier Wochen. ` : ''}Bei rund 61.000 Menschen in einer britischen Studie lag die Mitte bei {SRI_MEDIAN}. Mit wechselnden Diensten ist ein niedrigerer Wert normal. Die Zeiten je Dienst sind mittlere Werte aus mindestens drei Nächten.
          </p>
        </Fold>
      </div>
    </Card>
  )
}

const pc = (x: number) => `${x >= 0 ? '+' : '−'}${Math.abs(x * 100).toFixed(1).replace('.', ',')} %`
const ROW: Record<SleepPerfRow['key'], string> = { night: 'Letzte Nacht kurz', three: 'Drei Nächte kurz' }

/** Leistung bei gleichem Puls nach kurzem und normalem Schlaf */
export function SleepPerfCard() {
  const day = isoDay(useUi((s) => s.date))
  const { data } = useIntervals()
  const rows = useMemo(() => (data ? sleepPerf(data.wellness, data.activities, erasOf(data), day) : []), [data, day])
  if (!rows.some((r) => r.short.n + r.rest.n > 0)) return null
  const known = rows.filter((r) => r.diff != null)
  return (
    <Card title="Schlaf und Leistung">
      {known.length > 0 && (
        <table className="mb-2.5 w-full text-[13px]">
          <thead>
            <tr className="text-[12px] text-label">
              <th className="py-1 text-left font-normal">Bei gleichem Puls</th>
              <th className="py-1 text-right font-normal">kurz</th>
              <th className="py-1 text-right font-normal">sonst</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {known.map((r) => (
              <tr key={r.key}>
                <td className="py-1.5">{ROW[r.key]}</td>
                <td className="num py-1.5 text-right" style={{ color: r.sure ? (r.diff! < 0 ? colors.recRed : colors.recGreen) : undefined }}>{pc(r.short.mean!)}</td>
                <td className="num py-1.5 text-right">{pc(r.rest.mean!)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      <p className="border-l-2 pl-2.5 text-[13px] leading-snug" style={{ borderColor: colors.sleep }}>{perfVerdict(rows)}</p>
      <div className="mt-3">
        <Fold id="sleepperf" title="So wird gerechnet">
          <p className="text-label">
            Verglichen wird, wie viel Watt oder Tempo du je Herzschlag schaffst, immer gegen deinen eigenen Wert der 42 Tage davor. Laufen, Rad drinnen und Rad draußen sind getrennt. Kurz heißt mindestens 30 Minuten weniger Schlaf als bei dir üblich. Es zählen Einheiten ab 20 Minuten aus einem Jahr{known[0] ? `: ${known[0].short.n} nach kurzen und ${known[0].rest.n} nach anderen Nächten` : ''}.
          </p>
        </Fold>
      </div>
    </Card>
  )
}
