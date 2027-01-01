/** Sätze und Zahlen zu utils/brain: erwartete Erholung, Vorhersage, Zusammenhänge */
import type { Expected, Forecast, Link, SignalKey, Target } from './brain'
import type { Point } from './metricInsights'

const d0 = (v: number) => Math.round(v).toLocaleString('de-DE')
const THAN: Record<SignalKey, string> = {
  sleep: 'nach kurzen Nächten', bed: 'nach frühen Einschlafzeiten', nap: 'ohne Nickerchen', load: 'nach ruhigen Tagen', load2: 'nach ruhigen Tagen', week: 'nach ruhigen Wochen', late: 'nach früherem Training',
  steps: 'nach wenigen Schritten', frueh: 'nach anderen Tagen', spaet: 'nach anderen Tagen', nacht: 'nach anderen Tagen', feel: 'nach Tagen mit schlechtem Gefühl', stress: 'nach Tagen ohne Stress', tension: 'nach entspannten Tagen',
}
const SHOW: Record<Target, { subj: string; f: (v: number) => string; step: number; up: string; down: string; verb: string }> = {
  recovery: { subj: 'deine Erholung', f: (v) => `${d0(v)} ${Math.round(v) === 1 ? 'Punkt' : 'Punkte'}`, step: 1, up: 'höher', down: 'tiefer', verb: 'liegt' },
  hrv: { subj: 'deine HRV', f: (v) => `${d0(v)} ms`, step: 1, up: 'höher', down: 'tiefer', verb: 'liegt' },
  rhr: { subj: 'dein Ruhepuls', f: (v) => `${d0(v)} ${Math.round(v) === 1 ? 'Schlag' : 'Schläge'}`, step: 0.75, up: 'höher', down: 'tiefer', verb: 'liegt' },
  sleepH: { subj: 'dein Schlaf', f: (v) => `${d0(v * 60)} Minuten`, step: 0.17, up: 'länger', down: 'kürzer', verb: 'ist' },
}

/** groß genug, um im Alltag eine Rolle zu spielen */
export const worth = (l: Link) => l.sure && Math.abs(l.diff) >= SHOW[l.target].step
export const linkValue = (l: Link) => `${l.diff > 0 ? '+' : '−'}${SHOW[l.target].f(Math.abs(l.diff))}`
export const thanOf = (k: SignalKey) => THAN[k]

/** „Nach viel Training am Vortag liegt deine HRV im Schnitt 4 ms tiefer als nach ruhigen Tagen.“ */
export function linkText(l: Link): string {
  const s = SHOW[l.target]
  return `Nach ${l.after} ${s.verb} ${s.subj} im Schnitt ${s.f(Math.abs(l.diff))} ${l.diff > 0 ? s.up : s.down} als ${THAN[l.key]}.`
}

const hit = (c: Forecast['check']): [string, string][] => [
  ['Geprüft an', `${c.n} früheren Tagen`],
  ['Mittlerer Fehler', `${d0(c.err)} Punkte`],
  ['Fehler mit deinem Schnitt', `${d0(c.errMean)} Punkte`],
]

export function expectedPoint(e: Expected): Point {
  const d = e.real - e.p
  const out = e.real < e.low || e.real > e.high
  return {
    id: 'expected',
    title: 'Erwartet und gemessen',
    value: `${e.p} % → ${e.real} %`,
    tone: !out ? 'ok' : d > 0 ? 'good' : 'warn',
    text: `Nach deinen Vortagen und der Schlafdauer waren etwa ${e.p} % zu erwarten. ${!out ? 'Die Messung passt also dazu.' : d > 0 ? 'Dein Erholungswert ist deutlich höher, als diese Daten erklären.' : 'Dein Erholungswert ist deutlich niedriger, als diese Daten erklären. Dahinter kann etwas stecken, das die App nicht kennt, zum Beispiel Stress, Alkohol oder ein Infekt.'}`,
    more: { rows: [['Üblicher Bereich', `${e.low} bis ${e.high} %`], ...hit(e.check)], note: 'Gerechnet aus Erholung, Training und Schlaf der Tage davor und der Schlafdauer dieser Nacht. Im üblichen Bereich lagen 8 von 10 früheren Tagen.' },
  }
}

const PART = { before: 'Erholung der letzten 2 Tage', train: 'Training der letzten 7 Tage', sleep: 'Schlaf der letzten Nacht' } as const
const pts = (v: number) => { const r = Math.round(v); return r === 0 ? 'kaum Einfluss' : `${r > 0 ? '+' : '−'}${Math.abs(r)} ${Math.abs(r) === 1 ? 'Punkt' : 'Punkte'}` }

export function forecastPoint(f: Forecast, late = false): Point {
  const s = f.bySleep
  const span = s.length >= 2 ? s[s.length - 1].p - s[0].p : 0
  return {
    id: 'forecast',
    title: 'Erholung morgen früh',
    value: `etwa ${f.p} %`,
    tone: 'info',
    text: `Mit dem Training bis jetzt liegt sie wahrscheinlich zwischen ${f.low} und ${f.high} %.${span >= 3 ? ` Mit ${s[s.length - 1].h} statt ${s[0].h} Stunden Schlaf rechne ich mit rund ${span} Punkten mehr.` : ''}`,
    more: {
      rows: [
        ['Dein Schnitt', `${d0(f.mean)} %`],
        ...f.parts.map((p): [string, string] => [PART[p.key], pts(p.v)]),
        ...s.map((x): [string, string] => [`Mit ${x.h} Stunden Schlaf`, `${x.p} %`]),
        ...(!late && f.byLoad.length > 1 ? f.byLoad.map((x): [string, string] => [x.load ? `Mit Trainingslast ${x.load} heute` : 'Ohne Training heute', `${x.p} %`]) : []),
        ...hit(f.check),
      ],
      note: 'Die Rechnung lernt nur aus deinen eigenen Tagen und wird an früheren Tagen geprüft, die sie noch nicht kannte. Sie erscheint nur, solange sie besser trifft als dein Durchschnitt. Zusammenhänge sind keine Ursachen.',
    },
  }
}
/** Ein Satz für die Startseite, erst am Abend: Bis dahin kann noch Training dazukommen */
export const forecastLine = (f: Forecast) => `Für morgen früh sind etwa ${f.p} % Erholung zu erwarten, wahrscheinlich zwischen ${f.low} und ${f.high} %.`
