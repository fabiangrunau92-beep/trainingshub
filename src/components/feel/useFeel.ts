import { useToday } from '../../lib/clock'
import { useEffect, useMemo, useState } from 'react'
import { dayOf } from '../../api/dayCache'
import { isoDay, type IntervalsData } from '../../api/intervals'
import { useDaily, useIntervals, type DailyRow } from '../../api/queries'
import { useCalib } from '../../store/calibStore'
import { useFeelLog } from '../../store/feelStore'
import { useHealth, type SleepSession } from '../../store/healthStore'
import { useJournal, type JournalEntry } from '../../store/journalStore'
import { useSettings } from '../../store/settingsStore'
import { useShifts } from '../../store/shiftStore'
import { activityLoad, addDaysIso } from '../../utils/biometricsEngine'
import { adviceCheck, type AdviceCheck } from '../../utils/adviceCheck'
import { bigQuestions, type Big } from '../../utils/bigQuestions'
import { answerTips, nextAsk, rank, topicStat, TOPICS, type Answer, type Ask, type TopicStat } from '../../utils/feelAsk'
import { causes, dayCourse, dayFeels, estimate, feelTips, idOfValue, learn, situation, wakeAt, type AnsKey, type Cause, type Estimate, type FeelCtx, type FeelId, type FeelModel, type FeelTip, type Situation, type Tap } from '../../utils/feelModel'
import { gaps, profile, type Fact, type Gap } from '../../utils/profile'
import { localDay, type Shift } from '../../utils/shifts'
import { usualWake } from '../../utils/sleepPlan'

/** so weit zurück lernt das Modell */
const LEARN_DAYS = 365
const HOUR = 3600000
const HALF = HOUR / 2

export interface FeelBrain {
  ctx: FeelCtx
  model: FeelModel
  /** alle Eingaben samt den Werten zu diesem Zeitpunkt */
  taps: { tap: Tap; s: Situation }[]
  answers: { a: Answer; s: Situation }[]
  causes: Cause[]
  topics: TopicStat[]
  advice: AdviceCheck
}

type Key = [IntervalsData, Tap[], Answer[], Record<string, JournalEntry>, Shift[], SleepSession[], string[], string | null, string | null, number, Record<string, 0 | 1>, number]
let memo: { key: Key; out: FeelBrain } | null = null

/** Rechnet nur neu, wenn sich Daten oder Eingaben ändern; Karte, Reiter und Ratschläge teilen sich das Ergebnis */
function brain(...key: Key): FeelBrain {
  if (memo && memo.key.every((k, i) => k === key[i])) return memo.out
  const [data, log, answers, journal, shifts, sleeps, wake, from, to, , did, slot] = key
  const well = new Map(data.wellness.map((w) => [w.date, w]))
  const acts: FeelCtx['acts'] = new Map()
  for (const a of data.activities) {
    const end = new Date(a.start).getTime() + (a.elapsedSec ?? a.durationSec ?? 0) * 1000
    acts.set(a.date, [...(acts.get(a.date) ?? []), { end, load: activityLoad(a) ?? 0 }])
  }
  const byQ = new Map<string, Answer[]>()
  for (const a of answers) byQ.set(a.q, [...(byQ.get(a.q) ?? []), a])
  const ctx: FeelCtx = {
    metrics: (d) => dayOf(data, d),
    tsb: (d) => { const w = well.get(d); return w?.ctl != null && w.atl != null ? w.ctl - w.atl : null },
    acts,
    shifts,
    covered: (d) => !!from && !!to && d >= from && d <= to,
    sleeps: new Map(sleeps.map((s) => [s.date, s])),
    usualWake: usualWake(wake),
    // gilt 12 Stunden; Fragen kommen direkt nach dem Tippen, deshalb zählt auch eine Antwort bis 10 min danach
    answer: (k: AnsKey, t) => byQ.get(k)?.findLast((a) => a.t <= t + HOUR / 6 && t - a.t < 12 * HOUR)?.v ?? null,
  }
  const min = Date.now() - LEARN_DAYS * 24 * HOUR
  const days = new Set(log.map((x) => localDay(x.t)))
  // frühere Antworten am Morgen (Journal) zählen als eine Eingabe kurz nach dem Aufstehen
  const old: Tap[] = Object.entries(journal).flatMap(([d, e]) => (e.feeling != null && !days.has(d) ? [{ t: wakeAt(ctx, d).to + HOUR, k: idOfValue(e.feeling), m: 1 as const }] : []))
  const taps = [...old, ...log].filter((x) => x.t >= min).sort((a, b) => a.t - b.t).map((tap) => ({ tap, s: situation(ctx, tap.t, tap.s) }))
  const ans = answers.filter((a) => a.t >= min).map((a) => ({ a, s: situation(ctx, a.t) }))
  const feel = new Map(dayFeels(taps).map((x) => [x.s.day, x.v]))
  const model = learn(taps)
  const advice = adviceCheck({ taps, feel, answers, model, ctx, did, now: slot * HALF })
  const out: FeelBrain = { ctx, model, advice, taps, answers: ans, causes: causes(taps), topics: TOPICS.map((q) => topicStat(ans, q.id, feel)) }
  memo = { key, out }
  return out
}

export function useFeelBrain(): FeelBrain | null {
  const { data } = useIntervals()
  const log = useFeelLog((s) => s.log)
  const answers = useFeelLog((s) => s.answers)
  const journal = useJournal((s) => s.entries)
  const shifts = useShifts((s) => s.shifts)
  const from = useShifts((s) => s.from)
  const to = useShifts((s) => s.to)
  const sleeps = useHealth((s) => s.sleeps)
  const wake = useSettings((s) => s.wake)
  const ver = useCalib((s) => s.ver)
  const did = useFeelLog((s) => s.did)
  // für „frühestens nach 3 Stunden nachfragen“ reicht ein Halbstundentakt
  const slot = Math.floor(useNow() / HALF)
  return data ? brain(data, log, answers, journal, shifts, sleeps, wake, from, to, ver, did, slot) : null
}

/** Uhrzeit, alle fünf Minuten und beim Zurückkommen neu; nach jeder Eingabe sofort */
export function useNow(): number {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const f = () => document.visibilityState === 'visible' && setNow(Date.now())
    const t = setInterval(f, 5 * 60000)
    document.addEventListener('visibilitychange', f)
    const off = useFeelLog.subscribe(f)
    return () => { clearInterval(t); document.removeEventListener('visibilitychange', f); off() }
  }, [])
  return now
}

export interface FeelNow {
  b: FeelBrain
  now: number
  /** Schritte bis jetzt, soweit bekannt */
  steps: number | null
  e: Estimate
  /** letzte Eingabe, höchstens drei Stunden alt */
  tap: Tap | null
  today: Tap[]
  tips: FeelTip[]
  ask: Ask | null
  /** alle offenen Fragen, wichtigste zuerst (Morgen-Abfrage) */
  asks: Ask[]
}

/** Alles für den Moment: Schätzung, letzte Eingabe, Gründe, Rat und nächste Frage */
export function useFeelNow(): FeelNow | null {
  const b = useFeelBrain()
  const now = useNow()
  const { data } = useIntervals()
  const log = useFeelLog((s) => s.log)
  const answers = useFeelLog((s) => s.answers)
  const skips = useFeelLog((s) => s.skips)
  const day = localDay(now)
  const hc = useHealth((s) => s.daily[day]?.steps)
  // dasselbe Objekt, solange sich nichts ändert: Widgets und Ratschläge hängen daran
  return useMemo(() => {
    if (!b || !data) return null
    const steps = Math.max(data.wellness.findLast((w) => w.date === day)?.steps ?? 0, hc ?? 0) || null
    const e = estimate(b.model, situation(b.ctx, now, steps))
    const last = log.at(-1)
    const tap = last && now - last.t < 3 * HOUR ? last : null
    const from = addDaysIso(day, -6)
    const lowDays = dayFeels(b.taps).filter((x) => x.s.day >= from && x.s.day <= day && x.v <= 2).length
    const a = answerTips(answers, now)
    // Warnungen zuerst; mit einer konkreten Antwort braucht es den allgemeinen Satz nicht
    const f = feelTips(e, tap?.k ?? null, lowDays).filter((x) => !a.length || !['ok', 'open', 'stress'].includes(x.key))
    const helped = new Set(b.advice.stats.filter((x) => x.clear === 1).map((x) => x.key))
  const tips = [...a, ...f].map((x) => (helped.has(x.key) ? { ...x, t: `${x.t} Das hat dir bisher geholfen.` } : x)).sort((x, y) => +(y.tone === 'warn') - +(x.tone === 'warn')).slice(0, 4)
    const loadOn = (d: string) => (b.ctx.acts.get(d) ?? []).reduce((s, x) => s + x.load, 0)
    const q = { s: e.s, e, tap: tap?.k ?? null, lowDays, answers, skips, loadOn }
    return { b, now, steps, e, tap, today: log.filter((x) => localDay(x.t) === day), tips, ask: nextAsk(q), asks: rank(q) }
  }, [b, data, now, log, answers, skips, day, hc])
}

/** Eine Eingabe speichern, mit der Schätzung von davor */
export function saveTap(k: FeelId, n: FeelNow | null, blind = false) {
  useFeelLog.getState().add({ t: Date.now(), k, ...(n ? { g: n.e.id } : {}), ...(blind ? { b: 1 as const } : {}), ...(n?.steps ? { s: n.steps } : {}) })
}

type PKey = [FeelBrain, IntervalsData, DailyRow[], Shift[], SleepSession[], Answer[], string]
let pMemo: { key: PKey; out: { facts: Fact[]; gaps: Gap[]; big: Big[]; since: string | null } } | null = null
function know(...key: PKey) {
  if (pMemo && pMemo.key.every((k, i) => k === key[i])) return pMemo.out
  const [b, data, rows, shifts, sleeps, answers, today] = key
  const i = { today, acts: data.activities, rows, shifts, covered: b.ctx.covered, sleeps, feel: { days: b.model.days, causes: b.causes, course: dayCourse(b.taps).text, topics: b.topics }, answers, now: Date.now() }
  const out = { facts: profile(i), gaps: gaps(i), big: bigQuestions({ ...i, moods: dayFeels(b.taps).map((x) => ({ day: x.s.day, v: x.v })) }), since: data.activities.reduce<string | null>((m, a) => (!m || a.date < m ? a.date : m), null) }
  pMemo = { key, out }
  return out
}
/** Sätze „Das weiß ich über dich“; widersprochene sind schon aussortiert (stehen in `no`) */
export function useProfileFacts(): { facts: Fact[]; no: Fact[]; gaps: Gap[]; big: Big[]; acts: number; since: string | null } | null {
  const b = useFeelBrain()
  const { data } = useIntervals()
  const today = useToday()
  const rows: DailyRow[] = useDaily(today, 365)
  const shifts = useShifts((s) => s.shifts)
  const sleeps = useHealth((s) => s.sleeps)
  const answers = useFeelLog((s) => s.answers)
  const said = useFeelLog((s) => s.said)
  if (!b || !data) return null
  const { facts, gaps: g, big, since } = know(b, data, rows, shifts, sleeps, answers, isoDay(today))
  return { facts: facts.filter((f) => said[f.id] !== -1), no: facts.filter((f) => said[f.id] === -1), gaps: g, big, acts: data.activities.length, since }
}
