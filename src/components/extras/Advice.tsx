// oxlint-disable react/only-export-components -- Karte + Hook gehören zusammen
import { useClockNow } from '../../lib/clock'
import { useLate } from '../../lib/useBrain'
import { useMemo, useState } from 'react'
import { CheckCircle2, ChevronDown, Lightbulb, TriangleAlert } from 'lucide-react'
import { isoDay } from '../../api/intervals'
import { useDaily, useDayMetrics, useGear, useIntervals, usePaceCurves, usePowerCurves, useProfile } from '../../api/queries'
import { rideCheck, runCheck } from '../../utils/zoneCheck'
import { defaultLife } from './Smart'
import { useTonight } from '../../lib/useTonight'
import { useSettings } from '../../store/settingsStore'
import { useSmart } from '../../store/smartStore'
import { isTodaySelected, useUi } from '../../store/uiStore'
import { nb } from '../../utils/nb'
import { colors } from '../../theme/tokens'
import { monotony } from '../../utils/load'
import { CAF_SLEEP_MG, caffeineAt, closedDays, durability, heatPenaltyPct, heatHrBpm, isTrainDay, underload } from '../../utils/science'
import { nextBed, toClock } from '../../utils/sleepPlan'
import { LONG_STREAK, longRun, streakAt } from '../../utils/duty'
import { useShifts } from '../../store/shiftStore'
import { afterNightStats, KIND_LABEL, minOfDay } from '../../utils/shifts'
import type { HeroKey } from '../lumo/HeroScene'
import { useAcwr } from './smartHooks'
import { useIllnessFlag } from './Phase'
import { useExtras } from '../../store/extrasStore'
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
    <section className="card px-3.5 py-3">
      <h2 className="label mb-1.5">{title}</h2>
      <ul className="space-y-1.5">
        {shown.map((a) => {
          const m = META[a.tone]
          return (
            <li key={a.t} className="grid grid-cols-[18px_1fr] gap-x-2 text-[13.5px] leading-snug">
              <m.I size={16} className="mt-[2px]" style={{ color: m.c }} aria-label={m.l} />
              <span>{nb(a.t)}</span>
            </li>
          )
        })}
      </ul>
      {sorted.length > max && (
        <button type="button" onClick={() => setAll((x) => !x)} className="mt-0.5 -mb-2 flex min-h-10 items-center gap-1 text-[12.5px] font-semibold text-label">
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
  const m = useDayMetrics(date)
  const late = useLate()
  const past = !isTodaySelected(date)
  const a = useAcwr()
  const t = useTonight()
  const flag = useIllnessFlag()
  const phase = useExtras((s) => s.phase?.kind)
  const w = useNowWeather()
  const doses = useSmart((s) => s.caffeine)
  const shifts = useShifts((s) => s.shifts)
  const shiftTo = useShifts((s) => s.to)
  const st = useDataStatus(date)
  const goal = useSettings((s) => s.manual.sleepGoalH) ?? 8
  const now = useClockNow().getTime()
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
    // selbst eingetragen zählt genauso wie auffällige Werte: dann kein Rat zu Training
    const hold = !past && (phase === 'sick' || phase === 'injured')
    const ill = flag || hold
    if (id === 'recovery') {
      if (hold) out.push({ tone: 'warn', t: phase === 'sick' ? 'Du hast dich als krank eingetragen. Deshalb gibt es hier keinen Trainingsrat, auch wenn deine Werte gut aussehen.' : 'Du hast dich als verletzt eingetragen. Trainiere nur, was die Stelle nicht belastet, auch wenn deine Werte gut aussehen.' })
      if (flag) out.push({ tone: 'warn', t: 'Dein Ruhepuls ist hoch und die HRV zugleich tief, das ist für dich ungewöhnlich. Dahinter können Stress, schlechter Schlaf oder ein Infekt stecken, sicher sagen lässt sich das nicht. Ich würde nicht intensiv trainieren, bis sich beides normalisiert.' })
      // Tageslage zuerst, damit die Karte nie leer ist
      const rec = last.recovery
      const ago = st?.ageMin == null ? '' : st.ageMin < 2 ? ' (gerade abgerufen)' : st.ageMin < 120 ? ` (letzter Abruf vor ${st.ageMin} Minuten)` : ` (letzter Abruf vor ${Math.round(st.ageMin / 60)} Stunden)`
      if (rec == null && st?.state === 'verspätet') out.push({ tone: 'tip', t: `Von heute fehlen noch ${listDe(st.missing)}${ago}, weil deine Uhr sie noch nicht an Intervals übertragen hat. Aktualisiere später oben, dann passen sich alle Empfehlungen an.` })
      else if (rec == null) out.push({ tone: 'tip', t: `Für diesen Tag fehlen ${st ? listDe(st.missing) : 'Werte'}. Deshalb gibt es keinen Erholungswert.` })
      else if (st && st.missing.length) out.push({ tone: 'tip', t: `Heute ${st.missing.length > 1 ? 'fehlen' : 'fehlt'} noch ${listDe(st.missing)}, deshalb ist der Erholungswert weniger sicher.` })
      else if (past) out.push(rec >= 67 ? { tone: 'good', t: 'An diesem Tag war dein Erholungswert hoch, auch eine harte Einheit hätte gepasst.' } : { tone: 'tip', t: rec >= 34 ? 'An diesem Tag passte ruhiges Training besser als Intervalle.' : 'An diesem Tag war dein Erholungswert niedrig, ein ruhiger Tag passte besser.' })
      else if (t?.shift.afterNight) void 0 // eigener Hinweis unten
      else if (!ill && rec >= 67) out.push({ tone: 'good', t: late ? 'Dein Erholungswert war heute hoch. Hartes Training so spät am Abend kann den Schlaf stören.' : 'Wenn du eine harte Einheit vorhast, ist heute ein guter Tag dafür.' })
      else if (!ill && late) out.push({ tone: rec >= 34 ? 'tip' : 'warn', t: t?.shift.night ? 'Du gehst nicht ganz erholt in den Nachtdienst. Plane den Tag danach ohne hartes Training.' : 'So spät ist eine lange Nacht sinnvoller als Training.' })
      else if (!ill && rec >= 34) out.push({ tone: 'tip', t: 'Heute passt ruhige Grundlage oder Technik besser als Intervalle.' })
      else if (!ill) out.push({ tone: 'warn', t: 'Beweg dich heute nur locker, trink genug und geh früh schlafen, dann erholst du dich schneller.' })
      // Nach dem Nachtdienst: niedriger Wert ist erwartbar (innere Uhr verschoben) – Vergleich nur mit eigenen Tagen nach Nachtdiensten
      if (t?.shift.afterNight) {
        const byDay = new Map(rows.map((x) => [x.date, x.recovery]))
        const st = afterNightStats(shifts, (d) => byDay.get(d) ?? null, end)
        const cmp = st.n >= 2 && st.avg != null && rec != null ? ` Nach deinen letzten ${st.n} Nachtdiensten lag der Erholungswert im Schnitt bei ${Math.round(st.avg)} %, heute liegt er ${Math.round(rec) === Math.round(st.avg) ? 'genauso hoch' : rec > st.avg ? 'darüber' : 'darunter'}.` : ''
        out.unshift({ tone: 'tip', t: `Nach dem Nachtdienst hast du gegen deine innere Uhr geschlafen, das kann HRV und Ruhepuls auch ohne viel Training verändern.${cmp} Hol heute Schlaf nach und trainiere nur locker.` })
      }
      // gemessen an der eigenen Schwankung, nicht an festen Prozenten: Erst ab einer Standardabweichung ist es auffällig
      const h = m?.hrvBase?.mean
      if (last.hrv != null && h && m?.hrvZ != null && m.hrvZ <= -1 && !ill) out.push({ tone: 'warn', t: `Deine HRV liegt ${Math.round(((h - last.hrv) / h) * 100)} % unter deinem Schnitt, das ist mehr als deine übliche Schwankung.${past ? '' : late ? ' Eine lange, ruhige Nacht wäre jetzt gut.' : ' Heute helfen lockere Bewegung, genug Trinken und früher Schlaf.'}` })
      else if (last.hrv != null && h && m?.hrvZ != null && m.hrvZ >= 1) out.push({ tone: 'good', t: `Deine HRV liegt ${Math.round(((last.hrv - h) / h) * 100)} % über deinem Schnitt, das ist mehr als deine übliche Schwankung und meist ein gutes Zeichen. Nach sehr viel Training kann sie auch steigen.` })
      const r = m?.rhrBase?.mean
      if (last.rhr != null && r && last.rhr - r >= 2 && m?.rhrZ != null && m.rhrZ <= -1 && !ill) out.push({ tone: 'warn', t: `Dein Ruhepuls liegt ${Math.round(last.rhr - r)} Schläge über normal. Dahinter können Stress, Alkohol, Hitze oder ein Infekt stecken.` })
      const sl = rows.slice(-3).map((x) => x.sleepH).filter((x): x is number => x != null)
      if (sl.length === 3 && sl.every((x) => x < goal - 1)) out.push({ tone: 'tip', t: 'Du hattest drei kurze Nächte in Folge, deshalb geht Schlaf jetzt vor.' })
    }
    if (id === 'sleep') {
      if (st && !st.sleep && st.state === 'verspätet') out.push({ tone: 'tip', t: 'Die letzte Nacht ist noch nicht in Intervals, deshalb rechnen Schlafkonto und Bettzeit vorerst ohne sie.' })
      if (t) {
        const debt = Math.max(0, -t.bank.balanceH)
        // ist die empfohlene Bettzeit schon vorbei, hilft ihre Uhrzeit nicht mehr
        const nowMin = minOfDay(now)
        const gone = !past && !t.shift.night && nowMin >= 1080 && nowMin > (t.b.bedMin < 720 ? t.b.bedMin + 1440 : t.b.bedMin)
        const soon = `Deine empfohlene Bettzeit um ${toClock(t.b.bedMin)} ist schon vorbei, leg dich also bald hin.`
        // derselbe Wert wie Schlafkonto-Karte und Lumo (letzte 7 Nächte)
        if (debt >= 3) out.push({ tone: 'warn', t: `Dir fehlen aus den letzten 7 Nächten ${hmS(debt)} h Schlaf.${past ? '' : ' '}${past ? '' : gone ? soon : t.b.paybackMin > 0 ? `Wenn du heute um ${toClock(t.b.bedMin)} ins Bett gehst, holst du etwa ${Math.round(t.b.paybackMin)} Minuten davon auf.` : t.b.sleepInMin > 0 ? `Weil du morgen ausschlafen kannst, darfst du bis zu ${t.b.sleepInMin} Minuten länger schlafen, noch mehr kann die innere Uhr verschieben.` : `Geh deshalb heute spätestens um ${toClock(t.b.latestMin)} ins Bett.`}` })
        else if (debt >= 1) out.push({ tone: 'tip', t: `Dir fehlen aus den letzten 7 Nächten ${hmS(debt)} h Schlaf.${past ? '' : gone ? ` ${soon}` : ` Wenn du um ${toClock(t.b.bedMin)} ins Bett gehst, holst du das in wenigen Nächten auf.`}` })
        else if (t.bank.measured >= 7) out.push({ tone: 'good', t: 'Dein Schlafkonto der letzten 7 Nächte ist ausgeglichen, behalte deine Bettzeit also bei.' })
        if (t.bank.measured < 7) out.push({ tone: 'tip', t: `Gemessen ${t.bank.measured === 1 ? 'ist' : 'sind'} nur ${t.bank.measured} von 7 Nächten, das Schlafkonto ist also unvollständig.` })
        const caf = past ? 0 : caffeineAt(doses, t.bedAt ?? nextBed(now, t.b.bedMin))
        const n = t.shift.today
        if (t.shift.night && n) out.push({ tone: 'tip', t: `Dein ${KIND_LABEL[n.kind]} geht bis ${toClock(minOfDay(n.end))} Uhr. Geh danach gleich schlafen und trink den letzten Kaffee etwa 6 Stunden vor Dienstende, sonst kann er den Tagschlaf stören.` })
        if (caf >= CAF_SLEEP_MG) out.push({ tone: 'warn', t: `Zur Bettzeit hast du noch etwa ${Math.round(caf)} mg Koffein im Blut, trink heute also keinen Kaffee mehr.` })
      }
      const w7 = rows.slice(-7).map((x) => x.sleepH).filter((x): x is number => x != null)
      if (w7.length >= 5) {
        const m = w7.reduce((s, x) => s + x, 0) / w7.length
        const sd = Math.sqrt(w7.reduce((s, x) => s + (x - m) ** 2, 0) / w7.length)
        if (sd > 1) out.push({ tone: 'tip', t: `Deine Schlafdauer schwankt um ±${de1(sd)} h. In einer großen Studie hing regelmäßiger Schlaf stärker mit der Lebenserwartung zusammen als langer (Windred 2024).` })
      }
    }
    if (id === 'strain' || id === 'age') {
      if (a?.zone === 'danger') out.push({ tone: 'warn', t: `Die letzte Woche war deutlich mehr, als du gewohnt bist (Verhältnis ${de1(a.ratio)}). Vorsichtshalber würde ich zwei bis drei lockere Tage einplanen.` })
      else if (a?.zone === 'high') out.push({ tone: 'warn', t: `Deine Last ist zuletzt schnell gestiegen (Verhältnis ${de1(a.ratio)}), steigere sie jetzt nicht weiter.` })
      else if (underload(a)) out.push({ tone: 'tip', t: 'Du trainierst gerade weniger als gewohnt. Wenn du aufbauen willst, steigere langsam, als Faustregel um etwa 10 % pro Woche.' })
      else if (a?.zone === 'sweet') out.push({ tone: 'good', t: 'Du baust gleichmäßig auf. Ob das vor Verletzungen schützt, ist nicht belegt.' })
      const mo = monotony(closedDays(rows, isoDay(new Date())).slice(-7))
      if (mo && mo.monotony > 2) out.push({ tone: 'tip', t: 'Deine Trainingslast ist jeden Tag ähnlich. Mehr Wechsel zwischen hart und locker wäre einen Versuch wert. Bei hoher, gleichförmiger Last wurden Sportler in einer Studie öfter krank (Foster 1998).' })
      // Lange Dienstserie früh ankündigen; läuft sie schon lange, steht der Abschlag am Limit
      const run = shiftTo ? longRun(shifts, end, shiftTo) : null
      if (run && streakAt(shifts, end) < LONG_STREAK) {
        const f = (d: string) => new Date(d + 'T12:00:00').toLocaleDateString('de-DE', { weekday: 'long', day: 'numeric', month: 'numeric' })
        out.push({ tone: 'tip', t: `Von ${f(run.from)} bis ${f(run.to)} hast du ${run.n} Dienste in Folge, halte den Umfang in dieser Zeit und steigere ihn nicht.` })
      }
      let on = 0
      for (let i = rows.length - 1; i >= 0 && isTrainDay(rows[i].load); i--) on++
      if (on >= 6) out.push({ tone: 'warn', t: `Du hast ${on} Tage ohne Pause trainiert, ein Ruhetag bringt jetzt mehr als eine weitere Einheit.` })
      if (w && w.temp >= 22) out.push({ tone: 'tip', t: `Bei ${Math.round(w.temp)} °C läufst du nach einer allgemeinen Schätzung etwa ${de1(heatPenaltyPct(w.temp))} % langsamer, und dein Puls liegt rund ${heatHrBpm(w.temp)} Schläge höher. Lauf deshalb nach Gefühl, nicht nach Tempo.` })
      if (w && w.temp <= 0) out.push({ tone: 'tip', t: `Bei ${Math.round(w.temp)} °C lohnt es sich, 10 Minuten länger einzulaufen und Intervalle eher drinnen zu machen.` })
      const du = data ? durability(data.activities, end) : null
      if (du) out.push(du.rating === 'gut' ? { tone: 'good', t: `Dein Durchhaltevermögen ist stark, dein Puls driftet in langen Einheiten nur um ${de1(du.median)} %.` } : { tone: 'tip', t: `In langen Einheiten driftet dein Puls um ${de1(du.median)} %, mehr lange, ruhige Einheiten können das verbessern.` })
      const c0 = rows.at(-8)?.ctl
      if (c0 != null && last.ctl != null && last.ctl - c0 > 8) out.push({ tone: 'warn', t: `Deine Fitness steigt um ${de1(last.ctl - c0)} Punkte pro Woche, ab etwa 8 wird das riskant.` })
      // Zonen-Check: eingestellte Schwellen gegen die Leistungen der letzten 90 Tage
      const zr = zones.ride
      if (zr) out.push({ tone: 'tip', t: `Deine FTP steht in Intervals auf ${Math.round(zr.set)} W, die letzten 90 Tage passen aber eher zu ${zr.est} W. Deine Watt-Zonen sind dadurch ${zr.rel > 0 ? 'zu leicht' : 'zu hart'} (Grundlage: ${zr.basis}).` })
      const zu = zones.run
      if (zu) {
        const pc = (v: number) => {
          const s = Math.round(1000 / v)
          return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
        }
        out.push({ tone: 'tip', t: `Deine Laufschwelle steht in Intervals auf ${pc(zu.set)} /km, die letzten 90 Tage passen aber eher zu ${pc(zu.est)} /km. Prüfe dort deine Tempo-Zonen (Grundlage: ${zu.basis}).` })
      }
      // Material: Verschleiß
      for (const g of (gear ?? []).filter((x) => !x.retired)) {
        const lim = gearLife[g.id] ?? g.limitKm ?? defaultLife(g.type, g.name)
        if (!lim) continue
        const left = lim - g.km
        if (left <= 0) out.push({ tone: 'warn', t: `„${g.name}“ hat mit ${Math.round(g.km).toLocaleString('de-DE')} km die geplante Lebensdauer erreicht und sollte bald ersetzt werden.` })
        else if (left / lim < 0.1) out.push({ tone: 'tip', t: `„${g.name}“ erreicht in etwa ${Math.round(left)} km die geplante Lebensdauer.` })
      }
    }
    return out
  }, [rows, m, late, past, id, a, t, flag, phase, w, doses, goal, now, data, end, shifts, shiftTo, st, zones, gear, gearLife])
}

export function PageAdvice({ id }: { id: HeroKey }) {
  return <AdviceCard list={usePageAdvice(id)} />
}
