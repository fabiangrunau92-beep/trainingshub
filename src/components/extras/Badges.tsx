import { useMemo } from 'react'
import { useDaily } from '../../api/queries'
import { useTonight } from '../../lib/useTonight'
import { useSettings } from '../../store/settingsStore'
import { useUi } from '../../store/uiStore'
import { alpha, colors } from '../../theme/tokens'
import type { HeroKey } from '../lumo/HeroScene'
import { isTrainDay, underload } from '../../utils/science'
import { useAcwr } from './smartHooks'
import { useHc } from './HcCard'
import { useDataStatus } from './hooks'

type Tone = 'good' | 'warn' | 'bad' | 'info'
interface B {
  t: string
  tone: Tone
}
const TONE: Record<Tone, string> = { good: colors.recGreen, warn: colors.recYellow, bad: colors.recRed, info: colors.strain }

export function Chip({ t, tone }: B) {
  const c = TONE[tone]
  return (
    <span className="inline-flex h-6 items-center rounded-[4px] px-2 text-[12px] leading-none font-semibold whitespace-nowrap" style={{ background: alpha(c, 15), color: c, boxShadow: `inset 0 0 0 1px ${alpha(c, 25)}` }}>
      {t}
    </span>
  )
}

const mean = (v: number[]) => (v.length ? v.reduce((a, b) => a + b, 0) / v.length : null)
const sd = (v: number[]) => {
  const m = mean(v)
  return m == null || v.length < 2 ? null : Math.sqrt(v.reduce((s, x) => s + (x - m) ** 2, 0) / (v.length - 1))
}

/** Kurze Status-Hinweise je Bereich (wie „Stufe wackelt“) */
export function useBadges(id: HeroKey): B[] {
  const rows = useDaily(useUi((s) => s.date), 90)
  const a = useAcwr()
  const t = useTonight()
  const goal = useSettings((s) => s.manual.sleepGoalH) ?? 8
  const hc = useHc(useUi((s) => s.date))
  const st = useDataStatus(useUi((s) => s.date))
  return useMemo(() => {
    const out: B[] = []
    // Datenqualität zuerst: fehlende Werte von heute (verspätet) oder dieses Tages (lückenhaft)
    if (st && (id === 'recovery' || id === 'sleep') && st.missing.length) out.push(st.state === 'verspätet' ? { t: 'Werte kommen noch', tone: 'info' } : { t: 'Werte fehlen', tone: 'warn' })
    if (rows.length < 14) return out
    const last = rows.at(-1)!
    const prev = rows.slice(-31, -1)
    if (id === 'recovery') {
      const h = prev.map((r) => r.hrv).filter((x): x is number => x != null)
      const m = mean(h)
      const s = sd(h)
      if (last.hrv != null && m != null && s) {
        if (last.hrv >= m + s) out.push({ t: 'HRV über Normal', tone: 'good' })
        else if (last.hrv <= m - s) out.push({ t: 'HRV unter Normal', tone: 'bad' })
      }
      const r = prev.map((x) => x.rhr).filter((x): x is number => x != null)
      const rm = mean(r)
      if (last.rhr != null && rm != null && last.rhr - rm >= 5) out.push({ t: `Ruhepuls +${Math.round(last.rhr - rm)}`, tone: 'warn' })
      let g = 0
      for (let i = rows.length - 1; i >= 0 && (rows[i].recovery ?? 0) >= 67; i--) g++
      if (g >= 3) out.push({ t: `${g}× grün in Folge`, tone: 'good' })
      if (hc?.respUp != null && hc.respUp >= 1) out.push({ t: 'Atemfrequenz erhöht', tone: 'warn' })
      if (hc?.spo2Low) out.push({ t: 'Sauerstoff niedrig', tone: 'warn' })
    }
    if (id === 'sleep') {
      const w = rows.slice(-7).map((r) => r.sleepH).filter((x): x is number => x != null)
      const m = mean(w)
      if (m != null && w.length >= 5) out.push(m >= goal - 0.15 ? { t: 'Schlafziel gehalten', tone: 'good' } : { t: `Ø ${(goal - m).toFixed(1).replace('.', ',')} h unter Ziel`, tone: 'warn' })
      const s = sd(w)
      if (s != null && s > 1.2) out.push({ t: 'Schlaf unregelmäßig', tone: 'warn' })
      if (t && t.bank.balanceH <= -5) out.push({ t: 'Schlafschuld hoch', tone: 'bad' })
      else if (t && t.bank.balanceH >= 0) out.push({ t: 'Schlafkonto im Plus', tone: 'good' })
    }
    if (id === 'strain' || id === 'age') {
      // rot/gelb zeigt die Ampel im Seitenkopf schon – kein doppelter Hinweis
      if (underload(a)) out.push({ t: 'Unterfordert', tone: 'info' })
      let on = 0
      for (let i = rows.length - 1; i >= 0 && isTrainDay(rows[i].load); i--) on++
      let off = 0
      for (let i = rows.length - 1; i >= 0 && !isTrainDay(rows[i].load); i--) off++
      if (on >= 6) out.push({ t: `${on} Tage am Stück – Ruhetag?`, tone: 'warn' })
      // ohne eine einzige Einheit im Zeitraum ist die Länge der Pause unbekannt
      if (off >= 4 && off < rows.length) out.push({ t: `${off} Tage Pause`, tone: 'info' })
      const ctl = rows.map((r) => r.ctl).filter((x): x is number => x != null)
      if (ctl.length > 30 && last.ctl != null && last.ctl >= Math.max(...ctl) - 0.3) out.push({ t: 'Fitness-Hoch seit 90 Tagen', tone: 'good' })
      if (last.tsb != null && last.tsb >= 10) out.push({ t: 'Form hoch', tone: 'good' })
      else if (last.tsb != null && last.tsb <= -30) out.push({ t: 'Form sehr tief', tone: 'bad' })
    }
    return out.slice(0, 3)
  }, [rows, id, a, t, goal, hc, st])
}

export function BadgeRow({ id }: { id: HeroKey }) {
  const b = useBadges(id)
  if (!b.length) return null
  return (
    <div className="mb-3 flex flex-wrap gap-1.5">
      {b.map((x) => (
        <Chip key={x.t} {...x} />
      ))}
    </div>
  )
}
