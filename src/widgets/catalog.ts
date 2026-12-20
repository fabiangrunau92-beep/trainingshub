/**
 * Widget-Katalog: jeder Inhalt ist eine Funktion Daten → Zeichen-Spec.
 * Neue Inhalte hier ergänzen – kommen per Live-Update, ohne neue APK.
 */
import { LEVEL_LABEL, type Readiness } from '../utils/readiness'
import type { DayMetrics } from '../utils/biometricsEngine'
import { DOMAIN_LABEL, LEAGUE_COLORS, type Domain } from '../utils/leagues'
import type { Records } from '../utils/records'
import type { SleepBank } from '../utils/sleepBank'
import type { Verse } from '../lib/verses'
import type { Art, Spec, WSize } from './render'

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
  acwr: { ratio: number; zone: 'low' | 'sweet' | 'high' | 'danger' } | null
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
  verse: Verse
  thanks: string | null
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
const hm = (h: number | null) => (h == null ? '–' : `${Math.floor(h)}:${String(Math.round((h % 1) * 60)).padStart(2, '0')}`)
const zoneTxt = (l: WLeague) => (l.zone === 'up' ? 'Nächste Stufe nah' : l.zone === 'down' ? 'Stufe wackelt' : `${l.inLeague.toFixed(1).replace('.', ',')}/10 in Stufe`)
const sgn = (v: number | null) => (v == null || Math.abs(v) < 0.1 ? '' : `${v > 0 ? '▲' : '▼'} ${Math.abs(v).toFixed(1).replace('.', ',')}`)
const leagueSpec = (d: WidgetData, k: Domain): Spec => {
  const l = d.leagues[k]
  return {
    accent: LEAGUE_COLORS[l?.tier ?? 0],
    label: `Rang · ${DOMAIN_LABEL[k]}`,
    art: 'shield',
    artN: l ? l.tier % 3 : 0,
    big: l ? String(Math.round(l.score)) : '–',
    sub: l?.name ?? 'keine Daten',
    sub2: l ? [sgn(l.delta), zoneTxt(l)].filter(Boolean).join(' · ') : undefined,
    bar: l ? { p: l.inLeague / 10, color: LEAGUE_COLORS[l.tier] } : undefined,
  }
}
const LEAGUE_DOMAINS: Domain[] = ['run', 'ride', 'training', 'recovery', 'sleep']

export interface Kind {
  id: string
  title: string
  group: 'Körper' | 'Schlaf' | 'Training' | 'Glaube' | 'Kombi'
  sizes: WSize[]
  build: (d: WidgetData, size: WSize) => Spec
}

const ACWR_C = { low: '#8E9AB3', sweet: '#4CC38A', high: '#E3B05F', danger: '#E5484D' }
const ACWR_T = { low: 'unterfordert', sweet: 'optimal', high: 'erhöht', danger: 'Verletzungsgefahr' }

export const KINDS: Kind[] = [
  {
    id: 'acwr', title: 'Belastungsampel', group: 'Training', sizes: ['small', 'medium'],
    build: (d) => ({ accent: d.acwr ? ACWR_C[d.acwr.zone] : '#9AA2AE', label: 'Belastungsampel', big: d.acwr ? d1(d.acwr.ratio) : '–', sub: d.acwr ? ACWR_T[d.acwr.zone] : '28 Tage nötig', sub2: 'akut : chronisch', bar: d.acwr ? { p: Math.min(1, d.acwr.ratio / 2), color: ACWR_C[d.acwr.zone] } : undefined }),
  },
  {
    id: 'face', title: 'Ziffernblatt · alles auf einen Blick', group: 'Kombi', sizes: ['medium', 'large'],
    build: (d) => ({
      accent: recCol(d.m?.recovery ?? null), label: 'Auf einen Blick', bg: 'glow',
      rows: [
        ['Erholung', d.m?.recovery != null ? `${Math.round(d.m.recovery)} %` : '–'],
        ['HRV · Ruhepuls', `${r0(d.m?.hrv)} ms · ${r0(d.m?.restingHR)}`],
        ['Schlaf', d.m?.sleepSecs != null ? `${Math.floor(d.m.sleepSecs / 3600)}:${String(Math.round((d.m.sleepSecs % 3600) / 60)).padStart(2, '0')} h` : '–'],
        ['Strain', d.m ? d1(d.m.strain) : '–'],
        ['Ampel', d.acwr ? `${d1(d.acwr.ratio)} · ${ACWR_T[d.acwr.zone]}` : '–'],
        ['Ins Bett', d.bed?.bed ?? '–'],
        ['Rang', d.leagues.fitness?.name ?? '–'],
      ],
    }),
  },
  {
    id: 'rings', title: 'Drei Ringe', group: 'Kombi', sizes: ['medium', 'large', 'small'],
    build: (d) => ({
      accent: C.sleep, label: 'Heute', bg: 'glow',
      rings: [
        { p: d.m?.sleepPct != null ? d.m.sleepPct / 100 : null, color: C.sleep, text: d.m?.sleepPct != null ? `${d.m.sleepPct}%` : '–', label: 'Schlaf' },
        { p: d.m?.recovery != null ? d.m.recovery / 100 : null, color: recCol(d.m?.recovery ?? null), text: d.m?.recovery != null ? `${Math.round(d.m.recovery)}%` : '–', label: 'Erholung' },
        { p: d.m ? d.m.strain / 21 : null, color: C.blue, text: d.m ? d1(d.m.strain) : '–', label: 'Strain' },
      ],
      rows: [['Bereitschaft', d.readiness ? `${d.readiness.score} · ${LEVEL_LABEL[d.readiness.level]}` : '–'], ['Ins Bett', d.bed?.bed ?? '–'], ['Energie', d.energy != null ? `${Math.round(d.energy)} %` : '–']],
      quote: { t: d.verse.t, ref: d.verse.ref },
    }),
  },
  {
    id: 'recovery', title: 'Erholung', group: 'Körper', sizes: ['small', 'medium', 'large'],
    build: (d, s) => ({
      accent: recCol(d.m?.recovery ?? null), label: 'Erholung',
      ...(s === 'small' ? { rings: [{ p: d.m?.recovery != null ? d.m.recovery / 100 : null, color: recCol(d.m?.recovery ?? null), text: d.m?.recovery != null ? `${Math.round(d.m.recovery)}%` : '–' }], sub: `HRV ${r0(d.m?.hrv)} · RHR ${r0(d.m?.restingHR)}` } : { big: d.m?.recovery != null ? `${Math.round(d.m.recovery)}%` : '–', sub: `HRV ${r0(d.m?.hrv)} ms · Ruhepuls ${r0(d.m?.restingHR)}`, spark: { v: d.rec7, color: recCol(d.m?.recovery ?? null) }, art: 'heart' as Art }),
    }),
  },
  {
    id: 'readiness', title: 'Trainingsbereitschaft', group: 'Training', sizes: ['small', 'medium'],
    build: (d) => ({ accent: d.readiness ? (d.readiness.level === 'high' ? C.green : d.readiness.level === 'normal' ? C.cyan : d.readiness.level === 'reduced' ? C.yellow : C.red) : '#9AA2AE', label: 'Bereitschaft', big: r0(d.readiness?.score), sub: d.readiness ? LEVEL_LABEL[d.readiness.level] : 'keine Daten', bar: d.readiness ? { p: d.readiness.score / 100, color: d.readiness.score >= 67 ? C.green : C.yellow } : undefined }),
  },
  {
    id: 'hrv', title: 'HRV-Trend', group: 'Körper', sizes: ['small', 'medium'],
    build: (d) => ({ accent: C.green, label: 'HRV', big: r0(d.m?.hrv), unit: 'ms', spark: { v: d.hrv7, color: C.green }, sub: d.m?.hrvTrend ? (d.m.hrvTrend.status === 'below' ? 'unter Normalbereich' : d.m.hrvTrend.status === 'above' ? 'über Normalbereich' : 'im Normalbereich') : undefined }),
  },
  {
    id: 'rhr', title: 'Ruhepuls', group: 'Körper', sizes: ['small', 'medium'],
    build: (d) => ({ accent: C.red, label: 'Ruhepuls', big: r0(d.m?.restingHR), unit: 'bpm', spark: { v: d.rhr7, color: C.red } }),
  },
  {
    id: 'energy', title: 'Energie-Akku', group: 'Körper', sizes: ['small', 'medium'],
    build: (d) => ({ accent: d.energy != null && d.energy < 30 ? C.red : C.green, label: 'Energie', big: d.energy != null ? `${Math.round(d.energy)}%` : '–', art: 'battery', artN: d.energy ?? 0, bar: d.energy != null ? { p: d.energy / 100, color: d.energy < 30 ? C.red : C.green } : undefined }),
  },
  {
    id: 'strain', title: 'Strain heute', group: 'Training', sizes: ['small', 'medium'],
    build: (d) => ({ accent: C.blue, label: 'Strain', big: d.m ? d1(d.m.strain) : '–', sub: '7 Tage', spark: { v: d.strain7, color: C.blue }, art: 'flame' }),
  },
  {
    id: 'sleep', title: 'Schlaf letzte Nacht', group: 'Schlaf', sizes: ['small', 'medium'],
    build: (d, s) => ({ accent: C.sleep, label: 'Schlaf', bg: 'night', ...(s === 'small' ? { rings: [{ p: d.m?.sleepPct != null ? d.m.sleepPct / 100 : null, color: C.sleep, text: d.m?.sleepPct != null ? `${d.m.sleepPct}%` : '–' }], sub: `${hm(d.m?.sleepSecs != null ? d.m.sleepSecs / 3600 : null)} h geschlafen` } : { big: hm(d.m?.sleepSecs != null ? d.m.sleepSecs / 3600 : null), unit: 'h', sub: d.m?.sleepPct != null ? `${d.m.sleepPct} % vom Bedarf` : undefined, art: 'moon' as Art }) }),
  },
  {
    id: 'sleepPlan', title: 'Schlafplan heute', group: 'Schlaf', sizes: ['small', 'medium', 'large'],
    build: (d) => ({ accent: C.sleep, label: 'Ins Bett um', bg: 'night', big: d.bed?.bed ?? '–', sub: d.bed ? (d.bed.free ? `morgen frei · bis ${d.bed.wake}` : `Wecker ${d.bed.wake}`) : undefined, timeline: d.bed ? { cells: d.bed.cells, mark: d.bed.mark ?? undefined, ticks: ['20', '21', '22', '23', '0', '1'] } : undefined, art: 'moon' }),
  },
  {
    id: 'sleepBank', title: 'Schlafkonto', group: 'Schlaf', sizes: ['small', 'medium'],
    build: (d) => {
      const b = d.bank?.balanceH ?? 0
      return { accent: b < -1 ? C.pink : C.green, label: 'Schlafkonto', bg: 'night', big: `${b > 0 ? '+' : b < 0 ? '−' : ''}${hm(Math.abs(b))}`, unit: 'h', sub: b < -0.1 ? `Schuld · ${d.bank?.level}` : 'ausgeglichen', sub2: d.bank && d.bank.payback ? `~${d.bank.payback} Nächte à +1 h` : undefined }
    },
  },
  {
    id: 'points', title: 'Fitnesspunkte', group: 'Training', sizes: ['small', 'medium'],
    build: (d) => ({ accent: C.blue, label: 'Fitness', big: d.points ? d1(d.points.points) : '–', sub: d.points?.week != null ? `${d.points.week >= 0 ? '+' : '−'}${d1(Math.abs(d.points.week))} in 7 Tagen` : undefined, spark: { v: d.ctl42, color: C.blue }, art: 'mountain' }),
  },
  {
    id: 'league', title: 'Rang · Gesamtfitness', group: 'Training', sizes: ['small', 'medium'],
    build: (d) => leagueSpec(d, 'fitness'),
  },
  {
    id: 'league-run', title: 'Rang · Laufen', group: 'Training', sizes: ['small', 'medium'],
    build: (d) => leagueSpec(d, 'run'),
  },
  {
    id: 'league-ride', title: 'Rang · Radfahren', group: 'Training', sizes: ['small', 'medium'],
    build: (d) => leagueSpec(d, 'ride'),
  },
  {
    id: 'league-training', title: 'Rang · Trainingssteuerung', group: 'Training', sizes: ['small', 'medium'],
    build: (d) => leagueSpec(d, 'training'),
  },
  {
    id: 'league-recovery', title: 'Rang · Erholung', group: 'Körper', sizes: ['small', 'medium'],
    build: (d) => leagueSpec(d, 'recovery'),
  },
  {
    id: 'league-sleep', title: 'Rang · Schlaf', group: 'Schlaf', sizes: ['small', 'medium'],
    build: (d) => leagueSpec(d, 'sleep'),
  },
  {
    id: 'leagues', title: 'Alle Ränge', group: 'Training', sizes: ['medium', 'large'],
    build: (d) => ({
      accent: LEAGUE_COLORS[d.leagues.fitness?.tier ?? 0],
      label: 'Ränge',
      big: d.leagues.fitness ? String(Math.round(d.leagues.fitness.score)) : '–',
      sub: d.leagues.fitness?.name ?? 'Gesamtfitness',
      rows: LEAGUE_DOMAINS.filter((k) => d.leagues[k]).map((k) => [DOMAIN_LABEL[k], `${d.leagues[k]!.name} ${d.leagues[k]!.zone === 'up' ? '▲' : d.leagues[k]!.zone === 'down' ? '▼' : ''}`.trim()] as [string, string]),
    }),
  },
  {
    id: 'matchday', title: 'Wochenvergleich & Form', group: 'Training', sizes: ['small', 'medium'],
    build: (d) => {
      const l = d.leagues.fitness
      const best = LEAGUE_DOMAINS.map((k) => [k, d.leagues[k]] as const).filter((x) => x[1]).sort((a, b) => (b[1]!.points - a[1]!.points))[0]
      return {
        accent: C.gold,
        label: 'Form · 5 Wochen',
        art: 'star',
        big: l ? l.form.slice(-5).map((x) => (x === 'S' ? '▲' : x === 'U' ? '●' : '▼')).join(' ') || '–' : '–',
        sub: l ? `${l.points} Fortschrittspunkte in 10 Wochen` : 'keine Daten',
        sub2: best ? `Stärkster Bereich: ${DOMAIN_LABEL[best[0]]}` : undefined,
      }
    },
  },
  {
    id: 'peak', title: 'Höchste Form', group: 'Training', sizes: ['small', 'medium'],
    build: (d) => {
      const pk = d.records?.form.peak
      const now = d.records?.form.now ?? 0
      return { accent: C.gold, label: 'Höchste Form', big: pk ? d1(pk.v) : '–', sub: pk ? `jetzt ${Math.round((now / pk.v) * 100)} %` : undefined, sub2: pk ? `${pk.date.slice(8, 10)}.${pk.date.slice(5, 7)}.${pk.date.slice(0, 4)}` : undefined, bar: pk ? { p: now / pk.v, color: C.gold } : undefined, art: 'star' }
    },
  },
  {
    id: 'fitAge', title: 'Fitness-Alter', group: 'Körper', sizes: ['small', 'medium'],
    build: (d) => ({ accent: C.cyan, label: 'Fitness-Alter', big: d.fitAge ? d1(d.fitAge.fitnessAge) : '–', unit: 'Jahre', sub: d.fitAge ? `${d1(Math.abs(d.fitAge.delta))} J. ${d.fitAge.delta >= 0 ? 'jünger' : 'älter'}` : undefined }),
  },
  {
    id: 'steps', title: 'Schritte', group: 'Körper', sizes: ['small', 'medium'],
    build: (d) => ({ accent: C.cyan, label: 'Schritte', big: d.steps != null ? Math.round(d.steps).toLocaleString('de-DE') : '–', sub: `Ziel ${d.stepGoal.toLocaleString('de-DE')}`, bar: d.steps != null ? { p: d.steps / d.stepGoal, color: d.steps >= d.stepGoal ? C.green : C.cyan } : undefined }),
  },
  {
    id: 'weight', title: 'Gewicht', group: 'Körper', sizes: ['small'],
    build: (d) => ({ accent: C.violet, label: 'Gewicht', big: d.weight != null ? d1(d.weight) : '–', unit: 'kg' }),
  },
  {
    id: 'week', title: 'Wochenbilanz', group: 'Kombi', sizes: ['medium', 'large'],
    build: (d) => ({ accent: C.cyan, label: 'Diese Woche', big: d.week.rec != null ? `${Math.round(d.week.rec)}%` : '–', unit: 'Ø Erholung', sub: `Σ Strain ${d1(d.week.strain)} · Ø Schlaf ${hm(d.week.sleepH)} h · ${d.week.active}/7 aktiv`, spark: { v: d.rec7, color: C.green }, rows: [['Erholung Ø', d.week.rec != null ? `${Math.round(d.week.rec)} %` : '–'], ['Strain Σ', d1(d.week.strain)], ['Schlaf Ø', `${hm(d.week.sleepH)} h`], ['Aktive Tage', `${d.week.active}/7`]] }),
  },
  {
    id: 'verse', title: 'Tagesvers', group: 'Glaube', sizes: ['small', 'medium', 'large'],
    build: (d) => ({ accent: '#D9C7A0', label: 'Tagesvers', bg: d.hour >= 20 || d.hour < 6 ? 'night' : d.hour < 9 ? 'dawn' : d.hour >= 17 ? 'dusk' : 'plain', quote: { t: d.verse.t, ref: d.verse.ref }, art: d.hour >= 19 || d.hour < 6 ? 'moon' : 'sun' }),
  },
  {
    id: 'lumo', title: 'Lumo des Tages', group: 'Glaube', sizes: ['medium', 'large', 'small'],
    build: (d, size) => ({
      accent: '#E3B05F',
      label: 'Lumo',
      bg: 'glow',
      art: 'lumo',
      artN: d.lumo?.happy ? 1 : 0,
      quote: d.lumo ? { t: d.lumo.t, ref: d.lumo.ref ?? '' } : undefined,
      sub: size === 'small' ? undefined : d.lumo?.analysis,
    }),
  },
  {
    id: 'thanks', title: 'Dankbar für …', group: 'Glaube', sizes: ['small', 'medium'],
    build: (d) => ({ accent: C.gold, label: 'Dankbar für', bg: 'dawn', quote: d.thanks ? { t: d.thanks, ref: 'heute' } : { t: 'Seid dankbar in allen Dingen.', ref: '1. Thessalonicher 5,18' }, art: 'sun' }),
  },
  {
    id: 'blessing', title: 'Morgen-/Abendsegen', group: 'Glaube', sizes: ['medium', 'large'],
    build: (d) => {
      const ev = d.hour >= 17 || d.hour < 4
      return { accent: ev ? C.sleep : C.gold, label: ev ? 'Abendsegen' : 'Morgensegen', bg: ev ? 'night' : 'dawn', quote: { t: ev ? 'Ich befehle mich, meinen Leib und Seele und alles in deine Hände. Dein heiliger Engel sei mit mir.' : 'Ich danke dir, mein himmlischer Vater, dass du mich diese Nacht behütet hast. Behüte mich auch diesen Tag.', ref: 'Martin Luther' }, art: ev ? 'moon' : 'sun' }
    },
  },
  {
    id: 'overview', title: 'Tagesüberblick', group: 'Kombi', sizes: ['large'],
    build: (d) => ({
      accent: recCol(d.m?.recovery ?? null), label: 'Dein Tag', bg: 'glow',
      rings: [
        { p: d.m?.sleepPct != null ? d.m.sleepPct / 100 : null, color: C.sleep, text: d.m?.sleepPct != null ? `${d.m.sleepPct}%` : '–', label: 'Schlaf' },
        { p: d.m?.recovery != null ? d.m.recovery / 100 : null, color: recCol(d.m?.recovery ?? null), text: d.m?.recovery != null ? `${Math.round(d.m.recovery)}%` : '–', label: 'Erholung' },
        { p: d.m ? d.m.strain / 21 : null, color: C.blue, text: d.m ? d1(d.m.strain) : '–', label: 'Strain' },
      ],
      rows: [['Bereitschaft', d.readiness ? LEVEL_LABEL[d.readiness.level] : '–'], ['Ins Bett', d.bed ? `${d.bed.bed} → ${d.bed.wake}` : '–'], ['Rang', d.leagues.fitness?.name ?? '–']],
      quote: { t: d.verse.t, ref: d.verse.ref },
    }),
  },
]

export const kindById = (id: string) => KINDS.find((k) => k.id === id) ?? KINDS[0]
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
export const DEFAULT_KINDS: Record<string, string> = { s1: 'recovery', s2: 'sleepPlan', s3: 'acwr', m1: 'rings', m2: 'verse', m3: 'face', w1: 'face', l1: 'overview', l2: 'leagues', t1: 'face' }
