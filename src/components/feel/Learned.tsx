import { useMemo } from 'react'
import { useIntervals, erasOf, type DailyRow } from '../../api/queries'
import { success, tick } from '../../lib/haptics'
import { useFeelLog } from '../../store/feelStore'
import { useShifts } from '../../store/shiftStore'
import { addDaysIso } from '../../utils/biometricsEngine'
import { MIN_SIDE, dayFeels, mean } from '../../utils/feelModel'
import { eraOf } from '../../utils/eras'
import { groupName } from '../../utils/dutyCompare'
import { localDay, shiftOn } from '../../utils/shifts'
import { similarDays } from '../../utils/similar'
import { Card } from '../Card'
import { Fold, Rows } from '../Findings'
import type { FeelBrain, FeelNow } from './useFeel'

const f1 = (v: number) => `${v > 0 ? '+' : v < 0 ? '−' : ''}${Math.abs(v).toFixed(1).replace('.', ',')}`
const date = (d: string) => `${+d.slice(8, 10)}.${+d.slice(5, 7)}.${d.slice(0, 4)}`
const NEXT = { 1: 'besser', 0: 'gleich', '-1': 'schlechter' } as const
/** so weit zurück sucht die App */
const BACK = 3 * 365

/** Frühere Tage mit derselben Lage und was danach kam */
export function SimilarCard({ n }: { n: FeelNow }) {
  const { data } = useIntervals()
  const shifts = useShifts((s) => s.shifts)
  const today = localDay(n.now)
  const { b } = n
  const x = useMemo(() => {
    if (!data) return null
    const well = new Map(data.wellness.map((w) => [w.date, w])), eras = erasOf(data)
    const first = data.wellness.find((w) => w.hrv || w.restingHR || w.sleepSecs)?.date
    if (!first) return null
    const min = addDaysIso(today, -BACK)
    const rows: DailyRow[] = []
    for (let d = first > min ? first : min; d <= today; d = addDaysIso(d, 1)) {
      const w = well.get(d)
      rows.push({ date: d, era: eraOf(eras, d), hrv: w?.hrv || null, rhr: w?.restingHR || null, sleepH: w?.sleepSecs ? w.sleepSecs / 3600 : null, load: (b.ctx.acts.get(d) ?? []).reduce((s, a) => s + a.load, 0) } as DailyRow)
    }
    const duty = (d: string) => { const s = shiftOn(shifts, d); return s ? groupName(s.kind, shifts) : b.ctx.covered(d) ? 'frei' : null }
    return similarDays(rows, today, duty, new Map(dayFeels(b.taps).map((q) => [q.s.day, q.v])))
  }, [data, shifts, today, b])
  return (
    <Card title="Tage wie heute">
      <p className="text-[14px] leading-snug">{x ? x.text : 'Sobald Schlaf, HRV oder Ruhepuls von heute da sind, suche ich frühere Tage mit denselben Werten.'}</p>
      {x && x.list.length > 0 && (
        <div className="mt-3">
          <Fold id="similar" title="Diese Tage" text={`Verglichen: ${x.by.join(', ')}`}>
            <Rows rows={x.list.map((d) => [date(d.day), `${d.load >= 20 ? `Last ${Math.round(d.load)}` : 'kein Training'}${d.next != null ? `, danach ${NEXT[d.next]}` : ''}`])} />
            <p className="mt-2 text-[12px] text-label">„Danach“ meint HRV und Ruhepuls am nächsten Morgen. Das beschreibt frühere Tage und ist keine Vorhersage.</p>
          </Fold>
        </div>
      )}
    </Card>
  )
}

/** Nachfrage zu einem Rat, den keine Uhr nachprüfen kann */
export function FollowUp({ b }: { b: FeelBrain }) {
  const setDid = useFeelLog((s) => s.setDid)
  const p = b.advice.pending
  if (!p) return null
  return (
    <div data-follow>
      <Card title="Nachgefragt">
        <p className="mb-3 text-[15px] leading-snug font-semibold">{p.ask}</p>
        <div className="grid grid-cols-2 gap-1.5">
          {([['Ja', 1], ['Nein', 0]] as const).map(([t, v]) => <button key={t} type="button" onClick={() => (v ? success() : tick(), setDid(p.id, v))} className="min-h-11 rounded-md border border-line text-[13px] font-semibold active:bg-line">{t}</button>)}
        </div>
      </Card>
    </div>
  )
}

/** Haben die Ratschläge geholfen? */
export function AdviceCheckCard({ b }: { b: FeelBrain }) {
  const l = b.advice.stats
  const say = (x: (typeof l)[number]) => (x.clear === 1 ? 'Hilft dir klar' : x.clear === -1 ? 'Danach ging es dir klar schlechter als ohne' : x.did.length < MIN_SIDE || x.not.length < MIN_SIDE ? `${x.did.length}-mal befolgt, ${x.not.length}-mal nicht` : 'Kein klarer Unterschied')
  return (
    <Card title="Haben meine Ratschläge geholfen?">
      {!l.length && <p className="text-[14px] leading-snug text-label">Ich prüfe, ob du einen Rat befolgt hast und wie es dir am nächsten Tag ging. Dafür brauche ich Eingaben an zwei Tagen hintereinander.</p>}
      <div className="space-y-2">
        {l.map((x) => (
          <Fold key={x.key} id={`advice-${x.key}`} title={x.t} text={say(x)}>
            <Rows rows={[[`Befolgt, ${x.did.length}-mal`, x.did.length ? `${f1(mean(x.did))} Stufen` : '–'], [`Nicht befolgt, ${x.not.length}-mal`, x.not.length ? `${f1(mean(x.not))} Stufen` : '–']]} />
            <p className="mt-2 text-[12px] text-label">Veränderung deines Gefühls bis zum nächsten Tag. Eine klare Aussage gibt es frühestens ab {MIN_SIDE} Tagen je Seite. Ob du den Rat befolgt hast, lese ich aus Schlaf und Training ab, bei Essen und Stress frage ich nach.</p>
          </Fold>
        ))}
      </div>
    </Card>
  )
}
