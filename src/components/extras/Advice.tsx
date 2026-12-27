// oxlint-disable react/only-export-components -- Karte + Hook gehören zusammen
import { useMemo, useState } from 'react'
import { CheckCircle2, ChevronDown, Lightbulb, TriangleAlert } from 'lucide-react'
import { isoDay } from '../../api/intervals'
import { useDaily, useGear, useIntervals, usePaceCurves, usePowerCurves, useProfile } from '../../api/queries'
import { rideCheck, runCheck } from '../../utils/zoneCheck'
import { defaultLife } from './Smart'
import { useTonight } from '../../lib/useTonight'
import { useSettings } from '../../store/settingsStore'
import { useSmart } from '../../store/smartStore'
import { isTodaySelected, useUi } from '../../store/uiStore'
import { colors } from '../../theme/tokens'
import { monotony } from '../../utils/load'
import { CAF_SLEEP_MG, caffeineAt, closedDays, durability, heatPenaltyPct, heatHrBpm, isTrainDay } from '../../utils/science'
import { toClock } from '../../utils/sleepPlan'
import { LONG_STREAK, longRun, streakAt } from '../../utils/duty'
import { useShifts } from '../../store/shiftStore'
import { afterNightStats, KIND_LABEL, minOfDay } from '../../utils/shifts'
import type { HeroKey } from '../lumo/HeroScene'
import { useAcwr } from './smartHooks'
import { useIllnessFlag } from './Phase'
import { useDataStatus, useNowWeather } from './hooks'
import { useFeelNow } from '../feel/useFeel'
import { listDe } from '../../utils/dataStatus'

const hmS = (h: number) => {
  const m = Math.round(h * 60)
  return `${Math.floor(m / 60)}:${String(m % 60).padStart(2, '0')}`
}

export interface AdviceItem {
  tone: 'warn' | 'tip' | 'good'
  t: string
}
const META = {
  warn: { I: TriangleAlert, c: colors.recYellow, l: 'Achtung' },
  tip: { I: Lightbulb, c: colors.strain2, l: 'Tipp' },
  good: { I: CheckCircle2, c: colors.recGreen, l: 'Läuft gut' },
} as const
const ORDER = { warn: 0, tip: 1, good: 2 }

/** Einheitlicher „Verbessern“-Block: Warnungen zuerst, dann Tipps, dann was gut läuft */
export function AdviceCard({ list, title = 'Verbessern', max = 3 }: { list: AdviceItem[]; title?: string; max?: number }) {
  const [all, setAll] = useState(false)
  if (!list.length) return null
  const sorted = [...list].sort((a, b) => ORDER[a.tone] - ORDER[b.tone])
  const shown = all ? sorted : sorted.slice(0, max)
  return (
    <section className="card mb-3 p-3.5">
      <h2 className="label mb-2">{title}</h2>
      <ul className="space-y-2">
        {shown.map((a) => {
          const m = META[a.tone]
          return (
            <li key={a.t} className="grid grid-cols-[18px_1fr] gap-x-2 text-[13.5px] leading-snug">
              <m.I size={16} className="mt-[2px]" style={{ color: m.c }} aria-label={m.l} />
              <span>{a.t}</span>
            </li>
          )
        })}
      </ul>
      {sorted.length > max && (
        <button type="button" onClick={() => setAll((x) => !x)} className="mt-2 flex min-h-9 items-center gap-1 text-[12.5px] font-semibold text-label">
          {all ? 'weniger' : `${sorted.length - max} weitere`} <ChevronDown size={14} className={all ? 'rotate-180' : ''} />
        </button>
      )}
    </section>
  )
}

const de1 = (v: number) => v.toFixed(1).replace('.', ',')

/** Welche Hinweise aus Gefühl und Antworten auf welche Seite gehören. Sie ändern weder Tageslimit noch Erholungswert */
const FEEL_ON: Partial<Record<HeroKey, string[]>> = {
  recovery: ['days', 'ill', 'chest', 'gap', 'stress', 'night', 'food'],
  sleep: ['sleep', 'awake', 'fooled', 'inertia'],
  strain: ['chest', 'pain', 'sore', 'today', 'load'],
}

/** Hinweise je Seite: Messwerte, dazu heute das Gefühl */
export function usePageAdvice(id: HeroKey): AdviceItem[] {
  const list = useDataAdvice(id)
  const n = useFeelNow()
  const today = useUi((s) => isTodaySelected(s.date))
  return useMemo(() => {
    const keys = FEEL_ON[id]
    // ohne Eingabe von heute gäbe es nur Rat aus einer Schätzung
    if (!n || !today || !keys || (!n.today.length && !n.tips.some((x) => ['ill', 'chest', 'pain', 'sore', 'food', 'stress'].includes(x.key)))) return list
    return [...n.tips.filter((x) => keys.includes(x.key)).map(({ tone, t }) => ({ tone, t })), ...list]
  }, [list, n, today, id])
}

/** Hinweise je Seite aus echten Daten */
function useDataAdvice(id: HeroKey): AdviceItem[] {
  const date = useUi((s) => s.date)
  const rows = useDaily(date, 60)
  const { data } = useIntervals()
  const a = useAcwr()
  const t = useTonight()
  const ill = useIllnessFlag()
  const w = useNowWeather()
  const doses = useSmart((s) => s.caffeine)
  const shifts = useShifts((s) => s.shifts)
  const shiftTo = useShifts((s) => s.to)
  const st = useDataStatus(date)
  const goal = useSettings((s) => s.manual.sleepGoalH) ?? 8
  const [now] = useState(() => Date.now())
  const end = isoDay(date)
  const { data: prof } = useProfile()
  const { data: pow } = usePowerCurves()
  const { data: pace } = usePaceCurves()
  const { data: gear } = useGear()
  const gearLife = useSmart((s) => s.gearLife)
  const zones = useMemo(() => {
    const run = prof?.sports.find((x) => x.types.includes('Run'))
    return { ride: rideCheck(prof?.ftp ?? null, pow), run: runCheck(run?.thresholdPace, pace) }
  }, [prof, pow, pace])
  return useMemo(() => {
    const out: AdviceItem[] = []
    if (rows.length < 14) return out
    const last = rows.at(-1)!
    const base = rows.slice(-31, -1)
    const mean = (f: (r: (typeof rows)[number]) => number | null) => {
      const v = base.map(f).filter((x): x is number => x != null)
      return v.length >= 7 ? v.reduce((s, x) => s + x, 0) / v.length : null
    }
    if (id === 'recovery') {
      if (ill) out.push({ tone: 'warn', t: 'Ruhepuls hoch und HRV tief zugleich – ein ungewöhnliches Muster für dich. Das kann vieles sein, etwa Stress, schlechter Schlaf oder ein Infekt. Heute kein intensives Training.' })
      // Tageslage zuerst, damit die Karte nie leer ist
      const rec = last.recovery
      const ago = st?.ageMin == null ? '' : st.ageMin < 2 ? ' (gerade abgerufen)' : st.ageMin < 120 ? ` (letzter Abruf vor ${st.ageMin} Minuten)` : ` (letzter Abruf vor ${Math.round(st.ageMin / 60)} Stunden)`
      if (rec == null && st?.state === 'verspätet') out.push({ tone: 'tip', t: `Von heute fehlen noch ${listDe(st.missing)}${ago}. Deine Uhr hat sie noch nicht an Intervals übertragen. Später oben aktualisieren, dann passen sich alle Empfehlungen an.` })
      else if (rec == null) out.push({ tone: 'tip', t: `Für diesen Tag fehlen ${st ? listDe(st.missing) : 'Werte'}. Ohne sie gibt es keinen Erholungswert.` })
      else if (st && st.missing.length) out.push({ tone: 'tip', t: `Erholung ohne ${listDe(st.missing)} berechnet – der Wert ist weniger sicher.` })
      else if (!ill && rec >= 67) out.push({ tone: 'good', t: `Erholung ${Math.round(rec)} %: ein grüner Tag. Wenn eine harte Einheit ansteht, dann heute.` })
      else if (t?.shift.afterNight) void 0 // eigener Hinweis unten
      else if (!ill && rec >= 34) out.push({ tone: 'tip', t: `Erholung ${Math.round(rec)} %: mittlerer Tag. Ruhige Grundlage oder Technik statt Intervalle.` })
      else if (!ill) out.push({ tone: 'warn', t: `Erholung nur ${Math.round(rec)} %: heute locker bewegen, früh schlafen, viel trinken.` })
      // Nach dem Nachtdienst: niedriger Wert ist erwartbar (innere Uhr verschoben) – Vergleich nur mit eigenen Tagen nach Nachtdiensten
      if (t?.shift.afterNight) {
        const byDay = new Map(rows.map((x) => [x.date, x.recovery]))
        const st = afterNightStats(shifts, (d) => byDay.get(d) ?? null, end)
        const cmp = st.n >= 2 && st.avg != null && rec != null ? ` Nach deinen letzten ${st.n} Nachtdiensten lag sie im Schnitt bei ${Math.round(st.avg)} %${rec >= st.avg ? ' – heute also eher besser.' : ' – heute etwas darunter.'}` : ''
        out.unshift({ tone: 'tip', t: `Nach dem Nachtdienst: Schlaf gegen die innere Uhr senkt HRV und hebt den Ruhepuls, auch ohne Überlastung.${cmp} Heute Schlaf nachholen, Training nur locker.` })
      }
      const h = mean((r) => r.hrv)
      if (last.hrv != null && h && last.hrv < h * 0.88) out.push({ tone: 'warn', t: `HRV ${Math.round(((h - last.hrv) / h) * 100)} % unter deinem Schnitt: locker bewegen, viel trinken, früh schlafen.` })
      else if (last.hrv != null && h && last.hrv > h * 1.08) out.push({ tone: 'good', t: 'HRV über deinem Schnitt – gute Grundlage für eine harte Einheit.' })
      const r = mean((x) => x.rhr)
      if (last.rhr != null && r && last.rhr - r >= 4 && !ill) out.push({ tone: 'warn', t: `Ruhepuls ${Math.round(last.rhr - r)} Schläge über normal – Stress, Alkohol, Hitze oder ein Infekt?` })
      const sl = rows.slice(-3).map((x) => x.sleepH).filter((x): x is number => x != null)
      if (sl.length === 3 && sl.every((x) => x < goal - 1)) out.push({ tone: 'tip', t: 'Drei kurze Nächte in Folge drücken die Erholung. Heute zuerst Schlaf.' })
    }
    if (id === 'sleep') {
      if (st && !st.sleep && st.state === 'verspätet') out.push({ tone: 'tip', t: 'Der Schlaf von letzter Nacht ist noch nicht in Intervals. Schlafkonto und Bettzeit rechnen bis dahin ohne diese Nacht.' })
      if (t) {
        const debt = Math.max(0, -t.bank.balanceH)
        // derselbe Wert wie Schlafkonto-Karte und Lumo (letzte 7 Nächte)
        if (debt >= 3) out.push({ tone: 'warn', t: `Schlafkonto −${hmS(debt)} h in den letzten 7 Nächten. ${t.b.paybackMin > 0 ? `Heute ab ${toClock(t.b.bedMin)} ins Bett – das baut ca. ${Math.round(t.b.paybackMin)} Minuten ab.` : t.b.sleepInMin > 0 ? `Morgen ist frei: bis zu ${t.b.sleepInMin} Minuten länger schlafen, mehr verschiebt die innere Uhr.` : `Heute spätestens ${toClock(t.b.latestMin)} ins Bett.`}` })
        else if (debt >= 1) out.push({ tone: 'tip', t: `Schlafkonto −${hmS(debt)} h in den letzten 7 Nächten. Heute ab ${toClock(t.b.bedMin)} ins Bett, dann ist es in wenigen Nächten weg.` })
        else if (t.bank.measured >= 7) out.push({ tone: 'good', t: 'Schlafkonto der letzten 7 Nächte ausgeglichen. Gleiche Bettzeit halten.' })
        if (t.bank.measured < 7) out.push({ tone: 'tip', t: `Nur ${t.bank.measured} von 7 Nächten gemessen. Nächte ohne Messung zählen nicht mit, das Schlafkonto ist also unvollständig.` })
        const bed = new Date(now)
        bed.setHours(0, 0, 0, 0)
        const caf = caffeineAt(doses, t.bedAt ?? bed.getTime() + t.b.bedMin * 60000)
        const n = t.shift.today
        if (t.shift.night && n) out.push({ tone: 'tip', t: `${KIND_LABEL[n.kind]} bis ${toClock(minOfDay(n.end))}: danach gleich schlafen. Letzter Kaffee etwa 6 Stunden vor Dienstende, sonst kann er den Tagschlaf stören.` })
        if (caf >= CAF_SLEEP_MG) out.push({ tone: 'warn', t: `Zur Bettzeit noch ≈ ${Math.round(caf)} mg Koffein im Blut – kein Kaffee mehr heute.` })
      }
      const w7 = rows.slice(-7).map((x) => x.sleepH).filter((x): x is number => x != null)
      if (w7.length >= 5) {
        const m = w7.reduce((s, x) => s + x, 0) / w7.length
        const sd = Math.sqrt(w7.reduce((s, x) => s + (x - m) ** 2, 0) / w7.length)
        if (sd > 1) out.push({ tone: 'tip', t: `Deine Schlafdauer schwankt um ±${de1(sd)} h. In einer großen Studie hing regelmäßiger Schlaf stärker mit der Lebenserwartung zusammen als langer (Windred 2024).` })
      }
    }
    if (id === 'strain' || id === 'age') {
      if (a?.zone === 'danger') out.push({ tone: 'warn', t: `Belastungsampel rot (${de1(a.ratio)}): Die letzte Woche war deutlich mehr, als dein Körper gewohnt ist. 2–3 lockere Tage.` })
      else if (a?.zone === 'high') out.push({ tone: 'warn', t: `Belastungsampel gelb (${de1(a.ratio)}): Last nicht weiter steigern.` })
      else if (a?.zone === 'low') out.push({ tone: 'tip', t: 'Weniger Last als gewohnt. Wer aufbauen will, steigert langsam, als Faustregel um etwa 10 % pro Woche.' })
      else if (a?.zone === 'sweet') out.push({ tone: 'good', t: 'Belastung im grünen Bereich: gleichmäßiger Aufbau. Eine Garantie gegen Verletzungen ist das nicht.' })
      const mo = monotony(closedDays(rows, isoDay(new Date())).slice(-7))
      if (mo && mo.monotony > 2) out.push({ tone: 'tip', t: 'Jeder Tag ähnlich hart. Wechsle mehr zwischen hart und locker: Bei hoher, gleichförmiger Last wurden Sportler in einer Studie öfter krank (Foster 1998).' })
      // Lange Dienstserie früh ankündigen; läuft sie schon lange, steht der Abschlag am Limit
      const run = shiftTo ? longRun(shifts, end, shiftTo) : null
      if (run && streakAt(shifts, end) < LONG_STREAK) {
        const f = (d: string) => new Date(d + 'T12:00:00').toLocaleDateString('de-DE', { weekday: 'long', day: 'numeric', month: 'numeric' })
        out.push({ tone: 'tip', t: `${run.n} Dienste in Folge von ${f(run.from)} bis ${f(run.to)} In dieser Zeit den Umfang halten, nicht steigern.` })
      }
      let on = 0
      for (let i = rows.length - 1; i >= 0 && isTrainDay(rows[i].load); i--) on++
      if (on >= 6) out.push({ tone: 'warn', t: `${on} Tage ohne Pause. Ein Ruhetag bringt jetzt mehr als eine weitere Einheit.` })
      if (w && w.temp >= 22) out.push({ tone: 'tip', t: `${Math.round(w.temp)} °C: rechne mit ≈ ${de1(heatPenaltyPct(w.temp))} % langsamerem Tempo und ≈ +${heatHrBpm(w.temp)} Puls. Nach Gefühl laufen, nicht nach Pace.` })
      if (w && w.temp <= 0) out.push({ tone: 'tip', t: `${Math.round(w.temp)} °C: 10 Minuten länger einlaufen, Intervalle eher drinnen.` })
      const du = data ? durability(data.activities, end) : null
      if (du) out.push(du.rating === 'gut' ? { tone: 'good', t: `Durchhaltevermögen stark: nur ${de1(du.median)} % Puls-Drift in langen Einheiten.` } : { tone: 'tip', t: `Puls-Drift ${de1(du.median)} % in langen Einheiten. Mehr lange, ruhige Einheiten verbessern das.` })
      const c0 = rows.at(-8)?.ctl
      if (c0 != null && last.ctl != null && last.ctl - c0 > 8) out.push({ tone: 'warn', t: `Fitness steigt ${de1(last.ctl - c0)} Punkte pro Woche – über 8 wird es riskant.` })
      // Zonen-Check: eingestellte Schwellen gegen die Leistungen der letzten 90 Tage
      const zr = zones.ride
      if (zr) out.push({ tone: 'tip', t: `FTP in Intervals ${Math.round(zr.set)} W, deine letzten 90 Tage passen eher zu ${zr.est} W. Deine Watt-Zonen sind dadurch ${zr.rel > 0 ? 'zu leicht' : 'zu hart'}. Grundlage: ${zr.basis}.` })
      const zu = zones.run
      if (zu) {
        const pc = (v: number) => {
          const s = Math.round(1000 / v)
          return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
        }
        out.push({ tone: 'tip', t: `Laufschwelle in Intervals ${pc(zu.set)} /km, deine Zeiten der letzten 90 Tage passen eher zu ${pc(zu.est)} /km. Tempo-Zonen in Intervals prüfen. Grundlage: ${zu.basis}.` })
      }
      // Material: Verschleiß
      for (const g of (gear ?? []).filter((x) => !x.retired)) {
        const lim = gearLife[g.id] ?? g.limitKm ?? defaultLife(g.type, g.name)
        if (!lim) continue
        const left = lim - g.km
        if (left <= 0) out.push({ tone: 'warn', t: `${g.name}: ${Math.round(g.km).toLocaleString('de-DE')} km, Lebensdauer erreicht. Bald austauschen.` })
        else if (left / lim < 0.1) out.push({ tone: 'tip', t: `${g.name}: noch etwa ${Math.round(left)} km bis zur geplanten Lebensdauer.` })
      }
    }
    return out
  }, [rows, id, a, t, ill, w, doses, goal, now, data, end, shifts, shiftTo, st, zones, gear, gearLife])
}

export function PageAdvice({ id }: { id: HeroKey }) {
  return <AdviceCard list={usePageAdvice(id)} />
}
