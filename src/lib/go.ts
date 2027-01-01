import type { KeyboardEvent, MouseEvent } from 'react'
import { TOPICS, useUi, type InfoKey, type Topic } from '../store/uiStore'
import { tick } from './haptics'
import { METRICS, type MetricId } from './metricDefs'

/** Wohin ein Wert führt: Messwert, Thema oder Erklärblatt */
export type Goal = MetricId | Topic | InfoKey

/** Seite mit allem zu diesem Wert öffnen */
export function openValue(g: Goal) {
  const ui = useUi.getState()
  if (g in METRICS) ui.openAnalysis(g as MetricId)
  else if ((TOPICS as readonly string[]).includes(g)) ui.openTopic(g as Topic)
  else ui.openInfo(g as InfoKey)
}

/** eigene Bedienelemente in einer antippbaren Karte behalten ihren Tipp */
const OWN = 'button,a,input,select,textarea,label,[role=button],[role=slider],[data-go],[data-noswipe],.recharts-wrapper'
const inner = (e: { target: EventTarget; currentTarget: Element }) => {
  const t = e.target as Element
  const hit = t.closest?.(OWN)
  return !e.currentTarget.contains(t) || (!!hit && hit !== e.currentTarget && e.currentTarget.contains(hit))
}

const act = (to: Goal | (() => void)) => () => (tick(), typeof to === 'function' ? to() : openValue(to))

/** Karte oder Zeile ganz antippbar machen; die Bedienung per Tastatur übernimmt der Pfeil in der Karte */
export const goArea = (to: Goal | (() => void)) => {
  const run = act(to)
  return { 'data-go': typeof to === 'string' ? to : '', onClick: (e: MouseEvent<HTMLElement>) => !inner(e) && (e.stopPropagation(), run()) }
}

/** Jeder angezeigte Wert ist antippbar und führt zur Seite mit allen Infos dazu (Regel vom 01.01.2027, geprüft in scripts/layout-check.mjs) */
export const go = (to: Goal | (() => void)) => {
  const run = act(to)
  return {
    ...goArea(to),
    role: 'button',
    tabIndex: 0,
    onKeyDown: (e: KeyboardEvent<HTMLElement>) => {
      if (e.target !== e.currentTarget || (e.key !== 'Enter' && e.key !== ' ')) return
      e.preventDefault()
      run()
    },
  }
}
