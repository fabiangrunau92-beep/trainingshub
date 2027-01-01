import { AllLink } from '../components/AllLink'
import { go, type Goal } from '../lib/go'
import { motion, useReducedMotion } from 'framer-motion'
import { ChevronDown } from 'lucide-react'
import { useState } from 'react'
import { useBody, useHealthspan } from '../api/queries'
import { healthspanUncertainty } from '../utils/healthspan'
import { InfoLine } from '../components/Info'
import { Card } from '../components/Card'
import { CountUp } from '../components/CountUp'
import { AgeBadge, Aurora } from '../components/Illustrations'
import { de1 } from '../lib/format'
import { tick } from '../lib/haptics'
import { useUi } from '../store/uiStore'
import { alpha, colors, fadeX, ui } from '../theme/tokens'
import { neutral, type HealthspanInputs, type MetricKey, type Sex } from '../utils/healthspan'

type Tone = 'bad' | 'warn' | 'good' | 'max'
const TONE: Record<Tone, string> = { bad: colors.recRed, warn: colors.recYellow, good: colors.recGreen, max: ui('#5b8f6e') }

interface Zone {
  to: number
  tone: Tone
  label: string
}

interface Meta {
  key: MetricKey
  name: string
  unit: string
  fmt: (v: number) => string
  min: number
  max: number
  zones: Zone[] // aufsteigend, letzte Zone endet bei max
  about: string
}

const int = (v: number) => Math.round(v).toLocaleString('de-DE')

function metas(age: number, sex: Sex): Meta[] {
  const n = (k: MetricKey) => neutral(k, age, sex)
  return [
    { key: 'sleep', name: 'Schlafdauer', unit: 'h/Nacht', fmt: de1, min: 4, max: 11, zones: [{ to: 6, tone: 'bad', label: 'zu wenig' }, { to: 7, tone: 'warn', label: 'knapp' }, { to: 9, tone: 'good', label: 'genau richtig' }, { to: 11, tone: 'max', label: 'viel' }], about: 'Zu kurzer Schlaf ging in einer großen Auswertung mit rund 12 % höherer Sterblichkeit einher. 7–9 Stunden sind optimal, mit kleinem Bonus um 7,5–8 h. Mehr als 9 Stunden wird nicht bestraft.' },
    { key: 'consistency', name: 'Schlafkonsistenz', unit: '%', fmt: int, min: 30, max: 100, zones: [{ to: 55, tone: 'bad', label: 'unregelmäßig' }, { to: 70, tone: 'warn', label: 'schwankend' }, { to: 100, tone: 'good', label: 'regelmäßig' }], about: 'Wie gleichmäßig du schläfst, verglichen mit den 4 Nächten davor. Neutral bei 70 %. Verglichen wird die Schlafdauer, nicht die Uhrzeit. Wie regelmäßig deine Schlafzeiten sind, steht im Reiter Schlaf, wenn Health Connect verbunden ist.' },
    { key: 'steps', name: 'Schritte', unit: 'pro Tag', fmt: int, min: 0, max: 16000, zones: [{ to: 5000, tone: 'bad', label: 'zu wenig' }, { to: n('steps'), tone: 'warn', label: 'etwas wenig' }, { to: 10000, tone: 'good', label: 'gut' }, { to: 16000, tone: 'max', label: 'Maximum erreicht' }], about: `Neutral bei ${int(n('steps'))} Schritten. Im unteren Bereich senkt jedes zusätzliche Tausend das Risiko stark, ab 10.000 bringt mehr keinen weiteren Vorteil.` },
    { key: 'zone13', name: 'Lockere Ausdauer', unit: 'min/Woche', fmt: int, min: 0, max: 400, zones: [{ to: 30, tone: 'bad', label: 'zu wenig' }, { to: n('zone13'), tone: 'warn', label: 'etwas wenig' }, { to: 300, tone: 'good', label: 'gut' }, { to: 400, tone: 'max', label: 'kein Zusatznutzen' }], about: `Lockere bis mittlere Ausdauer (ca. 40–80 % der Herzfrequenzreserve). Neutral bei ${int(n('zone13'))} min pro Woche, Nutzen flacht ab 300 min ab. Berechnet aus den Pulszonen deiner Aktivitäten. Ruhige Spaziergänge unter 40 % zählen hier nicht, sie stecken in den Schritten.` },
    { key: 'zone45', name: 'Harte Ausdauer', unit: 'min/Woche', fmt: int, min: 0, max: 80, zones: [{ to: 3, tone: 'bad', label: 'fehlt' }, { to: n('zone45'), tone: 'warn', label: 'etwas wenig' }, { to: 60, tone: 'good', label: 'gut' }, { to: 80, tone: 'max', label: 'kein Zusatznutzen' }], about: `Harte Intervalle (ca. 80–100 % der Herzfrequenzreserve). Schon wenige Minuten wirken stark. Neutral bei ${de1(n('zone45'))} min pro Woche, Plateau ab etwa 60 min.` },
    { key: 'strength', name: 'Krafttraining', unit: 'min/Woche', fmt: int, min: 0, max: 200, zones: [{ to: 15, tone: 'bad', label: 'fehlt' }, { to: 40, tone: 'warn', label: 'etwas wenig' }, { to: 120, tone: 'good', label: 'optimal' }, { to: 200, tone: 'max', label: 'kein Zusatznutzen' }], about: 'Neutral bei 40 min pro Woche, bis 120 min verbessert sich das Fitness-Alter. In Studien war der Nutzen bei etwa 30 bis 60 min am größten. Gezählt werden Aktivitäten vom Typ Kraft oder Workout.' },
    { key: 'vo2max', name: 'VO₂max', unit: 'ml/kg/min', fmt: de1, min: Math.round(n('vo2max') - 15), max: Math.round(n('vo2max') + 15), zones: [{ to: n('vo2max') - 5, tone: 'bad', label: 'niedrig' }, { to: n('vo2max'), tone: 'warn', label: 'unter Schnitt' }, { to: n('vo2max') + 15, tone: 'good', label: 'gut' }], about: `Maximale Sauerstoffaufnahme. Neutral für dein Alter: ${de1(n('vo2max'))}. Jede MET (3,5 ml/kg/min) mehr senkt das Risiko um etwa 13 %. Wert aus dem Labor, von der Uhr oder geschätzt aus deinen Einheiten. Der Ruhepuls zählt hier schon für sich, deshalb fließt er nicht noch einmal ein, und der Wert kann von der VO₂max auf anderen Seiten abweichen.` },
    { key: 'rhr', name: 'Ruhepuls im Schlaf', unit: 'bpm', fmt: int, min: 40, max: 95, zones: [{ to: n('rhr'), tone: 'good', label: 'gut' }, { to: n('rhr') + 10, tone: 'warn', label: 'erhöht' }, { to: 95, tone: 'bad', label: 'hoch' }], about: `Bis ${n('rhr')} bpm kein Einfluss. Darüber steigt das Risiko, etwa +9 % je 10 bpm. In einer dänischen Studie war es bei Männern über 90 bpm rund dreimal so hoch wie bei höchstens 50.` },
    { key: 'lbm', name: 'Fettfreie Masse', unit: '%', fmt: de1, min: Math.round(n('lbm') - 20), max: Math.round(n('lbm') + 10), zones: [{ to: n('lbm') - 5, tone: 'bad', label: 'niedrig' }, { to: n('lbm'), tone: 'warn', label: 'etwas niedrig' }, { to: n('lbm') + 10, tone: 'good', label: 'gut' }], about: `Anteil von Muskeln, Knochen und Wasser am Körpergewicht. Neutral ab ${de1(n('lbm'))} %. Kommt aus dem Körperfett in Intervals.icu oder deiner Angabe in den Einstellungen, sonst ohne Einfluss.` },
  ]
}

const GROUPS: { title: string; keys: MetricKey[] }[] = [
  { title: 'Schlaf', keys: ['sleep', 'consistency'] },
  { title: 'Aktivität', keys: ['steps', 'zone13', 'zone45', 'strength'] },
  { title: 'Fitness', keys: ['vo2max', 'rhr', 'lbm'] },
]

/** Seite mit allem zu diesem Einfluss */
const ABOUT: Record<MetricKey, Goal> = { sleep: 'sleepH', consistency: 'bed', steps: 'steps', zone13: 'zones', zone45: 'zones', strength: 'strength', vo2max: 'vo2', rhr: 'rhr', lbm: 'bodyFat' }

const yrs = (v: number) => `${v > 0 ? '+' : v < 0 ? '−' : '±'}${de1(Math.abs(v))} J.`

/** Lage-Leiste: farbige Zonen, Marker für 180-T.-Schnitt (Punkt) und 30 T. (Strich) */
function PositionBar({ meta, value, value30 }: { meta: Meta; value: number | null; value30: number | null }) {
  const reduce = useReducedMotion()
  const span = meta.max - meta.min
  const pos = (v: number) => Math.max(0, Math.min(100, ((v - meta.min) / span) * 100))
  // Zonenbreiten vorab berechnen (keine Mutation im Render)
  const widths = meta.zones.map((z, i) => ((Math.min(z.to, meta.max) - (i ? Math.min(meta.zones[i - 1].to, meta.max) : meta.min)) / span) * 100)
  const zone = value == null ? null : meta.zones.find((z) => value <= z.to) ?? meta.zones[meta.zones.length - 1]
  return (
    <div>
      <div className="relative h-2.5">
        <div className="absolute inset-0 flex gap-[2px] overflow-hidden rounded-full">
          {meta.zones.map((z, i) => (
            <span key={z.label} style={{ width: `${Math.max(0, widths[i])}%`, background: TONE[z.tone], opacity: zone === z ? 0.95 : 0.35 }} />
          ))}
        </div>
        {value30 != null && <span className="absolute top-[-3px] h-[16px] w-[2px] rounded bg-text/60" style={{ left: `calc(${pos(value30)}% - 1px)` }} title="30 Tage" />}
        {value != null && (
          <motion.span
            className="absolute top-1/2 h-4 w-4 -translate-y-1/2 rounded-full border-2 border-bg shadow"
            style={{ background: colors.text }}
            initial={{ left: '0%' }}
            animate={{ left: `calc(${pos(value)}% - 8px)` }}
            transition={{ duration: reduce ? 0 : 1, ease: [0.22, 1, 0.36, 1] }}
          />
        )}
      </div>
      <div className="mt-1 flex justify-between text-[12px] text-label">
        <span>{meta.zones[0].label}</span>
        {zone && <span className="font-semibold" style={{ color: TONE[zone.tone] }}>{zone.label}</span>}
        <span>{meta.zones[meta.zones.length - 1].label}</span>
      </div>
    </div>
  )
}

function MetricRow({ meta, value, value30, contribution }: { meta: Meta; value: number | null; value30: number | null; contribution: number | null }) {
  const [open, setOpen] = useState(false)
  const c = contribution ?? 0
  return (
    <li className="border-b border-line py-3 last:border-b-0">
      <button type="button" className="mb-2 flex w-full items-center gap-2 text-left" onClick={() => (tick(), setOpen((o) => !o))} aria-expanded={open}>
        <span className="flex-1">
          <span className="block text-sm font-semibold">{meta.name}</span>
          <span className="num text-xs text-label">
            {value != null ? `${meta.fmt(value)} ${meta.unit}` : 'keine Daten'}
            {value30 != null && value != null && <span className="font-normal"> · 30 Tage: {meta.fmt(value30)}</span>}
          </span>
        </span>
        <span className="num text-sm" style={{ color: contribution == null ? colors.label : c < -0.05 ? colors.recGreen : c > 0.05 ? colors.recRed : colors.label }}>
          {contribution == null ? 'ohne Einfluss' : yrs(c)}
        </span>
        <ChevronDown size={16} className={`text-label transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>
      <PositionBar meta={meta} value={value} value30={value30} />
      {open && (
        <motion.p initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} className="mt-2 text-xs leading-relaxed text-text/80">
          {meta.about}
        </motion.p>
      )}
      {open && <div className="mt-2"><AllLink to={ABOUT[meta.key]} of={meta.name} /></div>}
    </li>
  )
}

/** Halbkreis-Tacho −1,0x … 3,0x */
function PaceGauge({ pace }: { pace: number }) {
  const reduce = useReducedMotion()
  const deg = (v: number) => (Math.max(0, Math.min(4, v + 1)) / 4) * 180
  const angle = -90 + deg(pace)
  const col = pace <= 0.9 ? colors.recGreen : pace <= 1.3 ? colors.recYellow : colors.recRed
  const arc = (a0: number, a1: number) => {
    const p = (a: number) => [60 + 48 * Math.cos(((a - 180) * Math.PI) / 180), 60 + 48 * Math.sin(((a - 180) * Math.PI) / 180)]
    const [x0, y0] = p(a0)
    const [x1, y1] = p(a1)
    return `M${x0} ${y0} A48 48 0 0 1 ${x1} ${y1}`
  }
  return (
    <svg viewBox="0 0 120 80" className="w-40" role="img" aria-label={`Alterungsgeschwindigkeit ${de1(pace)}-fach`}>
      {/* Farben wechseln dort, wo auch das Urteil wechselt: 0,9 und 1,3 */}
      <path d={arc(0, deg(0.9) - 2)} stroke={colors.recGreen} strokeWidth="8" fill="none" strokeLinecap="round" opacity=".8" />
      <path d={arc(deg(0.9), deg(1.3))} stroke={colors.recYellow} strokeWidth="8" fill="none" opacity=".8" />
      <path d={arc(deg(1.3) + 2, 180)} stroke={colors.recRed} strokeWidth="8" fill="none" strokeLinecap="round" opacity=".8" />
      <motion.g initial={{ rotate: -90 }} animate={{ rotate: angle }} transition={{ duration: reduce ? 0 : 1.4, ease: [0.22, 1, 0.36, 1] }} style={{ originX: 0.5, originY: 0.5 }}>
        {/* unsichtbarer Kreis: hält die Mitte der Gruppe auf der Achse des Zeigers */}
        <circle cx="60" cy="60" r="48" fill="none" />
        <line x1="60" y1="60" x2="60" y2="18" stroke={colors.text} strokeWidth="3" strokeLinecap="round" />
      </motion.g>
      <circle cx="60" cy="60" r="6" fill={col} stroke="var(--color-card)" strokeWidth="2" />
      <text x="12" y="78" textAnchor="middle" fill={colors.label} fontSize="8">−1x</text>
      <text x="108" y="78" textAnchor="middle" fill={colors.label} fontSize="8">3x</text>
    </svg>
  )
}

export function FitnessAge() {
  const date = useUi((s) => s.date)
  const setSettingsOpen = useUi((s) => s.setSettingsOpen)
  const h = useHealthspan(date)
  const body = useBody(date)

  if (!h)
    return (
      <div className="space-y-2.5">
      <Card className="text-center">
        <AgeBadge size={96} className="mx-auto mb-3" />
        <p className="mb-1 font-semibold">Fitness-Alter braucht dein Geburtsjahr</p>
        <p className="mb-4 text-sm text-label">Intervals.icu liefert keins, oder es sind noch keine Daten geladen.</p>
        <button type="button" onClick={() => setSettingsOpen(true)} className="min-h-12 rounded-xl bg-text px-5 font-semibold text-bg">Profil öffnen</button>
      </Card>
      </div>
    )

  const list = metas(h.age, h.sex)
  const byKey = Object.fromEntries(list.map((m) => [m.key, m])) as Record<MetricKey, Meta>
  const younger = h.ageDelta <= 0
  const col = younger ? colors.recGreen : colors.recRed
  const bars = list.map((m) => ({ m, c: h.contributions[m.key] })).filter((b) => b.c != null) as { m: Meta; c: number }[]
  const vo2Measured = !!body?.vo2.list.some((e) => e.key === 'watch')
  const unc = healthspanUncertainty(h, vo2Measured)
  const maxAbs = Math.max(0.5, ...bars.map((b) => Math.abs(b.c)))
  const val = (k: MetricKey, i: HealthspanInputs) => i[k]

  return (
    <div className="space-y-2.5">
      <div {...go('fitAge')} className="card relative cursor-pointer overflow-hidden px-4 py-3 text-center">
        <Aurora color={col} />
        <div className="relative">
          <p className="label mb-1.5">Fitness-Alter</p>
          <p className="num text-[40px] leading-none" style={{ color: col }}>
            <CountUp value={h.fitnessAge} format={de1} duration={1.4} />
          </p>
          <p className="mt-1 text-sm">
            {de1(Math.abs(h.ageDelta))} Jahre {younger ? 'jünger' : 'älter'} als dein Alter ({h.age})
          </p>
          <InfoLine of="Fitness-Alter" line={<>± {de1(unc.spread)} Jahre · Schätzung{vo2Measured ? '' : ', VO2max geschätzt'}</>} className="mt-0.5"><p>Eigene Schätzung aus großen Bevölkerungsstudien (Schlaf, Bewegung, VO2max, Ruhepuls), kein medizinisches oder biologisches Alter.</p></InfoLine>
          <div className="mt-2 flex items-center justify-center gap-3">
            <PaceGauge pace={h.paceOfAging} />
            <div className="text-left">
              <p className="label">Alterungstempo</p>
              <p className="num text-2xl">{de1(h.paceOfAging)}x</p>
              <p className="max-w-36 text-xs text-label">
                {h.paceOfAging < 0 ? 'Deine Werte entwickeln sich in die junge Richtung.' : h.paceOfAging < 1 ? 'Langsamer als die Zeit.' : h.paceOfAging <= 1.05 ? 'Im Takt der Zeit.' : 'Schneller als die Zeit.'}
              </p>
            </div>
          </div>
        </div>
      </div>


      <Card title="Was dich jünger oder älter macht">
        <ul>
          {bars
            .sort((a, b) => a.c - b.c)
            .map(({ m, c }) => (
              <li key={m.key}>
                <div {...go(ABOUT[m.key])} className="grid min-h-7 cursor-pointer grid-cols-[7.5rem_1fr_3.6rem] items-center gap-2 text-xs active:bg-line/50">
                <span className="truncate text-label">{m.name}</span>
                <span className="relative h-3">
                  <span className="absolute top-0 bottom-0 left-1/2 w-px bg-line" />
                  <motion.span
                    className="tone absolute top-0 h-3 rounded-full"
                    style={{ background: c < 0 ? `linear-gradient(270deg, ${alpha(colors.recGreen, 62)}, ${colors.recGreen})` : fadeX(colors.recRed), [c < 0 ? 'right' : 'left']: '50%' }}
                    initial={{ width: 0 }}
                    animate={{ width: `${(Math.abs(c) / maxAbs) * 50}%` }}
                    transition={{ duration: 0.9, ease: [0.22, 1, 0.36, 1] }}
                  />
                </span>
                <span className="num text-right" style={{ color: c < 0 ? colors.recGreen : c > 0 ? colors.recRed : colors.label }}>{yrs(c)}</span>
                </div>
              </li>
            ))}
        </ul>
      </Card>

      {GROUPS.map((g) => (
        <Card key={g.title} title={g.title}>
          <ul>
            {g.keys.map((k) => (
              <MetricRow key={k} meta={byKey[k]} value={val(k, h.inputs)} value30={val(k, h.inputs30)} contribution={h.contributions[k]} />
            ))}
          </ul>
        </Card>
      ))}
    </div>
  )
}
