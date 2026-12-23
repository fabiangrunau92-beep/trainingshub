import { useState } from 'react'
import { BedDouble } from 'lucide-react'
import { hm } from '../lib/format'
import { tick } from '../lib/haptics'
import { useTonight } from '../lib/useTonight'
import { useSettings } from '../store/settingsStore'
import { colors } from '../theme/tokens'
import { toClock } from '../utils/sleepPlan'
import { useHealth } from '../store/healthStore'
import { Card } from './Card'
import { useShifts } from '../store/shiftStore'
import { KIND_LABEL, minOfDay, NAP_MIN, PREP_MIN } from '../utils/shifts'

const WD = ['So', 'Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa']
const norm = (m: number) => (m < 12 * 60 ? m + 1440 : m)

/**
 * Zeitleiste mit echter Uhrzeit (19–11 Uhr): ideale Bettzeit, spätestens, Aufstehen.
 * Optional die letzte gemessene Nacht (Health Connect) als dünner Balken darüber.
 */
export function SleepTimeline({ compact = false }: { compact?: boolean }) {
  const t = useTonight()
  const last = useHealth((s) => s.lastSleep)
  const [nowMin] = useState(() => {
    const n = new Date()
    return n.getHours() * 60 + n.getMinutes()
  })
  if (!t) return null
  const from = 19 * 60
  const to = 35 * 60
  const ideal = norm(t.b.bedMin)
  const latest = norm(t.b.latestMin)
  const wake = t.b.wakeMin + 1440
  const now = norm(nowMin)
  const pos = (m: number) => `${Math.max(0, Math.min(100, ((m - from) / (to - from)) * 100))}%`
  const ticks = [20, 22, 24, 26, 28, 30, 32, 34].map((h) => h * 60)
  const lastFrom = last ? norm(last.startMin) : null
  const lastTo = last ? norm(last.endMin) + (norm(last.endMin) < (lastFrom ?? 0) ? 1440 : 0) : null
  return (
    <div>
      {last && lastFrom != null && lastTo != null && !compact && (
        <div className="relative mb-1 h-1.5">
          <div className="absolute inset-y-0 rounded-sm bg-label/60" style={{ left: pos(lastFrom), width: `calc(${pos(lastTo)} - ${pos(lastFrom)})` }} title="letzte Nacht (gemessen)" />
        </div>
      )}
      <div className="relative h-9 overflow-hidden rounded-md bg-line/70">
        {t.b.paybackMin > 0 && <div className="absolute inset-y-0" style={{ left: pos(ideal), width: `calc(${pos(latest)} - ${pos(ideal)})`, background: `${colors.recGreen}55` }} title="Schuldabbau" />}
        <div className="absolute inset-y-0" style={{ left: pos(latest), width: `calc(${pos(wake)} - ${pos(latest)})`, background: `linear-gradient(90deg, ${colors.sleep}, ${colors.recGreen})` }} />
        {now > from && now < wake && <div className="absolute -inset-y-0 w-0.5 bg-white" style={{ left: pos(now) }} title="jetzt" />}
        <span className="absolute top-1/2 -translate-y-1/2 pl-1.5 text-[11px] font-semibold text-bg" style={{ left: pos(latest) }}>
          {hm(t.b.needMin * 60)} h
        </span>
      </div>
      <div className="relative mt-1 h-3.5 text-[10.5px] text-label">
        {ticks.map((m) => (
          <span key={m} className="num absolute -translate-x-1/2" style={{ left: pos(m) }}>
            {String((m / 60) % 24).padStart(2, '0')}
          </span>
        ))}
      </div>
      {!compact && (
        <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-label">
          <span className="flex items-center gap-1"><i className="inline-block h-2 w-3 rounded-sm" style={{ background: `${colors.recGreen}55` }} /> Schuldabbau</span>
          <span className="flex items-center gap-1"><i className="inline-block h-2 w-3 rounded-sm" style={{ background: colors.sleep }} /> Bedarf</span>
          {last && <span className="flex items-center gap-1"><i className="inline-block h-1.5 w-3 rounded-sm bg-label/60" /> letzte Nacht</span>}
          {now > from && now < wake && <span className="flex items-center gap-1"><i className="inline-block h-2 w-0.5 bg-white" /> jetzt</span>}
        </div>
      )}
    </div>
  )
}

/** Karte: ideale Bettzeit (mit Schuldabbau), spätestens, Aufstehen/Ausschlafen */
export function SleepPlanCard() {
  const t = useTonight()
  if (!t) return null
  const { b, wd } = t
  const debt = Math.max(0, -t.bank.balanceH)
  const { night, next, known, today } = t.shift
  if (night && today) return <NightCard t={t} />
  return (
    <Card title="Heute Nacht" action={<BedDouble size={14} className="text-label" aria-hidden />}>
      <div className="mb-3 grid grid-cols-3 gap-2 text-center">
        <div className="rounded-md bg-rec-green/10 py-1.5">
          <p className="text-[11px] text-label">Ideal ins Bett</p>
          <p className="num text-2xl text-rec-green">{toClock(b.bedMin)}</p>
        </div>
        <div className="rounded-md bg-line/50 py-1.5">
          <p className="text-[11px] text-label">Spätestens</p>
          <p className="num text-2xl">{toClock(b.latestMin)}</p>
        </div>
        <div className="rounded-md bg-line/50 py-1.5">
          <p className="text-[11px] text-label">{b.free ? `${WD[wd]} frei bis` : `Aufstehen ${WD[wd]}`}</p>
          <p className="num text-2xl">{toClock(b.wakeMin)}</p>
        </div>
      </div>
      <SleepTimeline />
      {known && (
        <p className="mt-3 text-[12.5px] leading-snug text-label">
          {next && !b.free ? (
            <>
              {KIND_LABEL[next.kind]} {WD[wd]} ab <b className="num text-text">{toClock(minOfDay(next.start))}</b> laut Kalender – Aufstehen {PREP_MIN} min vorher.
            </>
          ) : next ? (
            <>
              {KIND_LABEL[next.kind]} {WD[wd]} erst ab <b className="num text-text">{toClock(minOfDay(next.start))}</b> – du kannst normal ausschlafen.
            </>
          ) : (
            <>{WD[wd]} steht kein Dienst im Kalender – freier Morgen.</>
          )}
        </p>
      )}
      <p className="mt-3 border-l-2 border-rec-green/60 pl-2.5 text-[13px] leading-snug">
        {debt >= 0.25 ? (
          <>
            Schlafschuld <b className="num">{hm(debt * 3600)} h</b>
            {b.paybackMin > 0 && <> → heute <b>{b.paybackMin} min früher</b> als nötig ins Bett</>}
            {b.free && b.sleepInMin > 0 && <>, morgen bis zu <b>{b.sleepInMin} min</b> länger schlafen</>}
            . Mehr als 1 h Ausschlafen verschiebt deine innere Uhr – lieber über mehrere Nächte abbauen.
          </>
        ) : (
          <>Kein Defizit – halte die Zeiten möglichst gleich, auch am Wochenende. Regelmäßigkeit verbessert die Schlafqualität messbar.</>
        )}
      </p>
    </Card>
  )
}

type Tonight = NonNullable<ReturnType<typeof useTonight>>
/** Nachtdienst heute: Vorschlaf vorher, danach bald und dunkel schlafen */
function NightCard({ t }: { t: Tonight }) {
  const s = t.shift.today!
  const n = t.shift.night!
  return (
    <Card title="Nachtdienst heute" action={<BedDouble size={14} className="text-label" aria-hidden />}>
      <div className="mb-3 grid grid-cols-3 gap-2 text-center">
        <div className="rounded-md bg-line/50 py-1.5">
          <p className="text-[11px] text-label">Vorschlaf</p>
          <p className="num text-2xl">{toClock(n.napMin)}</p>
        </div>
        <div className="rounded-md bg-rec-green/10 py-1.5">
          <p className="text-[11px] text-label">Danach ins Bett</p>
          <p className="num text-2xl text-rec-green">{toClock(n.bedMin)}</p>
        </div>
        <div className="rounded-md bg-line/50 py-1.5">
          <p className="text-[11px] text-label">Schlafen bis</p>
          <p className="num text-2xl">{toClock(n.wakeMin)}</p>
        </div>
      </div>
      <p className="border-l-2 border-rec-green/60 pl-2.5 text-[13px] leading-snug">
        Dienst {toClock(minOfDay(s.start))} bis {toClock(minOfDay(s.end))} laut Kalender. Vor dem Dienst bis zu {NAP_MIN} min hinlegen, das hält nachts wacher. Nach dem Dienst
        direkt heim, Sonnenbrille auf dem Weg, Zimmer dunkel und kühl – dann {hm(n.needMin * 60)} h am Stück.
      </p>
    </Card>
  )
}

/** Einstellungen: übliche Aufstehzeit und freie Tage (ersetzt Weckzeiten je Tag) */
export function WakeSettings() {
  const wake = useSettings((s) => s.wake)
  const setAll = useSettings((s) => s.setWakeAll)
  const work = wake.find(Boolean) || '06:00'
  const free = [0, 1, 2, 3, 4, 5, 6].filter((d) => !wake[d])
  const cal = useShifts((s) => s.granted && s.shifts.length > 0)
  const apply = (time: string, freeDays: number[]) => setAll([0, 1, 2, 3, 4, 5, 6].map((d) => (freeDays.includes(d) ? '' : time)))
  return (
    <div className="space-y-2 px-3.5 py-3">
      <div className="flex items-center justify-between gap-3">
        <span>
          <span className="block text-[13px] font-medium">Normale Aufstehzeit</span>
          <span className="block text-[11.5px] text-label">an Arbeitstagen</span>
        </span>
        <input type="time" value={work} onChange={(e) => apply(e.target.value || '06:00', free)} className="num min-h-10 rounded-md border border-line bg-bg px-2 text-sm" aria-label="Normale Aufstehzeit" />
      </div>
      {cal && <p className="text-[11.5px] leading-snug text-label">Deine Dienste aus dem Kalender haben Vorrang: Aufstehzeit und freie Tage richten sich danach.</p>}
      <p className="text-[13px] font-medium">Freie Tage <span className="text-[11.5px] font-normal text-label">· hier schlägt die App die Ausschlafzeit vor</span></p>
      <div className="flex flex-wrap gap-1">
        {[1, 2, 3, 4, 5, 6, 0].map((d) => (
          <button key={d} type="button" onClick={() => (tick(), apply(work, free.includes(d) ? free.filter((x) => x !== d) : [...free, d]))} className={`min-h-9 min-w-10 rounded-md border px-2 text-xs font-semibold ${free.includes(d) ? 'border-text bg-text text-bg' : 'border-line text-label'}`} aria-pressed={free.includes(d)}>
            {WD[d]}
          </button>
        ))}
      </div>
    </div>
  )
}
