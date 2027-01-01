/**
 * Widget-Katalog: jeder Inhalt ist eine Funktion Daten → Zeichen-Spec.
 * Neue Inhalte hier ergänzen – kommen per Live-Update, ohne neue APK.
 */
import { LEVEL_LABEL, type Readiness } from '../utils/readiness'
import type { DayMetrics } from '../utils/biometricsEngine'
import { DOMAIN_LABEL, LEAGUE_COLORS, type Domain } from '../utils/leagues'
import type { Records } from '../utils/records'
import type { SleepBank } from '../utils/sleepBank'
import type { Spec, Stat, WSize } from './render'

export interface WLeague {
  name: string
  score: number
  tier: number
  inLeague: number
  zone: 'up' | 'down' | 'mid'
  form: ('S' | 'U' | 'N')[]
  points: number
  delta: number | null
}

export interface WidgetData {
  date: string
  acwr: { ratio: number; zone: 'low' | 'sweet' | 'high' | 'danger' | 'restart' } | null
  hour: number
  m: DayMetrics | null
  readiness: Readiness | null
  energy: number | null
  points: { points: number; week: number | null } | null
  fitAge: { fitnessAge: number; delta: number } | null
  weight: number | null
  steps: number | null
  stepGoal: number
  /** Ligen je Bereich (fitness = Gesamt) */
  leagues: Partial<Record<Domain, WLeague>>
  lumo: { t: string; ref?: string; analysis: string; happy: boolean } | null
  records: Records | null
  bank: SleepBank | null
  bed: { bed: string; wake: string; free: boolean; cells: string[]; mark: number | null } | null
  /** Uhrzeit der Aktualisierung HH:MM */
  time: string
  /** Gefühl: Schätzung oder letzte Eingabe */
  feel: { t: string; color: string; own: boolean; why: string | null; tip: string | null } | null
  /** Wochentags-Kürzel der letzten 7 Tage (heute zuletzt) */
  days: string[]
  plan: { title: string; minutes: number; rest: boolean; why: string; intensity: string } | null
  sleep7: (number | null)[]
  hrv7: (number | null)[]
  rhr7: (number | null)[]
  strain7: number[]
  rec7: (number | null)[]
  ctl42: (number | null)[]
  week: { rec: number | null; strain: number; sleepH: number | null; active: number }
}

const C = { green: '#4CC38A', yellow: '#E3B05F', red: '#E86FA8', pink: '#E86FA8', blue: '#4E9FE0', cyan: '#6BC3D3', sleep: '#9BB5DA', violet: '#8E6FC4', gold: '#E3B05F' }
const recCol = (p: number | null) => (p == null ? '#9AA2AE' : p >= 67 ? C.green : p >= 34 ? C.yellow : C.red)
const r0 = (v: number | null | undefined) => (v == null ? '–' : String(Math.round(v)))
const d1 = (v: number) => v.toFixed(1).replace('.', ',')
const hm = (h: number | null) => {
  if (h == null) return '–'
  const m = Math.round(h * 60)
  return `${Math.floor(m / 60)}:${String(m % 60).padStart(2, '0')}`
}
const sgn = (v: number | null) => (v == null || Math.abs(v) < 0.1 ? '' : `${v > 0 ? '▲' : '▼'} ${Math.abs(v).toFixed(1).replace('.', ',')}`)
const leagueSpec = (d: WidgetData, k: Domain): Spec => {
  const l = d.leagues[k]
  const col = LEAGUE_COLORS[l?.tier ?? 0]
  return {
    accent: col,
    label: `Rang ${DOMAIN_LABEL[k]}`,
    time: d.time,
    big: l ? String(Math.round(l.score)) : '–',
    unit: 'Punkte',
    status: l ? { t: l.name, color: col } : undefined,
    insight: l ? [sgn(l.delta) ? `${sgn(l.delta)} in 7 Tagen` : '', l.zone === 'up' ? 'Die nächste Stufe ist nah.' : l.zone === 'down' ? 'Achtung, die Stufe wackelt.' : `${l.inLeague.toFixed(1).replace('.', ',')} von 10 in dieser Stufe.`].filter(Boolean).join(' · ') : 'Noch keine Daten',
    bar: l ? { p: l.inLeague / 10, color: col, left: 'Stufe', right: 'nächste' } : undefined,
  }
}
const LEAGUE_DOMAINS: Domain[] = ['run', 'ride', 'training', 'recovery', 'sleep']

export interface Kind {
  id: string
  title: string
  group: 'Heute' | 'Körper' | 'Schlaf' | 'Training' | 'Rang'
  sizes: WSize[]
  build: (d: WidgetData, size: WSize) => Spec
}

const ACWR_C = { low: '#8E9AB3', sweet: '#4CC38A', high: '#E3B05F', danger: '#E5484D', restart: '#4E9FE0' }
const ACWR_T = { low: 'Weniger als sonst', sweet: 'Wie gewohnt', high: 'Erhöht', danger: 'Stark gestiegen', restart: 'Wiedereinstieg' }
const ACWR_TIP = {
  low: 'Last liegt unter deinem Gewohnten. Du kannst steigern.',
  sweet: 'Last passt zu deinem Training. So weitermachen.',
  high: 'Last steigt schnell. Heute eher locker bleiben.',
  danger: 'Last ist stark gestiegen. Heute höchstens die Hälfte.',
  restart: 'Nach wenig Training wirkt jede Einheit groß. Langsam steigern.',
}
const REC_T = (p: number | null) => (p == null ? 'Keine Daten' : p >= 67 ? 'Grün' : p >= 34 ? 'Gelb' : 'Rot')
const REC_TIP = (p: number | null, hour: number) => (p == null ? 'Noch keine Erholungsdaten für heute.' : hour >= 20 ? (p >= 67 ? 'Erholungswert war hoch. Eine ruhige Nacht passt jetzt.' : 'Heute kein Training mehr, eine lange Nacht ist jetzt sinnvoller.') : p >= 67 ? 'Hoher Erholungswert. Heute passt auch etwas Intensives.' : p >= 34 ? 'Mittlerer Erholungswert. Lieber locker oder moderat trainieren.' : 'Niedriger Erholungswert. Heute lieber ruhig machen.')
const hrvT = (d: WidgetData) => (d.m?.hrvTrend ? (d.m.hrvTrend.status === 'below' ? { t: 'unter Normal', color: C.red } : d.m.hrvTrend.status === 'above' ? { t: 'über Normal', color: C.green } : { t: 'im Normalbereich', color: C.green }) : undefined)
const sleepH = (d: WidgetData) => (d.m?.sleepSecs != null ? d.m.sleepSecs / 3600 : null)
const avgN = (v: (number | null)[]) => {
  const l = v.filter((x): x is number => x != null)
  return l.length ? l.reduce((a, b) => a + b, 0) / l.length : null
}
const recRing = (d: WidgetData) => ({ p: d.m?.recovery != null ? d.m.recovery / 100 : null, color: recCol(d.m?.recovery ?? null), text: d.m?.recovery != null ? `${Math.round(d.m.recovery)}%` : '–', label: 'Erholung' })
const planTxt = (d: WidgetData) => (d.plan && d.hour < 20 ? (d.plan.rest ? `Ruhetag. ${d.plan.why}` : `Vorschlag: ${d.plan.title}${d.plan.minutes ? `, ${d.plan.minutes} min` : ''} (${d.plan.intensity}).`) : REC_TIP(d.m?.recovery ?? null, d.hour))
const coreStats = (d: WidgetData): Stat[] => [
  { k: 'Schlaf', v: sleepH(d) != null ? `${hm(sleepH(d))} h` : '–', color: C.sleep, p: d.m?.sleepPct != null ? d.m.sleepPct / 100 : undefined },
  { k: 'HRV', v: d.m?.hrv != null ? `${r0(d.m.hrv)} ms` : '–', color: hrvT(d)?.color ?? C.green },
  { k: 'Ruhepuls', v: d.m?.restingHR != null ? `${r0(d.m.restingHR)} bpm` : '–', color: C.red },
  { k: 'Ins Bett', v: d.bed?.bed ?? '–', color: C.violet },
]

export const KINDS: Kind[] = [
  {
    id: 'today', title: 'Heute: Erholung und Vorschlag', group: 'Heute', sizes: ['small', 'medium', 'large'],
    build: (d, s) => ({
      accent: recCol(d.m?.recovery ?? null), label: 'Heute', time: d.time, bg: 'glow',
      ring: recRing(d),
      status: d.plan?.rest ? { t: 'Ruhetag', color: C.gold } : { t: REC_T(d.m?.recovery ?? null), color: recCol(d.m?.recovery ?? null) },
      insight: s === 'small' ? (d.plan ? (d.plan.rest ? 'Heute Ruhetag' : d.plan.title) : undefined) : planTxt(d),
      stats: coreStats(d),
      chart: s === 'large' ? { v: d.rec7, color: C.green, kind: 'bars', labels: d.days, colors: d.rec7.map((x) => (x == null ? null : recCol(x))), fmt: (n) => `${Math.round(n)}%` } : undefined,
    }),
  },
  {
    id: 'feel', title: 'Gefühl: Schätzung und Eingabe', group: 'Heute', sizes: ['small', 'medium', 'large'],
    build: (d, s) => ({
      accent: d.feel?.color ?? C.blue, label: 'Gefühl', time: d.time, bg: 'glow',
      big: d.feel?.t ?? '–',
      status: d.feel ? { t: d.feel.own ? 'deine Eingabe' : 'geschätzt', color: d.feel.color } : undefined,
      insight: s === 'small' ? 'Tippen: Wie fühlst du dich?' : [d.feel?.why, s === 'large' ? d.feel?.tip : null, 'Tippe hier und trag ein, wie es dir geht.'].filter(Boolean).join(' '),
    }),
  },
  {
    id: 'recovery', title: 'Erholung', group: 'Körper', sizes: ['small', 'medium', 'large'],
    build: (d) => ({
      accent: recCol(d.m?.recovery ?? null), label: 'Erholung', time: d.time,
      ring: { ...recRing(d), label: undefined },
      status: { t: REC_T(d.m?.recovery ?? null), color: recCol(d.m?.recovery ?? null) },
      insight: REC_TIP(d.m?.recovery ?? null, d.hour),
      stats: [
        { k: 'HRV', v: d.m?.hrv != null ? `${r0(d.m.hrv)} ms` : '–', color: hrvT(d)?.color },
        { k: 'Ruhepuls', v: d.m?.restingHR != null ? `${r0(d.m.restingHR)} bpm` : '–', color: C.red },
        { k: 'Schlaf', v: sleepH(d) != null ? `${hm(sleepH(d))} h` : '–', color: C.sleep },
        { k: 'Ø 7 Tage', v: avgN(d.rec7) != null ? `${Math.round(avgN(d.rec7)!)} %` : '–', color: C.cyan },
      ],
      chart: { v: d.rec7, color: C.green, kind: 'bars', labels: d.days, colors: d.rec7.map((x) => (x == null ? null : recCol(x))), fmt: (n) => `${Math.round(n)}%` },
    }),
  },
  {
    id: 'acwr', title: 'Belastungsampel', group: 'Training', sizes: ['small', 'medium', 'large'],
    build: (d) => ({
      accent: d.acwr ? ACWR_C[d.acwr.zone] : '#9AA2AE', label: 'Belastungsampel', time: d.time,
      big: d.acwr ? d1(d.acwr.ratio) : '–',
      status: d.acwr ? { t: ACWR_T[d.acwr.zone], color: ACWR_C[d.acwr.zone] } : undefined,
      insight: d.acwr ? ACWR_TIP[d.acwr.zone] : 'Braucht 28 Tage Trainingsdaten.',
      bar: d.acwr ? { p: Math.min(1, d.acwr.ratio / 2), color: ACWR_C[d.acwr.zone], marks: [0.4, 0.65, 0.75], left: 'locker', right: 'zu viel' } : undefined,
      chart: { v: d.strain7, color: C.blue, kind: 'bars', labels: d.days, fmt: (n) => d1(n) },
      stats: [
        { k: 'Tageslast heute', v: d.m ? d1(d.m.strain) : '–', color: C.blue },
        { k: 'Tageslast 7 Tage', v: d1(d.strain7.reduce((a, b) => a + b, 0)), color: C.cyan },
      ],
    }),
  },
  {
    id: 'sleep', title: 'Schlaf letzte Nacht', group: 'Schlaf', sizes: ['small', 'medium', 'large'],
    build: (d) => ({
      accent: C.sleep, label: 'Schlaf', time: d.time, bg: 'night',
      ring: { p: d.m?.sleepPct != null ? d.m.sleepPct / 100 : null, color: C.sleep, text: sleepH(d) != null ? hm(sleepH(d)) : '–', label: d.m?.sleepPct != null ? `${d.m.sleepPct} %` : undefined },
      status: d.m?.sleepPct != null ? { t: d.m.sleepPct >= 90 ? 'Bedarf gedeckt' : d.m.sleepPct >= 70 ? 'Etwas zu wenig' : 'Zu wenig', color: d.m.sleepPct >= 90 ? C.green : d.m.sleepPct >= 70 ? C.yellow : C.pink } : undefined,
      insight: d.bed ? `Heute ${d.bed.bed} ins Bett, dann ${d.bed.free ? 'ausschlafen bis' : 'Wecker'} ${d.bed.wake}.` : undefined,
      stats: [
        { k: 'Schlafkonto', v: d.bank ? `${d.bank.balanceH < -0.1 ? '−' : '+'}${hm(Math.abs(d.bank.balanceH))} h` : '–', color: (d.bank?.balanceH ?? 0) < -1 ? C.pink : C.green },
        { k: 'Ø 7 Nächte', v: avgN(d.sleep7) != null ? `${hm(avgN(d.sleep7))} h` : '–', color: C.sleep },
      ],
      chart: { v: d.sleep7, color: C.sleep, kind: 'bars', labels: d.days, fmt: (n) => hm(n) },
    }),
  },
  {
    id: 'sleepPlan', title: 'Schlafplan heute', group: 'Schlaf', sizes: ['small', 'medium', 'large'],
    build: (d) => {
      const b = d.bank?.balanceH ?? 0
      return {
        accent: C.sleep, label: 'Ins Bett um', time: d.time, bg: 'night',
        big: d.bed?.bed ?? '–',
        status: d.bed ? { t: d.bed.free ? `frei bis ${d.bed.wake}` : `Wecker ${d.bed.wake}`, color: C.sleep } : undefined,
        insight: b < -0.5 ? `Schlafschuld ${hm(-b)} h: jede frühere Viertelstunde hilft.` : 'Schlafkonto ausgeglichen. Grün = genug Schlaf bis zum Wecker.',
        timeline: d.bed ? { cells: d.bed.cells, mark: d.bed.mark ?? undefined, ticks: ['20', '21', '22', '23', '0', '1'] } : undefined,
        stats: [
          { k: 'Schlafkonto', v: d.bank ? `${b < -0.1 ? '−' : '+'}${hm(Math.abs(b))} h` : '–', color: b < -1 ? C.pink : C.green },
          { k: 'Letzte Nacht', v: sleepH(d) != null ? `${hm(sleepH(d))} h` : '–', color: C.sleep },
          { k: 'Ø 7 Nächte', v: avgN(d.sleep7) != null ? `${hm(avgN(d.sleep7))} h` : '–', color: C.violet },
        ],
      }
    },
  },
  {
    id: 'week', title: 'Trainingswoche', group: 'Training', sizes: ['medium', 'large', 'small'],
    build: (d) => {
      // Montag bis heute, der Rest der Woche bleibt leer
      const n = ((new Date(d.date + 'T12:00:00Z').getUTCDay() + 6) % 7) + 1
      const v = d.strain7.slice(-n)
      const days = [...d.days.slice(-n), ...d.days.slice(0, 7 - n)]
      return {
      accent: C.cyan, label: 'Diese Woche', time: d.time,
      big: `${d.week.active}/7`, unit: 'aktive Tage',
      insight: (() => {
        const i = v.indexOf(Math.max(...v))
        const top = v[i] > 0 ? `Härtester Tag: ${days[i]} (${d1(v[i])}). ` : ''
        return top + (d.week.active >= 6 ? 'Viel Training, ein Ruhetag tut gut.' : d.week.active <= 2 ? 'Ruhige Woche bisher.' : 'Gute Mischung aus Last und Pause.')
      })(),
      stats: [
        { k: 'Tageslast gesamt', v: d1(d.week.strain), color: C.blue },
        { k: 'Ø Erholung', v: d.week.rec != null ? `${Math.round(d.week.rec)} %` : '–', color: recCol(d.week.rec) },
        { k: 'Ø Schlaf', v: `${hm(d.week.sleepH)} h`, color: C.sleep },
        { k: 'Fitness', v: d.points ? d1(d.points.points) : '–', color: C.cyan },
      ],
      chart: { v: [...v, ...Array<null>(7 - n).fill(null)], color: C.blue, kind: 'bars', labels: days, on: n - 1, fmt: (x) => d1(x) },
      }
    },
  },
  {
    id: 'face', title: 'Alles auf einen Blick', group: 'Heute', sizes: ['medium', 'large', 'small'],
    build: (d, s) => ({
      accent: recCol(d.m?.recovery ?? null), label: 'Auf einen Blick', time: d.time,
      chart: s === 'large' ? { v: d.rec7, color: C.green, kind: 'bars', labels: d.days, colors: d.rec7.map((x) => (x == null ? null : recCol(x))), fmt: (n) => `${Math.round(n)}%` } : undefined,
      insight: d.plan ? (d.plan.rest ? 'Heute Ruhetag.' : `Heute: ${d.plan.title}.`) : undefined,
      stats: [
        { k: 'Erholung', v: d.m?.recovery != null ? `${Math.round(d.m.recovery)} %` : '–', color: recCol(d.m?.recovery ?? null), p: d.m?.recovery != null ? d.m.recovery / 100 : undefined },
        { k: 'Schlaf', v: sleepH(d) != null ? `${hm(sleepH(d))} h` : '–', color: C.sleep, p: d.m?.sleepPct != null ? d.m.sleepPct / 100 : undefined },
        { k: 'Tageslast', v: d.m ? d1(d.m.strain) : '–', color: C.blue, p: d.m ? d.m.strain / 21 : undefined },
        { k: 'HRV', v: d.m?.hrv != null ? `${r0(d.m.hrv)} ms` : '–', color: hrvT(d)?.color ?? C.green },
        { k: 'Ampel', v: d.acwr ? ACWR_T[d.acwr.zone] : '–', color: d.acwr ? ACWR_C[d.acwr.zone] : undefined },
        { k: 'Ins Bett', v: d.bed?.bed ?? '–', color: C.violet },
        { k: 'Ruhepuls', v: d.m?.restingHR != null ? `${r0(d.m.restingHR)} bpm` : '–', color: C.red },
        { k: 'Rang', v: d.leagues.fitness?.name ?? '–', color: LEAGUE_COLORS[d.leagues.fitness?.tier ?? 0] },
      ],
    }),
  },
  {
    id: 'hrv', title: 'HRV-Trend', group: 'Körper', sizes: ['small', 'medium', 'large'],
    build: (d) => ({ accent: C.green, label: 'HRV', time: d.time, big: r0(d.m?.hrv), unit: 'ms', status: hrvT(d), insight: d.m?.hrvTrend?.status === 'below' ? 'Dein 7-Tage-Schnitt liegt unter deinem Normalbereich, das kann an Stress oder Müdigkeit liegen.' : d.m?.hrvTrend ? `Dein 7-Tage-Schnitt liegt ${d.m.hrvTrend.status === 'above' ? 'über deinem' : 'in deinem'} Normalbereich.` : 'Für deinen Normalbereich fehlen noch Werte.', chart: { v: d.hrv7, color: C.green, kind: 'line', labels: [d.days[0], 'heute'] } }),
  },
  {
    id: 'rhr', title: 'Ruhepuls', group: 'Körper', sizes: ['small', 'medium'],
    build: (d) => {
      const a = d.m?.rhrBase?.mean ?? null
      const z = d.m?.rhrZ ?? null
      const diff = d.m?.restingHR != null && a != null ? Math.round(d.m.restingHR - a) : null
      const up = diff != null && diff >= 2 && z != null && z <= -1
      const low = diff != null && diff <= -2 && z != null && z >= 1
      return { accent: C.red, label: 'Ruhepuls', time: d.time, big: r0(d.m?.restingHR), unit: 'bpm', status: diff == null ? undefined : { t: up ? `+${diff} über Schnitt` : low ? `${diff} unter Schnitt` : 'normal', color: up ? C.pink : C.green }, insight: diff == null ? 'Zum Vergleichen fehlen noch Werte.' : up ? 'Erhöht: Dahinter können Infekt, Stress oder zu wenig Erholung stecken.' : low ? 'Niedriger als sonst, das ist meist ein gutes Zeichen.' : 'Im Normalbereich deiner letzten 30 Tage.', chart: { v: d.rhr7, color: C.red, kind: 'line', labels: [d.days[0], 'heute'] } }
    },
  },
  {
    id: 'readiness', title: 'Trainingsbereitschaft', group: 'Training', sizes: ['small', 'medium'],
    build: (d) => {
      const col = d.readiness ? (d.readiness.level === 'high' ? C.green : d.readiness.level === 'normal' ? C.cyan : d.readiness.level === 'reduced' ? C.yellow : C.red) : '#9AA2AE'
      return { accent: col, label: 'Bereitschaft', time: d.time, ring: { p: d.readiness ? d.readiness.score / 100 : null, color: col, text: r0(d.readiness?.score) }, insight: planTxt(d), status: d.readiness ? { t: LEVEL_LABEL[d.readiness.level], color: col } : undefined }
    },
  },
  {
    id: 'strain', title: 'Tageslast', group: 'Training', sizes: ['small', 'medium'],
    build: (d) => ({ accent: C.blue, label: 'Tageslast', time: d.time, big: d.m ? d1(d.m.strain) : '–', unit: 'von 21', insight: `7 Tage zusammen ${d1(d.strain7.reduce((a, b) => a + b, 0))}`, chart: { v: d.strain7, color: C.blue, kind: 'bars', labels: d.days, fmt: (n) => d1(n) } }),
  },
  {
    id: 'energy', title: 'Energie-Akku', group: 'Körper', sizes: ['small', 'medium'],
    build: (d) => ({ accent: d.energy != null && d.energy < 30 ? C.red : C.green, label: 'Energie', time: d.time, big: d.energy != null ? `${Math.round(d.energy)} %` : '–', insight: d.energy == null ? undefined : d.energy >= 60 ? 'Genug Reserven für den Tag.' : d.energy >= 30 ? 'Mittlere Reserven. Pausen einplanen.' : 'Akku leer. Heute früh ins Bett.', bar: d.energy != null ? { p: d.energy / 100, color: d.energy < 30 ? C.red : C.green } : undefined }),
  },
  {
    id: 'points', title: 'Fitnesspunkte', group: 'Training', sizes: ['small', 'medium', 'large'],
    build: (d) => ({ accent: C.blue, label: 'Fitness', time: d.time, big: d.points ? d1(d.points.points) : '–', status: d.points?.week != null ? { t: `${d.points.week >= 0 ? '+' : '−'}${d1(Math.abs(d.points.week))} in 7 Tagen`, color: d.points.week >= 0 ? C.green : C.pink } : undefined, insight: 'Langfristige Fitness aus Intervals, letzte 6 Wochen.', chart: { v: d.ctl42, color: C.blue, kind: 'line', labels: ['vor 6 Wochen', 'heute'], fmt: (n) => String(Math.round(n)) } }),
  },
  {
    id: 'steps', title: 'Schritte', group: 'Körper', sizes: ['small', 'medium'],
    build: (d) => {
      const left = d.steps != null ? Math.max(0, d.stepGoal - d.steps) : null
      return { accent: C.cyan, label: 'Schritte', time: d.time, ring: { p: d.steps != null ? d.steps / d.stepGoal : null, color: d.steps != null && d.steps >= d.stepGoal ? C.green : C.cyan, text: d.steps != null ? `${Math.round(d.steps / 100) / 10}k` : '–' }, insight: left == null ? undefined : left === 0 ? 'Tagesziel geschafft.' : `Noch ${left.toLocaleString('de-DE')} bis zum Ziel, etwa ${Math.round(left / 110)} Minuten gehen.`, status: left === 0 ? { t: 'Ziel erreicht', color: C.green } : undefined }
    },
  },
  {
    id: 'fitAge', title: 'Fitness-Alter', group: 'Körper', sizes: ['small', 'medium'],
    build: (d) => ({ accent: C.cyan, label: 'Fitness-Alter', time: d.time, big: d.fitAge ? d1(d.fitAge.fitnessAge) : '–', unit: 'Jahre', status: d.fitAge ? { t: `${d1(Math.abs(d.fitAge.delta))} Jahre ${d.fitAge.delta >= 0 ? 'jünger' : 'älter'}`, color: d.fitAge.delta >= 0 ? C.green : C.pink } : undefined }),
  },
  {
    id: 'weight', title: 'Gewicht', group: 'Körper', sizes: ['small'],
    build: (d) => ({ accent: C.violet, label: 'Gewicht', time: d.time, big: d.weight != null ? d1(d.weight) : '–', unit: 'kg' }),
  },
  {
    id: 'peak', title: 'Höchste Form', group: 'Training', sizes: ['small', 'medium'],
    build: (d) => {
      const pk = d.records?.form.peak
      const p = pk && pk.v > 0 ? (d.records?.form.now ?? 0) / pk.v : null
      return { accent: C.gold, label: 'Höchste Form', time: d.time, big: pk ? d1(pk.v) : '–', status: p != null ? { t: `jetzt ${Math.round(p * 100)} %`, color: C.gold } : undefined, insight: pk ? `Bestwert vom ${pk.date.slice(8, 10)}.${pk.date.slice(5, 7)}.${pk.date.slice(0, 4)}` : undefined, bar: p != null ? { p, color: C.gold } : undefined }
    },
  },
  { id: 'league', title: 'Rang Gesamtfitness', group: 'Rang', sizes: ['small', 'medium'], build: (d) => leagueSpec(d, 'fitness') },
  { id: 'league-run', title: 'Rang Laufen', group: 'Rang', sizes: ['small', 'medium'], build: (d) => leagueSpec(d, 'run') },
  { id: 'league-ride', title: 'Rang Radfahren', group: 'Rang', sizes: ['small', 'medium'], build: (d) => leagueSpec(d, 'ride') },
  { id: 'league-training', title: 'Rang Trainingssteuerung', group: 'Rang', sizes: ['small', 'medium'], build: (d) => leagueSpec(d, 'training') },
  { id: 'league-recovery', title: 'Rang Erholung', group: 'Rang', sizes: ['small', 'medium'], build: (d) => leagueSpec(d, 'recovery') },
  { id: 'league-sleep', title: 'Rang Schlaf', group: 'Rang', sizes: ['small', 'medium'], build: (d) => leagueSpec(d, 'sleep') },
  {
    id: 'leagues', title: 'Alle Ränge', group: 'Rang', sizes: ['medium', 'large'],
    build: (d) => ({
      accent: LEAGUE_COLORS[d.leagues.fitness?.tier ?? 0], label: 'Ränge', time: d.time,
      stats: (['fitness', ...LEAGUE_DOMAINS] as Domain[]).filter((k) => d.leagues[k]).map((k) => ({ k: `${DOMAIN_LABEL[k]}${d.leagues[k]!.zone === 'up' ? ' ▲' : d.leagues[k]!.zone === 'down' ? ' ▼' : ''}`, v: d.leagues[k]!.name, color: LEAGUE_COLORS[d.leagues[k]!.tier], p: d.leagues[k]!.inLeague / 10 })),
    }),
  },
  {
    id: 'lumo', title: 'Lumo des Tages', group: 'Heute', sizes: ['medium', 'large', 'small'],
    build: (d) => ({ accent: '#E3B05F', label: 'Lumo', time: d.time, bg: 'glow', art: 'lumo', artN: d.lumo?.happy ? 1 : 0, insight: d.lumo?.analysis || d.lumo?.t }),
  },
]

/** alte, entfernte Inhalte → sinnvoller Ersatz */
const RENAMED: Record<string, string> = { verse: 'today', thanks: 'today', blessing: 'today', rings: 'today', overview: 'today', matchday: 'week' }
export const kindById = (id: string) => KINDS.find((k) => k.id === (RENAMED[id] ?? id)) ?? KINDS[0]
export const SLOTS = [
  { id: 's1', size: 'small', name: 'Klein 1' },
  { id: 's2', size: 'small', name: 'Klein 2' },
  { id: 'm1', size: 'medium', name: 'Mittel 1' },
  { id: 'm2', size: 'medium', name: 'Mittel 2' },
  { id: 's3', size: 'small', name: 'Klein 3' },
  { id: 'm3', size: 'medium', name: 'Mittel 3' },
  { id: 'w1', size: 'medium', name: 'Breit (Sperrbildschirm)' },
  { id: 'l1', size: 'large', name: 'Groß 1' },
  { id: 'l2', size: 'large', name: 'Groß 2' },
  { id: 't1', size: 'large', name: 'Hoch' },
] as const
export const DEFAULT_KINDS: Record<string, string> = { s1: 'recovery', s2: 'sleepPlan', s3: 'acwr', m1: 'today', m2: 'week', m3: 'face', w1: 'face', l1: 'today', l2: 'leagues', t1: 'face' }
