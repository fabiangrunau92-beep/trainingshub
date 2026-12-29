// oxlint-disable react/only-export-components -- Komponenten + zugehörige Helfer
import { useMinute } from '../../lib/clock'
import { useHasFloors } from './HcCard'
import { useMemo, useState } from 'react'
import { Coffee, Footprints, Undo2 } from 'lucide-react'
import { isoDay } from '../../api/intervals'
import { useDaily, useGear, useIntervals, useWellnessDay } from '../../api/queries'
import { de1 } from '../../lib/format'
import { tick } from '../../lib/haptics'
import { useTonight } from '../../lib/useTonight'
import { useSettings } from '../../store/settingsStore'
import { useSmart, type FieldMetric } from '../../store/smartStore'
import { useUi } from '../../store/uiStore'
import { colors, ui } from '../../theme/tokens'
import { addDaysIso, type WellnessDay } from '../../utils/biometricsEngine'
import { pearson } from '../../utils/drivers'
import { mixed } from '../../utils/eras'
import { CAF_HALF_H, CAF_SLEEP_MG, caffeineAt, changes, durability, lastCoffeeBefore, type AcwrZone } from '../../utils/science'
import { Card } from '../Card'
import { Sheet } from '../Sheet'
import { useAcwr, useCommute } from './smartHooks'

const d2 = (v: number) => v.toFixed(2).replace('.', ',')
const int = (v: number) => Math.round(v).toLocaleString('de-DE')
export const ACWR_COLOR: Record<AcwrZone, string> = { low: colors.label, sweet: colors.recGreen, high: colors.recYellow, danger: colors.danger, restart: colors.strain }
export const ACWR_TEXT: Record<AcwrZone, string> = { low: 'weniger als sonst', sweet: 'wie gewohnt', high: 'erhöht', danger: 'stark gestiegen', restart: 'Wiedereinstieg' }

/* ------------------------------ Belastungsampel (Warnsignal, keine Verletzungsprognose) ------------------------------ */
export function Ampel({ zone, size = 12 }: { zone: AcwrZone | null; size?: number }) {
  const on = (z: AcwrZone[]) => zone != null && z.includes(zone)
  const L = [
    [colors.danger, on(['danger'])],
    [colors.recYellow, on(['high'])],
    [colors.recGreen, on(['sweet', 'low', 'restart'])],
  ] as const
  return (
    <span className="inline-flex flex-col gap-[3px] rounded-[4px] bg-black/60 p-[3px]" aria-label={zone ? ACWR_TEXT[zone] : 'keine Daten'}>
      {L.map(([c, a], i) => (
        <span key={i} className="block rounded-full" style={{ width: size, height: size, background: a ? c : colors.line, boxShadow: a ? `0 0 8px ${c}` : undefined }} />
      ))}
    </span>
  )
}

export function AcwrTile() {
  const a = useAcwr()
  const rows = useDaily(useUi((s) => s.date), 8)
  const ramp = rows.length === 8 && rows[7].ctl != null && rows[0].ctl != null ? rows[7].ctl - rows[0].ctl : null
  return (
    <div className="card flex h-full items-center gap-3 p-3.5">
      <Ampel zone={a?.zone ?? null} />
      <div className="min-w-0">
        <p className="label">Belastungsampel</p>
        <p className="num text-xl" style={{ color: a ? ACWR_COLOR[a.zone] : colors.label }}>{a ? d2(a.ratio) : '–'}</p>
        <p className="text-[12px] leading-snug text-label">
          {a ? ACWR_TEXT[a.zone] : '28 Tage nötig'} · letzte Woche zu deinem Gewohnten
          {ramp != null && <> · Fitness {ramp >= 0 ? '+' : ''}{de1(ramp)} pro Woche</>}
        </p>
      </div>
    </div>
  )
}

/* ------------------------------ Koffein-Uhr ------------------------------ */
export function CaffeineTile() {
  const doses = useSmart((s) => s.caffeine)
  const add = useSmart((s) => s.addCoffee)
  const undo = useSmart((s) => s.undoCoffee)
  const t = useTonight()
  const cut = useSettings((s) => s.manual.caffeineCut)
  // ein eben eingetragener Kaffee zählt sofort
  const now = Math.max(useMinute(), doses.at(-1)?.t ?? 0)
  const r = useMemo(() => {
    const d = new Date(now)
    d.setHours(0, 0, 0, 0)
    const bedMin = t?.b.bedMin ?? 22 * 60 + 30
    let bed = d.getTime() + bedMin * 60000
    if (bed < now - 3 * 3600000) bed += 86400000
    if (t?.bedAt) bed = t.bedAt
    // eigene Grenze aus den Einstellungen; vor einem Nachtdienst passt sie nicht
    const [h, min] = (cut ?? '').split(':').map(Number)
    const cutAt = cut && !t?.bedAt ? new Date(d).setHours(h, min) : Infinity
    return { level: caffeineAt(doses, now), atBed: caffeineAt(doses, bed), last: Math.min(lastCoffeeBefore(bed, 80, doses), cutAt), bed }
  }, [doses, now, t, cut])
  const ok = r.atBed < CAF_SLEEP_MG
  const lastClock = new Date(r.last)
  const lastTxt = r.last < now ? 'heute keinen mehr' : `bis ${String(lastClock.getHours()).padStart(2, '0')}:${String(lastClock.getMinutes()).padStart(2, '0')}`
  return (
    <div className="card h-full p-3.5">
      <div className="flex items-start justify-between gap-2">
        <div>
          <p className="label">Koffein</p>
          <p className="num text-xl">{int(r.level)} mg</p>
          <p className="text-[12px] leading-snug text-label">
            zur Bettzeit <span style={{ color: ok ? colors.recGreen : colors.recYellow }}>{int(r.atBed)} mg</span> · nächster Kaffee {lastTxt}
          </p>
        </div>
        <div className="flex shrink-0 gap-1">
          {doses.length > 0 && (
            <button type="button" aria-label="Letzten Kaffee entfernen" onClick={() => (tick(), undo())} className="grid size-10 place-items-center rounded-md border border-line text-label">
              <Undo2 size={16} />
            </button>
          )}
          <button type="button" onClick={() => (tick(), add(80))} className="flex h-10 items-center gap-1 rounded-md px-3 text-sm font-semibold text-white" style={{ background: '#8B5E3C' }}>
            <Coffee size={16} /> +1
          </button>
        </div>
      </div>
      <p className="mt-1 text-[12px] text-label">80 mg je Tasse · Halbwertszeit {CAF_HALF_H} h · Ziel &lt; {CAF_SLEEP_MG} mg zur Bettzeit</p>
    </div>
  )
}

/* ------------------------------ Pendeln zu Fuß ------------------------------ */
const MON = ['J', 'F', 'M', 'A', 'M', 'J', 'J', 'A', 'S', 'O', 'N', 'D']
function commuteLine(km: number, streak: number, week: number): string {
  if (streak >= 5) return `${streak} Arbeitstage in Folge zu Fuß. Der Roller staubt ein, du nicht.`
  if (week >= 3) return 'Diese Woche schon oft gelaufen statt gerollt. Das sind geschenkte Grundlagenkilometer.'
  if (km >= 100) return `${int(km)} km zur Arbeit gelaufen in diesem Jahr, ganz nebenbei.`
  if (km > 0) return 'Jeder Fußweg zählt: lockere Zone-1-Minuten, die der Erholung kaum schaden.'
  return 'Lauf mal zur Arbeit: Markier die Einheit in Intervals als „Commute“ oder trag deinen Arbeitsweg in den Einstellungen ein.'
}
export function CommuteCard() {
  const c = useCommute()
  const km = useSettings((s) => s.manual.commuteKm)
  if (!c) return null
  const max = Math.max(1, ...c.months)
  const mNow = new Date().getMonth()
  return (
    <Card title="Pendeln zu Fuß">
      <div className="grid grid-cols-3 gap-2 text-center">
        <div><p className="num text-lg">{de1(c.week.km)}</p><p className="text-[12px] text-label">km diese Woche</p></div>
        <div><p className="num text-lg">{int(c.year.km)}</p><p className="text-[12px] text-label">km {new Date().getFullYear()}</p></div>
        <div><p className="num text-lg">{int(c.year.min / 60)} h</p><p className="text-[12px] text-label">{c.year.n} Wege</p></div>
      </div>
      <div className="mt-3 flex h-12 items-end gap-1" aria-label="Kilometer je Monat">
        {c.months.map((v, i) => (
          <div key={i} className="flex flex-1 flex-col items-center gap-0.5">
            <div className="w-full rounded-t-[2px]" style={{ height: `${Math.max(2, (v / max) * 36)}px`, background: i === mNow ? colors.recGreen : 'var(--color-line)' }} />
            <span className="text-[9.5px] text-label">{MON[i]}</span>
          </div>
        ))}
      </div>
      <p className="mt-2 flex gap-2 text-[13px] leading-snug"><Footprints size={16} className="mt-0.5 shrink-0" style={{ color: colors.recGreen }} />{commuteLine(c.year.km, c.streak, c.week.n)}</p>
      <p className="mt-1 text-[12px] text-label">
        {c.year.kcal > 0 && <>{int(c.year.kcal)} kcal · </>}≈ {de1(c.co2Kg)} kg CO₂ gegenüber eigenem E-Roller gespart (grob, 42 g/km, ITF 2024)
        {!km && ' · Arbeitsweg in Einstellungen → Leistung eintragen'}
      </p>
    </Card>
  )
}

/* ------------------------------ Ausrüstung ------------------------------ */
export function defaultLife(type: string, name: string): number | null {
  const t = `${type} ${name}`.toLowerCase()
  if (/shoe|schuh/.test(t)) return 700
  if (/chain|kette/.test(t)) return 3000
  if (/tyre|tire|reifen|mantel/.test(t)) return 4000
  if (/cassette|kassette|ritzel/.test(t)) return 10000
  if (/pad|bremsbel/.test(t)) return 2500
  return null
}
export function GearCard() {
  const { data, isError } = useGear()
  const life = useSmart((s) => s.gearLife)
  const setLife = useSmart((s) => s.setGearLife)
  const [edit, setEdit] = useState<string | null>(null)
  const list = (data ?? []).filter((g) => !g.retired)
  return (
    <Card title="Ausrüstung">
      {isError && <p className="text-sm text-label">Ausrüstung konnte nicht geladen werden.</p>}
      {!isError && !list.length && <p className="text-sm text-label">Keine aktive Ausrüstung in Intervals. Lege Schuhe und Räder dort an, dann zählt die App die Kilometer.</p>}
      <ul className="space-y-2.5">
        {list.map((g) => {
          const lim = life[g.id] ?? g.limitKm ?? defaultLife(g.type, g.name)
          const p = lim ? Math.min(1, g.km / lim) : null
          const col = p == null ? colors.strain : p > 0.9 ? colors.danger : p > 0.75 ? colors.recYellow : colors.recGreen
          return (
            <li key={g.id}>
              <button type="button" className="w-full text-left" onClick={() => setEdit(g.id)}>
                <div className="flex items-baseline justify-between gap-2">
                  <span className="truncate text-sm font-semibold">{g.name}</span>
                  <span className="num shrink-0 text-sm">{int(g.km)}{lim ? ` / ${int(lim)}` : ''} km</span>
                </div>
                {p != null && (
                  <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-line">
                    <div className="h-full rounded-full" style={{ width: `${p * 100}%`, background: col }} />
                  </div>
                )}
                <p className="mt-0.5 text-[12px] text-label">
                  {p != null ? (p >= 1 ? 'Lebensdauer erreicht – austauschen' : `noch ≈ ${int(lim! - g.km)} km`) : 'Lebensdauer antippen zum Festlegen'}
                  {g.hours != null && ` · ${int(g.hours)} h`}
                </p>
              </button>
            </li>
          )
        })}
      </ul>
      <Sheet open={!!edit} onClose={() => setEdit(null)} title="Lebensdauer (km)">
        <div className="flex flex-wrap gap-2 p-1">
          {[300, 500, 700, 800, 1000, 2500, 3000, 4000, 6000, 10000].map((k) => (
            <button key={k} type="button" className="rounded-md border border-line px-3 py-2 text-sm" onClick={() => (edit && setLife(edit, k), setEdit(null))}>
              {int(k)} km
            </button>
          ))}
        </div>
        <p className="px-1 pt-2 text-[12px] text-label">Laufschuhe: 500–800 km je nach Dämpfung und Gewicht. Kette ~3.000 km.</p>
      </Sheet>
    </Card>
  )
}

/* ------------------------------ Befinden (Stress, Stimmung …) ------------------------------ */
const FEEL: { k: keyof WellnessDay; t: string; inv: boolean }[] = [
  { k: 'stress', t: 'Stress', inv: true },
  { k: 'fatigue', t: 'Müdigkeit', inv: true },
  { k: 'soreness', t: 'Muskelkater', inv: true },
  { k: 'mood', t: 'Stimmung', inv: false },
  { k: 'motivation', t: 'Motivation', inv: false },
]
/** Intervals-Skala 1 (gut) … 4 (schlecht) bzw. bei Stimmung/Motivation 1 = sehr gut */
const feelCol = (v: number | null | undefined) => (v == null ? 'var(--color-line)' : v <= 1 ? colors.recGreen : v <= 2 ? ui('#8FCB76') : v <= 3 ? colors.recYellow : colors.danger)
export function FeelCard() {
  const { data } = useIntervals()
  const end = isoDay(useUi((s) => s.date))
  const r = useMemo(() => {
    if (!data) return null
    const by = new Map(data.wellness.map((w) => [w.date, w]))
    const days = Array.from({ length: 14 }, (_, i) => addDaysIso(end, i - 13))
    const rows = days.map((d) => by.get(d) ?? null)
    const any = rows.some((w) => w && FEEL.some((f) => w[f.k] != null))
    // Zusammenhang Stress ↔ HRV über 90 Tage
    const x: number[] = []
    const y: number[] = []
    for (let i = 0; i < 90; i++) {
      const w = by.get(addDaysIso(end, -i))
      if (w?.stress != null && w.hrv != null) (x.push(w.stress), y.push(w.hrv))
    }
    return { days, rows, any, rStress: x.length >= 10 ? pearson(x, y) : null, n: x.length }
  }, [data, end])
  if (!r) return null
  return (
    <Card title="Befinden · 14 Tage">
      {!r.any ? (
        <p className="text-sm text-label">Noch keine Angaben zu Stress, Stimmung oder Muskelkater. Trag sie über ＋ ein – die Werte gehen auch an Intervals.</p>
      ) : (
        <div className="space-y-1">
          {FEEL.map((f) => (
            <div key={f.k} className="flex items-center gap-2">
              <span className="w-24 shrink-0 text-[12px] text-label">{f.t}</span>
              <div className="flex flex-1 gap-[3px]">
                {r.rows.map((w, i) => (
                  <span key={i} className="h-4 flex-1 rounded-[2px]" style={{ background: feelCol(w?.[f.k] as number | null) }} title={r.days[i]} />
                ))}
              </div>
            </div>
          ))}
        </div>
      )}
      {r.rStress != null && Math.abs(r.rStress) >= 0.2 && (
        <p className="mt-2 text-[12.5px] leading-snug">
          {r.rStress < 0 ? 'An stressigen Tagen ist deine HRV messbar niedriger' : 'Stress und HRV hängen bei dir kaum zusammen'} (r = {d2(r.rStress)}, {r.n} Tage).
        </p>
      )}
    </Card>
  )
}

/* ------------------------------ Freie Datenfelder ------------------------------ */
interface FieldDef {
  t: string
  unit: string
  get: (w: WellnessDay | null, x: Extra) => number | null
  fmt?: (v: number) => string
}
interface Extra {
  acwr: number | null
  kmWeek: number
  hoursWeek: number
  recovery: number | null
  strain: number | null
  load: number | null
  floors: number | null
}
export const FIELDS: Record<FieldMetric, FieldDef> = {
  hrv: { t: 'HRV', unit: 'ms', get: (w) => w?.hrv ?? null },
  rhr: { t: 'Ruhepuls', unit: 'bpm', get: (w) => w?.restingHR ?? null },
  recovery: { t: 'Erholung', unit: '%', get: (_, x) => x.recovery },
  sleepH: { t: 'Schlaf', unit: 'h', get: (w) => (w?.sleepSecs != null ? w.sleepSecs / 3600 : null), fmt: de1 },
  sleepScore: { t: 'Schlafwert', unit: '', get: (w) => w?.sleepScore ?? null },
  strain: { t: 'Belastung', unit: '', get: (_, x) => x.strain, fmt: de1 },
  load: { t: 'Last heute', unit: '', get: (_, x) => x.load },
  steps: { t: 'Schritte', unit: '', get: (w) => w?.steps ?? null, fmt: int },
  floors: { t: 'Etagen', unit: '', get: (_, x) => x.floors, fmt: int },
  weight: { t: 'Gewicht', unit: 'kg', get: (w) => w?.weight ?? null, fmt: de1 },
  ctl: { t: 'Fitness', unit: '', get: (w) => w?.ctl ?? null },
  atl: { t: 'Ermüdung', unit: '', get: (w) => w?.atl ?? null },
  tsb: { t: 'Form', unit: '', get: (w) => (w?.ctl != null && w.atl != null ? w.ctl - w.atl : null) },
  stress: { t: 'Stress', unit: '/4', get: (w) => w?.stress ?? null },
  mood: { t: 'Stimmung', unit: '/4', get: (w) => w?.mood ?? null },
  fatigue: { t: 'Müdigkeit', unit: '/4', get: (w) => w?.fatigue ?? null },
  soreness: { t: 'Muskelkater', unit: '/4', get: (w) => w?.soreness ?? null },
  motivation: { t: 'Motivation', unit: '/4', get: (w) => w?.motivation ?? null },
  spO2: { t: 'SpO2', unit: '%', get: (w) => w?.spO2 ?? null },
  respiration: { t: 'Atmung', unit: '/min', get: (w) => w?.respiration ?? null, fmt: de1 },
  vo2max: { t: 'VO2max', unit: '', get: (w) => w?.vo2max ?? null, fmt: de1 },
  bodyFat: { t: 'Körperfett', unit: '%', get: (w) => w?.bodyFat ?? null, fmt: de1 },
  kcalConsumed: { t: 'Gegessen', unit: 'kcal', get: (w) => w?.kcalConsumed ?? null, fmt: int },
  systolic: { t: 'Blutdruck sys.', unit: 'mmHg', get: (w) => w?.systolic ?? null },
  avgSleepingHR: { t: 'Schlafpuls', unit: 'bpm', get: (w) => w?.avgSleepingHR ?? null },
  acwr: { t: 'Akut:Chron.', unit: '', get: (_, x) => x.acwr, fmt: d2 },
  kmWeek: { t: 'km 7 Tage', unit: 'km', get: (_, x) => x.kmWeek, fmt: de1 },
  hoursWeek: { t: 'Stunden 7 Tage', unit: 'h', get: (_, x) => x.hoursWeek, fmt: de1 },
  eftp: { t: 'eFTP', unit: 'W', get: (w) => w?.eftp ?? null },
  rampRate: { t: 'Fitness-Anstieg', unit: '/Wo.', get: (w) => w?.rampRate ?? null, fmt: de1 },
}

function useExtra(): Extra {
  const date = useUi((s) => s.date)
  const { data } = useIntervals()
  const a = useAcwr()
  const rows = useDaily(date, 1)
  const end = isoDay(date)
  return useMemo(() => {
    const from = addDaysIso(end, -6)
    const acts = (data?.activities ?? []).filter((x) => x.date >= from && x.date <= end)
    return {
      acwr: a?.ratio ?? null,
      kmWeek: acts.reduce((s, x) => s + (x.distanceM ?? 0) / 1000, 0),
      hoursWeek: acts.reduce((s, x) => s + (x.durationSec ?? 0) / 3600, 0),
      recovery: rows[0]?.recovery ?? null,
      strain: rows[0]?.strain ?? null,
      load: rows[0]?.load ?? null,
      floors: rows[0]?.floors ?? null,
    }
  }, [data, a, rows, end])
}

export function FieldTile({ slot }: { slot: string }) {
  const m = useSmart((s) => s.fields[slot] ?? 'hrv')
  const set = useSmart((s) => s.setField)
  const w = useWellnessDay(useUi((s) => s.date))
  const x = useExtra()
  const hasFloors = useHasFloors()
  const [open, setOpen] = useState(false)
  const f = FIELDS[m]
  const v = f.get(w, x)
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className="card block h-full w-full p-3.5 text-left">
        <p className="label">{f.t}</p>
        <p className="num text-xl">
          {v == null ? '–' : (f.fmt ?? int)(v)}
          {v != null && f.unit && <span className="ml-0.5 text-sm text-label">{f.unit}</span>}
        </p>
        <p className="text-[12px] text-label">antippen zum Ändern</p>
      </button>
      <Sheet open={open} onClose={() => setOpen(false)} title="Datenfeld wählen">
        <div className="grid grid-cols-2 gap-1.5 p-1">
          {(Object.keys(FIELDS) as FieldMetric[]).filter((k) => k !== 'floors' || k === m || hasFloors).map((k) => (
            <button key={k} type="button" onClick={() => (tick(), set(slot, k), setOpen(false))} className={`min-h-11 rounded-md border px-2.5 py-2 text-left text-sm ${k === m ? 'border-[var(--color-text)] bg-line' : 'border-line'}`}>
              {FIELDS[k].t}
            </button>
          ))}
        </div>
      </Sheet>
    </>
  )
}

/* ------------------------------ Durchhaltevermögen ------------------------------ */
export function DurabilityCard() {
  const { data } = useIntervals()
  const end = isoDay(useUi((s) => s.date))
  const r = useMemo(() => (data ? durability(data.activities, end) : null), [data, end])
  if (!r) return null
  const col = r.rating === 'gut' ? colors.recGreen : r.rating === 'mittel' ? colors.recYellow : colors.danger
  const max = Math.max(10, ...r.list.map((x) => Math.abs(x.dec)))
  return (
    <Card title="Durchhaltevermögen">
      <div className="flex items-baseline gap-2">
        <p className="num text-2xl" style={{ color: col }}>{de1(r.median)} %</p>
        <p className="text-[12.5px] text-label">Puls-Entkopplung, Median der letzten {r.n} Einheiten ≥ 90 min</p>
      </div>
      <div className="mt-2 space-y-1">
        {r.list.map((x) => (
          <div key={x.date + x.dec} className="flex items-center gap-2 text-[12px]">
            <span className="w-12 shrink-0 text-label">{x.date.slice(8, 10)}.{x.date.slice(5, 7)}.</span>
            <div className="h-2 flex-1 overflow-hidden rounded-full bg-line">
              <div className="h-full rounded-full" style={{ width: `${(Math.abs(x.dec) / max) * 100}%`, background: Math.abs(x.dec) < 5 ? colors.recGreen : Math.abs(x.dec) < 8 ? colors.recYellow : colors.danger }} />
            </div>
            <span className="num w-20 shrink-0 text-right">{de1(x.dec)} % · {x.min}′</span>
          </div>
        ))}
      </div>
      <p className="mt-2 text-[12.5px] leading-snug">
        {r.rating === 'gut' ? 'Dein Puls bleibt auch spät stabil – starke aerobe Basis.' : r.rating === 'mittel' ? 'In der zweiten Hälfte driftet der Puls. Mehr lange, lockere Einheiten (Zone 2) helfen.' : 'Deutliche Drift: lange Einheiten ruhiger beginnen, verpflegen und regelmäßiger lang trainieren.'}
        {r.prevMedian != null && ` Vorher: ${de1(r.prevMedian)} % ${r.median < r.prevMedian ? '▲ besser' : '▼ schlechter'}.`}
      </p>
      <p className="mt-1 text-[12px] text-label">Entkopplung aus Intervals · &lt; 5 % gut (Friel), Maunder 2021</p>
    </Card>
  )
}

/* ------------------------------ Was hat sich geändert (28 vs. 28 Tage) ------------------------------ */
const TIP: Record<string, [string, string]> = {
  hrv: ['HRV steigt – Anpassung läuft.', 'HRV sinkt: Schlaf und Intensität prüfen.'],
  rhr: ['Ruhepuls sinkt – Herz wird ökonomischer.', 'Ruhepuls steigt: Erholung oder Infekt?'],
  sleep: ['Mehr Schlaf – gut für die Erholung.', 'Weniger Schlaf: Eine feste Bettzeit hilft.'],
  load: ['Mehr Trainingslast.', 'Weniger Last – gewollt?'],
  ctl: ['Fitness wächst.', 'Fitness sinkt.'],
  steps: ['Mehr Alltagsbewegung.', 'Weniger Schritte – Fußwege einbauen.'],
  weight: ['Gewicht steigt.', 'Gewicht sinkt.'],
  stress: ['Mehr Stress angegeben.', 'Weniger Stress.'],
}
export function ChangesCard() {
  const rows = useDaily(useUi((s) => s.date), 56)
  const list = useMemo(() => {
    if (rows.length < 56) return []
    const a = rows.slice(28)
    const b = rows.slice(0, 28)
    const av = (l: typeof rows, f: (r: (typeof rows)[number]) => number | null) => {
      const v = l.map(f).filter((x): x is number => x != null)
      return v.length >= 5 ? v.reduce((s, x) => s + x, 0) / v.length : null
    }
    return changes([
      { key: 'hrv', label: 'HRV', now: av(a, (r) => r.hrv), prev: av(b, (r) => r.hrv), better: 'up', other: mixed(rows, (r) => r.hrv) },
      { key: 'rhr', label: 'Ruhepuls', now: av(a, (r) => r.rhr), prev: av(b, (r) => r.rhr), better: 'down', minPct: 2, other: mixed(rows, (r) => r.rhr) },
      { key: 'sleep', label: 'Schlaf', now: av(a, (r) => r.sleepH), prev: av(b, (r) => r.sleepH), better: 'up', other: mixed(rows, (r) => r.sleepH) },
      { key: 'load', label: 'Trainingslast', now: av(a, (r) => r.load), prev: av(b, (r) => r.load), better: null, minPct: 10 },
      { key: 'ctl', label: 'Fitness (CTL)', now: a.at(-1)?.ctl ?? null, prev: b.at(-1)?.ctl ?? null, better: 'up' },
      { key: 'steps', label: 'Schritte', now: av(a, (r) => r.steps), prev: av(b, (r) => r.steps), better: 'up', minPct: 8, other: mixed(rows, (r) => r.steps) },
      { key: 'weight', label: 'Gewicht', now: av(a, (r) => r.weight), prev: av(b, (r) => r.weight), better: null, minPct: 1 },
    ]).slice(0, 5)
  }, [rows])
  if (!list.length) return null
  return (
    <Card title="Was hat sich geändert · 4 Wochen">
      <ul className="space-y-2">
        {list.map((c) => {
          const col = c.good == null ? colors.strain : c.good ? colors.recGreen : colors.recYellow
          const tip = c.other ? 'Vorher mit einer anderen Uhr gemessen, deshalb nur grob vergleichbar.' : TIP[c.key]?.[c.delta > 0 ? (c.key === 'rhr' ? 1 : 0) : c.key === 'rhr' ? 0 : 1]
          return (
            <li key={c.key} className="flex gap-2.5">
              <span className="num w-14 shrink-0 text-right text-sm font-bold" style={{ color: col }}>
                {c.delta > 0 ? '▲' : '▼'} {Math.abs(Math.round(c.pct))} %
              </span>
              <span className="text-[13px] leading-snug">
                <b>{c.label}</b> {Math.abs(c.now) >= 100 ? int(c.prev) : de1(c.prev)} → {Math.abs(c.now) >= 100 ? int(c.now) : de1(c.now)}
                {tip && <span className="block text-label">{tip}</span>}
              </span>
            </li>
          )
        })}
      </ul>
    </Card>
  )
}


