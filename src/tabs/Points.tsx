import { go } from '../lib/go'
import { FactCard } from '../components/FactCard'
import type { FactTopic } from '../lib/facts'
import { Sections } from '../components/Sections'
import { useMemo } from 'react'
import { motion } from 'framer-motion'
import { Flame, Target, Trophy } from 'lucide-react'
import { isoDay } from '../api/intervals'
import { useIntervals } from '../api/queries'
import { colors } from '../theme/tokens'
import { Card } from '../components/Card'
import { VerseLine } from '../components/Faith'
import { LeagueCard, LeagueTable, SeasonTable } from '../components/League'
import { LumoFace } from '../components/lumo/LumoFace'
import { Goals } from '../components/extras/Goals'
import { WhatIfCard } from '../components/extras/WhatIfCard'
import { YearReviewButton } from '../components/extras/YearReview'
import { useSettings } from '../store/settingsStore'
import { useUi } from '../store/uiStore'
import { addDaysIso } from '../utils/biometricsEngine'
import { progress } from '../utils/rank'
import { de1 } from '../lib/format'

const CHAPTERS = [
  { id: 'rank', title: 'Wo stehst du?' },
  { id: 'path', title: 'Wie bist du hierher gekommen?' },
  { id: 'goal', title: 'Wo willst du hin?' },
]
const T_FIT: FactTopic[] = ['load', 'mind', 'mental', 'body']

export function Points() {
  const date = useUi((s) => s.date)
  const { data } = useIntervals()
  const lumo = useSettings((s) => s.lumo)
  const end = isoDay(date)
  const p = useMemo(() => (data ? progress(data.wellness, data.activities, end) : null), [data, end])
  const load7 = useMemo(() => (data?.activities ?? []).filter((a) => a.date > addDaysIso(end, -7) && a.date <= end).reduce((s, a) => s + (a.load ?? 0), 0), [data, end])
  const c = colors.strain
  const quests = p
    ? [
        { t: 'Fitness halten', goal: p.holdLoad, icon: Target },
        { t: 'Fitness steigern (+2/Woche)', goal: p.gainLoad, icon: Trophy },
      ]
    : []
  const maxPath = p ? Math.max(...p.path.map((x) => x.ctl), 1) : 1
  return (
    <div className="space-y-2.5">
      <Sections
        page="league"
        title="Rang"
        chapters={CHAPTERS}
        items={[
          { id: 'league', ch: 'rank', title: 'Gesamtfitness', node: <LeagueCard d="fitness" big figure={lumo ? <LumoFace size={100} mood="cheer" /> : undefined} /> },
          { id: 'table', ch: 'rank', title: 'Deine Bereiche', node: <LeagueTable /> },
          p && { id: 'path', ch: 'path', title: 'Fitnessverlauf', node: (
          <Card to="ctl" title="Fitnessverlauf">
            <div className={`flex h-24 items-end ${p.path.length > 14 ? 'gap-px' : 'gap-1'}`}>
              {p.path.map((x) => (
                <div key={x.date} className="flex flex-1 flex-col items-center gap-1">
                  <div className="w-full rounded-t" style={{ height: `${Math.max(4, (x.ctl / maxPath) * 72)}px`, background: c, opacity: 0.35 + 0.65 * (x.ctl / maxPath) }} />
                  <span className="text-[12px] text-label">{p.path.length > 14 ? (x.date.slice(5, 7) === '01' ? `'${x.date.slice(2, 4)}` : '') : x.date.slice(5, 7)}</span>
                </div>
              ))}
            </div>
          </Card>
          ) },
          { id: 'season', ch: 'path', title: 'Wochenvergleich', hint: 'jede Woche mit der davor', more: true, node: <SeasonTable /> },
          p && { id: 'streaks', ch: 'path', title: 'Serien', hint: 'Tage und Wochen in Folge', more: true, node: (
          <div className="grid grid-cols-3 gap-2">
            <div {...go('train')} className="cursor-pointer rounded-xl border border-line p-2 text-center">
              <Flame size={16} className="mx-auto" style={{ color: colors.recYellow }} aria-hidden />
              <p className="num text-lg">{p.dayStreak}</p>
              <p className="text-[12px] text-label">Tage in Folge</p>
            </div>
            <div {...go('train')} className="cursor-pointer rounded-xl border border-line p-2 text-center">
              <Flame size={16} className="mx-auto" style={{ color: colors.recRed }} aria-hidden />
              <p className="num text-lg">{p.weekStreak}</p>
              <p className="text-[12px] text-label">Wochen ≥ 3 Einheiten</p>
            </div>
            <div {...go('ctl')} className="cursor-pointer rounded-xl border border-line p-2 text-center">
              <Trophy size={16} className="mx-auto" style={{ color: colors.recYellow }} aria-hidden />
              <p className="num text-lg">{de1(p.best)}</p>
              <p className="text-[12px] text-label">Höchste Form · {p.bestDate.slice(5, 7)}/{p.bestDate.slice(2, 4)}</p>
            </div>
          </div>
          ) },
          { id: 'review', ch: 'path', title: 'Jahresrückblick', hint: 'dein Jahr in Bildern', more: true, node: <YearReviewButton /> },
          { id: 'goals', ch: 'goal', title: 'Ziele', node: <div id="goals"><Goals part="goals" /></div> },
          { id: 'whatif', ch: 'goal', title: 'Was wäre, wenn', node: <WhatIfCard /> },
          p && { id: 'quests', ch: 'goal', title: 'Wochenziele', hint: 'Fitness halten oder steigern', more: true, node: (
          <Card to="load" title="Wochenziele">
            <ul className="space-y-2.5">
              {quests.map((q) => {
                const done = Math.min(1, load7 / Math.max(1, q.goal))
                const I = q.icon
                return (
                  <li key={q.t}>
                    <div className="flex items-center justify-between text-xs">
                      <span className="flex items-center gap-1.5 font-semibold">
                        <I size={13} style={{ color: c }} aria-hidden /> {q.t}
                      </span>
                      <span className="num text-label">
                        {Math.round(load7)} / {q.goal} Last
                      </span>
                    </div>
                    <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-line">
                      <motion.div className="h-full rounded-full" style={{ background: done >= 1 ? colors.recGreen : c }} initial={{ width: 0 }} animate={{ width: `${done * 100}%` }} transition={{ duration: 0.8 }} />
                    </div>
                  </li>
                )
              })}
            </ul>
            <p className="mt-2 text-[12px] text-label">Letzte 7 Tage · Intervals</p>
          </Card>
          ) },
          { id: 'challenges', ch: 'goal', title: 'Herausforderungen', hint: 'eine Woche oder ein Monat', more: true, node: <Goals part="challenges" /> },
          { id: 'fact', title: 'Wissen', node: <FactCard slot="stand" topics={T_FIT} /> },
          { id: 'verse', title: 'Vers', last: true, node: <VerseLine th={['effort', 'discipline']} /> },
        ]}
      />
    </div>
  )
}
