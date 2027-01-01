/**
 * Coach-Analyse: führt alle vorhandenen Rechnungen zu einem Bild zusammen. Keine Sprache (die macht coach/voice),
 * keine neuen Kennzahlen: Erholung, Normalbereiche, Last, Limits und Fitness kommen aus den bestehenden Modulen.
 *
 * Jede Beobachtung (Finding) bekommt am Ende einen Beleg mit Evidenzstufe (coach/claim); ohne ausreichenden Beleg fliegt sie raus.
 * Grenzen: Auffällig ist nur, was über die eigene übliche Schwankung hinausgeht (z-Wert). Kurz nach einem Uhrenwechsel,
 * bei wenig Vorgeschichte oder nach einem Nachtdienst sinkt die Sicherheit. Keine Diagnosen.
 */
import type { DailyRow } from '../api/queries'
import type { Goal, PhaseKind } from '../store/extrasStore'
import { activityLoad, addDaysIso, type Activity, type DayMetrics } from '../utils/biometricsEngine'
import { ERA_GAP_DAYS } from '../utils/eras'
import { painSpots, type Answer } from '../utils/feelAsk'
import type { Tap } from '../utils/feelModel'
import { monotony } from '../utils/load'
import { closedDays, ewmaAcwr, isTrainDay, underload, type Acwr } from '../utils/science'
import type { Limit } from '../utils/limits'
import type { Readiness } from '../utils/readiness'
import { localDay, nightEndingOn, shiftOn, type Shift } from '../utils/shifts'
import { brakes, habit, isHard, isSession, perfTrend, rested, type Brake, type Habit, type PerfTrend } from './performance'
import { graded, type Claim, type Facts } from './claim'
import type { Insight } from './learn'
import type { WeekPlan } from './weekPlan'

export type FindingId =
  | 'nodata' | 'late' | 'faulty' | 'device' | 'short'
  | 'pain' | 'ill' | 'feels' | 'signs3' | 'signs1' | 'hrvlow' | 'rhrhigh' | 'body' | 'recovered' | 'lowrec'
  | 'night1' | 'nights' | 'sleepdebt' | 'sleepok' | 'sleepperf' | 'irregular'
  | 'afternight' | 'nightahead' | 'rising' | 'loadhigh' | 'loaddrop' | 'streak' | 'mono' | 'gap' | 'regen' | 'chance'
  | 'up' | 'flat' | 'down' | 'updespite' | 'goal'
export type Area = 'daten' | 'körper' | 'schlaf' | 'belastung' | 'leistung' | 'ziel'

export interface Finding {
  id: FindingId
  area: Area
  tone: 'good' | 'info' | 'warn'
  /** Wichtigkeit, höchste zuerst */
  w: number
  /** Werte für die Sprache */
  v: Record<string, number | string | boolean>
  /** Datengrundlage in Worten, auf Nachfrage und hinter dem i */
  data: string[]
  /** Beleg mit Evidenzstufe aus coach/claim */
  claim: Claim
}
/** Beobachtung, bevor ihr Beleg geprüft ist */
export type Draft = Omit<Finding, 'claim'>

export interface Picture {
  day: string
  /** Stunde des Blicks auf die Daten */
  hour: number
  findings: Finding[]
  /** verworfen, weil die Daten keine Aussage tragen */
  held: Finding[]
  facts: Facts
  m: DayMetrics | null
  readiness: Readiness | null
  rec: { now: number | null; d7: number | null; d28: number | null }
  sleep: { now: number | null; d7: number | null; d28: number | null; goal: number; balance: number | null }
  load: { week: number; usual: number | null; ctl: number | null; atl: number | null; tsb: number | null; ctl28: number | null; acwr: Acwr | null }
  perf: PerfTrend[]
  habit: Habit
  brakes: Brake[]
  /** Einheiten von heute und die letzte */
  today: Activity[]
  last: Activity | null
  stop: string | null
  phase: PhaseKind | null
  missing: string[]
  history: number
  shift: { today: Shift | null; after: Shift | null; tomorrow: Shift | null }
  /** du hast heute angegeben, dass du nicht frisch bist */
  feelsOff: boolean
  pain: { at: string; on: string | null; max: number; days: number } | null
}

export interface EngineInput {
  day: string
  now: number
  /** bis 365 Tageszeilen, aufsteigend, letzte = `day` */
  rows: DailyRow[]
  acts: Activity[]
  /** Tageswerte mit Abstand zum eigenen Normalbereich */
  metrics: (day: string) => DayMetrics | null
  readiness: Readiness | null
  limits: Limit[]
  stop: string | null
  /** Schlafkonto der letzten 7 Nächte in Stunden, negativ = fehlt */
  balance: number | null
  sleepGoal: number
  shifts: Shift[]
  phase: PhaseKind | null
  goals: Goal[]
  answers: Answer[]
  /** letzte Eingabe „So fühle ich mich gerade“ */
  tap?: Tap | null
  /** heute noch fehlende Werte laut utils/dataStatus */
  missing: string[]
  insights: Insight[]
}

const num = (x: number | null | undefined): x is number => x != null && Number.isFinite(x)
const mean = (l: (number | null | undefined)[]) => { const v = l.filter(num); return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null }
const between = (a: string, b: string) => Math.round((Date.parse(b) - Date.parse(a)) / 864e5)
const r1 = (v: number) => Math.round(v * 10) / 10

/** Werte, die kein Mensch hat, sind Messfehler */
const OK: Partial<Record<keyof DailyRow, [number, number]>> = { hrv: [5, 250], rhr: [28, 120], sleepH: [1, 16] }
export function clean(rows: DailyRow[]): { rows: DailyRow[]; bad: { day: string; what: string }[] } {
  const bad: { day: string; what: string }[] = []
  const NAME = { hrv: 'HRV', rhr: 'Ruhepuls', sleepH: 'Schlafdauer' } as Record<string, string>
  return {
    bad,
    rows: rows.map((r) => {
      let out = r
      for (const [k, [lo, hi]] of Object.entries(OK) as [keyof DailyRow, [number, number]][]) {
        const v = r[k] as number | null
        if (num(v) && (v < lo || v > hi)) { out = { ...out, [k]: null }; bad.push({ day: r.date, what: NAME[k] }) }
      }
      return out
    }),
  }
}

/** Abstand eines einzelnen Werts, auch wenn der andere fehlt */
const inOk = (v: number | null | undefined, k: 'hrv' | 'rhr') => num(v) && v >= OK[k]![0] && v <= OK[k]![1]
const zHrv = (m: DayMetrics | null) => (m && inOk(m.hrv, 'hrv') && m.hrvBase && num(m.hrvZ) ? m.hrvZ : null)
const zRhr = (m: DayMetrics | null) => (m && inOk(m.restingHR, 'rhr') && m.rhrBase && num(m.rhrZ) ? m.rhrZ : null)
/** Abstand beider Werte an einem Tag; null, wenn einer fehlt oder unglaubwürdig ist */
function zOf(m: DayMetrics | null) {
  const ok = m && num(m.hrv) && num(m.restingHR) && m.hrv >= 5 && m.hrv <= 250 && m.restingHR >= 28 && m.restingHR <= 120
  return ok && num(m.hrvZ) && num(m.rhrZ) ? { h: m.hrvZ, r: m.rhrZ } : null
}

export function analyse(i: EngineInput): Picture {
  const { rows: okRows, bad } = clean(i.rows)
  // steckt heute ein Messfehler in HRV oder Ruhepuls, taugt auch die daraus gerechnete Erholung nicht
  const broken = bad.some((b) => b.day === i.day && b.what !== 'Schlafdauer')
  const rows = broken ? okRows.map((r) => (r.date === i.day ? { ...r, recovery: null } : r)) : okRows
  const out: Draft[] = []
  const add = (f: Draft) => out.push(f)
  const last = rows.at(-1) ?? null
  const m = broken ? null : i.metrics(i.day)
  const r7 = rows.slice(-7), r28 = rows.slice(-35, -7)
  const acts = i.acts.filter((a) => a.date <= i.day)
  const sess = acts.filter(isSession).sort((a, b) => a.start.localeCompare(b.start))
  const today = sess.filter((a) => a.date === i.day)
  const era = last?.era ?? 0
  const eraStart = rows.find((r) => (r.era ?? 0) === era)?.date ?? i.day
  const eraDays = between(eraStart, i.day)
  const newDevice = era > 0 && eraDays < 30 && eraStart !== rows[0]?.date
  const sameEra = (r: DailyRow) => (r.era ?? 0) === era
  const history = rows.filter((r) => num(r.hrv) || num(r.rhr) || num(r.sleepH) || r.load > 0).length
  const after = nightEndingOn(i.shifts, i.day)
  const body = m?.status === 'ok' && !(newDevice && eraDays < ERA_GAP_DAYS)
  

  /* ---- Daten ---- */
  if (!rows.length || history < 7) add({ id: 'nodata', area: 'daten', tone: 'info', w: 100, v: { n: history }, data: [`${history} Tage mit Werten`] })
  else if (history < 14) add({ id: 'short', area: 'daten', tone: 'info', w: 62, v: { n: history }, data: [`${history} Tage mit Werten`] })
  if (i.missing.length) add({ id: 'late', area: 'daten', tone: 'info', w: 58, v: { what: i.missing.join(', '), n: i.missing.length }, data: ['Abgleich der Werte, die Intervals für heute geliefert hat'] })
  const badNow = bad.filter((b) => b.day >= addDaysIso(i.day, -2))
  if (badNow.length) add({ id: 'faulty', area: 'daten', tone: 'info', w: 60, v: { what: badNow[0].what }, data: ['Werte außerhalb dessen, was bei Menschen vorkommt'] })
  if (newDevice) add({ id: 'device', area: 'daten', tone: 'info', w: 55, v: { days: eraDays }, data: [`Neue Messreihe seit ${eraDays} Tagen`] })

  /* ---- Beschwerden aus deinen Antworten ---- */
  const spot = painSpots(i.answers, i.now, 2).sort((a, b) => b.max - a.max)[0] ?? null
  const pain = spot ? { at: spot.at, on: spot.on, max: spot.max, days: painSpots(i.answers, i.now, 7).find((x) => x.at === spot.at)?.days ?? 1 } : null
  if (pain && (pain.max >= 2 || pain.at === 'chest')) add({ id: 'pain', area: 'körper', tone: 'warn', w: 98, v: { at: pain.at, on: pain.on ?? '', max: pain.max, days: pain.days }, data: ['deine Antworten auf die Frage nach Schmerzen'] })
  const ill = i.answers.findLast((a) => a.q === 'ill' && i.now - a.t < 30 * 36e5)
  if (ill && ill.v > 0 && i.phase !== 'sick') add({ id: 'ill', area: 'körper', tone: 'warn', w: 97, v: { v: ill.v }, data: ['deine Antwort auf die Frage nach Krankheitsanzeichen'] })

  // dein Gefühl von heute: erschöpft getippt (nur die letzte Eingabe zählt), schwere Beine, sehr viel Stress oder gar keine Lust
  const feelNow = (q: Answer['q'], from: number) => { const a = i.answers.findLast((k) => k.q === q && i.now - k.t < 16 * 36e5); return !!a && a.v >= from }
  const worn = i.tap?.k === 'exhausted' && localDay(i.tap.t) === i.day && i.tap.t <= i.now
  const feels = [worn && 'Erschöpfung', feelNow('sore', 2) && 'deutlichen Muskelkater oder schwere Beine', feelNow('stress', 3) && 'sehr viel Stress', feelNow('drive', 3) && 'gar keine Lust auf Bewegung'].filter((x): x is string => !!x)
  if (feels.length) add({ id: 'feels', area: 'körper', tone: 'info', w: 85, v: { what: feels.join(' und ') }, data: ['deine Angaben von heute im Reiter Coach'] })

  /* ---- HRV und Ruhepuls: Muster über drei Tage vor Einzelwert ---- */
  const days3 = [2, 1, 0].map((k) => ({ d: addDaysIso(i.day, -k), z: zOf(i.metrics(addDaysIso(i.day, -k))) }))
  // fehlt heute noch, zählen die drei Tage davor
  const three = days3[2].z ? days3 : [3, 2, 1].map((k) => ({ d: addDaysIso(i.day, -k), z: zOf(i.metrics(addDaysIso(i.day, -k))) }))
  const z0 = zOf(m), h0 = zHrv(m), r0 = zRhr(m)
  const nightNear = three.some((x) => nightEndingOn(i.shifts, x.d))
  const row3 = three.every((x) => x.z && x.z.h <= -0.5 && x.z.r <= -0.5) && mean(three.map((x) => (x.z!.h + x.z!.r) / 2))! <= -0.8
  if (row3) add({ id: 'signs3', area: 'körper', tone: 'warn', w: 92, v: { night: nightNear, phase: i.phase ?? '' }, data: ['HRV und Ruhepuls der letzten drei Morgen gegen deinen Normalbereich aus 30 Tagen'] })
  else if (z0 && z0.h <= -1 && z0.r <= -1) add({ id: 'signs1', area: 'körper', tone: 'warn', w: 84, v: { night: !!after }, data: ['HRV und Ruhepuls von heute gegen deinen Normalbereich aus 30 Tagen'] })
  else if (h0 != null && h0 <= -1) add({ id: 'hrvlow', area: 'körper', tone: 'info', w: 66, v: { hrv: Math.round(m!.hrv!), base: Math.round(m!.hrvBase!.mean), night: !!after }, data: [`HRV heute ${Math.round(m!.hrv!)} ms, dein Schnitt aus 30 Tagen ${Math.round(m!.hrvBase!.mean)} ms`] })
  else if (r0 != null && r0 <= -1) add({ id: 'rhrhigh', area: 'körper', tone: 'info', w: 66, v: { rhr: Math.round(m!.restingHR!), base: Math.round(m!.rhrBase!.mean), night: !!after }, data: [`Ruhepuls heute ${Math.round(m!.restingHR!)}, dein Schnitt aus 30 Tagen ${Math.round(m!.rhrBase!.mean)}`] })
  const rec = { now: last?.recovery ?? null, d7: mean(r7.filter(sameEra).map((r) => r.recovery)), d28: mean(r28.filter(sameEra).map((r) => r.recovery)) }
  if (num(rec.now) && rec.now >= 67) add({ id: 'recovered', area: 'körper', tone: 'good', w: 50, v: { rec: rec.now }, data: [`Erholung ${Math.round(rec.now)} % aus HRV, Ruhepuls und Schlaf`] })
  else if (num(rec.now) && rec.now < 34) add({ id: 'lowrec', area: 'körper', tone: 'warn', w: 80, v: { rec: rec.now, night: !!after }, data: [`Erholung ${Math.round(rec.now)} % aus HRV, Ruhepuls und Schlaf`] })
  else if (num(rec.now)) add({ id: 'body', area: 'körper', tone: 'info', w: 40, v: { rec: rec.now, avg: rec.d28 == null ? -1 : rec.d28 }, data: [`Erholung ${Math.round(rec.now)} % aus HRV, Ruhepuls und Schlaf`] })

  /* ---- Schlaf ---- */
  const nights = rows.slice(-3).map((r) => r.sleepH)
  const s7 = r7.map((r) => r.sleepH).filter(num)
  const sleep = { now: last?.sleepH ?? null, d7: s7.length >= 4 ? mean(s7) : null, d28: r28.filter((r) => num(r.sleepH)).length >= 10 ? mean(r28.map((r) => r.sleepH)) : null, goal: i.sleepGoal, balance: i.balance }
  const shortN = rows.slice(-4).map((r) => r.sleepH).filter((x) => num(x) && x < i.sleepGoal - 1).length
  if (nights.every((x) => num(x) && x < i.sleepGoal - 1)) add({ id: 'nights', area: 'schlaf', tone: 'warn', w: 82, v: { n: shortN === 4 ? 4 : 3, avg: r1(mean(shortN === 4 ? rows.slice(-4).map((r) => r.sleepH) : nights)!), goal: i.sleepGoal }, data: [`Schlafdauer der letzten ${shortN === 4 ? 'vier' : 'drei'} Nächte gegen dein Ziel von ${String(i.sleepGoal).replace('.', ',')} Stunden`] })
  else if (num(sleep.now) && sleep.now < i.sleepGoal - 1.5 && !after) add({ id: 'night1', area: 'schlaf', tone: 'info', w: 64, v: { h: r1(sleep.now), prevShort: num(rows.at(-2)?.sleepH) && rows.at(-2)!.sleepH! < i.sleepGoal - 1, week: sleep.d7 != null && sleep.d7 >= i.sleepGoal - 0.75 }, data: ['Schlafdauer der letzten Nacht'] })
  else if (num(i.balance) && i.balance <= -3) add({ id: 'sleepdebt', area: 'schlaf', tone: 'info', w: 63, v: { h: r1(-i.balance) }, data: ['Schlafkonto der letzten sieben Nächte'] })
  else if (sleep.d7 != null && s7.length >= 6 && sleep.d7 >= i.sleepGoal - 0.25) add({ id: 'sleepok', area: 'schlaf', tone: 'good', w: 34, v: { h: r1(sleep.d7) }, data: [`Schlafdauer aus ${s7.length} der letzten sieben Nächte`] })
  if (s7.length >= 6) { const a = mean(s7)!, sd = Math.sqrt(mean(s7.map((x) => (x - a) ** 2))!); if (sd > 1.25) add({ id: 'irregular', area: 'schlaf', tone: 'info', w: 36, v: { sd: r1(sd), duty: i.shifts.some((s) => s.day >= addDaysIso(i.day, -7) && s.day <= i.day) }, data: ['Streuung der Schlafdauer in sieben Nächten'] }) }

  /* ---- Dienst ---- */
  const shift = { today: shiftOn(i.shifts, i.day), after, tomorrow: shiftOn(i.shifts, addDaysIso(i.day, 1)) }
  if (after) add({ id: 'afternight', area: 'schlaf', tone: 'info', w: 88, v: {}, data: ['dein Dienstplan'] })
  else if (shift.today?.kind === 'nacht') add({ id: 'nightahead', area: 'belastung', tone: 'info', w: 70, v: {}, data: ['dein Dienstplan'] })

  /* ---- Belastung ---- */
  const loads = closedDays(rows, i.day)
  const acwr = ewmaAcwr(loads.slice(-60))
  const week = loads.slice(-7).reduce((a, b) => a + b, 0)
  const usual = loads.length >= 35 ? loads.slice(-35, -7).reduce((a, b) => a + b, 0) / 4 : null
  const ctl = rows.findLast((r) => num(r.ctl))?.ctl ?? null, atl = rows.findLast((r) => num(r.atl))?.atl ?? null
  const load = { week, usual, ctl, atl, tsb: num(ctl) && num(atl) ? Math.round(ctl) - Math.round(atl) : null, ctl28: rows.at(-29)?.ctl ?? null, acwr }
  const lastS = sess.at(-1) ?? null
  const gap = lastS ? between(lastS.date, i.day) : null
  const quiet = i.phase === 'sick' || i.phase === 'injured' || i.phase === 'vacation' || i.phase === 'rest'
  const wData = [`Last der letzten sieben Tage ${Math.round(week)}${usual != null ? `, üblich ${Math.round(usual)}` : ''}`]
  const hot = acwr?.zone === 'high' || acwr?.zone === 'danger'
  if (hot) add({ id: 'loadhigh', area: 'belastung', tone: 'warn', w: acwr!.zone === 'danger' ? 86 : 74, v: { danger: acwr!.zone === 'danger', more: usual ? Math.round((week / usual - 1) * 100) : 0 }, data: wData })
  const atlUp = num(ctl) && num(atl) && atl - ctl > Math.max(4, ctl * 0.25) && num(rows.at(-8)?.atl) && atl > rows.at(-8)!.atl! * 1.15
  if (!hot && atlUp && num(rec.now) && rec.now >= 60) add({ id: 'rising', area: 'belastung', tone: 'info', w: 76, v: { rec: rec.now }, data: [...wData, `Ermüdung ${Math.round(atl!)} bei Fitness ${Math.round(ctl!)}`] })
  if (gap != null && gap >= 7) { if (!quiet) add({ id: 'gap', area: 'belastung', tone: 'info', w: 72, v: { n: gap }, data: ['Datum deiner letzten Einheit'] }) }
  else if (underload(acwr) && !quiet && usual != null && usual >= 60 && week <= usual * 0.9) add({ id: 'loaddrop', area: 'belastung', tone: 'info', w: 48, v: { less: Math.round((1 - week / usual) * 100) }, data: wData })
  let on = 0
  for (let k = loads.length - 1; k >= 0 && isTrainDay(loads[k]); k--) on++
  if (on >= 4) add({ id: 'streak', area: 'belastung', tone: on >= 6 ? 'warn' : 'info', w: on >= 6 ? 81 : 61, v: { n: on }, data: ['Trainingstage ohne Pause'] })
  const mo = monotony(loads.slice(-7))
  if (mo && mo.monotony > 2 && week > 150) add({ id: 'mono', area: 'belastung', tone: 'info', w: 44, v: {}, data: ['Schnitt geteilt durch Schwankung der Tageslasten (Foster 1998)'] })

  /* ---- Leistung bei gleichem Puls ---- */
  const perf = (['rideOut', 'rideIn', 'run'] as const).map((g) => perfTrend(rested(acts, i.shifts), i.day, g)).filter((p) => p.n[0] + p.n[1] > 0)
  const h = habit(acts, i.day)
  const brake = brakes(h, rec.d28)
  const clear = perf.filter((p) => p.verdict !== 'open').sort((a, b) => b.n[1] - a.n[1])
  const pd = (p: PerfTrend) => [`${p.n[1]} Einheiten der letzten sechs Wochen gegen ${p.n[0]} vergleichbare aus den drei Monaten davor, Puls um ${p.hr}`]
  const main = clear[0]
  if (main?.verdict === 'up') {
    const worse = num(rec.d7) && num(rec.d28) && rec.d28 - rec.d7 >= 8
    add({ id: worse ? 'updespite' : 'up', area: 'leistung', tone: 'good', w: worse ? 69 : 67, v: { g: main.group, pct: main.pct!, a: main.at![0], b: main.at![1], hr: main.hr! }, data: pd(main) })
  } else if (main?.verdict === 'flat') add({ id: 'flat', area: 'leistung', tone: 'info', w: 56, v: { g: main.group, brake: brake[0] ?? '' }, data: pd(main) })
  else if (main?.verdict === 'down') add({ id: 'down', area: 'leistung', tone: 'info', w: 59, v: { g: main.group, pct: main.pct!, tired: hot || (num(load.tsb) && load.tsb < -10), less: num(ctl) && num(load.ctl28) && ctl < load.ctl28 - 2 }, data: pd(main) })
  if (main && main.verdict !== 'down' && sleep.d7 != null && sleep.d28 != null && sleep.d28 - sleep.d7 >= 0.5 && !out.some((f) => f.id === 'nights')) add({ id: 'sleepperf', area: 'schlaf', tone: 'info', w: 57, v: { less: Math.round((sleep.d28 - sleep.d7) * 60) }, data: ['Schlaf der letzten sieben gegen die vier Wochen davor', ...pd(main)] })

  /* ---- Gute Gelegenheit ---- */
  const hardAgo = (() => { const a = sess.filter((x) => isHard(x)).at(-1); return a ? between(a.date, i.day) : 99 })()
  if (i.readiness?.level === 'high' && !i.stop && !today.length && hardAgo >= 2 && !hot && !quiet && !pain && !feels.length && body && on < 4 && (!num(load.tsb) || load.tsb > -12) && new Date(i.now).getHours() < 19 && shift.today?.kind !== 'nacht' && !after && gap != null && gap < 10)
    add({ id: 'chance', area: 'belastung', tone: 'good', w: 73, v: { ago: hardAgo }, data: ['Bereitschaft aus Erholung und Form', 'Abstand zur letzten harten Einheit'] })

  const before = sess.filter((a) => a.date <= addDaysIso(i.day, -7) && a.date > addDaysIso(i.day, -35)), month = sess.filter((a) => a.date > addDaysIso(i.day, -35))
  const facts: Facts = {
    day: i.day, rows, m, era, night: nightNear || !!after || i.shifts.some((s) => s.kind === 'nacht' && s.day >= addDaysIso(i.day, -3) && s.day < i.day), perf, sessions: before.length,
    covered: month.length ? month.filter((a) => activityLoad(a) != null).length / month.length : 0, week, usual,
  }
  const { kept, held } = graded(out, facts)
  return {
    day: i.day, hour: new Date(i.now).getHours(), findings: kept.sort((a, b) => b.w - a.w), held, facts, feelsOff: feels.length > 0, m, readiness: i.readiness, rec, sleep, load, perf, habit: h, brakes: brake, today, last: lastS,
    stop: i.stop, phase: i.phase, missing: i.missing, history, shift, pain,
  }
}

/** Was Krankheit und kurze Nächte für den Plan heißen. Nach Fieber 48 Stunden frei, wie im Hinweis zum Gefühl (utils/feelAsk) */
export function strainOf(p: Picture, answers: Answer[], now: number): { ill: boolean; feverTill: string | null; tired: boolean } {
  const fever = answers.findLast((a) => a.q === 'ill' && a.v >= 3 && a.t <= now && now - a.t < 48 * 36e5)
  return { ill: !!has(p, 'ill'), feverTill: fever ? localDay(fever.t + 48 * 36e5) : null, tired: has(p, 'nights')?.claim.level === 'supported' }
}

/** Beobachtungen, die erst mit dem Wochenplan feststehen */
export function withPlan(p: Picture, w: WeekPlan): Picture {
  const f: Draft[] = []
  if (w.period === 'regen' && w.reason === 'weeks') f.push({ id: 'regen', area: 'belastung', tone: 'info', w: 78, v: {}, data: ['Last der letzten fünf Wochen, Erholung und Form'] })
  if (w.goal && !['over', 'done'].includes(w.goal.plan.status)) f.push({ id: 'goal', area: 'ziel', tone: w.goal.plan.status === 'ok' || w.goal.plan.status === 'taper' ? 'good' : 'info', w: w.goal.plan.status === 'taper' ? 79 : 45, v: { name: w.goal.g.name, status: w.goal.plan.status, weeks: Math.ceil(w.goal.plan.weeks), date: w.goal.g.date }, data: ['Fitnesspunkte gegen den Erfahrungswert für dieses Ziel (Faustregel)'] })
  const { kept, held } = graded(f, p.facts)
  return { ...p, findings: [...p.findings, ...kept].sort((a, b) => b.w - a.w), held: [...p.held, ...held] }
}
export const has = (p: Picture, id: FindingId) => p.findings.find((f) => f.id === id) ?? null
