/** Laborwerte aus OCR-Text erkennen (deutsche Befunde). Referenzbereiche: Erwachsene, grobe Richtwerte des jeweiligen Labors haben Vorrang. */
export interface LabDef {
  key: string
  name: string
  rx: RegExp
  unit: string
  lo: number | null
  hi: number | null
  /** Bezug zum Sport */
  why: string
}

export const LAB_DEFS: LabDef[] = [
  { key: 'ferritin', name: 'Ferritin', rx: /ferritin/i, unit: 'ng/ml', lo: 30, hi: 300, why: 'Eisenspeicher – Ausdauer und Sauerstofftransport' },
  { key: 'hb', name: 'Hämoglobin', rx: /h[äa]moglobin|\bhb\b/i, unit: 'g/dl', lo: 13.5, hi: 17.5, why: 'Sauerstoffträger im Blut' },
  { key: 'hkt', name: 'Hämatokrit', rx: /h[äa]matokrit|\bhkt\b/i, unit: '%', lo: 40, hi: 52, why: 'Anteil roter Blutkörperchen' },
  { key: 'vitd', name: 'Vitamin D (25-OH)', rx: /vitamin\s*d|25.?oh/i, unit: 'ng/ml', lo: 20, hi: 100, why: 'Knochen, Muskeln, Immunsystem' },
  { key: 'b12', name: 'Vitamin B12', rx: /vitamin\s*b\s*12|cobalamin/i, unit: 'pg/ml', lo: 200, hi: 900, why: 'Blutbildung und Nerven' },
  { key: 'tsh', name: 'TSH', rx: /\btsh\b/i, unit: 'mU/l', lo: 0.4, hi: 4.0, why: 'Schilddrüse – Energie und Stoffwechsel' },
  { key: 'hba1c', name: 'HbA1c', rx: /hba1c/i, unit: '%', lo: null, hi: 5.7, why: 'Langzeit-Blutzucker' },
  { key: 'glucose', name: 'Glukose nüchtern', rx: /glu[ck]ose|blutzucker/i, unit: 'mg/dl', lo: 70, hi: 100, why: 'Blutzucker' },
  { key: 'chol', name: 'Cholesterin gesamt', rx: /(gesamt.?)?cholesterin(?!.*(ldl|hdl))/i, unit: 'mg/dl', lo: null, hi: 200, why: 'Blutfette' },
  { key: 'ldl', name: 'LDL', rx: /\bldl/i, unit: 'mg/dl', lo: null, hi: 116, why: 'Gefäßrisiko' },
  { key: 'hdl', name: 'HDL', rx: /\bhdl/i, unit: 'mg/dl', lo: 40, hi: null, why: 'höhere Werte gehen mit weniger Gefäßrisiko einher, steigt mit Ausdauertraining' },
  { key: 'tg', name: 'Triglyceride', rx: /triglycerid/i, unit: 'mg/dl', lo: null, hi: 150, why: 'Blutfette' },
  { key: 'crea', name: 'Kreatinin', rx: /kreatinin|creatinin/i, unit: 'mg/dl', lo: 0.7, hi: 1.3, why: 'Niere – nach hartem Training oft erhöht' },
  { key: 'crp', name: 'CRP', rx: /\bcrp\b/i, unit: 'mg/l', lo: null, hi: 5, why: 'Entzündung' },
  { key: 'ck', name: 'CK', rx: /\bck\b|kreatinkinase/i, unit: 'U/l', lo: null, hi: 190, why: 'Muskelschaden – nach Training erhöht' },
  { key: 'iron', name: 'Eisen', rx: /\beisen\b/i, unit: 'µg/dl', lo: 60, hi: 170, why: 'Eisen im Blut' },
  { key: 'mg', name: 'Magnesium', rx: /magnesium/i, unit: 'mmol/l', lo: 0.75, hi: 1.05, why: 'Muskeln und Nerven' },
  { key: 'leuko', name: 'Leukozyten', rx: /leukozyten/i, unit: '/nl', lo: 4, hi: 10, why: 'Immunsystem' },
  { key: 'testo', name: 'Testosteron', rx: /testosteron/i, unit: 'ng/ml', lo: 2.5, hi: 8.4, why: 'Regeneration, Muskelaufbau' },
  { key: 'uric', name: 'Harnsäure', rx: /harns[äa]ure/i, unit: 'mg/dl', lo: null, hi: 7, why: 'Stoffwechsel' },
  { key: 'alt', name: 'GPT (ALT)', rx: /\bgpt\b|\balt\b/i, unit: 'U/l', lo: null, hi: 50, why: 'Leber' },
  { key: 'ggt', name: 'Gamma-GT', rx: /gamma.?gt|\bggt\b/i, unit: 'U/l', lo: null, hi: 60, why: 'Leber' },
]

const NUM = /(?:^|[\s:])([<>]?\s*\d{1,4}(?:[.,]\d{1,3})?)(?=\s|$|[a-zA-Zµ/%])/

/** Erkennt Werte zeilenweise: Name … Zahl. Gibt je Marker den ersten Treffer zurück. */
export function parseLabs(text: string): { key: string; name: string; value: number; unit: string }[] {
  const out = new Map<string, { key: string; name: string; value: number; unit: string }>()
  const lines = text.split(/\r?\n/)
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]
    for (const d of LAB_DEFS) {
      if (out.has(d.key) || !d.rx.test(line)) continue
      const rest = line.replace(d.rx, ' ')
      const m = NUM.exec(rest) ?? NUM.exec(lines[i + 1] ?? '')
      if (!m) continue
      const v = Number(m[1].replace(/[<>\s]/g, '').replace(',', '.'))
      if (Number.isFinite(v)) out.set(d.key, { key: d.key, name: d.name, value: v, unit: d.unit })
    }
  }
  return [...out.values()]
}

/** Befunddatum aus dem Text (TT.MM.JJJJ), sonst null */
export function parseDate(text: string): string | null {
  const m = /(\d{1,2})\.(\d{1,2})\.(\d{4})/.exec(text)
  if (!m) return null
  return `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`
}

export function labFlag(name: string, v: number): 'low' | 'high' | 'ok' | null {
  const d = LAB_DEFS.find((x) => x.name === name)
  if (!d) return null
  if (d.lo != null && v < d.lo) return 'low'
  if (d.hi != null && v > d.hi) return 'high'
  return 'ok'
}

/** Nur für bestimmte Gruppen (Grippe, COVID-19) oder mit wechselndem Abstand (FSME): prüfen statt „fällig“ (STIKO, Stand Juli 2026) */
export const CHECK_VACCINES = ['Grippe (Influenza)', 'COVID-19', 'FSME (Zecken)']

/** Impfungen für Erwachsene: Abstand der Auffrischung in Jahren */
export const VACCINES: { name: string; every: number | null }[] = [
  { name: 'Tetanus / Diphtherie / Keuchhusten', every: 10 },
  { name: 'Grippe (Influenza)', every: 1 },
  { name: 'COVID-19', every: 1 },
  { name: 'FSME (Zecken)', every: 3 },
  { name: 'Hepatitis A/B', every: null },
  { name: 'Masern', every: null },
  { name: 'Pneumokokken', every: null },
  { name: 'Gürtelrose', every: null },
]
