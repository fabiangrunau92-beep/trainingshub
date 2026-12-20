import { motion, useReducedMotion } from 'framer-motion'
import { ChevronDown } from 'lucide-react'
import { useState } from 'react'
import { useBody, useHealthspan } from '../api/queries'
import { healthspanUncertainty } from '../utils/healthspan'
import { QUALITY_LABEL } from '../utils/quality'
import { Card } from '../components/Card'
import { CountUp } from '../components/CountUp'
import { AgeBadge, Aurora } from '../components/Illustrations'
import { de1 } from '../lib/format'
import { tick } from '../lib/haptics'
import { useUi } from '../store/uiStore'
import { colors } from '../theme/tokens'
import { MIN_VALID_30, neutral, type HealthspanInputs, type MetricKey, type Sex } from '../utils/healthspan'

type Tone = 'bad' | 'warn' | 'good' | 'max'
const TONE: Record<Tone, string> = { bad: colors.recRed, warn: colors.recYellow, good: colors.recGreen, max: '#5b8f6e' }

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
    { key: 'sleep', name: 'Schlafdauer', unit: 'h/Nacht', fmt: de1, min: 4, max: 11, zones: [{ to: 6, tone: 'bad', label: 'zu wenig' }, { to: 7, tone: 'warn', label: 'knapp' }, { to: 9, tone: 'good', label: 'genau richtig' }, { to: 11, tone: 'max', label: 'viel' }], about: 'Unter 7 Stunden steigt das Risiko (rund 12 % bei unter 6 h). 7–9 Stunden sind optimal, mit kleinem Bonus um 7,5–8 h. Mehr als 9 Stunden wird nicht bestraft.' },
    { key: 'consistency', name: 'Schlafkonsistenz', unit: '%', fmt: int, min: 30, max: 100, zones: [{ to: 55, tone: 'bad', label: 'unregelmäßig' }, { to: 70, tone: 'warn', label: 'schwankend' }, { to: 100, tone: 'good', label: 'regelmäßig' }], about: 'Wie gleichmäßig du schläfst, verglichen mit den 4 Nächten davor. Neutral bei 70 %. Intervals.icu liefert keine Einschlafzeiten, deshalb nutzt die App vorerst die Schwankung der Schlafdauer.' },
    { key: 'steps', name: 'Schritte', unit: 'pro Tag', fmt: int, min: 0, max: 16000, zones: [{ to: 5000, tone: 'bad', label: 'zu wenig' }, { to: n('steps'), tone: 'warn', label: 'etwas wenig' }, { to: 10000, tone: 'good', label: 'gut' }, { to: 16000, tone: 'max', label: 'Maximum erreicht' }], about: `Neutral bei ${int(n('steps'))} Schritten. Im unteren Bereich senkt jedes zusätzliche Tausend das Risiko stark, ab 10.000 bringt mehr keinen weiteren Vorteil.` },
    { key: 'zone13', name: 'Cardio Zone 1–3', unit: 'min/Woche', fmt: int, min: 0, max: 400, zones: [{ to: 30, tone: 'bad', label: 'zu wenig' }, { to: n('zone13'), tone: 'warn', label: 'etwas wenig' }, { to: 300, tone: 'good', label: 'gut' }, { to: 400, tone: 'max', label: 'kein Zusatznutzen' }], about: `Lockere bis mittlere Ausdauer (ca. 40–80 % der Herzfrequenzreserve). Neutral bei ${int(n('zone13'))} min pro Woche, Nutzen flacht ab 300 min ab. Gemessen über die HF-Zonen 1–3 deiner Aktivitäten.` },
    { key: 'zone45', name: 'Cardio Zone 4–5', unit: 'min/Woche', fmt: int, min: 0, max: 80, zones: [{ to: 3, tone: 'bad', label: 'fehlt' }, { to: n('zone45'), tone: 'warn', label: 'etwas wenig' }, { to: 60, tone: 'good', label: 'gut' }, { to: 80, tone: 'max', label: 'kein Zusatznutzen' }], about: `Harte Intervalle (ca. 80–100 % der Herzfrequenzreserve). Schon wenige Minuten wirken stark. Neutral bei ${de1(n('zone45'))} min pro Woche, Plateau ab etwa 60 min.` },
    { key: 'strength', name: 'Krafttraining', unit: 'min/Woche', fmt: int, min: 0, max: 200, zones: [{ to: 15, tone: 'bad', label: 'fehlt' }, { to: 40, tone: 'warn', label: 'etwas wenig' }, { to: 120, tone: 'good', label: 'optimal' }, { to: 200, tone: 'max', label: 'kein Zusatznutzen' }], about: 'Neutral bei 40 min pro Woche, optimal 30–120 min. Über 120 min verbessert sich das Fitness-Alter nicht weiter. Gezählt werden Aktivitäten vom Typ Kraft oder Workout.' },
    { key: 'vo2max', name: 'VO₂max', unit: 'ml/kg/min', fmt: de1, min: Math.round(n('vo2max') - 15), max: Math.round(n('vo2max') + 15), zones: [{ to: n('vo2max') - 5, tone: 'bad', label: 'niedrig' }, { to: n('vo2max'), tone: 'warn', label: 'unter Schnitt' }, { to: n('vo2max') + 15, tone: 'good', label: 'gut' }], about: `Maximale Sauerstoffaufnahme. Neutral für dein Alter: ${de1(n('vo2max'))}. Jede MET (3,5 ml/kg/min) mehr senkt das Risiko um etwa 13 %. Wert von der Uhr oder geschätzt aus FTP bzw. Puls.` },
    { key: 'rhr', name: 'Ruhepuls im Schlaf', unit: 'bpm', fmt: int, min: 40, max: 95, zones: [{ to: n('rhr'), tone: 'good', label: 'gut' }, { to: n('rhr') + 10, tone: 'warn', label: 'erhöht' }, { to: 95, tone: 'bad', label: 'hoch' }], about: `Bis ${n('rhr')} bpm kein Einfluss. Darüber steigt das Risiko, etwa +9 % je 10 bpm, bei 90 bpm rund das Dreifache.` },
    { key: 'lbm', name: 'Fettfreie Masse', unit: '%', fmt: de1, min: Math.round(n('lbm') - 20), max: Math.round(n('lbm') + 10), zones: [{ to: n('lbm') - 5, tone: 'bad', label: 'niedrig' }, { to: n('lbm'), tone: 'warn', label: 'etwas niedrig' }, { to: n('lbm') + 10, tone: 'good', label: 'gut' }], about: `Anteil von Muskeln, Knochen und Wasser am Körpergewicht. Neutral ab ${de1(n('lbm'))} %. Kommt aus dem Körperfett in Intervals.icu oder deiner Angabe in den Einstellungen, sonst ohne Einfluss.` },
  ]
}

const GROUPS: { title: string; keys: MetricKey[] }[] = [
  { title: 'Schlaf', keys: ['sleep', 'consistency'] },
  { title: 'Aktivität', keys: ['steps', 'zone13', 'zone45', 'strength'] },
  { title: 'Fitness', keys: ['vo2max', 'rhr', 'lbm'] },
]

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
        <div className="absolute inset-0 flex overflow-hidden rounded-full">
          {meta.zones.map((z, i) => (
            <span key={z.label} style={{ width: `${Math.max(0, widths[i])}%`, background: TONE[z.tone], opacity: zone === z ? 0.95 : 0.35 }} />
          ))}
        </div>
        {value30 != null && <span className="absolute top-[-3px] h-[16px] w-[2px] rounded bg-text/60" style={{ left: `calc(${pos(value30)}% - 1px)` }} title="30 Tage" />}
        {value != null && (
          <motion.span
            className="absolute top-1/2 h-4 w-4 -translate-y-1/2 rounded-full border-2 border-bg shadow"
            style={{ background: '#fff' }}
            initial={{ left: '0%' }}
            animate={{ left: `calc(${pos(value)}% - 8px)` }}
            transition={{ duration: reduce ? 0 : 1, ease: [0.22, 1, 0.36, 1] }}
          />
        )}
      </div>
      <div className="mt-1 flex justify-between text-[10px] text-label">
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
            {value30 != null && value != null && <span className="font-normal"> · 30 T.: {meta.fmt(value30)}</span>}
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
    </li>
  )
}

/** Halbkreis-Tacho −1,0x … 3,0x */
function PaceGauge({ pace }: { pace: number }) {
  const reduce = useReducedMotion()
  const f = (pace + 1) / 4 // 0..1
  const angle = -90 + f * 180
  const col = pace <= 0.9 ? colors.recGreen : pace <= 1.3 ? colors.recYellow : colors.recRed
  const arc = (a0: number, a1: number) => {
    const p = (a: number) => [60 + 48 * Math.cos(((a - 180) * Math.PI) / 180), 60 + 48 * Math.sin(((a - 180) * Math.PI) / 180)]
    const [x0, y0] = p(a0)
    const [x1, y1] = p(a1)
    return `M${x0} ${y0} A48 48 0 0 1 ${x1} ${y1}`
  }
  return (
    <svg viewBox="0 0 120 70" className="w-40" role="img" aria-label={`Alterungsgeschwindigkeit ${de1(pace)}-fach`}>
      <path d={arc(0, 45)} stroke={colors.recGreen} strokeWidth="8" fill="none" strokeLinecap="round" opacity=".8" />
      <path d={arc(45, 90)} stroke={colors.recYellow} strokeWidth="8" fill="none" opacity=".8" />
      <path d={arc(90, 180)} stroke={colors.recRed} strokeWidth="8" fill="none" strokeLinecap="round" opacity=".8" />
      <motion.g initial={{ rotate: -90 }} animate={{ rotate: angle }} transition={{ duration: reduce ? 0 : 1.4, ease: [0.22, 1, 0.36, 1] }} style={{ originX: '60px', originY: '60px' }}>
        <line x1="60" y1="60" x2="60" y2="18" stroke="#fff" strokeWidth="3" strokeLinecap="round" />
      </motion.g>
      <circle cx="60" cy="60" r="5" fill={col} />
      <text x="8" y="69" fill={colors.label} fontSize="8">−1x</text>
      <text x="100" y="69" fill={colors.label} fontSize="8">3x</text>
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
      <Card className="text-center">
        <AgeBadge size={96} className="mx-auto mb-3" />
        <p className="mb-1 font-semibold">Fitness-Alter braucht dein Geburtsjahr</p>
        <p className="mb-4 text-sm text-label">Intervals.icu liefert keins, oder es sind noch keine Daten geladen.</p>
        <button type="button" onClick={() => setSettingsOpen(true)} className="min-h-12 rounded-xl bg-text px-5 font-semibold text-bg">Profil öffnen</button>
      </Card>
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
    <div className="space-y-3">
      <div className="card relative overflow-hidden p-5 text-center">
        <Aurora color={col} />
        <div className="relative">
          <p className="label mb-1">Fitness-Alter</p>
          <p className="num text-6xl leading-none" style={{ color: col }}>
            <CountUp value={h.fitnessAge} format={de1} duration={1.4} />
          </p>
          <p className="mt-2 text-sm">
            {de1(Math.abs(h.ageDelta))} Jahre {younger ? 'jünger' : 'älter'} als dein Alter ({h.age})
          </p>
          <p className="mt-1 text-xs text-label">
            Spanne ± {de1(unc.spread)} Jahre · VO2max {vo2Measured ? 'gemessen' : 'geschätzt'} · Datenqualität {QUALITY_LABEL[unc.quality].toLowerCase()}
          </p>
          <div className="mt-4 flex items-center justify-center gap-3">
            <PaceGauge pace={h.paceOfAging} />
            <div className="text-left">
              <p className="label">Alterungstempo</p>
              <p className="num text-2xl">{de1(h.paceOfAging)}x</p>
              <p className="max-w-36 text-[11px] text-label">
                {h.paceOfAging < 0 ? 'Du wirst biologisch jünger.' : h.paceOfAging < 1 ? 'Langsamer als die Zeit.' : h.paceOfAging <= 1.05 ? 'Im Takt der Zeit.' : 'Schneller als die Zeit.'}
              </p>
            </div>
          </div>
        </div>
      </div>

      {h.status === 'INSUFFICIENT_DATA' && (
        <Card>
          <p className="text-sm font-semibold">Vorläufiger Wert</p>
          <p className="mb-2 text-xs text-label">
            Für eine verlässliche Berechnung braucht es {MIN_VALID_30} Tage mit Daten in den letzten 30 Tagen. Bisher: {h.validDays30}.
          </p>
          <div className="h-2 overflow-hidden rounded-full bg-line">
            <motion.div className="h-full rounded-full" style={{ background: colors.recYellow }} initial={{ width: 0 }} animate={{ width: `${(h.validDays30 / MIN_VALID_30) * 100}%` }} />
          </div>
        </Card>
      )}

      <Card title="Was dich jünger oder älter macht">
        <ul className="space-y-1.5">
          {bars
            .sort((a, b) => a.c - b.c)
            .map(({ m, c }) => (
              <li key={m.key} className="grid grid-cols-[7.5rem_1fr_3.6rem] items-center gap-2 text-xs">
                <span className="truncate text-label">{m.name}</span>
                <span className="relative h-3">
                  <span className="absolute top-0 bottom-0 left-1/2 w-px bg-line" />
                  <motion.span
                    className="absolute top-0 h-3 rounded-full"
                    style={{ background: c < 0 ? colors.recGreen : colors.recRed, [c < 0 ? 'right' : 'left']: '50%' }}
                    initial={{ width: 0 }}
                    animate={{ width: `${(Math.abs(c) / maxAbs) * 50}%` }}
                    transition={{ duration: 0.9, ease: [0.22, 1, 0.36, 1] }}
                  />
                </span>
                <span className="num text-right" style={{ color: c < 0 ? colors.recGreen : c > 0 ? colors.recRed : colors.label }}>{yrs(c)}</span>
              </li>
            ))}
        </ul>
        <p className="mt-3 text-[11px] text-label">Links grün = macht dich jünger, rechts rot = älter. Gewichtet, damit sich verwandte Werte nicht doppelt zählen.</p>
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

      <Card title="So wird gerechnet">
        <div className="space-y-2 text-xs leading-relaxed text-text/80">
          <p>Jeder Wert wird mit einem gesunden Neutralpunkt verglichen. Daraus ergibt sich ein Risiko-Faktor aus Studien, der in Lebensjahre umgerechnet wird: Das Sterberisiko steigt im Erwachsenenalter um rund 10 % pro Jahr.</p>
          <p>Grundlage ist der Schnitt der letzten bis zu 180 Tage ({h.validDays180} Tage mit Daten, Sicherheit {Math.round(h.confidence * 100)} %). Das Alterungstempo vergleicht deine letzten 30 Tage damit: Würdest du so weitermachen, wie verändert sich dein Fitness-Alter in 6 Monaten?</p>
          <p>Punkt auf der Leiste = 180-Tage-Schnitt, Strich = letzte 30 Tage. Eigene Berechnung, keine medizinische Diagnose.</p>
        </div>
      </Card>
    </div>
  )
}
