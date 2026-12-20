import { useEffect, useRef, useState } from 'react'
import { motion } from 'framer-motion'
import { isoDay } from '../api/intervals'
import { BREATH_PRAYERS, churchDay, EVENING, LITURGY, MORNING, psalmOfWeek, seasonVerse, type ChurchDay } from '../lib/faith'
import { tick } from '../lib/haptics'
import { streak, useFaith } from '../store/faithStore'
import { useSettings } from '../store/settingsStore'
import { useUi } from '../store/uiStore'
import { Sheet } from './Sheet'

/* ------------------------------ Bilder ------------------------------ */

/** Adventskranz mit n brennenden Kerzen */
export function AdventWreath({ lit, size = 120 }: { lit: number; size?: number }) {
  const xs = [28, 48, 72, 92]
  return (
    <svg width={size} height={size * 0.7} viewBox="0 0 120 84" aria-hidden>
      <ellipse cx="60" cy="66" rx="52" ry="13" fill="#2F5D3A" />
      {Array.from({ length: 22 }, (_, i) => {
        const a = (i / 22) * Math.PI * 2
        return <ellipse key={i} cx={60 + Math.cos(a) * 46} cy={66 + Math.sin(a) * 11} rx="9" ry="4" fill={i % 2 ? '#3F7A4C' : '#26503A'} transform={`rotate(${(a * 180) / Math.PI} ${60 + Math.cos(a) * 46} ${66 + Math.sin(a) * 11})`} />
      })}
      {[0.4, 1.9, 3.3, 4.8].map((a, i) => <circle key={i} cx={60 + Math.cos(a) * 44} cy={66 + Math.sin(a) * 10} r="3.2" fill="#C8463F" />)}
      {xs.map((x, i) => (
        <g key={x}>
          <rect x={x - 5} y={36 - (i % 2) * 4} width="10" height={30 + (i % 2) * 4} rx="2" fill="#8E6FC4" />
          {i < lit && (
            <motion.path
              d={`M${x} ${20 - (i % 2) * 4} C${x + 5} ${27 - (i % 2) * 4} ${x + 4} ${33 - (i % 2) * 4} ${x} ${33 - (i % 2) * 4} C${x - 4} ${33 - (i % 2) * 4} ${x - 5} ${27 - (i % 2) * 4} ${x} ${20 - (i % 2) * 4}Z`}
              fill="#FFC95E"
              style={{ transformOrigin: `${x}px ${33 - (i % 2) * 4}px` }}
              animate={{ scaleY: [1, 1.15, 0.95, 1.08, 1], scaleX: [1, 0.92, 1.05, 0.96, 1] }}
              transition={{ duration: 1.6 + i * 0.2, repeat: Infinity }}
            />
          )}
          {i < lit && <circle cx={x} cy={28 - (i % 2) * 4} r="12" fill="#FFC95E" opacity="0.12" />}
        </g>
      ))}
    </svg>
  )
}

/** Sinnbild je Zeit im Kirchenjahr */
export function SeasonArt({ c, size = 96 }: { c: ChurchDay; size?: number }) {
  if (c.season === 'Advent') return <AdventWreath lit={c.candles} size={size * 1.25} />
  const col = LITURGY[c.color]
  const s = c.season
  return (
    <svg width={size} height={size} viewBox="0 0 100 100" aria-hidden>
      <circle cx="50" cy="50" r="44" fill={col} opacity="0.12" />
      {(s === 'Weihnachtszeit' || s === 'Epiphaniaszeit') && (
        <g>
          <motion.path d="M50 14 L56 42 L84 50 L56 58 L50 86 L44 58 L16 50 L44 42Z" fill="#FFD77A" animate={{ opacity: [0.8, 1, 0.8] }} transition={{ duration: 3, repeat: Infinity }} />
          <circle cx="50" cy="50" r="6" fill="#fff" />
        </g>
      )}
      {s === 'Passionszeit' && <path d="M46 18h8v22h18v8H54v36h-8V48H28v-8h18z" fill={col} />}
      {s === 'Osterzeit' && (
        <g>
          <circle cx="50" cy="62" r="20" fill="#FFD77A" />
          {Array.from({ length: 9 }, (_, i) => {
            const a = Math.PI + (i / 8) * Math.PI
            return <line key={i} x1={50 + Math.cos(a) * 26} y1={62 + Math.sin(a) * 26} x2={50 + Math.cos(a) * 38} y2={62 + Math.sin(a) * 38} stroke="#FFD77A" strokeWidth="3" strokeLinecap="round" />
          })}
          <rect x="8" y="62" width="84" height="26" fill="var(--color-card)" />
          <path d="M14 70 Q50 60 86 70" stroke={col} strokeWidth="2" fill="none" />
        </g>
      )}
      {s === 'Pfingsten' && (
        <g>
          <path d="M50 80 C30 70 30 48 44 34 C44 46 52 48 52 40 C52 30 58 26 60 18 C74 36 74 70 50 80Z" fill="#E3714F" />
          <path d="M50 76 C40 68 40 56 48 48 C50 56 58 58 58 50 C64 60 62 72 50 76Z" fill="#FFC95E" />
        </g>
      )}
      {(s === 'Trinitatiszeit' || s === 'Vorpassionszeit' || s === 'Ende des Kirchenjahres') && (
        <g>
          <path d="M50 86 V40" stroke="#C9A25A" strokeWidth="3" />
          {[0, 1, 2, 3, 4].map((i) => (
            <g key={i}>
              <ellipse cx={44} cy={30 + i * 10} rx="5" ry="8" fill="#E3B05F" transform={`rotate(-25 44 ${30 + i * 10})`} />
              <ellipse cx={56} cy={30 + i * 10} rx="5" ry="8" fill="#E3B05F" transform={`rotate(25 56 ${30 + i * 10})`} />
            </g>
          ))}
          <ellipse cx="50" cy="22" rx="5" ry="9" fill="#E3B05F" />
        </g>
      )}
    </svg>
  )
}

/* ------------------------------ Kacheln ------------------------------ */

function useChurch() {
  const date = useUi((s) => s.date)
  return churchDay(isoDay(date))
}

/** Kirchenjahr: Zeit, Farbe, Fest, Wochenspruch, Bild */
export function ChurchTile() {
  const on = useSettings((s) => s.verses)
  const c = useChurch()
  if (!on) return null
  const v = seasonVerse(c)
  const col = LITURGY[c.color]
  return (
    <div className="card relative h-full overflow-hidden p-3.5" style={{ background: `linear-gradient(135deg, ${col}2a, transparent 70%), var(--color-card)` }}>
      <div className="absolute inset-y-0 left-0 w-1" style={{ background: col }} />
      <div className="flex items-center gap-3">
        <div className="shrink-0">
          <SeasonArt c={c} size={76} />
        </div>
        <div className="min-w-0">
          <p className="text-[10px] font-bold tracking-[0.18em] uppercase" style={{ color: col }}>
            {c.feast ?? c.season}
          </p>
          {c.feast && <p className="text-[11px] text-label">{c.season}</p>}
          {v && (
            <>
              <p className="mt-1 font-serif text-[13px] leading-snug italic">„{v.t}“</p>
              <p className="text-[10px] text-label">{v.ref}</p>
            </>
          )}
        </div>
      </div>
    </div>
  )
}

/** Morgen- bzw. Abendsegen nach Uhrzeit */
export function BlessingTile() {
  const on = useSettings((s) => s.verses)
  const [open, setOpen] = useState(false)
  const [h] = useState(() => new Date().getHours())
  if (!on) return null
  const evening = h >= 17 || h < 4
  const txt = evening ? EVENING : MORNING
  return (
    <button type="button" onClick={() => (tick(), setOpen(!open))} className="card relative h-full w-full overflow-hidden p-3.5 text-left">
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
      <p className={`relative mt-1 font-serif text-[13px] leading-snug italic ${open ? '' : 'line-clamp-3'}`}>{txt}</p>
      <p className="mt-1 text-[10px] text-label">Martin Luther</p>
    </button>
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
    <button type="button" onClick={() => (tick(), setOpen(!open))} className="card h-full w-full p-3.5 text-left">
      <div className="flex items-baseline justify-between">
        <p className="label">Psalm der Woche</p>
        <p className="text-[11px] text-label">Psalm {n}</p>
      </div>
      <div className="mt-1 space-y-1 font-serif text-[13px] leading-snug italic">
        {lines.map((l, i) => (
          <p key={i}>{l}</p>
        ))}
      </div>
      <p className="mt-1 text-[10px] text-label">{open ? (ps.n > ps.v.length ? `… ${ps.n} Verse – weiterlesen in der Bibel` : '') : 'antippen zum Weiterlesen'}</p>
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
    <div className="card h-full p-3.5">
      <div className="flex items-baseline justify-between">
        <p className="label">Dankbar für …</p>
        {n > 0 && <p className="text-[11px] text-label">{n} Tage in Folge</p>}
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
      <p className="mt-1 text-[10px] text-label">„Seid dankbar in allen Dingen.“ 1. Thess. 5,18</p>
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
        addStille(new Date().toISOString().slice(0, 10), min)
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
            <p className="mt-1 text-[11px] text-label">{run ? (phase === 'in' ? 'einatmen' : 'ausatmen') + ` · ${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}` : p.src}</p>
          </div>
        </div>
        {!run && (
          <>
            <div className="flex gap-2">
              {[1, 2, 5].map((m) => (
                <button key={m} type="button" onClick={() => setMin(m)} className={`min-h-9 rounded-full border px-4 text-xs font-semibold ${min === m ? 'border-text bg-text text-bg' : 'border-line text-label'}`}>
                  {m} min
                </button>
              ))}
            </div>
            <div className="flex gap-2">
              <button type="button" onClick={() => setPi((pi + 1) % BREATH_PRAYERS.length)} className="min-h-10 rounded-xl border border-line px-4 text-sm">anderes Gebet</button>
              <button type="button" onClick={() => (tick(), setRun(true))} className="min-h-10 rounded-xl bg-text px-6 text-sm font-semibold text-bg">Beginnen</button>
            </div>
            <p className="px-4 text-center text-[11px] text-label">Langsames Atmen (≈ 6/min) beruhigt das Nervensystem und hebt die HRV.</p>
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
  const [now] = useState(() => Date.now())
  if (!on) return null
  const week = stille.filter((x) => Date.parse(x.date) > now - 7 * 864e5).reduce((s, x) => s + x.min, 0)
  return (
    <>
      <button type="button" onClick={() => (tick(), setOpen(true))} className="card relative h-full w-full overflow-hidden p-3.5 text-left">
        <svg className="pointer-events-none absolute -right-4 -bottom-4 opacity-50" width="100" height="100" viewBox="0 0 100 100" aria-hidden>
          {[40, 30, 20].map((r, i) => (
            <motion.circle key={r} cx="50" cy="50" r={r} fill="none" stroke="#9BB5DA" strokeWidth="1.5" animate={{ r: [r, r + 6, r] }} transition={{ duration: 11, repeat: Infinity, delay: i * 0.6 }} />
          ))}
        </svg>
        <p className="label">Stille-Minute</p>
        <p className="mt-1 text-sm">Atemgebet</p>
        <p className="text-[11px] text-label">{week ? `${week} min diese Woche` : 'Seid stille und erkennet …'}</p>
      </button>
      <StilleSheet open={open} onClose={() => setOpen(false)} />
    </>
  )
}

/** dezente Verszeile passend zur Seite (abschaltbar) */
export function VerseLine({ t, r }: { t: string; r: string }) {
  const on = useSettings((s) => s.verses)
  if (!on) return null
  return (
    <p className="px-3 pt-1 text-center font-serif text-xs italic text-label">
      „{t}“ <span className="not-italic">– {r}</span>
    </p>
  )
}
