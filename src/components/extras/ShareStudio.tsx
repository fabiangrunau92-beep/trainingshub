import { alpha } from '../../theme/tokens'
// oxlint-disable react/only-export-components -- Teilen-Studio + Datentyp
import { useRef, useState } from 'react'
import { Share2 } from 'lucide-react'
import { shareElement } from '../../lib/share'
import { tick } from '../../lib/haptics'
import type { Extra, Outfit } from '../../lib/lumoOutfit'
import type { LumoMood } from '../../lib/lumo'
import { useUi } from '../../store/uiStore'
import { LumoFace } from '../lumo/LumoFace'
import { Sheet } from '../Sheet'

export interface ShareData {
  /** kleine Zeile oben, z. B. „Lauf · 20.12.2026“ */
  kicker: string
  big: string
  unit?: string
  title: string
  sub?: string
  stats?: [string, string][]
  color: string
  /** Mini-Verlauf (z. B. Monate, Höhenprofil) */
  bars?: number[]
  outfit?: Outfit
  extra?: Extra
  mood?: LumoMood
  seed?: string
}

/** trockene, augenzwinkernde Lumo-Sprüche – lustig, nicht kindisch */
const QUIPS = [
  'Lumo hat nachgezählt. Stimmt.',
  'Die Beine sagen nein, die Daten sagen ja.',
  'Vom Labor geprüft. Kittel hält noch.',
  'Kein Filter. Nur Puls.',
  'Sofa wurde informiert.',
  'Signifikant verschwitzt.',
  'Gemessen, nicht geträumt.',
  'Heute nicht im Labor geblieben.',
  'Laktat? Kenn ich. Aufgeben? Nie gehört.',
  'Training ist, wenn die Kurve mitläuft.',
]
const hash = (s: string) => [...s].reduce((h, c) => (h * 31 + c.charCodeAt(0)) | 0, 7)

type Style = 'story' | 'sticker' | 'card'

function Art({ d, style, quip }: { d: ShareData; style: Style; quip: string }) {
  const sticker = style === 'sticker'
  const story = style === 'story'
  const max = d.bars?.length ? Math.max(...d.bars, 1) : 1
  return (
    <div
      data-theme="dark"
      className="relative flex flex-col overflow-hidden text-white"
      style={{
        width: 360,
        height: story ? 640 : sticker ? 360 : 450,
        background: sticker ? 'transparent' : `radial-gradient(120% 70% at 80% 0%, ${alpha(d.color, 33)}, transparent 60%), radial-gradient(90% 60% at 0% 100%, #2A2350, transparent 70%), #0A1120`,
        fontFamily: 'inherit',
      }}
    >
      {!sticker && (
        <svg className="absolute inset-0 h-full w-full opacity-[0.07]" aria-hidden>
          <defs>
            <pattern id="gr" width="24" height="24" patternUnits="userSpaceOnUse">
              <path d="M24 0 H0 V24" stroke="#fff" strokeWidth="1" fill="none" />
            </pattern>
          </defs>
          <rect width="100%" height="100%" fill="url(#gr)" />
        </svg>
      )}
      <div className={`relative flex flex-1 flex-col ${sticker ? 'items-center justify-center p-4 text-center' : 'p-7'}`} style={sticker ? { textShadow: '0 2px 10px rgba(0,0,0,0.55)' } : undefined}>
        {!sticker && <p className="text-[12px] font-bold tracking-[0.22em] uppercase" style={{ color: d.color }}>{d.kicker}</p>}
        <div className={story ? 'mt-auto' : sticker ? '' : 'mt-4'}>
          <p className="leading-none font-black tracking-tight" style={{ fontSize: Math.min(sticker ? 72 : story ? 88 : 72, Math.floor(560 / Math.max(1, d.big.length + (d.unit ? d.unit.length * 0.4 : 0)))), color: sticker ? '#fff' : d.color }}>
            {d.big}
            {d.unit && <span className="ml-2 text-[26px] font-bold text-white/80">{d.unit}</span>}
          </p>
          <p className="mt-2 text-[22px] leading-tight font-extrabold">{d.title}</p>
          {d.sub && <p className="mt-1 text-[14px] leading-snug text-white/75">{d.sub}</p>}
        </div>
        {d.stats && d.stats.length > 0 && (
          <div className={`mt-5 grid gap-x-4 gap-y-2 ${sticker ? 'grid-cols-3' : 'grid-cols-3'}`}>
            {d.stats.slice(0, 6).map(([k, v]) => (
              <div key={k}>
                <p className="text-[18px] leading-tight font-bold tabular-nums">{v}</p>
                <p className="text-[12px] tracking-wide text-white/65 uppercase">{k}</p>
              </div>
            ))}
          </div>
        )}
        {d.bars && d.bars.length > 1 && !sticker && (
          <div className="mt-5 flex h-16 items-end gap-[3px]">
            {d.bars.map((v, i) => (
              <span key={i} className="flex-1 rounded-t-[2px]" style={{ height: `${Math.max(4, (v / max) * 100)}%`, background: d.color, opacity: 0.35 + 0.65 * (v / max) }} />
            ))}
          </div>
        )}
        <div className={`flex items-end gap-3 ${story ? 'mt-8' : 'mt-5'} ${sticker ? 'justify-center' : ''}`}>
          <LumoFace bare={sticker} mood={d.mood ?? 'cheer'} size={sticker ? 74 : 86} outfit={d.outfit ?? 'medal'} extra={d.extra ?? 'sunglasses'} />
          <div className={`pb-2 ${sticker ? 'text-left' : ''}`}>
            <p className="max-w-[210px] rounded-md rounded-bl-none bg-white px-2.5 py-1.5 text-[13px] leading-snug font-semibold text-[#141B2D]">{quip}</p>
            <p className="mt-1.5 text-[12px] font-bold tracking-[0.18em] text-white/70">FITNESS HUB</p>
          </div>
        </div>
      </div>
    </div>
  )
}

/** Teilen-Studio: Story (9:16), Karte (4:5) oder Sticker mit transparentem Hintergrund */
export function ShareSheet({ data, open, onClose }: { data: ShareData | null; open: boolean; onClose: () => void }) {
  const ref = useRef<HTMLDivElement>(null)
  const [style, setStyle] = useState<Style>('story')
  const [q, setQ] = useState(0)
  const [busy, setBusy] = useState(false)
  const notify = useUi((s) => s.notify)
  if (!data) return null
  const quip = QUIPS[(Math.abs(hash(data.seed ?? data.title)) + q) % QUIPS.length]
  const go = async () => {
    if (!ref.current) return
    setBusy(true)
    try {
      const r = await shareElement(ref.current, `fitnesshub-${style}.png`, { transparent: style === 'sticker', ratio: 3 })
      if (r === 'downloaded') notify?.('Bild gespeichert')
    } catch {
      notify?.('Teilen nicht möglich')
    } finally {
      setBusy(false)
    }
  }
  const scale = style === 'story' ? 0.62 : 0.8
  return (
    <Sheet open={open} onClose={onClose} title="Teilen">
      <div className="mb-3 flex gap-1.5">
        {([['story', 'Story 9:16'], ['card', 'Beitrag 4:5'], ['sticker', 'Sticker']] as [Style, string][]).map(([k, t]) => (
          <button key={k} type="button" onClick={() => setStyle(k)} className={`min-h-10 flex-1 rounded-md border text-sm ${style === k ? 'border-[var(--color-text)] bg-line font-semibold' : 'border-line text-label'}`}>
            {t}
          </button>
        ))}
      </div>
      <div className="mx-auto overflow-hidden rounded-lg" style={{ width: 360 * scale, height: (style === 'story' ? 640 : style === 'sticker' ? 360 : 450) * scale, background: style === 'sticker' ? 'repeating-conic-gradient(#2a3044 0% 25%, #1b2033 0% 50%) 50% / 16px 16px' : undefined }}>
        <div style={{ transform: `scale(${scale})`, transformOrigin: 'top left' }}>
          {/* feste Breite: sonst übernimmt das Bild die verkleinerte Breite der Vorschau und wird rechts abgeschnitten */}
          <div ref={ref} style={{ width: 360 }}>
            <Art d={data} style={style} quip={quip} />
          </div>
        </div>
      </div>
      <div className="mt-3 flex gap-2">
        <button type="button" onClick={() => (tick(), setQ((x) => x + 1))} className="min-h-11 rounded-md border border-line px-3 text-sm">
          Anderer Spruch
        </button>
        <button type="button" disabled={busy} onClick={() => (tick(), go())} className="flex min-h-11 flex-1 items-center justify-center gap-2 rounded-md text-sm font-semibold text-bg" style={{ background: data.color }}>
          <Share2 size={16} /> {busy ? 'Erstelle Bild …' : 'Teilen'}
        </button>
      </div>
      <p className="mt-2 text-[12px] text-label">Teilen öffnet Instagram, WhatsApp & Co. Sticker hat einen transparenten Hintergrund – ideal über dein eigenes Foto in der Story.</p>
    </Sheet>
  )
}

export function ShareButton({ make, label = 'Teilen' }: { make: () => ShareData | null; label?: string }) {
  const [d, setD] = useState<ShareData | null>(null)
  return (
    <>
      <button type="button" onClick={() => (tick(), setD(make()))} className="inline-flex min-h-9 items-center gap-1.5 rounded-md border border-line px-2.5 text-[13px] font-semibold">
        <Share2 size={14} /> {label}
      </button>
      <ShareSheet data={d} open={!!d} onClose={() => setD(null)} />
    </>
  )
}
