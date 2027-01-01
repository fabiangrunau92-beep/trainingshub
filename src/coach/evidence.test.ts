/** Wissenschaftliche Qualitätsprüfung: Belege, Prüfer, schwierige Lagen und Gegenproben mit nur einer Änderung. Alle Daten sind erfunden. */
import { describe, expect, it } from 'vitest'
import { addDaysIso } from '../utils/biometricsEngine'
import { effective, RULES } from './claim'
import { has, type FindingId } from './coachEngine'
import { answer, reply } from './dialog'
import { coachNotice } from './notice'
import { isHardKind } from './sessions'
import { SOURCES } from './sources'
import { act, back, DAY, regular, shift, world, type World } from './testData'
import { guard, inspect, type Ground } from './validate'
import { allSay, brief, explain, proof } from './voice'

const w1 = (k: number) => 50 + 4 * Math.sin(k * 1.7), w2 = (k: number) => 52 + 1.5 * Math.sin(k * 1.7)
const bad: Partial<World> = { hrv: (k) => (k < 3 ? 39 : w1(k)), rhr: (k) => (k < 3 ? 58 : w2(k)) }
const level = (x: ReturnType<typeof world>, id: FindingId) => has(x.p, id)?.claim.level ?? (x.p.held.some((f) => f.id === id) ? 'insufficient' : null)
const text = (x: ReturnType<typeof world>) => [...brief(x.p, x.plan).text, ...x.p.findings.flatMap(allSay)].join(' ')
/** jeden zweiten Tag Rad; w = Watt je nach Abstand in Tagen */
const rides = (w: (k: number) => number, o: (k: number) => object = () => ({})) => (k: number) => (k > 0 && k % 2 === 0 ? [act(back(k), 'Ride', 60, { w: w(k) + (k % 4 ? 1 : -1), ...o(k) })] : [])
const QS = ['Was soll ich heute trainieren?', 'Warum ist meine Erholung so schlecht?', 'Warum bin ich so müde?', 'Werde ich besser?', 'Was sollte ich verbessern?', 'Bin ich übertrainiert?', 'Wie schlafe ich?', 'Wie ist meine HRV?', 'Plane meine Woche.', 'Und morgen?', 'Wie ist mein TSB?', 'Wie hoch ist meine FTP?', 'Warum werde ich nicht schneller?', 'Was bedeutet meine VO2max?', 'Warum ist mein Ruhepuls gestiegen?', 'Ich bin wieder fit, mir geht es super', 'Was läuft gerade gut?']

describe('Beleg', () => {
  const all = [world(), world(bad), world({ sleep: (k) => (k < 4 ? 5.5 : 8) }), world({ train: rides((k) => (k < 42 ? 190 : 170)) }), world({ shifts: [shift(back(1), 'nacht')] }), world({ train: (k) => (k > 0 && k <= 6 ? [act(back(k), 'Ride', 120)] : regular(k)) })]
  it('steht an jeder Aussage vollständig', () => {
    for (const x of all) for (const f of x.p.findings) {
      expect(f.claim.allowed.length, f.id).toBeGreaterThan(10)
      expect(f.claim.from <= f.claim.to).toBe(true)
      expect(f.claim.n, f.id).toBeGreaterThan(0)
      if (f.claim.nature === 'measured' || f.claim.nature === 'model') expect(f.claim.base, f.id).toBeTruthy()
      expect(proof(f).length).toBeGreaterThan(0)
      for (const s of f.claim.sources) expect(SOURCES[s].doi).toMatch(/^10\.\d{4,}\//)
      // aus Daten der App folgt nie eine Ursache
      expect(f.claim.kind).not.toBe('cause')
    }
  })
  it('behandelt Modellwerte nie als gut gestützt', () => {
    for (const x of all) for (const f of [...x.p.findings, ...x.p.held]) if (f.claim.nature === 'model') expect(f.claim.level, f.id).not.toBe('supported')
  })
  it('stützt sich bei einem einzelnen Morgen höchstens auf „beobachtet“', () => {
    const x = world({ hrv: (k) => (k < 1 ? 38 : w1(k)), rhr: (k) => (k < 1 ? 59 : w2(k)) })
    expect(level(x, 'signs1')).toBe('observed')
    for (const f of all.flatMap((a) => a.p.findings)) if (f.claim.issues.includes('single')) expect(f.claim.level, f.id).toBe('observed')
  })
  it('zählt zusammenhängende Tage weniger', () => {
    const flip = Array.from({ length: 30 }, (_, i) => (i % 2 ? 1 : 0)), slow = Array.from({ length: 30 }, (_, i) => i)
    expect(effective(flip)).toBe(30)
    expect(effective(slow)).toBeLessThan(6)
    // viele Messungen, aber stark abhängig: trotzdem nur beobachtet
    const x = world({ ...bad, hrv: (k) => (k < 3 ? 30 : 50 + (k < 31 ? (k - 17) * 0.5 : 0)) })
    expect(level(x, 'signs3')).toBe('observed')
  })
})

describe('Schwierige Lagen', () => {
  it('fehlende Daten: keine Aussage über fehlende Werte', () => {
    const x = world({ hrv: () => null, rhr: () => null })
    expect(x.ids.some((i) => ['signs3', 'signs1', 'hrvlow', 'rhrhigh', 'recovered', 'lowrec', 'body'].includes(i))).toBe(false)
    expect(reply('Warum ist meine Erholung so schlecht?', x.dialog).text).toMatch(/noch keinen Erholungswert/)
  })
  it('fehlende Schlafdaten: kein Urteil über Schlaf', () => {
    const x = world({ sleep: () => null })
    expect(x.p.findings.some((f) => f.claim.metrics.includes('sleep'))).toBe(false)
    expect(reply('Wie schlafe ich?', x.dialog).text).toMatch(/fehlen/)
  })
  it('einzelner Ausreißer: beobachtet, kein Muster, keine Mitteilung', () => {
    const x = world({ hrv: (k) => (k < 1 ? 34 : w1(k)) })
    expect(level(x, 'hrvlow')).toBe('observed')
    expect(x.ids).not.toContain('signs3')
    expect(coachNotice(x.p, x.plan, {}, addDaysIso(DAY, 1))?.id).not.toBe('signs3')
  })
  it('widersprüchliche Werte: HRV runter, Ruhepuls normal ergibt keine Warnung', () => {
    const x = world({ hrv: (k) => (k < 3 ? 39 : w1(k)) })
    expect(x.p.findings.some((f) => f.tone === 'warn' && f.claim.metrics.includes('hrv') && !f.claim.metrics.includes('recovery'))).toBe(false)
  })
  it('Gerätewechsel: Vergleich wird schwächer oder entfällt', () => {
    const gap = (k: number) => k >= 20 && k < 36
    const x = world({ ...bad, hrv: (k) => (gap(k) ? null : k < 3 ? 39 : w1(k)), rhr: (k) => (gap(k) ? null : k < 3 ? 58 : w2(k)), sleep: (k) => (gap(k) ? null : 8) })
    expect(level(x, 'signs3')).toBe('supported')
    // vor acht Tagen andere Uhr ohne Pause: zu viele fremde Vergleichswerte
    const y = world({ ...bad, hrv: (k) => (k >= 8 && k < 23 ? null : k < 3 ? 39 : w1(k)), rhr: (k) => (k >= 8 && k < 23 ? null : k < 3 ? 58 : w2(k)), sleep: (k) => (k >= 8 && k < 23 ? null : 8) })
    expect([null, 'insufficient', 'observed']).toContain(level(y, 'signs3'))
    expect(y.ids).toContain('device')
  })
  it('Schichtarbeit: nach einer Dienstnacht wird nicht gedeutet', () => {
    const x = world({ ...bad, shifts: [shift(back(2), 'nacht')] })
    expect(level(x, 'signs3')).toBe('observed')
    expect(allSay(has(x.p, 'signs3')!)[0]).toMatch(/Nachtdienst/)
  })
  it('Hitze: wärmerer Zeitraum entkräftet den Leistungsvergleich', () => {
    const x = world({ train: rides((k) => (k < 42 ? 158 : 170), (k) => ({ avgTemp: k < 42 ? 26 : 10 })) })
    expect(level(x, 'down')).toBe('observed')
    expect(text(x)).toMatch(/unterschiedlich warm/)
  })
  it('schlechte Erholung trotz guter HRV: nennt den Erholungswert, nicht die HRV als Problem', () => {
    const x = world({ hrv: () => 52, rhr: (k) => (k < 1 ? 66 : w2(k)), sleep: (k) => (k < 1 ? 3.5 : 7.9) })
    expect(x.p.rec.now!).toBeLessThan(50)
    const t = reply('Warum ist meine Erholung so schlecht?', x.dialog).text
    expect(t).toMatch(/Ruhepuls|Schlaf/)
    expect(t).not.toMatch(/niedrigere HRV/)
  })
  it('gute HRV trotz eigener Müdigkeit: das Gefühl hat Vorrang', () => {
    const t = new Date(`${DAY}T08:00:00`).getTime(), fine: Partial<World> = { hrv: (k) => (k < 1 ? 60 : w1(k)), train: (k) => (k > 2 ? regular(k) : []) }
    const a = world(fine), b = world({ ...fine, answers: [{ t, q: 'sore', v: 3 }] })
    expect(b.ids).toContain('feels')
    expect(b.ids).not.toContain('chance')
    expect(isHardKind(a.plan.days[0].kind)).toBe(true)
    expect(isHardKind(b.plan.days[0].kind)).toBe(false)
    // „Erschöpft“ getippt wirkt genauso, eine spätere bessere Eingabe oder eine von gestern nicht
    const worn = world({ ...fine, tap: { t, k: 'exhausted' } })
    expect(worn.ids).toContain('feels')
    expect(isHardKind(worn.plan.days[0].kind)).toBe(false)
    expect(world({ ...fine, tap: { t, k: 'good' } }).ids).not.toContain('feels')
    expect(world({ ...fine, tap: { t: t - 864e5, k: 'exhausted' } }).ids).not.toContain('feels')
    expect(reply('Ich bin müde', a.dialog).actions?.[0]).toMatchObject({ a: 'easy' })
  })
  it('negative Form ohne weitere Zeichen: kein Übertraining', () => {
    const x = world({ train: (k) => (k > 0 && k <= 4 ? [act(back(k), 'Ride', 100)] : regular(k)) })
    expect(x.p.load.tsb!).toBeLessThan(-5)
    const t = reply('Bin ich übertrainiert?', x.dialog).text
    expect(t).not.toMatch(/mehrere Zeichen/)
    expect(reply('Was sagt mein TSB?', x.dialog).text).toMatch(/Rechenwerte/)
  })
  it('bessere Leistung trotz hoher Last: beides steht da, ohne Verknüpfung', () => {
    const x = world({ train: (k) => (k > 0 && k <= 6 ? [act(back(k), 'Ride', 120, { w: 190 })] : rides((j) => (j < 42 ? 190 : 170))(k)) })
    expect(x.ids).toContain('loadhigh')
    expect(x.ids.some((i) => i === 'up' || i === 'updespite')).toBe(true)
    expect(text(x)).not.toMatch(/Verletzung/)
  })
  it('scheinbares FTP-Plateau ohne Vergleichsfahrten: nicht behauptet', () => {
    const t = reply('Warum steigt meine FTP nicht?', world({ train: rides(() => 170) }).dialog).text
    expect(t).toMatch(/lässt sich nicht sagen/)
    expect(t).not.toMatch(/Stillstand|Plateau/)
    // mit harten Vergleichsfahrten ist ein Urteil erlaubt
    const u = reply('Wie ist meine FTP?', world({ train: (k) => regular(k).map((a) => ({ ...a, pmFtp: 230 })) }).dialog).text
    expect(u).toMatch(/kein klarer Unterschied/)
  })
  it('nicht vergleichbare Bedingungen: andere Quelle schwächt ab', () => {
    const x = world({ train: rides((k) => (k < 42 ? 190 : 170), (k) => ({ source: k < 42 ? 'ZEPP' : 'GARMIN_CONNECT' })) })
    expect(level(x, 'up')).toBe('observed')
    expect(text(x)).toMatch(/noch nicht sagen/)
  })
  it('Schlafphasen ändern weder Aussage noch Plan', () => {
    const t = reply('Ich hatte kaum Tiefschlaf', world().dialog).text
    expect(t).toMatch(/nur die Schlafdauer/)
  })
})

describe('Gegenproben: nur ein Faktor ändert sich', () => {
  const same = (a: ReturnType<typeof world>, b: ReturnType<typeof world>) => expect(b.p.perf).toEqual(a.p.perf)
  it('Ruhepuls: normal statt erhöht nimmt das Muster weg', () => {
    expect(world(bad).ids).toContain('signs3')
    expect(world({ hrv: bad.hrv }).ids).not.toContain('signs3')
  })
  it('Dienst: nur die Nacht kommt dazu, die Werte bleiben, die Stufe sinkt', () => {
    const a = world(bad), b = world({ ...bad, shifts: [shift(back(3), 'nacht')] })
    expect(b.rows.map((r) => r.hrv)).toEqual(a.rows.map((r) => r.hrv))
    expect([level(a, 'signs3'), level(b, 'signs3')]).toEqual(['supported', 'observed'])
  })
  it('Schlaf: eine kurze Nacht ändert nichts am Leistungsurteil', () => {
    const a = world(), b = world({ sleep: (k) => (k === 0 ? 5 : 7.9 + 0.5 * Math.sin((k + 2) * 1.7)) })
    same(a, b)
    expect(b.ids).toContain('night1')
    expect(a.ids).not.toContain('night1')
  })
  it('Temperatur: gleiche Fahrten, nur wärmer', () => {
    const f = (warm: number) => world({ train: rides((k) => (k < 42 ? 190 : 170), (k) => ({ avgTemp: k < 42 ? warm : 12 })) })
    expect(level(f(13), 'up')).toBe('supported')
    expect(level(f(24), 'up')).toBe('observed')
  })
  it('Quelle: gleiche Fahrten aus anderer Quelle', () => {
    const f = (s: string) => world({ train: rides((k) => (k < 42 ? 190 : 170), (k) => ({ avgTemp: 12, source: k < 42 ? s : 'A' })) })
    expect([level(f('A'), 'up'), level(f('B'), 'up')]).toEqual(['supported', 'observed'])
  })
  it('Anzahl: weniger Fahrten bei gleichem Unterschied', () => {
    const f = (step: number) => world({ train: (k) => (k > 0 && k % step === 0 ? [act(back(k), 'Ride', 60, { w: (k < 42 ? 190 : 170) + ((k / step) % 2 ? 1 : -1), avgTemp: 12 })] : []) })
    expect(level(f(2), 'up')).toBe('supported')
    expect(level(f(9), 'up')).toBe('emerging')
    expect(f(20).ids).not.toContain('up')
  })
  it('Last: mehr Training ändert den Erholungswert nicht', () => {
    const a = world({ sleep: () => 9.5 }), b = world({ sleep: () => 9.5, train: (k) => (k > 1 && k <= 6 ? [act(back(k), 'Ride', 120)] : regular(k)) })
    expect(b.ids).toContain('loadhigh')
    expect(b.p.rec.now).toBe(a.p.rec.now)
  })
  it('Lastwerte: fehlen sie, wird aus dem Anstieg keine Warnung', () => {
    const f = (gone: boolean) => world({ train: (k) => (k > 0 && k <= 6 ? [act(back(k), 'Ride', 120)] : k < 35 && gone && k % 2 ? regular(k).map((a) => ({ ...a, load: null, hrZoneSecs: null, powerZoneSecs: null })) : regular(k)) })
    expect(level(f(false), 'loadhigh')).toBe('emerging')
    expect(level(f(true), 'loadhigh')).not.toBe('emerging')
  })
  it('Zonen: fehlen sie, fällt die Aussage über harte Einheiten weg', () => {
    const f = (z: boolean) => world({ train: rides(() => 170, () => (z ? {} : { hrZoneSecs: null, powerZoneSecs: null })) })
    expect(f(true).p.brakes).toContain('nohard')
    expect(f(false).p.brakes).not.toContain('nohard')
  })
  it('Gefühl: nur die Antwort kommt dazu, alle Messwerte bleiben', () => {
    const t = new Date(`${DAY}T08:00:00`).getTime(), a = world(), b = world({ answers: [{ t, q: 'stress', v: 3 }] })
    expect(b.p.rec).toEqual(a.p.rec)
    expect(b.ids).toContain('feels')
  })
})

describe('Prüfer', () => {
  const none: Ground = { claims: [], missing: [] }, kinds = (t: string, g = none) => inspect(t, g).map((h) => h.kind)
  it.each([
    ['Dein Ruhepuls ist höher, weil du schlecht geschlafen hast.', 'cause'], ['Deine Leistung sinkt wegen der vielen Arbeit.', 'cause'], ['Die niedrige HRV liegt am Training.', 'cause'],
    ['Du hast einen Infekt.', 'diagnosis'], ['Du bist übertrainiert.', 'diagnosis'], ['Das ist ein klares Zeichen für Übertraining.', 'diagnosis'],
    ['Du wirst definitiv schneller.', 'overconfident'], ['Das beweist deinen Fortschritt.', 'overconfident'],
    ['Deine HRV wird schlechter.', 'outlier'], ['Du bist in einem Plateau.', 'plateau'], ['Deine Leistung stagniert.', 'plateau'],
    ['Deine Fitnesspunkte zeigen, dass du erholt bist.', 'load'], ['Der TSB ist positiv, du bist ausgeruht.', 'load'],
  ])('beanstandet: %s', (t, k) => { expect(kinds(t)).toContain(k); expect(guard(t, none)).not.toBe(t) })
  it('beanstandet Aussagen über fehlende Werte', () => {
    expect(kinds('Deine HRV ist heute hoch.', { claims: [], missing: ['HRV'] })).toContain('missing')
    expect(kinds('Von heute fehlt die HRV.', { claims: [], missing: ['HRV'] })).toEqual([])
  })
  it('beanstandet Vergleiche mit Werten einer anderen Uhr', () => {
    const c = { ...has(world(bad).p, 'signs3')!.claim, issues: ['device' as const] }
    expect(kinds('Deine HRV ist deutlich niedriger.', { claims: [c], missing: [] })).toContain('device')
  })
  it.each(['Den Ruhepuls kann ein Infekt erhöhen.', 'Ich plane locker, weil deine Erholung niedrig ist.', 'Woran es liegt, kann ich aus den Daten nicht sagen.', 'Von Stillstand würde ich noch nicht sprechen.'])('lässt stehen: %s', (t) => expect(kinds(t)).toEqual([]))
  it('schwächt ab, streicht und lässt nie einen leeren Text übrig', () => {
    expect(guard('Du wirst definitiv schneller.', none)).toBe('Du wirst wahrscheinlich schneller.')
    expect(guard('Heute passt Radfahren. Du hast einen Infekt.', none)).toBe('Heute passt Radfahren.')
    expect(guard('Du hast einen Infekt.', none)).toMatch(/nichts Sicheres/)
  })
  it('findet in den eigenen Texten aller Lagen nichts', () => {
    const t = new Date(`${DAY}T08:00:00`).getTime()
    const lagen: Partial<World>[] = [{}, bad, { ...bad, shifts: [shift(back(1), 'nacht'), shift(addDaysIso(DAY, 2), 'nacht')] }, { n: 4 }, { n: 12 }, { hrv: () => null }, { sleep: (k) => (k < 4 ? 5 : 7) }, { train: (k) => (k < 20 ? [] : regular(k)) }, { train: rides((k) => (k < 42 ? 190 : 170)) }, { train: rides((k) => (k < 42 ? 155 : 170)) }, { train: rides(() => 170) }, { train: (k) => (k > 0 && k <= 6 ? [act(back(k), 'Ride', 130)] : regular(k)) }, { hour: 21 }, { phase: 'sick' }, { answers: [{ t, q: 'sore', v: 3 }] }, { answers: [{ t, q: 'ill', v: 2 }] }]
    for (const o of lagen) {
      const x = world(o), g = { claims: x.p.findings.map((f) => f.claim), missing: x.p.missing }
      for (const s of [...x.p.findings.flatMap((f) => [...allSay(f), explain(f, x.p), ...proof(f)]), ...QS.map((q) => answer(q, x.dialog).text)]) expect(inspect(s, g), s).toEqual([])
    }
  })
})

it('nennt seine Grenzen technische Regeln', () => expect(Object.keys(RULES).length).toBeGreaterThan(5))
