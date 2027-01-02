import { useState } from 'react'
import { Activity, BriefcaseMedical, ChevronDown, Flame, HeartCrack, Palmtree, Plane, Sparkles, Sun, Thermometer, Waves } from 'lucide-react'
import { isoDay } from '../../api/intervals'
import { useDayMetrics } from '../../api/queries'
import { useToday } from '../../lib/clock'
import { tick } from '../../lib/haptics'
import { useExtras, type PhaseKind } from '../../store/extrasStore'
import { useUi } from '../../store/uiStore'
import { alpha, colors } from '../../theme/tokens'
import { useLumoLook } from '../lumo/useLook'
import { LumoFace } from '../lumo/LumoFace'
import { Sheet } from '../Sheet'

export const PHASES: Record<PhaseKind, { t: string; d: string; c: string; I: typeof Sun; tip: string }> = {
  normal: { t: 'Normal', d: 'Alltag, Training nach Plan', c: colors.recGreen, I: Activity, tip: 'Alles im Takt – die App plant nach deinen Werten.' },
  sick: { t: 'Krank', d: 'kein Training, Erholung zählt', c: colors.recRed, I: Thermometer, tip: 'Nackenregel: nur Schnupfen → ganz locker möglich. Fieber, Gliederschmerzen, Husten → Pause. Nach Fieber frühestens 48 h fieberfrei wieder locker einsteigen (Swiss Olympic); die Techniker Krankenkasse rät dann zu 1–2 Wochen Pause.' },
  injured: { t: 'Verletzt', d: 'schonen, Alternativen', c: colors.recYellow, I: BriefcaseMedical, tip: 'Schmerzfrei bleiben. Alternativsport ohne Belastung der Stelle hält die Fitness – danach langsam steigern.' },
  vacation: { t: 'Urlaub', d: 'frei, Werte zählen weniger', c: colors.strain2, I: Palmtree, tip: 'Genießen! Bewegung nach Lust; Schon 2 Einheiten pro Woche können die Ausdauer über Wochen halten, wenn sie so intensiv bleiben wie sonst.' },
  rest: { t: 'Ruhephase / Sabbat', d: 'bewusst nichts leisten', c: colors.recYellow, I: Sparkles, tip: 'Ruhe ist Teil des Trainings. Die Zahlen treten zurück – „Kommt her zu mir, alle, die ihr mühselig und beladen seid; ich will euch erquicken.“' },
  stress: { t: 'Stressige Zeit', d: 'Arbeit, Familie, Prüfungen', c: colors.violet, I: Flame, tip: 'Stress belastet wie Training. Intensität runter, Schlaf hoch – kurze lockere Einheiten können beim Abschalten helfen.' },
  travel: { t: 'Reise', d: 'Zeitverschiebung, wenig Schlaf', c: colors.strain, I: Plane, tip: 'Morgens Licht, abends dunkel – pro Stunde Zeitverschiebung braucht der Körper etwa einen Tag.' },
  build: { t: 'Aufbau', d: 'mehr Umfang, gezielt', c: colors.strain, I: Waves, tip: 'Umfang langsam steigern (Fitness +3 bis +5 pro Woche), jede 3.–4. Woche locker.' },
  taper: { t: 'Tapering', d: 'vor dem Wettkampf', c: colors.recGreen, I: Sun, tip: 'Umfang etwa 2 Wochen lang um 40 bis 60 % senken, Intensität beibehalten. Frische schlägt Fitness am Renntag.' },
}

/** Krankheitszeichen: Ruhepuls deutlich hoch UND HRV deutlich tief (z-Werte gegenüber deiner Basis) */
export function useIllnessFlag(): boolean {
  const date = useUi((s) => s.date)
  const m = useDayMetrics(date)
  if (!m || m.hrvZ == null || m.rhrZ == null) return false
  return m.rhrZ <= -1.5 && m.hrvZ <= -1.2
}

export function PhasePicker({ open, onClose }: { open: boolean; onClose: () => void }) {
  const phase = useExtras((s) => s.phase)
  const set = useExtras((s) => s.setPhase)
  const date = useUi((s) => s.date)
  return (
    <Sheet open={open} onClose={onClose} title="In welcher Phase bist du?">
      <div className="grid grid-cols-2 gap-2 p-1">
        {(Object.keys(PHASES) as PhaseKind[]).map((k) => {
          const p = PHASES[k]
          const on = (phase?.kind ?? 'normal') === k
          return (
            <button
              key={k}
              type="button"
              onClick={() => {
                tick()
                set(k === 'normal' ? null : { kind: k, since: isoDay(date) })
                onClose()
              }}
              className={`flex min-h-16 items-start gap-2 rounded-md border p-2.5 text-left ${on ? 'bg-line' : ''}`}
              style={{ borderColor: on ? p.c : 'var(--color-line)' }}
            >
              <p.I size={18} style={{ color: p.c }} className="mt-0.5 shrink-0" />
              <span>
                <span className="block text-sm font-semibold">{p.t}</span>
                <span className="block text-xs leading-snug text-label">{p.d}</span>
              </span>
            </button>
          )
        })}
      </div>
      <p className="px-1 pt-2 text-[12px] text-label">Die Phase passt Vorschläge, Hinweise und Lumo an. Nichts wird an Intervals gesendet.</p>
    </Sheet>
  )
}

/** Startseite: aktuelle Phase mit Lumo; erkennt Krankheitszeichen automatisch */
export function PhaseCard() {
  const phase = useExtras((s) => s.phase)
  const set = useExtras((s) => s.setPhase)
  const date = useUi((s) => s.date)
  const flag = useIllnessFlag()
  const [open, setOpen] = useState(false)
  const kind = phase?.kind ?? 'normal'
  const p = PHASES[kind]
  const look = useLumoLook('home')
  const days = phase ? Math.max(1, Math.round((Date.parse(isoDay(date)) - Date.parse(phase.since)) / 86400000) + 1) : 0
  if (kind === 'normal' && !flag) return null
  return (
    <>
      <div className="card relative overflow-hidden p-3" style={{ background: `linear-gradient(120deg, ${alpha(p.c, 15)}, transparent 60%), var(--card-bg)` }}>
        {kind === 'normal' && flag ? (
          <div className="flex items-center gap-3">
            <HeartCrack size={28} style={{ color: colors.recRed }} className="shrink-0" />
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold">Ruhepuls hoch, HRV tief</p>
              <p className="text-xs text-label">Ein ungewöhnliches Muster für dich, zum Beispiel bei großer Müdigkeit oder einem Infekt. Fühlst du dich krank?</p>
            </div>
            <button type="button" onClick={() => (tick(), set({ kind: 'sick', since: isoDay(date) }))} className="min-h-9 rounded-md bg-text px-3 text-xs font-semibold text-bg">
              Ja
            </button>
          </div>
        ) : (
          <button type="button" onClick={() => setOpen(true)} className="flex w-full items-center gap-3 text-left">
            <LumoFace size={56} mood={kind === 'sick' || kind === 'injured' ? 'tired' : 'happy'} outfit={look.outfit} extra={look.extra} />
            <div className="min-w-0 flex-1">
              <p className="label" style={{ color: p.c }}>
                {p.t} · Tag {days}
              </p>
              <p className="text-[13px] leading-snug">{p.tip}</p>
            </div>
          </button>
        )}
        {kind !== 'normal' && (
          <button type="button" onClick={() => (tick(), set(null))} className="mt-2 min-h-9 w-full rounded-md border border-line text-xs font-semibold">
            {kind === 'sick' ? 'Wieder gesund' : kind === 'injured' ? 'Wieder fit' : 'Phase beenden'}
          </button>
        )}
      </div>
      <PhasePicker open={open} onClose={() => setOpen(false)} />
    </>
  )
}

const QUICK = ['sick', 'injured', 'vacation', 'stress', 'travel'] as const
const END: Partial<Record<PhaseKind, string>> = { sick: 'Wieder gesund', injured: 'Wieder fit', vacation: 'Urlaub beenden', stress: 'Stressige Zeit beenden', travel: 'Reise beenden' }
const PLAN: Partial<Record<PhaseKind, string>> = {
  sick: 'Bis du dich gesund meldest, plane ich kein Training.',
  injured: 'Bis du dich fit meldest, plane ich kein Laufen und nichts Hartes. Fahr nur Rad, wenn es nicht wehtut.',
  vacation: 'Bis du ihn beendest, plane ich kein Training.',
  stress: 'Bis du sie beendest, plane ich nichts Hartes, lockere Einheiten bleiben.',
  travel: 'Bis du sie beendest, plane ich nichts Hartes, lockere Einheiten bleiben.',
}

/** Beim Coach: krank, verletzt oder Urlaub mit einem Tipp eintragen und genauso leicht beenden. Dieselbe Phase wie überall */
export function PhaseQuick() {
  const phase = useExtras((s) => s.phase)
  const set = useExtras((s) => s.setPhase)
  const notify = useUi((s) => s.notify)
  const today = isoDay(useToday())
  const kind = phase?.kind ?? 'normal'
  const [open, setOpen] = useState(false)
  const btn = 'flex min-h-12 items-center justify-center rounded-lg border border-line px-1 text-[13px] font-semibold whitespace-nowrap active:bg-line/60'
  if (!phase || kind === 'normal')
    return (
      <>
      <button type="button" data-phase-open aria-expanded={open} onClick={() => (tick(), setOpen(!open))} className="mt-1 flex min-h-11 w-full items-center justify-center gap-1.5 text-[13px] font-semibold text-label">Krank, Urlaub oder etwas anderes?<ChevronDown size={16} className={`transition-transform ${open ? 'rotate-180' : ''}`} aria-hidden /></button>
      {open && <div className="info-in mt-1 grid grid-cols-6 gap-2" role="group" aria-label="Phase eintragen">
        {QUICK.map((k, i) => {
          const p = PHASES[k]
          return <button key={k} type="button" data-phase-set={k} onClick={() => (tick(), set({ kind: k, since: today }), notify(`${p.t} eingetragen, der Plan ist angepasst`))} className={`${btn} gap-1.5 ${i < 3 ? 'col-span-2' : 'col-span-3'}`}><p.I size={15} color={p.c} className="shrink-0" aria-hidden />{p.t}</button>
        })}
      </div>}
      </>
    )
  const p = PHASES[kind], days = Math.max(1, Math.round((Date.parse(today) - Date.parse(phase.since)) / 864e5) + 1)
  const end = () => (tick(), set(null), notify(kind === 'sick' && days > 1 ? 'Gesund gemeldet, die ersten Tage plane ich nur locker' : 'Beendet, der Plan ist angepasst'))
  return (
    <div data-phase-now={kind} className="mt-3 rounded-lg p-3" style={{ background: alpha(p.c, 12) }}>
      <p className="flex items-center gap-1.5 text-[14px] font-semibold"><p.I size={16} color={p.c} className="shrink-0" aria-hidden />{p.t}, Tag {days}</p>
      {PLAN[kind] && <p className="mt-0.5 text-[13px] leading-snug text-label">{PLAN[kind]}</p>}
      <button type="button" data-phase-end onClick={end} className={`${btn} mt-2 w-full`}>{END[kind] ?? 'Phase beenden'}</button>
    </div>
  )
}

/** kleiner Auswahl-Knopf (z. B. im Kopf der Startseite) */
export function PhaseButton() {
  const phase = useExtras((s) => s.phase)
  const [open, setOpen] = useState(false)
  const p = PHASES[phase?.kind ?? 'normal']
  return (
    <>
      <button type="button" onClick={() => (tick(), setOpen(true))} className="flex min-h-9 items-center gap-1.5 rounded-md border border-line px-2.5 text-xs font-semibold" aria-label={phase ? `${p.t}, ändern` : 'Krank, Urlaub oder etwas anderes eintragen'}>
        {phase ? <p.I size={14} style={{ color: p.c }} /> : <Thermometer size={14} className="text-label" />} {phase ? p.t : 'Krank?'}
      </button>
      <PhasePicker open={open} onClose={() => setOpen(false)} />
    </>
  )
}
