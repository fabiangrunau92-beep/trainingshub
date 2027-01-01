import { expect, it } from 'vitest'
import { brief, weekText, whyDay, sessionWord, reviewText, periodText } from './voice'
import { reply } from './dialog'
import { act, back, DAY, regular, shift, world, type World } from './testData'

/** Texte zum Lesen: VITE_SHOW=1 npx vitest run src/coach/show.test.ts */
const CASES: Record<string, Partial<World>> = {
  normal: {},
  'drei Tage schlecht': { hrv: (k) => (k < 3 ? 39 : 50 + 4 * Math.sin(k * 1.7)), rhr: (k) => (k < 3 ? 58 : 52 + 1.5 * Math.sin(k * 1.7)) },
  'kurze Nächte': { sleep: (k) => (k < 3 ? 5.5 : 7.9) },
  'viel Last, gut erholt': { train: (k) => (k > 0 && k <= 5 ? [act(back(k), 'Ride', 110)] : regular(k)), hrv: (k) => (k < 1 ? 58 : 50 + 4 * Math.sin(k * 1.7)) },
  'lange Pause': { train: (k) => (k < 25 ? [] : regular(k)) },
  'Nachtdienst morgen': { shifts: [shift(DAY, 'frueh'), shift('2030-03-16', 'nacht'), shift('2030-03-17', 'nacht'), shift('2030-03-20', 'spaet')] },
  'nach Nachtdienst': { shifts: [shift(back(1), 'nacht')], rhr: (k) => (k < 1 ? 59 : 52 + 1.5 * Math.sin(k * 1.7)), hrv: (k) => (k < 1 ? 40 : 50 + 4 * Math.sin(k * 1.7)) },
  Fortschritt: { train: (k) => regular(k).map((a) => (a.type === 'Ride' ? act(a.date, 'Ride', a.durationSec! / 60, { hard: a.avgHr! > 150, w: k < 42 ? 185 : 170 }) : a)) },
  'keine Daten': { n: 1, train: () => [], hrv: () => null, rhr: () => null, sleep: () => null },
}
const show = (import.meta as unknown as { env: Record<string, string> }).env.VITE_SHOW
for (const [name, o] of Object.entries(CASES))
  it(name, () => {
    const x = world(o), b = brief(x.p, x.plan)
    const all = [`### ${name}  [${x.ids.join(' ')}]`, b.head, ...b.text, `WOCHE ${weekText(x.plan)} | ${periodText(x.plan)} | ${reviewText(x.plan) ?? ''}`, ...x.plan.days.map((d) => `  ${d.date.slice(5)} ${sessionWord(d)} · ${whyDay(d, x.plan)}${d.note && d.why !== 'limit' ? ` (${d.note})` : ''}`)]
    for (const q of ['Was soll ich heute trainieren?', 'Warum ist meine Recovery so schlecht?', 'Warum werde ich beim Radfahren nicht schneller?', 'Bin ich übertrainiert?', 'Wie hat sich meine Fitness im letzten Monat entwickelt?', 'Sollte ich morgen pausieren?', 'Warum ist mein Ruhepuls gestiegen?', 'Was läuft besonders gut?', 'Was mache ich falsch?', 'Wie kann ich meine FTP verbessern?', 'Warum bin ich heute so müde?'])
      all.push(`  F: ${q}`, `  A: ${reply(q, x.dialog).text}`)
    const t = all.join('\n')
    if (show) console.log(t)
    expect(t).not.toMatch(/undefined|NaN|null|\[object|Infinity| {2,}[a-zä](?!.*:)|\.\.|(?<!\d)1 Tage|–/)
  })
