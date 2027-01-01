import { useState } from 'react'
import { Minus, Plus } from 'lucide-react'
import { isoDay } from '../../api/intervals'
import { useBody, useIntervals } from '../../api/queries'
import { de1 } from '../../lib/format'
import { tick } from '../../lib/haptics'
import { useSettings } from '../../store/settingsStore'
import { useUi } from '../../store/uiStore'
import { colors } from '../../theme/tokens'
import { SPORT_RE } from '../../utils/sport'
import { lastIndoor, ownRides, POSITIONS, rideKmh, treadmill, type Position } from '../../utils/indoor'
import { paceS } from '../../utils/predict'
import { Card } from '../Card'
import { Segmented } from '../Segmented'

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v))
const dm = (iso: string) => `${iso.slice(8, 10)}.${iso.slice(5, 7)}.`
const pace = (kmh: number) => paceS(3600 / kmh)

/** Wert einstellen: Tasten für einzelne Schritte, Regler für große Sprünge */
function Dial({ label, value, unit, min, max, step, show, onChange }: { label: string; value: number; unit: string; min: number; max: number; step: number; show: string; onChange: (v: number) => void }) {
  const set = (v: number) => (tick(), onChange(clamp(Math.round(v / step) * step, min, max)))
  const btn = 'grid h-11 w-11 shrink-0 place-items-center rounded-md border border-line active:bg-line disabled:opacity-30'
  return (
    <div>
      <div className="flex items-center gap-2">
        <p className="min-w-0 flex-1 text-sm">{label}</p>
        <button type="button" className={btn} disabled={value <= min} onClick={() => set(value - step)} aria-label={`${label} verringern`}>
          <Minus size={16} />
        </button>
        <p className="num w-24 text-center text-xl whitespace-nowrap">
          {show} <span className="text-[13px] text-label">{unit}</span>
        </p>
        <button type="button" className={btn} disabled={value >= max} onClick={() => set(value + step)} aria-label={`${label} erhöhen`}>
          <Plus size={16} />
        </button>
      </div>
      <input type="range" min={min} max={max} step={step} value={value} onChange={(e) => onChange(Number(e.target.value))} aria-label={label} className="mt-1 h-8 w-full" style={{ accentColor: colors.strain }} />
    </div>
  )
}

function Line({ k, v, sub }: { k: string; v: string; sub?: string }) {
  return (
    <div className="flex items-baseline justify-between gap-3 py-2 text-sm">
      <span className="min-w-0">{k}</span>
      <span className="shrink-0 text-right">
        <span className="num text-base">{v}</span>
        {sub && <span className="num ml-2 text-[13px] text-label">{sub}</span>}
      </span>
    </div>
  )
}

/** Laufband: Tempo und Steigung → gleich anstrengendes Tempo draußen */
export function TreadmillCard() {
  const date = useUi((s) => s.date)
  const { data } = useIntervals()
  const b = useBody(date)
  const end = isoDay(date)
  const acts = data?.activities ?? []
  const last = lastIndoor(acts, 'run', end)
  const ref = last ?? acts.filter((a) => SPORT_RE.run.test(a.type) && a.date <= end && a.avgSpeed).sort((x, y) => y.start.localeCompare(x.start))[0]
  const preset = ref?.avgSpeed ? clamp(Math.round(ref.avgSpeed * 36) / 10, 7, 20) : 10
  const [own, setOwn] = useState<number | null>(null)
  const [grade, setGrade] = useState(1)
  const v = own ?? preset
  const kg = b?.weight ?? 75
  const r = treadmill(v, grade, kg)
  return (
    <Card title="Laufband in draußen umrechnen" info={<p>Gerechnet mit {de1(kg)} kg, ohne Wind{b?.weight == null ? ' (Gewicht fehlt, Annahme)' : ''}. Bei steilem Band ist das flache Tempo ein Vergleich des Aufwands, kein Tempo, das du sofort laufen kannst. Quellen: Minetti 2002, da Silva 2022.</p>}>
      <Dial label="Tempo" value={v} unit="km/h" min={7} max={20} step={0.1} show={de1(v)} onChange={(x) => setOwn(Math.round(x * 10) / 10)} />
      <Dial label="Steigung" value={grade} unit="%" min={0} max={15} step={0.5} show={de1(grade)} onChange={setGrade} />
      {own == null && ref && (
        <p className="text-[13px] text-label">
          Tempo aus deinem letzten {last ? 'Lauf auf dem Band' : 'Lauf'} am {dm(ref.date)}
        </p>
      )}
      <div className="mt-3 rounded-lg bg-line/40 p-3 text-center">
        <p className="text-[13px] text-label">Genauso anstrengend draußen, flach</p>
        <p className="num mt-0.5 text-4xl" style={{ color: colors.strain }}>
          {pace(r.flat)} <span className="text-base text-label">min/km</span>
        </p>
        <p className="num text-sm">{de1(r.flat)} km/h</p>
      </div>
      <div className="mt-1 divide-y divide-line">
        <Line k="Auf dem Band" v={`${pace(v)} min/km`} />
        {grade >= 2 && <Line k={`Draußen mit ${de1(grade)} % Anstieg`} v={`${pace(r.hill)} min/km`} />}
      </div>
      <p className="mt-2 text-sm leading-snug">
        Bei {de1(v)} km/h ersetzt eine Steigung von etwa <b className="num whitespace-nowrap">{de1(r.matchGrade)} %</b> den fehlenden Luftwiderstand. Die bekannte 1-%-Regel passt erst bei schnellem Tempo.
      </p>
    </Card>
  )
}

/** Rolle: Watt → Tempo draußen, dazu die eigenen Fahrten mit ähnlicher Leistung */
export function TrainerCard() {
  const date = useUi((s) => s.date)
  const { data } = useIntervals()
  const b = useBody(date)
  const bike = useSettings((s) => s.manual.bikeKg) ?? 9
  const end = isoDay(date)
  const acts = data?.activities ?? []
  const last = lastIndoor(acts, 'ride', end)
  const eftp = b?.eftp ?? b?.ftp ?? null
  const preset = clamp(Math.round((last?.avgWatts ?? (eftp ? eftp * 0.65 : 150)) / 5) * 5, 50, 400)
  const [own, setOwn] = useState<number | null>(null)
  const [pos, setPos] = useState<Position>('road')
  const w = own ?? preset
  const rider = b?.weight ?? 75
  const c = { kg: rider + bike, cda: POSITIONS.find((p) => p.v === pos)!.cda }
  const flat = rideKmh(w, c)
  const mine = ownRides(acts, w, end)
  const row = (kmh: number) => `${de1(kmh)} km/h`
  return (
    <Card title="Rolle in draußen umrechnen" info={<p>Gerechnet mit {de1(rider + bike)} kg für dich und das Rad, Asphalt{b?.weight == null ? ' (Gewicht fehlt, Annahme 75 kg)' : ''}. Das Tempo aus Trainings-Apps kann abweichen. Quelle: Martin 1998.</p>}>
      <Dial label="Leistung" value={w} unit="W" min={50} max={400} step={5} show={String(w)} onChange={setOwn} />
      {own == null && (last || eftp) && <p className="mb-2 text-[13px] text-label">{last ? `Durchschnitt deiner letzten Fahrt auf der Rolle am ${dm(last.date)}` : 'Lockeres Tempo, 65 % deiner Schwellenleistung'}</p>}
      <Segmented label="Sitzposition" value={pos} options={POSITIONS.map(({ v, t }) => ({ v, t }))} onChange={setPos} />
      <div className="mt-3 rounded-lg bg-line/40 p-3 text-center">
        <p className="text-[13px] text-label">Draußen flach, windstill</p>
        <p className="num mt-0.5 text-4xl" style={{ color: colors.strain }}>
          {de1(flat)} <span className="text-base text-label">km/h</span>
        </p>
      </div>
      <div className="mt-1 divide-y divide-line">
        <Line k="Gegenwind 15 km/h" v={row(rideKmh(w, { ...c, windKmh: 15 }))} />
        <Line k="Anstieg 3 %" v={row(rideKmh(w, { ...c, gradePct: 3 }))} />
        <Line k="Anstieg 8 %" v={row(rideKmh(w, { ...c, gradePct: 8 }))} />
        {mine && <Line k={`Deine ${mine.n} Fahrten draußen mit ähnlicher Leistung`} v={row(mine.kmh)} />}
      </div>
      <p className="mt-2 text-sm leading-snug">
        {mine
          ? mine.kmh < flat - 0.5
            ? `Auf echten Strecken bist du ${de1(flat - mine.kmh)} km/h langsamer als gerechnet. Kurven, Ampeln, Wind und Höhenmeter kosten Tempo.`
            : mine.kmh > flat + 0.5
              ? `Auf echten Strecken bist du ${de1(mine.kmh - flat)} km/h schneller als gerechnet. Rückenwind, Windschatten, Gefälle oder eine flachere Haltung können das erklären.`
              : 'Die Rechnung passt gut zu deinen echten Fahrten.'
          : 'Der Wert gilt für gleichmäßiges Fahren. Kurven, Ampeln, Wind und Höhenmeter drücken den Schnitt draußen.'}
      </p>
    </Card>
  )
}
