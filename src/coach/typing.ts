/** Tempo der Schreibanimation: kurze Denkpause, dann Wort für Wort, lange Antworten schneller */
export const PAUSE = 600
const WORD = 45
const MAX = 2600
const ends = (text: string) => [...text.matchAll(/\S+\s*/g)].map((m) => m.index + m[0].length)
export const typeMs = (text: string) => PAUSE + Math.min(MAX, ends(text).length * WORD)
/** Wie viele Zeichen nach `gone` ms schon dastehen, immer ganze Wörter */
export function typed(text: string, gone: number): number {
  const e = ends(text)
  const k = Math.floor(((gone - PAUSE) / (typeMs(text) - PAUSE)) * e.length)
  return gone < PAUSE || !e.length ? 0 : e[Math.min(k, e.length - 1)]
}
