import { useClockNow, useHour } from '../lib/clock'
import { colors } from '../theme/tokens'
import { wisdomFor, type Theme } from '../lib/lumoWisdom'
import { useEffect, useRef, useState } from 'react'
import { motion } from 'framer-motion'
import { isoDay } from '../api/intervals'
import { BREATH_PRAYERS, EVENING, MORNING, psalmOfWeek } from '../lib/faith'
import { tick } from '../lib/haptics'
import { streak, useFaith } from '../store/faithStore'
import { useSettings } from '../store/settingsStore'
import { useUi } from '../store/uiStore'
import { monday } from '../utils/sport'
import { Sheet } from './Sheet'

/* ------------------------------ Bilder ------------------------------ */

/* ------------------------------ Kacheln ------------------------------ */

/** Morgen- bzw. Abendsegen nach Uhrzeit */
export function BlessingTile() {
  const on = useSettings((s) => s.verses)
  const [open, setOpen] = useState(false)
  const h = useHour()
  const date = isoDay(useUi((s) => s.date))
  const { thanks, addThanks } = useFaith()
  const [note, setNote] = useState('')
  if (!on) return null
  const evening = h >= 17 || h < 4
  const txt = evening ? EVENING : MORNING
  return (
    <div className="card relative h-full w-full overflow-hidden px-3.5 py-3 text-left">
      <button type="button" onClick={() => (tick(), setOpen(!open))} className="absolute inset-0" aria-label={open ? 'Segen einklappen' : 'Segen ganz lesen'} />
      <svg className="pointer-events-none absolute -right-3 -top-3 opacity-60" width="90" height="90" viewBox="0 0 90 90" aria-hidden>
        {evening ? (
          <>
            <circle cx="55" cy="35" r="18" fill="#C8D3EA" />
            <circle cx="63" cy="29" r="16" fill="var(--color-card)" />
            {[[20, 20], [30, 50], [78, 62], [12, 70]].map(([x, y]) => <circle key={x} cx={x} cy={y} r="1.4" fill="#fff" />)}
          </>
        ) : (
          <>
            <circle cx="50" cy="60" r="18" fill="#FFC95E" />
            {Array.from({ length: 7 }, (_, i) => {
              const a = Math.PI + (i / 6) * Math.PI
              return <line key={i} x1={50 + Math.cos(a) * 24} y1={60 + Math.sin(a) * 24} x2={50 + Math.cos(a) * 34} y2={60 + Math.sin(a) * 34} stroke="#FFC95E" strokeWidth="2.5" strokeLinecap="round" />
            })}
          </>
        )}
      </svg>
      <p className="label">{evening ? 'Abendsegen' : 'Morgensegen'}</p>
      <p className={`pointer-events-none relative mt-1 font-serif text-[13px] leading-snug italic ${open ? '' : 'line-clamp-3'}`}>{txt}</p>
      <p className="mt-1 text-[12px] text-label">Martin Luther</p>
      {evening && (() => {
        const today = thanks.filter((x) => x.date === date)
        return (
          <div className="relative mt-2 border-t border-line pt-2">
            {today.map((x, i) => (
              <p key={i} className="text-[12.5px]">Dankbar für: {x.t}</p>
            ))}
            {open && (
              <form
                className="mt-1 flex gap-2"
                onSubmit={(e) => {
                  e.preventDefault()
                  if (note.trim()) (tick(), addThanks(date, note.trim()), setNote(''))
                }}
              >
                <input value={note} onChange={(e) => setNote(e.target.value)} placeholder="Dank oder Gebet für heute (freiwillig)" className="min-h-9 min-w-0 flex-1 rounded-md border border-line bg-transparent px-2 text-[13px]" aria-label="Dank oder Gebet" />
                <button type="submit" className="min-h-9 rounded-md bg-text px-3 text-xs font-semibold text-bg">+</button>
              </form>
            )}
          </div>
        )
      })()}
    </div>
  )
}

/** Psalm der Woche (lädt die Psalmen erst bei Bedarf) */
export function PsalmTile() {
  const on = useSettings((s) => s.verses)
  const date = useUi((s) => s.date)
  const n = psalmOfWeek(isoDay(date))
  const [ps, setPs] = useState<{ n: number; v: string[] } | null>(null)
  const [open, setOpen] = useState(false)
  useEffect(() => {
    let live = true
    import('../lib/psalms.json').then((m) => live && setPs((m.default as Record<string, { n: number; v: string[] }>)[String(n)] ?? null))
    return () => {
      live = false
    }
  }, [n])
  if (!on || !ps) return null
  const lines = open ? ps.v : ps.v.slice(0, 2)
  return (
    <button type="button" onClick={() => (tick(), setOpen(!open))} className="card h-full w-full px-3.5 py-3 text-left">
      <div className="flex items-baseline justify-between">
        <p className="label">Psalm der Woche</p>
        <p className="text-xs text-label">Psalm {n}</p>
      </div>
      <div className="mt-1 space-y-1 font-serif text-[13px] leading-snug italic">
        {lines.map((l, i) => (
          <p key={i}>{l}</p>
        ))}
      </div>
      <p className="mt-1 text-[12px] text-label">{open ? (ps.n > ps.v.length ? `… ${ps.n} Verse – weiterlesen in der Bibel` : '') : 'antippen zum Weiterlesen'}</p>
    </button>
  )
}

/** Dankbarkeit: ein Satz am Tag */
export function GratitudeTile() {
  const on = useSettings((s) => s.verses)
  const date = isoDay(useUi((s) => s.date))
  const { thanks, addThanks } = useFaith()
  const [t, setT] = useState('')
  if (!on) return null
  const today = thanks.filter((x) => x.date === date)
  const n = streak(thanks.map((x) => x.date), date)
  return (
    <div className="card h-full px-3.5 py-3">
      <div className="flex items-baseline justify-between">
        <p className="label">Dankbar für …</p>
        {n > 0 && <p className="text-xs text-label">{n} Tage in Folge</p>}
      </div>
      {today.map((x, i) => (
        <p key={i} className="mt-1 text-sm">• {x.t}</p>
      ))}
      <form
        className="mt-2 flex gap-2"
        onSubmit={(e) => {
          e.preventDefault()
          if (t.trim()) {
            tick()
            addThanks(date, t.trim())
            setT('')
          }
        }}
      >
        <input value={t} onChange={(e) => setT(e.target.value)} placeholder="heute …" className="min-h-9 min-w-0 flex-1 rounded-lg border border-line bg-transparent px-2 text-sm" aria-label="Wofür bist du dankbar?" />
        <button type="submit" className="min-h-9 rounded-lg bg-text px-3 text-xs font-semibold text-bg">+</button>
      </form>
      <p className="mt-1 text-[12px] text-label">„Seid dankbar in allen Dingen.“ 1. Thess. 5,18</p>
    </div>
  )
}

/* ---------------------------- Stille-Minute ---------------------------- */

const IN = 5000
const OUT = 6000

/** Atemgebet: 5 s ein, 6 s aus (≈ 5,5 Atemzüge/min – Resonanzatmung, hebt die HRV; Lehrer & Gevirtz 2014) */
export function StilleSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [min, setMin] = useState(2)
  const [run, setRun] = useState(false)
  const [phase, setPhase] = useState<'in' | 'out'>('in')
  const [left, setLeft] = useState(0)
  const [pi, setPi] = useState(() => Math.floor(Date.now() / 864e5) % BREATH_PRAYERS.length)
  const addStille = useFaith((s) => s.addStille)
  const t0 = useRef(0)
  useEffect(() => {
    if (!run) return
    t0.current = Date.now()
    const total = min * 60000
    const id = setInterval(() => {
      const el = Date.now() - t0.current
      const cyc = el % (IN + OUT)
      setPhase(cyc < IN ? 'in' : 'out')
      setLeft(Math.max(0, Math.ceil((total - el) / 1000)))
      if (el >= total) {
        clearInterval(id)
        setRun(false)
        addStille(isoDay(new Date()), min)
        tick()
      }
    }, 200)
    return () => clearInterval(id)
  }, [run, min, addStille])
  const p = BREATH_PRAYERS[pi]
  return (
    <Sheet open={open} onClose={() => (setRun(false), onClose())} title="Stille">
      <div className="flex flex-col items-center gap-4 py-2">
        <div className="relative grid h-56 w-56 place-items-center">
          <motion.div
            className="absolute rounded-full"
            style={{ background: 'radial-gradient(circle, #9BB5DA55, #9BB5DA11 70%)', border: '1px solid #9BB5DA66' }}
            animate={run ? { width: phase === 'in' ? 220 : 110, height: phase === 'in' ? 220 : 110 } : { width: 140, height: 140 }}
            transition={{ duration: (phase === 'in' ? IN : OUT) / 1000, ease: 'easeInOut' }}
          />
          <div className="relative px-6 text-center">
            <p className="font-serif text-base italic">{!run ? p.inn + ' ' + p.out : phase === 'in' ? p.inn : p.out}</p>
            <p className="mt-1 text-xs text-label">{run ? (phase === 'in' ? 'einatmen' : 'ausatmen') + ` · ${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}` : p.src}</p>
          </div>
        </div>
        {!run && (
          <>
            <div className="flex gap-2">
              {[1, 2, 5].map((m) => (
                <button key={m} type="button" onClick={() => setMin(m)} className={`min-h-9 rounded-md border px-4 text-xs font-semibold ${min === m ? 'border-text bg-text text-bg' : 'border-line text-label'}`}>
                  {m} min
                </button>
              ))}
            </div>
            <div className="flex gap-2">
              <button type="button" onClick={() => setPi((pi + 1) % BREATH_PRAYERS.length)} className="min-h-10 rounded-xl border border-line px-4 text-sm">anderes Gebet</button>
              <button type="button" onClick={() => (tick(), setRun(true))} className="min-h-10 rounded-xl bg-text px-6 text-sm font-semibold text-bg">Beginnen</button>
            </div>
            <p className="px-4 text-center text-xs text-label">Langsames Atmen (≈ 6/min) hebt in Studien die HRV, vor allem während der Übung.</p>
          </>
        )}
      </div>
    </Sheet>
  )
}

export function StilleTile() {
  const on = useSettings((s) => s.verses)
  const [open, setOpen] = useState(false)
  const { stille } = useFaith()
  const from = monday(isoDay(useClockNow()))
  if (!on) return null
  const week = stille.filter((x) => x.date >= from).reduce((s, x) => s + x.min, 0)
  return (
    <>
      <button type="button" onClick={() => (tick(), setOpen(true))} className="card relative h-full w-full overflow-hidden px-3.5 py-3 text-left">
        <svg className="pointer-events-none absolute -right-4 -bottom-4 opacity-50" width="100" height="100" viewBox="0 0 100 100" aria-hidden>
          {[40, 30, 20].map((r) => (
            <circle key={r} cx="50" cy="50" r={r} fill="none" stroke={colors.sleep} strokeWidth="1.5" />
          ))}
        </svg>
        <p className="label">Stille-Minute</p>
        <p className="mt-1 text-sm">Atemgebet</p>
        <p className="text-xs text-label">{week ? `${week} min diese Woche` : 'Seid stille und erkennet …'}</p>
      </button>
      <StilleSheet open={open} onClose={() => setOpen(false)} />
    </>
  )
}

/** dezente Schlusszeile: Bibelweisheit in heutigen Worten, wie in einer Predigt (abschaltbar) */
export function VerseLine({ th }: { th: Theme[] }) {
  const on = useSettings((s) => s.verses)
  const day = isoDay(useUi((s) => s.date))
  if (!on) return null
  const w = wisdomFor(day, th, 3)
  const t = w.t
  const r = `frei nach ${w.ref}`
  return (
    <figure className="paper mx-auto max-w-md px-4 pt-1 text-center">
      <div className="mx-auto mb-1 flex items-center gap-2 text-label/60" aria-hidden>
        <span className="h-px flex-1 bg-line" />
        <span className="text-[12px]">✝</span>
        <span className="h-px flex-1 bg-line" />
      </div>
      <blockquote className="font-serif text-[13px] leading-snug italic text-label">„{t}“</blockquote>
      <figcaption className="mt-0.5 text-[12px] text-label/80">{r}</figcaption>
    </figure>
  )
}
