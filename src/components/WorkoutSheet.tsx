import { Activity as Activity0, ChevronDown, CloudSun, Flame, Footprints, Gauge, HeartPulse, Route, Timer, TrendingUp, Zap, type LucideIcon } from 'lucide-react'
import { useMemo, useState, type ReactNode } from 'react'
import { useShallow } from 'zustand/react/shallow'
import { dayOf } from '../api/dayCache'
import { useActivityDetail, useIntervals, usePaceCurves, usePowerCurves, useSportZones, useStreams, useWindEffect } from '../api/queries'
import { hm, de1, typeDe } from '../lib/format'
import { tick } from '../lib/haptics'
import { useUi } from '../store/uiStore'
import { alpha, colors, fadeX } from '../theme/tokens'
import { compareActivity } from '../utils/actCompare'
import { actValues, type ActValue } from '../utils/actValues'
import { bestRows, workoutMore, type BestRow } from '../utils/details'
import { activityLoad, addDaysIso, type Activity } from '../utils/biometricsEngine'
import type { ActivityDetail } from '../api/intervals'
import type { StreamInfo } from '../utils/streamAnalysis'
import { GROUPS, hrBroken, isFoot, isRide, nextTime, paceOf, workoutInsights, type Finding, type Tone } from '../utils/workoutInsights'
import { workoutStory } from '../utils/workoutStory'
import { Feedback, useAskAbout } from '../coach/Feedback'
import { useCoachStore } from '../store/coachStore'
import { useStabi } from '../store/stabiStore'
import { isOwn } from '../utils/ownSessions'
import { ShareButton } from './extras/ShareStudio'
import { BarRows, FindingList, Fold, Rows } from './Findings'
import { LumoFace } from './lumo/LumoFace'
import { sceneOf } from './lumo/sportScene'
import { RouteMap } from './RouteMap'
import { Segmented } from './Segmented'
import { Sheet } from './Sheet'
import { Sparkline } from './Sparkline'
import { SubTabs } from './SubTabs'
import { WorkoutCurves } from './WorkoutCurves'
import { ZoneBars, ZoneStrip } from './ZoneBars'

const TONE: Record<Tone, string> = { good: colors.recGreen, ok: colors.strain2, warn: colors.recYellow, info: colors.label }
const sportColor = (t: string) => (isFoot(t) ? colors.recGreen : isRide(t) ? colors.strain : colors.recYellow)
const KEY: Record<string, [LucideIcon, string]> = { Dauer: [Timer, colors.label], Distanz: [Route, colors.recGreen], 'Ø Leistung': [Zap, colors.strain], Tempo: [Gauge, colors.strain2], 'Ø Puls': [HeartPulse, colors.recRed], Last: [Activity0, colors.strain], Kalorien: [Flame, colors.recYellow] }
function KeyIcon({ k }: { k: string }) {
  const [I, c] = KEY[k] ?? [Activity0, colors.label]
  return <I size={13} className="shrink-0" style={{ color: c }} aria-hidden />
}
const GROUP_ICON: Record<string, LucideIcon> = { Belastung: Activity0, 'Leistung und Einteilung': Zap, Puls: HeartPulse, Technik: Footprints, Energie: Flame, Bedingungen: CloudSun, 'Wirkung danach': TrendingUp }
function GroupIcon({ g }: { g: string }) {
  const I = GROUP_ICON[g] ?? Activity0
  return <I size={14} className="shrink-0" aria-hidden />
}
type View = 'analysis' | 'curve' | 'compare' | 'values'

export function WorkoutSheet() {
  const { workoutId, openWorkout } = useUi(useShallow((s) => ({ workoutId: s.workoutId, openWorkout: s.openWorkout })))
  const { data } = useIntervals()
  const a = data?.activities.find((x) => x.id === workoutId) ?? null
  return (
    <Sheet open={!!a} onClose={() => openWorkout(null)} title={a ? a.name || typeDe(a.type) : ''} tint={a ? sportColor(a.type) : undefined}>
      {/* key: jede Einheit beginnt wieder mit der Analyse */}
      {a && (isOwn(a) ? <OwnBody key={a.id} a={a} close={() => openWorkout(null)} /> : <Body key={a.id} a={a} />)}
    </Sheet>
  )
}

/** in der App geübt: keine Aufzeichnung, deshalb nur Dauer und Schätzungen */
function OwnBody({ a, close }: { a: Activity; close: () => void }) {
  const remove = useStabi((s) => s.remove)
  const [sure, setSure] = useState(false)
  const key: [string, string][] = [['Dauer', `${Math.round((a.durationSec ?? 0) / 60)} min`], ...(a.kcal ? [['Kalorien', `${a.kcal}`] as [string, string]] : []), ['Last', `${Math.round(activityLoad(a) ?? 0)}`]]
  return (
    <>
      <p className="mb-2 text-xs text-label">{typeDe(a.type)} · {a.date.split('-').reverse().join('.')} · {a.start.slice(11, 16)}</p>
      <dl className="mb-3 grid grid-cols-3 gap-1.5">{key.map(([k, v]) => <div key={k} className="panel px-2 py-2"><dt className="mb-0.5 flex items-center gap-1 text-[12px] leading-tight text-label"><KeyIcon k={k} />{k}</dt><dd className="num text-sm whitespace-nowrap">{v}</dd></div>)}</dl>
      <p className="mb-4 text-[14px] leading-snug">Mit dem Timer der App geübt. Kalorien und Last sind aus Dauer und Gewicht geschätzt, weil keine Pulswerte dazu vorliegen.</p>
      <button type="button" onClick={() => { tick(); if (!sure) return setSure(true); remove(a.start); close() }} className="min-h-11 w-full rounded-md border border-line text-[13px] font-semibold active:bg-line/60">{sure ? 'Zum Löschen noch einmal tippen' : 'Eintrag löschen'}</button>
    </>
  )
}

function Body({ a }: { a: Activity }) {
  const { data } = useIntervals()
  const [view, setView] = useState<View>('analysis')
  const dq = useActivityDetail(a.id)
  const sq = useStreams(a.id)
  const { data: power } = usePowerCurves()
  const { data: pace } = usePaceCurves()
  const detail = dq.data ?? null
  const stream = sq.data ?? null
  const wind = useWindEffect(a.id, isRide(a.type), detail)
  const all = useMemo(() => data?.activities ?? [], [data])
  // setzt der Puls erst in der Aufzeichnung sichtbar aus, darf auch das Fazit nicht darauf bauen
  const story = useMemo(() => workoutStory(hrBroken(stream) && !a.hrIssue ? { ...a, hrIssue: 'Aussetzer im Pulssignal' } : a, all), [a, all, stream])
  const findings = useMemo(() => {
    const day = data ? dayOf(data, a.date) : null
    const nd = addDaysIso(a.date, 1)
    const next = data?.wellness.some((w) => w.date === nd && (w.hrv != null || w.restingHR != null)) ? dayOf(data, nd) : null
    const w = data?.wellness.find((x) => x.date === a.date)
    const eve = data?.wellness.find((x) => x.date === addDaysIso(a.date, -1))
    const input = { a, all, detail, stream, wind, power, pace, day, next, ctl: w?.ctl ?? null, tsbBefore: eve?.ctl != null && eve.atl != null ? Math.round(eve.ctl) - Math.round(eve.atl) : null }
    return workoutInsights(input).map((f) => ({ ...f, more: workoutMore(f, input) }))
  }, [a, all, data, detail, stream, wind, power, pace])
  const loading = dq.isLoading || sq.isLoading
  // Rückmeldung: wenn der Coach fragt oder schon eine da ist; einmal sichtbar bleibt sie bis zum Schließen
  const asked = useAskAbout()
  const noted = useCoachStore((s) => s.notes[a.id])
  const [rate] = useState(asked?.id === a.id || (!!noted && !noted.skip))
  const load = activityLoad(a)
  const foot = isFoot(a.type)
  const ride = isRide(a.type)
  const key: [string, string][] = (
    [
      ['Dauer', `${hm(a.durationSec)} h`],
      a.distanceM ? ['Distanz', `${de1(a.distanceM / 1000)} km`] : null,
      a.avgWatts && ride ? ['Ø Leistung', `${Math.round(a.avgWatts)} W`] : a.avgSpeed ? ['Tempo', foot ? `${paceOf(a.avgSpeed)} /km` : `${de1(a.avgSpeed * 3.6)} km/h`] : null,
      a.avgHr ? ['Ø Puls', `${Math.round(hrBroken(stream) && stream?.hrAvg ? stream.hrAvg : a.avgHr)} bpm`] : null,
      load != null ? ['Last', String(Math.round(load))] : null,
      a.kcal ? ['Kalorien', `${Math.round(a.kcal)}`] : null,
    ] as ([string, string] | null)[]
  ).filter((x): x is [string, string] => x != null)

  return (
    <>
      <div className="mb-2 flex items-center justify-between gap-2">
        <p className="text-xs text-label">{typeDe(a.type)} · {a.date.split('-').reverse().join('.')} · {a.start.slice(11, 16)}</p>
        <ShareButton
          make={() => ({
            kicker: `${typeDe(a.type)} · ${a.date.split('-').reverse().join('.')}`,
            big: a.distanceM ? de1(a.distanceM / 1000) : hm(a.durationSec),
            unit: a.distanceM ? 'km' : 'h',
            title: a.name || typeDe(a.type),
            stats: [
              ['Dauer', `${hm(a.durationSec)} h`],
              ...(a.avgSpeed ? [['Tempo', foot ? `${paceOf(a.avgSpeed)} /km` : `${de1(a.avgSpeed * 3.6)} km/h`] as [string, string]] : []),
              ...(a.avgHr ? [['Ø Puls', `${Math.round(a.avgHr)} bpm`] as [string, string]] : []),
              ...(a.elevationM ? [['Höhenmeter', `${Math.round(a.elevationM)} m`] as [string, string]] : []),
              ...(a.avgWatts ? [['Ø Leistung', `${Math.round(a.avgWatts)} W`] as [string, string]] : []),
              ...(a.kcal ? [['Kalorien', `${Math.round(a.kcal)} kcal`] as [string, string]] : []),
            ],
            color: sportColor(a.type),
            outfit: ride ? 'helmet' : foot ? 'headband' : 'cap',
            extra: 'sunglasses',
            seed: a.id,
          })}
        />
      </div>
      <dl className="mb-3 grid grid-cols-3 gap-1.5">
        {key.map(([k, v]) => (
          <div key={k} className="panel px-2 py-2">
            <dt className="mb-0.5 flex items-center gap-1 text-[12px] leading-tight text-label"><KeyIcon k={k} />{k}</dt>
            <dd className="num text-sm whitespace-nowrap">{v}</dd>
          </div>
        ))}
      </dl>
      <div className="mb-3">
        <SubTabs value={view} onChange={setView} options={[{ v: 'analysis', t: 'Analyse' }, { v: 'curve', t: 'Verlauf' }, { v: 'compare', t: 'Vergleich' }, { v: 'values', t: 'Werte' }]} />
      </div>
      {view === 'analysis' && rate && (
        <section className="panel mb-3 p-3">
          <h3 className="label mb-2">Deine Rückmeldung</h3>
          <Feedback a={a} />
        </section>
      )}
      {view === 'analysis' && <Analysis a={a} story={story} findings={findings} loading={loading} failed={!loading && (dq.isError || sq.isError)} />}
      {view === 'curve' && <Curve a={a} stream={stream} detail={detail} best={bestRows({ a, stream, power, pace })} loading={sq.isLoading} retry={sq.isError ? () => void sq.refetch() : null} />}
      {view === 'compare' && <Compare a={a} all={all} />}
      {view === 'values' && <Values list={actValues(a, all, detail, hrBroken(stream) ? stream?.hrAvg : null)} loading={dq.isLoading} />}
    </>
  )
}

/* ---------------------------------- Analyse --------------------------------- */

function Analysis({ a, story, findings, loading, failed }: { a: Activity; story: ReturnType<typeof workoutStory>; findings: Finding[]; loading: boolean; failed: boolean }) {
  const tips = nextTime(findings, a)
  // Entkopplung und Pulsausfall stehen ausführlich unter „Puls“
  const lines = (story?.lines ?? []).filter((l) => !/Entkopplung|Pulssignal/.test(l)).slice(0, 3)
  return (
    <div className="space-y-2.5">
      {story && (
        <section className="panel p-3" style={{ background: `linear-gradient(160deg, ${alpha(TONE[story.tone], 20)}, transparent 70%)`, borderColor: alpha(TONE[story.tone], 45) }}>
          <div className="flex items-start gap-2.5">
            <div className="shrink-0">
              <LumoFace size={52} mood={story.tone === 'good' ? 'cheer' : story.tone === 'warn' ? 'think' : 'happy'} scene={sceneOf(a.type, a.indoor)} spot={a.id} />
            </div>
            <div className="min-w-0">
              <p className="label">Fazit</p>
              <p className="mt-0.5 text-[15px] leading-snug font-semibold">{story.title}</p>
            </div>
          </div>
          <div className="mt-2 space-y-1.5 text-[13.5px] leading-snug">
            {lines.map((l) => (
              <p key={l}>{l}</p>
            ))}
          </div>
          {tips.length > 0 && (
            <div className="mt-2.5 border-t border-line pt-2">
              <p className="label">Für das nächste Mal</p>
              {tips.map((t) => (
                <p key={t} className="mt-1 text-[13.5px] leading-snug">{t}</p>
              ))}
            </div>
          )}
        </section>
      )}
      {GROUPS.map((g) => {
        const l = findings.filter((f) => f.group === g)
        if (!l.length) return null
        return (
          <section key={g} className="panel px-3 pt-2.5 pb-2.5">
            <h3 className="label flex items-center gap-1.5"><GroupIcon g={g} />{g}</h3>
            <FindingList list={l} />
          </section>
        )
      })}
      {findings.some((f) => f.more) && <p className="text-center text-xs text-label">Eine Aussage antippen zeigt die Zahlen dahinter.</p>}
      {loading && <p className="animate-pulse py-1 text-center text-xs text-label">Sekundenwerte werden geladen …</p>}
      {failed && <p className="py-1 text-center text-xs text-label">Einzelwerte konnten nicht geladen werden. Die Analyse nutzt die gespeicherten Werte.</p>}
    </div>
  )
}

/* ---------------------------------- Verlauf --------------------------------- */

function Curve({ a, stream, detail, best, loading, retry }: { a: Activity; stream: StreamInfo | null; detail: ActivityDetail | null; best: BestRow[]; loading: boolean; /** gesetzt, wenn der Abruf fehlschlug */ retry: (() => void) | null }) {
  const sz = useSportZones(a.type)
  const hasPower = !!a.powerZoneSecs?.some((s) => s > 0)
  const [pick, setMode] = useState<'hr' | 'pw' | null>(null)
  // mit Leistungsmesser standardmäßig Watt: Leistung ist bei Rad-Einheiten die verlässlichere Zonengrundlage
  const mode = pick ?? (hasPower ? 'pw' : 'hr')
  const showPw = hasPower && mode === 'pw'
  const broken = !!a.hrIssue || hrBroken(stream)
  return (
    <div className="space-y-4">
      {loading ? <div className="h-56 animate-pulse rounded-lg bg-line/40" /> : stream ? <WorkoutCurves s={stream} foot={isFoot(a.type)} noHr={!!a.hrIssue} /> : retry ? <div className="py-4 text-center text-sm text-label"><p>Die Aufzeichnung konnte nicht geladen werden.</p><button type="button" onClick={retry} className="mt-2 min-h-11 rounded-md border border-line px-4 font-semibold text-text active:bg-line/40">Nochmal laden</button></div> : <p className="py-4 text-center text-sm text-label">Für diese Einheit gibt es keine Aufzeichnung.</p>}
      <RouteMap id={a.id} />
      <section className="panel p-3">
        <div className="mb-2 flex min-h-9 items-center justify-between gap-2">
          <h3 className="label">{showPw ? 'Leistungszonen' : 'Pulszonen'}</h3>
          {hasPower && <Segmented label="Zonenart" value={mode} onChange={setMode} options={[{ v: 'hr', t: 'Puls' }, { v: 'pw', t: 'Watt' }]} />}
        </div>
        <ZoneStrip secs={showPw ? a.powerZoneSecs : a.hrZoneSecs} />
        {showPw ? (
          <ZoneBars secs={a.powerZoneSecs} bounds={a.powerZones ?? sz?.powerZones} names={sz?.powerZoneNames} unit="%" ftp={a.ftp ?? sz?.ftp} />
        ) : (
          <ZoneBars secs={a.hrZoneSecs} bounds={a.hrZones ?? sz?.hrZones} names={sz?.hrZoneNames} unit="bpm" />
        )}
        {broken && !showPw && <p className="mt-2 text-xs text-rec-yellow">Das Pulssignal hatte Aussetzer. {hasPower ? 'Die Watt-Zonen sind hier verlässlicher.' : 'Die Zeiten in den unteren Zonen sind zu hoch.'}</p>}
      </section>
      <div className="space-y-2">
        <Details a={a} s={stream} d={detail} best={best} />
      </div>
    </div>
  )
}

/** Einzelheiten zum Aufklappen, je mit Kernaussage */
function Details({ a, s, d, best }: { a: Activity; s: StreamInfo | null; d: ActivityDetail | null; best: BestRow[] }) {
  const ride = isRide(a.type)
  const foot = isFoot(a.type)
  const out = (w: number | null, v: number | null) => (ride && w ? `${Math.round(w)} W` : v ? (foot ? `${paceOf(v)} /km` : `${de1(v * 3.6)} km/h`) : null)
  const q = s?.quarters
  const qs = (q ?? []).flatMap((p) => { const o = out(p.w, p.v); return o ? [{ p, o, n: (ride && p.w ? p.w : p.v) ?? 0 }] : [] })
  const top = qs.length === 4 ? qs.reduce((x, y) => (y.n > x.n ? y : x)) : null
  const ivl = (d?.intervals ?? []).filter((x) => x.sec >= 10)
  const work = ivl.filter((x) => x.work)
  const hit = [...best].filter((b) => b.share != null).sort((x, y) => y.share! - x.share!)[0]
  const lowQ = qs.length ? Math.min(...qs.map((x) => x.n)) * 0.8 : 0
  const share = (n: number) => (top ? (n - lowQ) / (top.n - lowQ || 1) : 0)
  const ivlMax = Math.max(1e-9, ...ivl.map((x) => (ride && x.watts ? x.watts : x.speed) ?? 0))
  // 20-W-Stufen
  const bins = s ? Array.from({ length: Math.ceil(s.wBins.length / 2) }, (_, k) => (s.wBins[k * 2] ?? 0) + (s.wBins[k * 2 + 1] ?? 0)) : []
  const tot = bins.reduce((x, y) => x + y, 0)
  const shown = bins.map((sec, k) => ({ k, sec })).filter((b) => b.sec / (tot || 1) >= 0.01)
  const peak = shown.length ? shown.reduce((x, y) => (y.sec > x.sec ? y : x)) : null
  return (
    <>
      {s && s.parts.length > 1 && (
        <Fold id="parts" title="Abschnitte" text={`${s.parts.length} Abschnitte mit ${ride ? 'Leistung' : 'Tempo'}, Puls und Anstieg.`}>
          <Parts s={s} ride={ride} foot={foot} noHr={!!a.hrIssue} />
        </Fold>
      )}
      {top && (
        <Fold id="quarters" title="Viertel der Einheit" text={`Am ${ride ? 'stärksten' : 'schnellsten'} war das ${top.p.label} mit ${top.o}.`}>
          <BarRows rows={qs.map((x) => ({ k: x.p.label, w: share(x.n), v: [x.o, x.p.hr && !a.hrIssue ? `${Math.round(x.p.hr)} bpm` : null, x.p.cad && (ride || foot) ? `${Math.round(foot && x.p.cad < 120 ? x.p.cad * 2 : x.p.cad)} /min` : null].filter(Boolean).join(' · ') }))} />
        </Fold>
      )}
      {best.length > 0 && (
        <Fold id="bests" title="Bestwerte dieser Einheit" text={hit ? `Am nächsten an deinen 90-Tage-Bestwerten: ${hit.label} mit ${Math.round(hit.share! * 100)} %.` : 'Deine stärksten Abschnitte in dieser Einheit.'}>
          {best.some((b) => b.share != null) ? <><BarRows rows={best.map((b) => ({ k: b.label, v: b.top ? `${b.show} · Bestwert ${b.top}` : b.show, w: b.share ?? 0, c: (b.share ?? 0) >= 0.95 ? colors.recGreen : colors.strain }))} /><p className="mt-2 text-xs text-label">Voller Balken = dein Bestwert der letzten 90 Tage.</p></> : <Rows rows={best.map((b) => [b.label, b.show])} />}
        </Fold>
      )}
      {work.length >= 2 && (
        <Fold id="ivls" title="Intervalle" text={`${work.length} Belastungen und ${ivl.length - work.length} Pausen, wie Intervals sie erkannt hat.`}>
          <BarRows rows={ivl.slice(0, 40).map((x, k) => ({ k: `${k + 1}. ${x.work ? 'Belastung' : 'Pause'} · ${Math.floor(x.sec / 60)}:${String(Math.round(x.sec % 60)).padStart(2, '0')}`, w: ((ride && x.watts ? x.watts : x.speed) ?? 0) / ivlMax, c: x.work ? colors.strain : colors.label, v: [out(x.watts, x.speed), x.hr && !a.hrIssue ? `${Math.round(x.hr)} bpm` : null].filter(Boolean).join(' · ') || '–' }))} />
        </Fold>
      )}
      {ride && peak && shown.length >= 3 && (
        <Fold id="wdist" title="Verteilung der Leistung" text={`Am längsten zwischen ${peak.k * 20} und ${peak.k * 20 + 20} W: ${Math.round(peak.sec / 60)} min.`}>
          <ul className="space-y-1">
            {shown.map((b) => (
              <li key={b.k} className="grid grid-cols-[5.5rem_1fr_3.2rem] items-center gap-2 text-[12.5px]">
                <span className="whitespace-nowrap text-label">{b.k * 20}–{b.k * 20 + 20} W</span>
                <span className="h-2 rounded-sm bg-line" aria-hidden><span className="tone block h-full rounded-sm" style={{ width: `${(b.sec / peak.sec) * 100}%`, background: fadeX(colors.strain) }} /></span>
                <span className="num text-right whitespace-nowrap">{Math.floor(b.sec / 60)}:{String(b.sec % 60).padStart(2, '0')}</span>
              </li>
            ))}
          </ul>
          <p className="mt-2 text-xs text-label">Zeit in Minuten je Stufe. Stufen unter 1 % der Zeit fehlen.</p>
        </Fold>
      )}
    </>
  )
}

/** Abschnitte mit Balken für Tempo bzw. Leistung */
function Parts({ s, ride, foot, noHr }: { s: StreamInfo; ride: boolean; foot: boolean; noHr: boolean }) {
  const useW = ride && s.parts.every((p) => p.w)
  const val = (p: StreamInfo['parts'][number]) => (useW ? p.w : p.v) ?? 0
  const vs = s.parts.map(val)
  const lo = Math.min(...vs) * 0.8
  const hi = Math.max(...vs)
  const hr = !noHr && s.parts.some((p) => p.hr)
  const up = s.parts.some((p) => (p.up ?? 0) >= 3)
  return (
      <table className="w-full table-fixed text-[13px]">
        <thead>
          <tr className="text-left text-[12px] text-label">
            <th className="w-[17%] pb-1 font-normal">km</th>
            <th className="pb-1 font-normal">{useW ? 'Leistung' : 'Tempo'}</th>
            {hr && <th className="w-[17%] pb-1 text-right font-normal">Puls</th>}
            {up && <th className="w-[19%] pb-1 text-right font-normal">Anstieg</th>}
          </tr>
        </thead>
        <tbody>
          {s.parts.map((p) => (
            <tr key={p.label} className="border-t border-line">
              <td className="num py-1.5 whitespace-nowrap text-label">{p.label.replace('*', '')}</td>
              <td className="py-1.5 pr-1">
                <span className="num whitespace-nowrap">{useW ? `${Math.round(p.w ?? 0)} W` : p.v ? (foot ? `${paceOf(p.v)} /km` : `${de1(p.v * 3.6)} km/h`) : '–'}</span>
                <span className="mt-0.5 block h-1 rounded bg-line" aria-hidden>
                  <span className="block h-full rounded" style={{ width: `${Math.max(4, ((val(p) - lo) / (hi - lo || 1)) * 100)}%`, background: colors.strain }} />
                </span>
              </td>
              {hr && <td className="num py-1.5 text-right">{p.hr ? Math.round(p.hr) : '–'}</td>}
              {up && <td className="num py-1.5 text-right whitespace-nowrap">{Math.round(p.up ?? 0)} m</td>}
            </tr>
          ))}
        </tbody>
      </table>
  )
}

/* --------------------------------- Vergleich -------------------------------- */

function Compare({ a, all }: { a: Activity; all: Activity[] }) {
  const openWorkout = useUi((s) => s.openWorkout)
  const cmp = useMemo(() => compareActivity(a, all), [a, all])
  const foot = isFoot(a.type)
  if (!cmp.items.length) return <p className="py-6 text-center text-sm text-label">Für einen Vergleich braucht es mindestens drei frühere Einheiten dieser Sportart.</p>
  const by = cmp.by === 'route' ? `${cmp.n} Einheiten auf gleicher Strecke` : cmp.by === 'shape' ? `${cmp.n} Einheiten mit ähnlicher Dauer und Intensität` : `Schnitt der letzten ${cmp.n} Einheiten`
  // Verlauf der Effizienz, sonst Leistung bzw. Tempo, über die Vergleichseinheiten
  const list = [...cmp.similar].reverse().concat(a)
  const pick = ([['Effizienz', (x: Activity) => (x.hrIssue ? null : (x.ef ?? null))], ['Leistung', (x: Activity) => x.avgWatts ?? null], ['Tempo', (x: Activity) => x.avgSpeed ?? null]] as const).find(([, f]) => list.filter((x) => f(x) != null).length >= 3 && f(a) != null)
  return (
    <div className="space-y-2.5">
      <section className="panel p-3">
        {cmp.headline && <p className="text-[15px] leading-snug font-semibold">{cmp.headline}</p>}
        <p className="mt-0.5 mb-3 text-xs text-label">Vergleichsbasis: {by}</p>
        <ul className="space-y-2.5">
          {cmp.items.map((i) => {
            const c = i.good === true ? colors.recGreen : i.good === false ? colors.recRed : colors.strain
            const w = Math.min(50, Math.abs(i.rel) * 100)
            const f = (v: number) => (i.k === 'dur' ? `${hm(v)} h` : i.k === 'dist' ? `${de1(v / 1000)} km` : i.k === 'speed' ? (foot ? `${paceOf(v)} /km` : `${de1(v * 3.6)} km/h`) : i.k === 'hr' ? `${Math.round(v)} bpm` : i.k === 'watts' ? `${Math.round(v)} W` : i.k === 'ef' ? v.toFixed(2).replace('.', ',') : String(Math.round(v)))
            return (
              <li key={i.k}>
                <p className="flex items-baseline justify-between gap-2 text-[13px]">
                  <span>{i.label}</span>
                  <span className="whitespace-nowrap">
                    <span className="num">{f(i.v)}</span> <span className="text-xs text-label">üblich {f(i.ref)}</span>
                  </span>
                </p>
                <span className="relative mt-1 block h-1.5 rounded-sm bg-line" aria-hidden>
                  <span className="absolute top-[-2px] left-1/2 h-[10px] w-px bg-label/70" />
                  <span className="absolute inset-y-0 rounded-sm" style={{ background: c, width: `${w}%`, left: i.rel >= 0 ? '50%' : `${50 - w}%` }} />
                </span>
              </li>
            )
          })}
        </ul>
      </section>
      {pick && (
        <section className="panel p-3">
          <h3 className="label mb-2">{pick[0]} in diesen Einheiten</h3>
          <Sparkline values={list.map(pick[1])} color={colors.strain} height={56} />
          <p className="mt-1 text-xs text-label">Das Ende der Linie ist diese Einheit.</p>
        </section>
      )}
      {cmp.similar.length > 0 && (
        <section className="panel px-3 pt-2.5 pb-1">
          <h3 className="label">Diese Einheiten</h3>
          <ul className="divide-y divide-line">
            {cmp.similar.map((x) => (
              <li key={x.id}>
                <button type="button" className="flex min-h-11 w-full items-center justify-between gap-2 text-left text-[13px] active:bg-line/50" onClick={() => (tick(), openWorkout(x.id))}>
                  <span className="shrink-0 text-label">{x.date.slice(8, 10)}.{x.date.slice(5, 7)}.{x.date.slice(2, 4)}</span>
                  <span className="num min-w-0 truncate text-right">
                    {hm(x.durationSec)} h{x.avgWatts ? ` · ${Math.round(x.avgWatts)} W` : x.avgSpeed ? ` · ${foot ? `${paceOf(x.avgSpeed)} /km` : `${de1(x.avgSpeed * 3.6)} km/h`}` : ''}
                    {x.avgHr ? ` · ${Math.round(x.avgHr)} bpm` : ''}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  )
}

/* ----------------------------------- Werte ---------------------------------- */

function Values({ list, loading }: { list: ActValue[]; loading: boolean }) {
  const [open, setOpen] = useState<string | null>(null)
  const groups = [...new Set(list.map((v) => v.group))]
  return (
    <div className="space-y-2.5">
      <p className="text-xs text-label">Antippen zeigt Bedeutung und Vergleich mit deinen letzten Einheiten.</p>
      {groups.map((g) => (
        <section key={g} className="panel px-3 pt-2.5 pb-1">
          <h3 className="label">{g}</h3>
          <ul className="divide-y divide-line">
            {list.filter((v) => v.group === g).map((v) => (
              <ValueRow key={v.k} v={v} open={open === v.k} onToggle={() => (tick(), setOpen(open === v.k ? null : v.k))} />
            ))}
          </ul>
        </section>
      ))}
      {loading && <p className="animate-pulse py-1 text-center text-xs text-label">Weitere Werte werden geladen …</p>}
    </div>
  )
}

function ValueRow({ v, open, onToggle }: { v: ActValue; open: boolean; onToggle: () => void }): ReactNode {
  return (
    <li>
      <button type="button" aria-expanded={open} data-value={v.k} onClick={onToggle} className="flex min-h-11 w-full items-center gap-2 py-1.5 text-left active:bg-line/40">
        <span className="min-w-0 flex-1 break-words hyphens-auto text-[13px] leading-snug text-label">{v.label}</span>
        <span className="num max-w-[60%] break-words text-right text-[14px]">{v.show}</span>
        <ChevronDown size={15} className={`shrink-0 text-label ${open ? 'rotate-180' : ''}`} aria-hidden />
      </button>
      {open && (
        <div className="space-y-2 pb-3 text-[13px] leading-snug">
          <p>{v.about}</p>
          {v.compare && <p className="text-label">{v.compare}</p>}
          {v.hist && (
            <div>
              <Sparkline values={v.hist} color={colors.strain} height={48} />
              <p className="mt-1 text-[12px] text-label">Letzte {v.hist.length} Einheiten, rechts diese</p>
            </div>
          )}
        </div>
      )}
    </li>
  )
}
