import { AnimatePresence, motion } from 'framer-motion'
import { ChevronLeft, Play } from 'lucide-react'
import { useId, useMemo, useState } from 'react'
import { isoDay } from '../../api/intervals'
import { useBack } from '../../lib/back'
import { useToday } from '../../lib/clock'
import { tick } from '../../lib/haptics'
import { STAB_WEEK } from '../../coach/stability'
import { rel } from '../../coach/voice'
import { useExtras } from '../../store/extrasStore'
import { KITS, useGearStore } from '../../store/gearStore'
import { PER_WEEK, useStabi } from '../../store/stabiStore'
import { colors, easeOutExpo } from '../../theme/tokens'
import { fit, FOCUS, kitOf, PART, powerSteps, routine, stepsSec, type Exercise, type Step } from '../../utils/stabi'
import { InfoButton, InfoPanel } from '../Info'
import { Segmented } from '../Segmented'
import { KitChips } from './GearSettings'
import { StabiFigure } from './StabiFigure'
import { StabiPlayer } from './StabiPlayer'
import { useStabPage, type StabSpec } from './stabSpec'

/** Abschnitte in der Reihenfolge des Ablaufs, jede Übung einmal */
function sections(steps: Step[], power: boolean) {
  const out: { t: string; rounds: number; list: Exercise[] }[] = []
  for (const s of steps) {
    const t = power ? (s.round ? 'Kraft' : 'Aufwärmen') : PART[s.ex.part]
    let g = out.find((x) => x.t === t)
    if (!g) out.push((g = { t, rounds: s.of ?? 1, list: [] }))
    if (!g.list.includes(s.ex)) g.list.push(s.ex)
  }
  return out
}

/** Übungsseite einer geplanten Einheit: ansehen, was drankommt, dann den Timer starten */
export function StabPage() {
  const { spec, open } = useStabPage()
  useBack(!!spec, () => open(null))
  return <AnimatePresence>{spec && <Page key={`${spec.date}${spec.focus}${spec.seed}`} spec={spec} close={() => open(null)} />}</AnimatePresence>
}

function Page({ spec, close }: { spec: StabSpec; close: () => void }) {
  const power = spec.focus === 'power'
  const today = isoDay(useToday())
  const kits = useGearStore((s) => s.kits)
  const phase = useExtras((s) => s.phase?.kind)
  const { perWeek, setPerWeek } = useStabi()
  const [play, setPlay] = useState(false)
  const [info, setInfo] = useState(false)
  const id = useId()
  const steps = useMemo(() => (spec.focus === 'power' ? powerSteps(spec.moves ?? [], spec.sets ?? 2) : routine(spec.focus, spec.seed ?? 0).steps), [spec])
  const groups = useMemo(() => sections(steps, power), [steps, power])
  const min = Math.round(stepsSec(steps) / 60), count = groups.reduce((n, g) => n + g.list.length, 0)
  const useful = KITS.some((k) => groups.some((g) => g.list.some((e) => e.kit?.k === k.k)))
  const when = spec.date === today ? 'heute' : rel(spec.date, today)
  return (
    <motion.div data-stabpage className="fixed inset-0 z-[60] flex flex-col bg-bg text-text" initial={{ x: '100%' }} animate={{ x: 0 }} exit={{ x: '100%' }} transition={{ duration: 0.35, ease: easeOutExpo }} role="dialog" aria-modal="true" aria-label={spec.title} data-noswipe>
      <header className="pt-safe shrink-0 border-b border-line bg-bg">
        <div className="mx-auto flex min-h-14 max-w-xl items-center px-2 md:max-w-3xl">
          <button type="button" onClick={() => (tick(), close())} className="grid h-11 w-11 shrink-0 place-items-center rounded-full active:bg-line" aria-label="Zurück"><ChevronLeft size={22} /></button>
          <div className="min-w-0 flex-1 py-1.5 text-center"><h1 className="text-base leading-tight font-semibold">{spec.title}</h1><p className="text-[13px] text-label"><span className="num">{min}</span> min, <span className="num">{count}</span> Übungen, {when}</p></div>
          <span className="w-11 shrink-0"><InfoButton of={spec.title} open={info} id={id} onClick={() => setInfo(!info)} /></span>
        </div>
      </header>
      <div className="min-h-0 flex-1 overflow-y-auto">
        <div className="mx-auto max-w-xl space-y-5 px-4 py-4 md:max-w-3xl">
          {info && (
            <InfoPanel id={id}>
              {!power && <p>{FOCUS[spec.focus as 'base'].why}</p>}
              {spec.focus === 'base' && <><p>Mit Übungen für Hüfte und Rumpf hatten Laufanfänger in einer Studie weniger Verletzungen an den Beinen (Leppänen 2024). In derselben Studie brachten Übungen für Knöchel und Fuß keinen Vorteil, in einer anderen hatten Läufer mit Fußübungen seltener Verletzungen (Taddei 2020). Beim Fuß ist die Lage also nicht eindeutig.</p><p>Dort dauerte eine Einheit 20 bis 35 Minuten. Die 15 Minuten und die Auswahl der Übungen sind von mir.</p></>}
              <p>Kalorien: Dauer ohne Pausen mal Gewicht mal {power ? '3,5' : '2,8'} MET, aus dem Compendium of Physical Activities. Die Belastung ist eine Schätzung je Minute. Beides zählt zum Tag. Nimmt deine Uhr dieselbe Zeit auf, zählt nur die Uhr. Fitness und Form kommen aus Intervals und bleiben davon unberührt.</p>
            </InfoPanel>
          )}
          {(phase === 'sick' || phase === 'injured') && <p className="text-[14px] leading-snug" style={{ color: colors.recYellow }}>{phase === 'sick' ? 'Du bist als krank eingetragen. Warte, bis du wieder gesund bist.' : 'Du bist als verletzt eingetragen. Lass Übungen weg, die die Stelle belasten.'}</p>}
          {useful && <section><h2 className="mb-2 text-[13px] text-label">Was hast du da?</h2><KitChips /></section>}
          {groups.map((g) => (
            <section key={g.t}>
              <h2 className="mb-1 text-[16px] font-bold">{g.t}{g.rounds > 1 && <span className="text-[13px] font-normal text-label"> · {g.rounds} {power ? 'Sätze' : 'Runden'}</span>}</h2>
              <ul className="grid gap-x-6 md:grid-cols-2">
                {g.list.map((e) => {
                  const x = fit(e, kits)
                  return (
                    <li key={e.id} className="flex items-center gap-3 border-b border-line py-2.5">
                      <StabiFigure ex={e} kit={kitOf(e, kits)} move className="w-[7.5rem] shrink-0" />
                      <div className="min-w-0 flex-1"><h3 className="text-[15px] leading-tight font-semibold">{x.name}</h3><p className="mt-1 text-[13px] leading-snug text-label">{x.how}{e.sided ? ' Je Seite.' : ''}</p></div>
                    </li>
                  )
                })}
              </ul>
            </section>
          ))}
          {!power && <section className="flex flex-wrap items-center justify-between gap-3"><h2 className="text-[14px] font-semibold">Wie oft pro Woche?</h2><Segmented label="Stabi pro Woche" value={perWeek ?? STAB_WEEK} options={PER_WEEK.map((v) => ({ v: v as number, t: `${v}-mal` }))} onChange={setPerWeek} /></section>}
          <p className="text-[13px] leading-snug text-label">Bei stechendem Schmerz aufhören. Bleibt er länger, ärztlich abklären lassen.</p>
        </div>
      </div>
      <div className="shrink-0 border-t border-line bg-bg px-4 pt-3" style={{ paddingBottom: 'max(0.75rem, env(safe-area-inset-bottom))' }}>
        <button type="button" onClick={() => (tick(), setPlay(true))} className="mx-auto flex min-h-13 w-full max-w-xl items-center justify-center gap-2 rounded-lg bg-text px-3 text-[15px] font-semibold text-bg active:opacity-80"><Play size={18} aria-hidden /> {min} Minuten starten</button>
      </div>
      {play && <StabiPlayer steps={steps} focus={spec.focus} name={spec.title} onClose={(done) => (setPlay(false), done && close())} />}
    </motion.div>
  )
}
