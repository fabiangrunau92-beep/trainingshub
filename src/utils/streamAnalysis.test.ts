import { describe, expect, it } from 'vitest'
import { analyseStreams, bestAvg, bestTime, checkStream, cleanHr, kmParts, toSeconds } from './streamAnalysis'

const seq = (n: number) => Array.from({ length: n }, (_, i) => i)

describe('Aufzeichnung einer Einheit', () => {
  it('füllt Lücken bis 10 s und lässt Pausen weg', () => {
    const s = toSeconds({ time: [0, 1, 4, 100, 101], watts: [100, 110, 120, 130, 140] })
    expect(s.t).toEqual([0, 1, 2, 3, 4, 100, 101])
    expect(s.w).toEqual([100, 110, 110, 110, 120, 130, 140])
  })
  it('erkennt Puls-Aussetzer bei laufender Belastung, nicht den niedrigen Startpuls', () => {
    const n = 1800
    const hr = seq(n).map((i) => (i < 60 ? 80 : i >= 900 && i < 1200 ? 60 : 140))
    const c = cleanHr(toSeconds({ time: seq(n), watts: seq(n).map(() => 150), heartrate: hr }))!
    expect(c.badSec).toBe(330)
    expect(c.hr[1000]).toBeNull()
    expect(c.hr[10]).toBe(80)
  })
  it('wertet sinkenden Puls im Stand nicht als Ausfall', () => {
    const n = 1800
    const rest = (i: number) => i >= 900 && i < 1200
    const c = cleanHr(toSeconds({ time: seq(n), watts: seq(n).map((i) => (rest(i) ? 0 : 150)), heartrate: seq(n).map((i) => (rest(i) ? 85 : 140)) }))!
    expect(c.badSec).toBe(0)
  })
  it('findet beste Leistung und schnellste Strecke', () => {
    const w = seq(600).map((i) => (i >= 200 && i < 260 ? 300 : 100))
    expect(bestAvg(w, 60)).toEqual({ v: 300, at: 200 })
    const v = seq(1000).map((i) => (i >= 500 && i < 600 ? 5 : 2))
    let d = 0
    expect(bestTime(v.map((x) => (d += x)), 500)).toBe(100)
    expect(bestTime([0, 1, 2], 400)).toBeNull()
  })
  it('teilt in Kilometer mit Tempo', () => {
    const s = toSeconds({ time: seq(1251), distance: seq(1251).map((i) => i * 2), velocity_smooth: seq(1251).map(() => 2) })
    const p = kmParts(s, null)
    expect(p.map((x) => x.label)).toEqual(['1', '2', '3*'])
    expect(p[0].v).toBeCloseTo(2, 5)
  })
  it('misst Pulsdrift bei gleicher Leistung', () => {
    const n = 3900
    const s = analyseStreams({ time: seq(n), watts: seq(n).map(() => 200), heartrate: seq(n).map((i) => (i < 2100 ? 140 : 154)) })!
    expect(s.drift).toBeCloseTo((1 - 140 / 154) * 100, 1)
    expect(s.best.find((b) => b.sec === 1200)!.w).toBeCloseTo(200)
  })
  it('seltene Messpunkte in Bewegung sind keine Pausen', () => {
    const r = { time: seq(150).map((i) => i * 20), distance: seq(150).map((i) => i * 60), velocity_smooth: seq(150).map(() => 3) }
    expect(analyseStreams(r)!.bestRun.find((b) => b.m === 1000)!.sec).toBeCloseTo(333, -1)
  })
  it('Strecke während einer Pause zählt nicht als Bestzeit', () => expect(bestTime([...seq(300).map((i) => i * 3), ...seq(300).map((i) => 3000 + i * 3)], 800)).toBe(267))
  it('fehlende Watt sind nicht 0 Watt', () => {
    const r = (w: (i: number) => number | null) => checkStream({ time: seq(1200), heartrate: seq(1200).map(() => 140), watts: seq(1200).map(w) }, 'ride')!.x
    expect(r((i) => (i < 600 ? 200 : null))).toBeCloseTo(200, 5)
    expect(r((i) => (i < 600 ? 200 : 0))).toBeLessThan(175)
  })
  it('zu kurze Aufzeichnung ergibt nichts', () => expect(analyseStreams({ time: seq(60), watts: seq(60) })).toBeNull())
})
