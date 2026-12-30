/** Zahl und Einheit bleiben in einer Zeile („43 %“, „1 km“) */
export const nb = (t: string) => t.replace(/(\d) (?=(?:%|°C|km\/h|km|kg|ml|mg|min|ms|bpm|cm|m|h|W|Uhr)(?![\p{L}\d]))/gu, '$1\u00a0')
