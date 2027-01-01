/** Alle festen Texte der App laufen durch denselben Satzprüfer wie der Coach, nicht nur seine eigenen. */
import { describe, expect, it } from 'vitest'
import { inspect, type Ground } from './validate'

const files = import.meta.glob(['/src/**/*.{ts,tsx}', '!/src/**/*.test.ts', '!/src/**/*.test.tsx', '!/src/coach/{validate,sources,claim,testData}.ts', '!/src/lib/{bible,verses,lumoWisdom,facts}.ts', '!/src/lib/geo/**'], { query: '?raw', import: 'default', eager: true }) as Record<string, string>
const NONE: Ground = { claims: [], missing: [] }
/** geprüfte Ausnahmen: eigene Angabe, Frage oder Bedingung statt Urteil aus Messwerten */
const OK: RegExp[] = [/^aus · Puls kommt vom anderen Handy/, /^Neutral bei 5 min pro Woche, Plateau ab etwa/]
/** deutsche Textstücke aus Zeichenketten und JSX; Platzhalter werden zu einer Zahl */
const pieces = (src: string) => {
  const s = src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '')
  return [...s.matchAll(/'((?:[^'\\\n]|\\.){15,})'|`((?:[^`\\]|\\.){15,})`|>([^<>{}]{15,})</g)].map((m) => (m[1] ?? m[2] ?? m[3]).replace(/\$\{[^{}]*\}/g, '5').replace(/\s+/g, ' ')).filter((t) => /[a-zäöü]{3} [a-zäöüA-Z]/.test(t))
}

describe('Satzprüfer für die ganze App', () => {
  it('liest wirklich alle Texte', () => {
    expect(Object.keys(files).length).toBeGreaterThan(150)
    expect(Object.values(files).flatMap(pieces).length).toBeGreaterThan(1500)
  })
  it('findet keine unbelegte Aussage', () => {
    const hits = Object.entries(files).flatMap(([f, s]) => pieces(s).flatMap((t) => inspect(t, NONE).filter((h) => !OK.some((r) => r.test(h.sentence))).map((h) => `${h.kind} ${f}: ${h.sentence.slice(0, 220)}`)))
    expect(hits).toEqual([])
  })
  it.each(['Du bist gut erholt.', 'Dein Körper ist heute müde (30 %).', 'Dein Körper braucht jetzt eine Pause.', 'Das spricht für ein entspanntes Nervensystem.'])('beanstandet: %s', (t) => expect(inspect(t, NONE).map((h) => h.kind)).toContain('state'))
  it.each(['Dein Erholungswert ist hoch (70 %).', 'Rechnerisch bist du ausgeruht.', 'Wenn du müde bist, mach es kürzer.'])('lässt stehen: %s', (t) => expect(inspect(t, NONE)).toEqual([]))
})
