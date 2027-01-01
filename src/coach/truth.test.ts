/** Sagt der Coach nur, was die Daten hergeben? Zufällige, erfundene Lagen; hier unabhängig nachgerechnet */
import { describe, expect, it } from 'vitest'
import { addDaysIso } from '../utils/biometricsEngine'
import { word } from '../utils/reportCoach'
import { reply } from './dialog'
import { isHardKind } from './sessions'
import { act, back, DAY, shift, world } from './testData'
import { allSay, brief, explain, weekText, whyDay } from './voice'

const rnd = (seed: number) => () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648
const KINDS = ['frueh', 'spaet', 'nacht', 'tag'] as const
function some(seed: number) {
  const r = rnd(seed * 7919 + 13), often = r(), sleepy = 5.5 + r() * 3, drift = r() * 14 - 7, memo = new Map<string, number>()
  const at = (id: string, k: number) => { const key = id + k; if (!memo.has(key)) memo.set(key, r()); return memo.get(key)! }
  return world({
    n: r() < 0.2 ? 20 + Math.floor(r() * 40) : 160, hour: [6, 9, 14, 21][Math.floor(r() * 4)], ctl0: r() * 50,
    train: (k) => (at('t', k) < often * 0.9 && (k > 0 || at('h', 0) < 0.3) ? [act(back(k), (['Run', 'Ride', 'WeightTraining'] as const)[Math.floor(at('s', k) * 3)], 20 + Math.floor(at('m', k) * 80), { hard: at('x', k) < 0.3, w: 160 + (k < 42 ? drift : 0) + at('w', k) * 6, ...(at('z', 0) < 0.2 ? { hrZoneSecs: null, powerZoneSecs: null } : {}) })] : []),
    hrv: (k) => (at('hm', k) < 0.08 ? null : 48 + 10 * (at('hr', k) - 0.5) - (k < 4 ? at('dip', 0) * 12 : 0)),
    rhr: (k) => 52 + 4 * (at('rr', k) - 0.5) + (k < 4 ? at('dip', 0) * 6 : 0),
    sleep: (k) => (at('sm', k) < 0.08 ? null : sleepy + 2 * (at('sl', k) - 0.5)),
    shifts: at('sh', 0) < 0.5 ? [-2, 0, 1, 2, 4, 5].filter((d) => at('sd', d) < 0.6).map((d) => shift(addDaysIso(DAY, d), KINDS[Math.floor(at('sk', d) * 4)])) : [],
  })
}
const nums = (t: string) => (t.replace(/112|\b7 bis 9\b/g, '').match(/\d+(?:[.,:]\d+)?/g) ?? [])

describe('Richtigkeit in zufälligen Lagen', () => {
  const all = Array.from({ length: 60 }, (_, i) => some(i + 1))
  it('deckt viele verschiedene Beobachtungen ab', () => expect(new Set(all.flatMap((x) => x.ids)).size).toBeGreaterThan(14))
  it('nennt in einer Beobachtung nur Zahlen, die aus ihren Werten stammen', () => {
    for (const x of all) for (const f of x.p.findings) {
      const ok = new Set<string>()
      for (const v of Object.values(f.v)) if (typeof v === 'number') {
        const a = Math.abs(v)
        for (const s of [String(Math.round(a)), a.toFixed(1).replace('.', ',').replace(',0', ''), (a * 100).toFixed(1).replace('.', ',').replace(',0', '')]) ok.add(s)
        if (a > 0.5 && a < 10) { const s = Math.round(1000 / a); ok.add(`${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`) }
      }
      for (const t of allSay(f)) { for (const n of nums(t)) expect(ok.has(n), `${f.id}: ${n} in „${t}“`).toBe(true); expect(t).not.toMatch(/NaN|undefined|null|Infinity/) }
      expect(explain(f, x.p)).not.toMatch(/NaN|undefined|null|Infinity/)
    }
  })
  it('stimmt mit der eigenen Nachrechnung überein', () => {
    for (const x of all) {
      const rows = x.rows, goal = x.p.sleep.goal, f = (id: string) => x.p.findings.find((k) => k.id === id)
      const n = f('nights')
      if (n) { const l = rows.slice(-(n.v.n as number)).map((k) => k.sleepH!); expect(l.every((h) => h < goal - 1)).toBe(true); expect(n.v.avg).toBeCloseTo(l.reduce((a, b) => a + b, 0) / l.length, 0) }
      const s = f('night1'); if (s) { expect(rows.at(-1)!.sleepH).toBeCloseTo(s.v.h as number, 0); expect(rows.at(-1)!.sleepH!).toBeLessThan(goal - 1.5) }
      const g = f('gap'); if (g) { const d = x.acts.filter((a) => a.date <= DAY).map((a) => a.date).sort().at(-1)!; expect(d).toBe(back(g.v.n as number)) }
      const b = f('body'); if (b) { const rec = b.v.rec as number, avg = b.v.avg as number; if (/wie meistens|normaler Tag|nichts Besonderes/.test(allSay(b).join())) expect(avg > 0 && Math.abs(rec - avg) <= 4).toBe(true) }
      const d = f('loaddrop'); if (d) expect(d.v.less as number).toBeGreaterThanOrEqual(10)
      const u = f('up') ?? f('updespite'); if (u) expect(u.v.b as number).toBeGreaterThan(u.v.a as number)
      const w = f('down'); if (w) expect(w.v.pct as number).toBeLessThan(0)
      // ohne Zonen keine Aussage über harte Reize
      if (!x.p.habit.zoned) expect(x.p.brakes).not.toContain('nohard')
    }
  })
  it('begründet Plantage mit dem echten Dienst', () => {
    for (const x of all) {
      const duty = (d: string, k?: string) => x.dialog && x.plan.days.find((y) => y.date === d)?.shift?.kind === k
      const hard: string[] = []
      for (const d of x.plan.days) {
        const t = whyDay(d, x.plan)
        if (/dienstfrei|ohne Dienst/.test(t)) expect(d.shift).toBeFalsy()
        if (/^Vor dem Nachtdienst/.test(t)) expect(duty(d.date, 'nacht')).toBe(true)
        if (d.kind === 'rest') expect(t).not.toMatch(/harte Reiz an diesem Tag/)
        if (isHardKind(d.kind) && !d.done) hard.push(d.date)
      }
      hard.forEach((d, i) => i && expect(d >= addDaysIso(hard[i - 1], 2)).toBe(true))
      const on = x.plan.days.filter((d) => d.kind !== 'rest' && !d.done).length, t = weekText(x.plan)
      if (on && x.plan.period !== 'pause') expect(t).toContain(` ${word(on)} Tag`)
    }
  })
  it('antwortet auf jede Frage ohne kaputte Werte', () => {
    for (const x of all.slice(0, 25)) {
      expect(brief(x.p, x.plan).text.join(' ')).not.toMatch(/NaN|undefined|null|Infinity/)
      for (const q of ['Was soll ich heute trainieren?', 'Warum ist meine Erholung so schlecht?', 'Warum bin ich so müde?', 'Werde ich besser?', 'Was sollte ich verbessern?', 'Bin ich übertrainiert?', 'Wie schlafe ich?', 'Wie ist meine HRV?', 'Plane meine Woche.', 'Und morgen?', 'Ich war heute laufen', 'Mir geht es nicht gut'])
        expect(reply(q, x.dialog).text, q).not.toMatch(/NaN|undefined|null|Infinity|\s{2}|\s\./)
      const r = reply('Ich war heute laufen', x.dialog).text
      if (!x.p.today.length) expect(r).toMatch(/noch nicht/)
    }
  })
})
