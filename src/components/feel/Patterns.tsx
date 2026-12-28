import { useClockNow } from '../../lib/clock'
import { useState } from 'react'
import { useFeelLog } from '../../store/feelStore'
import { alpha, colors } from '../../theme/tokens'
import { PAIN_ON, painSpots, spotName, topicOf } from '../../utils/feelAsk'
import { dayCourse, FEEL_T, hm, MIN_SCORE_N, MIN_SIDE, profiles, score, TIMES, type DayType } from '../../utils/feelModel'
import { FEEL_DAYS } from '../../utils/profile'
import { Card } from '../Card'
import { Fold, Rows } from '../Findings'
import { Segmented } from '../Segmented'
import { FEEL_FILL } from './look'
import type { FeelBrain } from './useFeel'

const f1 = (v: number) => v.toFixed(1).replace('.', ',')
const days = (n: number) => `${n} ${n === 1 ? 'Tag' : 'Tage'}`
const inDays = (n: number) => `${n} ${n === 1 ? 'Tag' : 'Tagen'}`
/** Farbe einer mittleren Stufe 1–5 */
const levelFill = (v: number) => (v < 1.5 ? 'var(--g-red)' : v < 2.5 ? 'var(--g-yellow)' : v < 3.5 ? 'var(--color-label)' : v < 4.5 ? 'var(--g-green)' : 'var(--g-strain-2)')
const Empty = ({ t }: { t: string }) => <p className="text-[14px] leading-snug text-label">{t}</p>

function Bar({ t, v, n }: { t: string; v: number; n: number }) {
  return (
    <div>
      <div className="flex items-baseline justify-between gap-3 text-[13px]">
        <span className="min-w-0 text-label">{t}</span>
        <span className="num shrink-0">{f1(v)}<span className="ml-1.5 text-[12px] font-normal text-label">{days(n)}</span></span>
      </div>
      <div className="mt-1 h-2 overflow-hidden rounded-full bg-line/60" aria-hidden>
        <div className="h-full rounded-full" style={{ width: `${((v - 1) / 4) * 96 + 4}%`, background: levelFill(v) }} />
      </div>
    </div>
  )
}

/** Woran dein Gefühl hängt: klare Unterschiede zuerst */
export function CausesCard({ b }: { b: FeelBrain }) {
  const said = useFeelLog((s) => s.said)
  const list = b.causes.filter((c) => said[`f-${c.key}`] !== -1)
  const clear = list.filter((c) => c.clear), rest = list.filter((c) => !c.clear)
  return (
    <Card title="Was dein Gefühl beeinflusst">
      {!list.length && <Empty t={`Für erste Muster brauche ich etwa ${FEEL_DAYS} Tage mit Eingaben, bisher sind es ${b.model.days}. Je Vergleich müssen auf beiden Seiten mindestens ${MIN_SIDE} Tage stehen.`} />}
      {list.length > 0 && !clear.length && <Empty t="Bisher könnte jeder Unterschied noch Zufall sein. Mit mehr Eingaben wird das Bild klarer." />}
      <div className="space-y-4">
        {clear.map((c) => (
          <div key={c.key}>
            <p className="mb-2 text-[14px] leading-snug font-semibold">{c.text}</p>
            <div className="space-y-2"><Bar t={c.hi} v={c.a} n={c.na} /><Bar t={c.lo} v={c.b} n={c.nb} /></div>
          </div>
        ))}
      </div>
      {rest.length > 0 && (
        <div className="mt-3">
          <Fold id="feel-open" title="Noch offen" text={`${rest.length === 1 ? 'Ein Vergleich' : `${rest.length} Vergleiche`} ohne klaren Unterschied`}>
            <Rows rows={rest.map((c) => [`${c.hi} gegen ${c.lo}`, `${f1(c.a)} zu ${f1(c.b)}`])} />
          </Fold>
        </div>
      )}
      {list.length > 0 && <p className="mt-3 text-[12px] leading-snug text-label">Mittel deiner Eingaben von 1 (erschöpft) bis 5 (voller Power). Ein Zusammenhang ist noch keine Ursache.</p>}
    </Card>
  )
}

const TYPES: { v: DayType; t: string }[] = [{ v: 'alle', t: 'Alle' }, { v: 'frei', t: 'Frei' }, { v: 'frueh', t: 'Früh' }, { v: 'tag', t: 'Tag' }, { v: 'spaet', t: 'Spät' }, { v: 'nacht', t: 'Nacht' }]
/** Tagesverlauf nach Uhrzeit, je Dienstart */
export function CourseCard({ b }: { b: FeelBrain }) {
  const [sel, setType] = useState<DayType>('alle')
  const types = TYPES.filter((x) => x.v === 'alle' || b.taps.some((q) => q.s.duty === x.v))
  const type = types.some((x) => x.v === sel) ? sel : 'alle'
  const c = dayCourse(b.taps, type)
  const some = c.rows.some((r) => r.v != null)
  return (
    <Card title="Dein Tagesverlauf">
      {types.length > 2 && <div className="mb-3"><Segmented label="Dienst" value={type} options={types} onChange={setType} /></div>}
      {some ? (
        <>
          <div className="flex h-28 items-end gap-1.5">
            {c.rows.map((r, i) => (
              <div key={TIMES[i].t} className="flex h-full min-w-0 flex-1 flex-col items-center justify-end">
                <span className="num text-[13px]">{r.v != null ? f1(r.v) : '–'}</span>
                <span className="mt-1 w-full rounded-t-[3px]" style={{ height: r.v != null ? `${((r.v - 1) / 4) * 72 + 4}%` : 2, background: r.v != null ? levelFill(r.v) : colors.line }} aria-hidden />
              </div>
            ))}
          </div>
          <div className="mt-1 flex gap-1.5">{TIMES.map((x) => <span key={x.t} className="min-w-0 flex-1 text-[12px] text-label">{x.from}</span>)}</div>
          <p className="mt-2 text-[14px] leading-snug">{c.text ?? 'Noch kein klarer Unterschied zwischen den Tageszeiten.'}</p>
          <p className="mt-1 text-[12px] leading-snug text-label">Mittleres Gefühl von 1 bis 5, ab 3 Tagen je Säule. Unten steht, ab wie viel Uhr sie gilt.</p>
        </>
      ) : (
        <Empty t={`Tippe zu verschiedenen Uhrzeiten, wie es dir geht. Ab 3 Tagen je Tageszeit siehst du hier deine Hochs und Tiefs${types.length > 1 ? ', auch getrennt nach Dienst' : ''}.`} />
      )}
    </Card>
  )
}

/** Wie sehen Tage mit diesem Gefühl aus? */
export function ProfilesCard({ b }: { b: FeelBrain }) {
  const list = profiles(b.taps)
  return (
    <Card title="So sehen diese Tage aus">
      {!list.length && <Empty t="Sobald du ein Gefühl an 3 Tagen getippt hast, steht hier, wie du davor geschlafen, trainiert und gearbeitet hast." />}
      <div className="space-y-2">
        {list.map((p) => (
          <Fold key={p.id} id={`feel-${p.id}`} title={FEEL_T[p.id]} text={`${days(p.days)}${p.sleepH != null ? `, davor im Schnitt ${hm(p.sleepH)} h Schlaf` : ''}`}>
            <Rows rows={[...(p.sleepH != null ? [['Schlaf davor', `${hm(p.sleepH)} h`] as [string, string]] : []), ['Wach seit', `${hm(p.awakeH)} h`], ['Last heute und gestern', String(Math.round(p.load))], ...(p.duty != null ? [['Tage mit Dienst', `${Math.round(p.duty * 100)} %`] as [string, string]] : [])]} />
          </Fold>
        ))}
      </div>
    </Card>
  )
}

/** Beschwerden und Kopf: was an diesen Tagen anders war */
export function TopicsCard({ b }: { b: FeelBrain }) {
  const answers = useFeelLog((s) => s.answers)
  const said = useFeelLog((s) => s.said)
  const now = useClockNow().getTime()
  const spots = painSpots(answers, now)
  const list = b.topics.filter((x) => x.days > 0)
  return (
    <Card title="Beschwerden und Kopf">
      {!list.length && <Empty t="Hier erscheinen Muster aus deinen Antworten, zum Beispiel ob Schmerzen nach mehr Training kommen oder Stress nach kurzen Nächten." />}
      <div className="space-y-2">
        {list.map((x) => {
          const links = x.links.filter((l) => said[`t-${x.id}-${l.t}`] !== -1)
          const clear = links.filter((l) => l.clear)
          const lv = topicOf(x.id).o[x.from]
          return (
            <Fold key={x.id} id={`topic-${x.id}`} title={topicOf(x.id).t} text={clear[0]?.text ?? `An ${x.bad} von ${inDays(x.days)} ab „${lv}“`}>
              <div className="space-y-2.5">
                {clear.length > 0 && <p className="text-label">An {x.bad} von {inDays(x.days)} ab „{lv}“.</p>}
                {x.id === 'pain' && spots.length > 0 && <Rows rows={spots.slice(0, 5).map((p) => [`${spotName(p.at)}${p.on ? `, ${PAIN_ON.find((o) => o.id === p.on)!.s}` : ''}`, days(p.days)])} />}
                {links.length > 0 ? (
                  <Rows rows={links.map((l) => [`${l.t}${l.clear ? ', klarer Unterschied' : ''}`, `${l.a} zu ${l.b}`])} />
                ) : (
                  <p className="text-label">Für einen Vergleich brauche ich mindestens {MIN_SIDE} Tage mit und {MIN_SIDE} Tage ohne.</p>
                )}
                {links.length > 0 && <p className="text-[12px] text-label">Links Tage mit, rechts Tage ohne. Mögliche Zusammenhänge, keine Diagnose.</p>}
              </div>
            </Fold>
          )
        })}
      </div>
    </Card>
  )
}

/** Trefferquote, ehrlich gegen einfaches Raten gestellt */
export function ScoreCard() {
  const log = useFeelLog((s) => s.log)
  const s = score(log)
  const pc = (a: number, n: number) => Math.round((a / n) * 100)
  return (
    <Card title="Trefferquote">
      {s.n < MIN_SCORE_N ? (
        <>
          <Empty t={`Die Trefferquote zeige ich ab ${MIN_SCORE_N} Eingaben, vorher wäre sie Zufall. Bisher zählen ${s.n}.`} />
          <div className="mt-3 h-2 overflow-hidden rounded-full bg-line/60" aria-hidden><div className="h-full rounded-full" style={{ width: `${(s.n / MIN_SCORE_N) * 100}%`, background: 'var(--g-strain)' }} /></div>
        </>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-2 text-center">
            <div className="rounded-md bg-line/50 px-1 py-2"><p className="num text-2xl">{pc(s.hit, s.n)} %</p><p className="text-[12px] text-label">genau getroffen</p></div>
            <div className="rounded-md bg-line/50 px-1 py-2"><p className="num text-2xl">{s.nearN ? `${pc(s.near, s.nearN)} %` : '–'}</p><p className="text-[12px] text-label">höchstens eine Stufe daneben</p></div>
          </div>
          <p className="mt-3 text-[14px] leading-snug">
            {s.baseId && `Wer immer „${FEEL_T[s.baseId]}“ rät, trifft ${pc(s.base, s.n)} %. `}
            {s.proven ? 'Meine Schätzung ist klar besser.' : 'Meine Schätzung ist noch nicht nachweisbar besser.'}
          </p>
          <div className="mt-3 flex gap-1" aria-hidden>
            {s.last.map((x) => (
              <span key={x.t} className="flex min-w-0 flex-1 flex-col gap-1">
                <span className="h-4 rounded-[2px]" style={{ background: FEEL_FILL[x.k] }} />
                <span className="h-4 rounded-[2px]" style={{ background: x.g === x.k ? FEEL_FILL[x.g] : alpha(FEEL_FILL[x.g], 45) }} />
              </span>
            ))}
          </div>
          <p className="mt-1.5 text-[12px] leading-snug text-label">Oben dein Gefühl, unten meine Schätzung davor, rechts die jüngste Eingabe. Gewertet wird je 3 Stunden nur die erste von {s.n}.{s.blindN >= 5 && ` Am Morgen, ohne dass du die Schätzung siehst: ${s.blindHit} von ${s.blindN} richtig.`}</p>
        </>
      )}
      <div className="mt-3">
        <Fold id="feel-how" title="So lerne ich">
          <p className="text-label">
            Am Anfang nutze ich allgemeine Regeln, etwa dass kurzer Schlaf müde macht. Jede Eingabe wird mit deinen Werten zu diesem Zeitpunkt verglichen: Schlaf, Schlafkonto, HRV, Ruhepuls, Stunden wach, Training, Dienst, Schritte und deine Antworten. So verschiebt sich, was bei dir wie stark zählt. Viele Eingaben an einem Tag zählen zusammen höchstens doppelt, damit ein einzelner Tag das Bild nicht verzerrt. Neue Eingaben zählen mehr als alte, nach 180 Tagen noch halb. Deine Tageslimits und der Erholungswert ändern sich dadurch nicht.
          </p>
        </Fold>
      </div>
    </Card>
  )
}

