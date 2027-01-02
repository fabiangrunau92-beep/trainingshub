/**
 * Darstellungs-Prüfung vor jedem Push: alle Reiter, Unterreiter und Einstellungen bei mehreren
 * Breiten und Schriftgrößen. Meldet
 *  - Elemente, die rechts aus dem Bildschirm ragen
 *  - abgeschnittenen Text (scrollWidth > clientWidth bei overflow hidden)
 *  - sich überlappende Texte
 *  - Schrift unter 12 px
 *  - angezeigte Werte, die nicht antippbar sind (jeder Wert führt zur Seite mit allen Infos dazu; Achsen mit data-scale ausgenommen)
 *  - Zahlen/kurze Wörter, die mitten im Wort umbrechen (eine Zeile mit 1–3 Zeichen)
 * Aufruf: node scripts/layout-check.mjs [url]   (Vorschau: npx vite preview --port 4173)
 * ONLY=2 prüft nur diese Größe (Index in SIZES) – so laufen mehrere Größen gleichzeitig.
 * THEME=window prüft nur diese Kombination aus COMBOS.
 * TAB=Bericht prüft nur diesen Reiter (und die Einstellungen).
 * TAB=Morgen prüft nur die Morgen-Abfrage.
 * TAB=Coach prüft nur die Coach-Seite. SHOT=Ordner legt davon Bilder ab, FRESH=1 heute noch ohne Training.
 * PERF=1 misst stattdessen, ob die App flüssig läuft (scripts/perf.mjs, npm run check:perf).
 * Daten werden gemockt, Ergebnis landet in /tmp/layout-report.json; Exit-Code 1 bei Fehlern.
 */
import { createRequire } from 'module'

// Früh am Morgen fehlen Karten zu Recht (Energiekurve beginnt mit dem Aufstehen): dann in einer Zeitzone prüfen, in der es mindestens 9 Uhr ist
if (new Date().getUTCHours() < 9) process.env.TZ = 'Etc/GMT-9'
// Spät am Abend würde Mitternacht mitten in die Prüfung fallen und die Testdaten (UTC-Tage) lägen auf gestern
else if (new Date().getUTCHours() >= 21) process.env.TZ = 'Etc/GMT+3'
import { perf } from './perf.mjs'
const req = createRequire(import.meta.url)
let pw
try { pw = req('playwright') } catch { pw = (() => { for (const d of ['/usr/local/lib/node_modules/', '/opt/node22/lib/node_modules/']) try { return createRequire(d)('playwright') } catch { /* nächster Ort */ } throw new Error('playwright fehlt') })() }
const URL0 = process.argv[2] || 'http://localhost:4173/?shifts=plan'
const iso = (i) => new Date(Date.now() - i * 864e5).toISOString().slice(0, 10)
// PERF: Historie über 16 Jahre wie bei echten Konten, sonst fallen langsame Rechnungen nicht auf
const DAYS = process.env.PERF ? 5845 : 760
const W = Array.from({ length: DAYS }, (_, k) => { const i = DAYS - 1 - k; return { id: iso(i), hrv: 48 + 6 * Math.sin(i), restingHR: 52 + 2 * Math.cos(i), sleepSecs: i === 0 ? null : 26000 + 3000 * Math.sin(i), sleepScore: 80, steps: 9000 + 3000 * Math.sin(i / 3), ctl: 44 + 14 * Math.sin(k / 60), atl: 45, weight: k % 4 ? null : 72.4, rampRate: 1.2, sportInfo: [{ type: 'Ride', eftp: 213 }], sleepQuality: 2 } })
const A = Array.from({ length: process.env.PERF ? 1000 : 130 }, (_, k) => { const run = k % 3 === 0, str = k % 3 === 2; return { id: 'a' + k, start_date_local: iso(k < 40 ? k * 2 : 80 + (k - 40) * (k % 2 ? 5 : 9)) + 'T17:00:00', type: str ? 'WeightTraining' : run ? 'Run' : 'Ride', name: str ? 'Kraft' : run ? 'Lauf am Abend mit langem Namen' : 'Grundlage', moving_time: run ? 1900 + 20 * (k % 5) : 3600, elapsed_time: 3700, distance: str ? 0 : run ? 6000 + 200 * (k % 4) : 30000, average_speed: run ? 6000 / 1900 : 8.3, average_cadence: 85, icu_training_load: 50 + (k % 40), calories: k % 5 ? 480 + 9 * (k % 40) : null, icu_hr_zone_times: [600, 1500, 900, 300, 120, 60, 20], icu_hr_zones: [130, 145, 155, 165, 172, 178, 190], icu_ftp: 250, icu_zone_times: run || str ? null : [900, 1600, 700, 250, 100, 40, 10].map((secs, i) => ({ id: `Z${i + 1}`, secs })).concat({ id: 'SS', secs: 380 }), trainer: k === 4, average_watts: run ? null : 190, average_heartrate: k === 3 ? 156 : 145, max_heartrate: 180 } })
// Heute vor einem Jahr und derselbe Tag in früheren Jahren (erfunden); älteste zuerst
const YEARS = [4, 3, 1].map((n) => { const d = new Date(); return `${d.getFullYear() - n}${d.toLocaleDateString('sv').slice(4)}` })
Object.assign(W.find((x) => x.id === YEARS[2]), { hrv: null, restingHR: null, ctl: 61.4, weight: null, sportInfo: [{ type: 'Ride', eftp: 238 }] })
A.push(...[...YEARS].reverse().map((d, k) => ({ ...A[k], id: 'y' + k, start_date_local: d + 'T10:00:00', name: k ? 'Winterrunde' : 'Weihnachtsrunde durch den verschneiten Stadtwald mit langem Namen' })))
// Vorhersage für heute und morgen: vormittags nass, ab Mittag trocken
const WX = { hourly: { time: [0, 1].flatMap((o) => Array.from({ length: 24 }, (_, h) => `${new Date(Date.now() + o * 864e5).toLocaleDateString('sv')}T${String(h).padStart(2, '0')}:00`)), temperature_2m: Array.from({ length: 48 }, (_, i) => 2 + 6 * Math.sin((((i % 24) - 6) / 24) * Math.PI)), precipitation_probability: Array.from({ length: 48 }, (_, i) => (i % 24 < 11 ? 75 : 10)), wind_speed_10m: Array(48).fill(34), weather_code: Array(48).fill(2) } }
// Antworten auf die Frage am Morgen (erfunden), auf Wunsch auch für heute
const FEELS = (today) => Object.fromEntries(Array.from({ length: 24 }, (_, i) => i).filter((i) => i % 6 !== 5 && (today || i > 0)).map((i) => [new Date(Date.now() - i * 864e5).toLocaleDateString('sv'), { feeling: 1 + ((i * 7) % 5), stress: null, alcohol: i > 0 && i % 2 > 0, lateCaffeine: false, lateMeal: i % 9 === 4, screenLate: false, note: i % 7 === 3 ? 'Langer Tag, spät nach Hause gekommen und noch eine ganze Weile gelesen' : '', ...(i ? { evening: Date.now() - i * 864e5 } : {}) }]))
// Eingaben „So fühle ich mich“ und Antworten auf Fragen über 40 Tage (erfunden), auf Wunsch auch für heute
const TAPS = (today) => {
  const K = ['tired', 'good', 'power', 'normal', 'exhausted', 'stressed'], log = [], answers = []
  for (let i = 40; i >= (today ? 0 : 1); i--) for (const h of [7, 13, 19]) {
    const t = i ? new Date(new Date().setHours(h, 5, 0, 0) - i * 864e5).getTime() : Date.now() - (20 - h) * 9e5
    log.push({ t, k: K[(i + h) % 6], g: K[(i + h + (i % 3 ? 0 : 1)) % 6], ...(h === 7 ? { b: 1 } : {}) })
    if (h === 19) for (const [j, q] of ['pain', 'stress', 'sore', 'mood'].entries()) { const v = (i + j) % 4; answers.push({ t: t + 6e4, q, v, ...(q === 'pain' && v ? { at: i % 3 ? 'knee-l' : 'lowback', on: 'run' } : {}) }) }
  }
  return { log, answers, skips: {}, said: { 't-sum': 1 } }
}
// Einzelheiten und Sekundenwerte einer Einheit (erfunden): mit Pause, Puls-Aussetzer und Hügeln
const DETAIL = (id) => ({ ...A.find((a) => a.id === id), icu_rolling_ftp: 213, coasting_time: 420, max_speed: 14.2, gap: 3.2, total_elevation_loss: 128, min_altitude: 48, max_altitude: 1161, icu_joules: 684000, icu_joules_above_ftp: 9000, icu_max_wbal_depletion: 6300, icu_rolling_w_prime: 18000, icu_pm_ftp: 184, icu_pm_p_max: 550, strain_score: 52, ss_cp: 46, ss_w_prime: 5, ss_p_max: 1, carbs_used: 114, icu_hrr: { hrr: 21, start_bpm: 173 }, icu_power_hr_z2: 1.35, icu_power_hr_z2_mins: 31, average_stride: 0.71, lthr: 169, icu_weight: 72, icu_ctl: 15.2, icu_atl: 14.8, average_weather_temp: 26.4, average_feels_like: 29, average_wind_speed: 9.2, prevailing_wind_deg: 250, headwind_percent: 52, average_temp: 23.4, avg_lr_balance: 51.2, device_name: 'GARMIN INSTINCT3_SOLAR_50MM', gear: { id: 'g1', name: 'Laufschuh Langstrecke mit langem Namen' }, icu_intervals: [1, 2, 3, 4].flatMap((k) => [{ type: 'WORK', moving_time: 240, average_watts: 240 - k * 6, average_heartrate: 158 + k, average_speed: 3.9 - k * 0.1 }, { type: 'RECOVERY', moving_time: 120, average_watts: 110, average_speed: 2 }]) })
const STREAMS = (id) => { const run = A.find((a) => a.id === id)?.type === 'Run'; const T = Array.from({ length: run ? 1900 : 3600 }, (_, i) => i + (i > 900 ? 200 : 0)); let d = 0; const v = T.map((_, i) => (run ? 3.1 : 8.2) + Math.sin(i / 90) * (run ? 0.4 : 1.6)); const la = T.map((_, i) => 50.9 + 0.06 * Math.sin(i / 600)), lo = T.map((_, i) => 6.9 + 0.09 * Math.cos(i / 500)); return [['time', T], ['velocity_smooth', v], ['distance', v.map((x) => (d += x))], ['altitude', T.map((_, i) => 60 + 25 * Math.sin(i / 300))], ['cadence', T.map((_, i) => (run ? 81 : 62 + 25 * Math.abs(Math.sin(i / 700))))], ['heartrate', T.map((_, i) => (i > 1200 && i < 1500 ? 60 : Math.round(120 + 28 * (1 - Math.exp(-i / 200)) + 6 * Math.sin(i / 120))))], ...(run ? [] : [['watts', T.map((_, i) => Math.round(185 + 30 * Math.sin(i / 80)))]])].map(([type, data]) => ({ type, data })).concat({ type: 'latlng', data: la, data2: lo }) }
// Schlafzeiten aus Health Connect (erfunden): wechselnde Bettzeiten, ein Nickerchen, eine Nacht ohne Messung
const SLEEPS = Array.from({ length: 28 }, (_, i) => i).filter((i) => i !== 5).map((i) => { const start = (1380 + (i % 3) * 55) % 1440, end = 400 + (i % 3) * 70; return { date: iso(i), startMin: start, endMin: end, min: ((end - start + 1440) % 1440) - 20, ...(i % 4 === 0 ? { napMin: 40, napCount: 1, naps: [[840, 880]] } : {}) } }).reverse()
// FRESH=1: heute noch nicht trainiert und keine Schmerzen (Coach empfiehlt dann eine Einheit)
if (process.env.FRESH) for (let i = A.length - 1; i >= 0; i--) if (A[i].start_date_local.startsWith(iso(0))) A.splice(i, 1)
const SIZES = [
  { w: 344, z: 1.16, nokey: true }, { w: 411, z: 1.16, nokey: true },
  { w: 344, z: 1.16 }, { w: 360, z: 1 }, { w: 390, z: 1 }, { w: 390, z: 1.16 }, { w: 320, z: 1 }, { w: 884, z: 1 },
]
// Kacheln+Hintergrund+Schrift: Designs mit eigener Schrift auf den engsten Größen, dazu Mischungen
// (Schwarz/Höhenlinien unterscheiden sich nur in Farben)
const COMBOS = {
  344: ['cartoon', 'arcade'],
  320: ['cartoon', 'arcade', 'window'],
  360: ['cartoon+window+round', 'light+cartoon+sport'],
  390: ['light'],
}
const TABS = ['Heute', 'Coach', 'Schlaf', 'Erholung', 'Training', 'Fitness', 'Bericht'].filter((t) => !process.env.TAB || t === process.env.TAB)
const SUBS = { Training: ['Übersicht', 'Laufen', 'Rad', 'Kraft'], Fitness: ['Stand', 'Rekorde', 'Körper'], Bericht: ['30 Tage', 'Dein Jahr'], Coach: ['Wochenplan', 'Über dich'] }
const SETTINGS = ['Ich', 'Aussehen', 'Extras', 'System']

const audit = (el0) => {
  const vw = document.documentElement.clientWidth
  const out = []
  const vis = (el) => { const r = el.getBoundingClientRect(); const cs = getComputedStyle(el); return r.width > 0 && r.height > 0 && cs.visibility !== 'hidden' && +cs.opacity !== 0 }
  const inScroller = (el) => { for (let p = el.parentElement; p; p = p.parentElement) { const o = getComputedStyle(p).overflowX; if ((o === 'auto' || o === 'scroll') && p.scrollWidth > p.clientWidth) return true } return false }
  const clipped = (el) => { for (let p = el.parentElement; p; p = p.parentElement) { const o = getComputedStyle(p).overflowX; if ((o === 'hidden' || o === 'clip') && p.getBoundingClientRect().right <= vw + 1) return true } return false }
  const name = (el) => (el.innerText || el.getAttribute('aria-label') || el.tagName).trim().replace(/\s+/g, ' ').slice(0, 50)
  const hiddenAnc = (el) => el.closest('[aria-hidden="true"], svg, .recharts-wrapper, [data-layout-skip], .sr-only')
  const root = (el0 instanceof Element && el0) || document.querySelector('[role="dialog"]:not([aria-hidden="true"])') || document.body
  const els = [...root.querySelectorAll('*')].filter((e) => vis(e) && !hiddenAnc(e))
  for (const el of els) {
    const r = el.getBoundingClientRect()
    if (r.right > vw + 1 && !inScroller(el) && r.left < vw && !clipped(el)) out.push({ kind: 'ragt raus', el: name(el), px: Math.round(r.right - vw) })
    const cs = getComputedStyle(el)
    const own = [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim())
    if (own && parseFloat(cs.fontSize) < 11.9) out.push({ kind: 'Schrift zu klein', el: name(el), px: parseFloat(cs.fontSize) })
    if (own && cs.overflow !== 'visible' && cs.textOverflow !== 'ellipsis' && el.scrollWidth > el.clientWidth + 2 && !inScroller(el)) out.push({ kind: 'abgeschnitten', el: name(el), px: el.scrollWidth - el.clientWidth })
  }
  // Schrift auf eigener Fläche: Farbe muss sich klar abheben (sonst weiß auf weiß)
  const cx = Object.assign(document.createElement('canvas'), { width: 1, height: 1 }).getContext('2d', { willReadFrequently: true })
  const rgba = (c) => { cx.clearRect(0, 0, 1, 1); cx.fillStyle = c; cx.fillRect(0, 0, 1, 1); return [...cx.getImageData(0, 0, 1, 1).data] }
  const lum = (c) => { const [r, g, b] = c.map((x) => { const v = x / 255; return v <= 0.04 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4 }); return 0.2126 * r + 0.7152 * g + 0.0722 * b }
  for (const el of els) {
    if (![...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim())) continue
    const cs = getComputedStyle(el)
    const bg = rgba(cs.backgroundColor)
    if (bg[3] < 250 || cs.backgroundImage !== 'none' || el.closest(':disabled')) continue
    const [x, y] = [lum(bg), lum(rgba(cs.color))]
    const k = (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05)
    if (k < 2.5) out.push({ kind: 'kaum lesbar', el: name(el), px: Math.round(k * 10) / 10 })
  }
  const rings = els.filter((e) => e.matches('[data-ring]')).map((e) => e.getBoundingClientRect())
  rings.forEach((a, i) => rings.slice(i + 1).forEach((b) => { if (Math.min(a.right, b.right) - Math.max(a.left, b.left) > 1 && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 1) out.push({ kind: 'Ringe überlappen', el: `${Math.round(a.width)} px breit` }) }))
  for (const e of els) if (e.childElementCount === 0 && /[^.]\.\.(\s|$)/.test(e.textContent)) out.push({ kind: 'Doppelter Punkt', el: e.textContent.slice(-60) })
  // Beschriftung breiter als ihr Knopf (overflow visible, fällt oben nicht auf)
  for (const e of els) if (e.matches('button, [role="tab"]') && e.childElementCount === 0 && e.textContent.trim()) { const rg = document.createRange(); rg.selectNodeContents(e); const t = rg.getBoundingClientRect(), k = e.getBoundingClientRect(); if (t.left < k.left - 0.5 || t.right > k.right + 0.5) out.push({ kind: 'Text breiter als Knopf', el: name(e), px: Math.round(t.width - k.width) }) }
  // Text-Überlappung: Textknoten-Rechtecke gegeneinander
  const boxes = []
  const tw = document.createTreeWalker(root, NodeFilter.SHOW_TEXT)
  for (let n = tw.nextNode(); n; n = tw.nextNode()) {
    const t = n.textContent.trim()
    if (!t || !n.parentElement || !vis(n.parentElement) || hiddenAnc(n.parentElement)) continue
    if (n.parentElement.closest('[data-overlay], .absolute.inset-0')) continue
    const rg = document.createRange(); rg.selectNodeContents(n)
    // sichtbaren Teil nehmen: Text in Elementen mit overflow hidden wird am Rand abgeschnitten
    let clip = null
    for (let p = n.parentElement; p && p !== root; p = p.parentElement) if (getComputedStyle(p).overflow !== 'visible') { const r = p.getBoundingClientRect(); clip = clip ? { left: Math.max(clip.left, r.left), top: Math.max(clip.top, r.top), right: Math.min(clip.right, r.right), bottom: Math.min(clip.bottom, r.bottom) } : r }
    const rects = [...rg.getClientRects()].map((q) => clip ? new DOMRect(Math.max(q.left, clip.left), Math.max(q.top, clip.top), Math.min(q.right, clip.right) - Math.max(q.left, clip.left), Math.min(q.bottom, clip.bottom) - Math.max(q.top, clip.top)) : q).filter((q) => q.width > 2 && q.height > 2)
    for (const q of rects) boxes.push({ t: t.slice(0, 30), q, el: n.parentElement })
    // ein Wort/Zahl über mehrere Zeilen zerrissen
    if (rects.length > 1 && !/\s/.test(t) && t.length <= 14 && getComputedStyle(n.parentElement).hyphens !== 'auto') out.push({ kind: 'Wort umgebrochen', el: t })
  }
  // Kopf- und Navigationsleiste liegen fest über dem Inhalt: dort scrollt Text absichtlich darunter
  const fixedOf = (el) => { for (let p = el; p; p = p.parentElement) { const ps = getComputedStyle(p).position; if (ps === 'fixed' || ps === 'sticky') return p } return null }
  for (const bx of boxes) bx.fx = fixedOf(bx.el)
  for (let i = 0; i < boxes.length; i++) for (let j = i + 1; j < boxes.length; j++) {
    const a = boxes[i], b = boxes[j]
    if (a.fx !== b.fx) continue
    if (a.el === b.el || a.el.contains(b.el) || b.el.contains(a.el)) continue
    const ox = Math.min(a.q.right, b.q.right) - Math.max(a.q.left, b.q.left)
    const oy = Math.min(a.q.bottom, b.q.bottom) - Math.max(a.q.top, b.q.top)
    if (ox > 3 && oy > 4) {
      // überdeckt ein Element das andere absichtlich (z. B. Sheet/Overlay)? Dann prüft elementFromPoint
      const cx = Math.max(a.q.left, b.q.left) + ox / 2, cy = Math.max(a.q.top, b.q.top) + oy / 2
      const top = document.elementFromPoint(cx, cy)
      if (top && (a.el.contains(top) || b.el.contains(top) || top.contains(a.el) || top.contains(b.el))) out.push({ kind: 'Text überlappt', el: `${a.t} ⟷ ${b.t}` })
    }
  }
  return out
}

// Regel vom 01.01.2027: Jeder angezeigte Wert einer Seite ist antippbar. Achsen und Skalen (data-scale, Diagramme) sind keine Werte.
const untapped = () => {
  const out = []
  for (const e of document.querySelectorAll('main .num, main dd, main td')) {
    const r = e.getBoundingClientRect()
    if (!r.width || !/\d/.test(e.textContent) || !e.checkVisibility({ visibilityProperty: true })) continue
    if (e.closest('button,a,label,input,[role="button"],[role="radio"],[role="tab"],[data-go],[data-scale],[aria-hidden="true"],.recharts-wrapper,svg') || e.parentElement.closest('.num,dd,td')) continue
    out.push({ kind: 'Wert nicht antippbar', el: `${e.closest('.card,section')?.querySelector('h2,.label')?.textContent ?? ''}: ${e.parentElement.innerText.replace(/\s+/g, ' ').slice(0, 50)}` })
  }
  return out
}

const b = await pw.chromium.launch({ executablePath: process.env.CHROME || undefined })
const report = []
for (const { w, z, nokey } of process.env.ONLY ? [SIZES[+process.env.ONLY]] : SIZES) for (const theme of process.env.COMBO ? [process.env.COMBO] : ['dark', ...((!nokey && COMBOS[w]) || [])]) {
  if (process.env.THEME && process.env.THEME !== theme) continue
  const p = await b.newPage({ viewport: { width: w, height: 900 }, hasTouch: true, isMobile: w < 700, deviceScaleFactor: 1 })
  p.setDefaultTimeout(10000) // ein fehlendes Element soll schnell auffallen, nicht minutenlang warten
  const PC = { list: ['42d', '90d', 's1', 's0', '1y', 'all'].map((id, k) => ({ id, label: id, start_date_local: '2026-01-01T00:00:00', end_date_local: '2026-12-31T00:00:00', watts_per_kg: [850, 330, 255, 205, 175].map((w) => (w * (0.8 + k * 0.05)) / 72), secs: [5, 60, 300, 1200, 3600], watts: [850, 330, 255, 205, 175].map((w, i) => Math.round(w * (0.8 + k * 0.05 - (i === 0 ? 0.05 : 0)))), activity_id: Array(5).fill('a1'), powerModels: [{ type: 'MS_2P', ftp: 1 }, { type: 'FFT_CURVES', criticalPower: 210, wPrime: 15800, ftp: 180 + k * 10 }] })) }
  const PA = { list: ['90d', '1y', 'all'].map((id, k) => ({ id, label: id, distance: [400, 800, 1000, 5000, 10000, 21097.5], values: [92, 195, 250, 1400, 2950, 6600].map((t) => Math.round(t * (1.08 - k * 0.04))), activity_id: Array(6).fill(k ? 'a3' : 'a0') })) }
  const GEAR = [{ id: 'g1', name: 'Laufschuh Langstrecke mit langem Namen', type: 'Shoes', distance: 680000, time: 250000, retired: false }, { id: 'g2', name: 'Rennrad', type: 'Bike', distance: 8200000, retired: false }]
  const SS = [{ types: ['Ride', 'VirtualRide'], ftp: 250, lthr: 165, max_hr: 190 }, { types: ['Run'], threshold_pace: 3.2, lthr: 170, max_hr: 190 }]
  await p.route('https://intervals.icu/**', (r) => { const u = r.request().url(); r.fulfill({ json: /\/activity\/[^/?]+\/streams/.test(u) ? STREAMS(/activity\/([^/?]+)/.exec(u)[1]) : /\/activity\//.test(u) ? DETAIL(/activity\/([^/?]+)/.exec(u)[1]) : u.includes('wellness') ? W : u.includes('activities') ? A : u.includes('power-curves') ? PC : u.includes('pace-curves') ? PA : u.includes('/gear') ? GEAR : u.includes('sport-settings') ? SS : { icu_date_of_birth: '1988-05-01', sex: 'M', icu_weight: 72, height: 1.8 } }) })
  await p.route(/open-meteo/, (r) => r.fulfill({ headers: { 'access-control-allow-origin': '*' }, json: WX }))
  // Update-Blatt: erfundene neue Version mit kurzen und sehr langen Einträgen
  await p.route(/github/, (r) => r.fulfill({ headers: { 'access-control-allow-origin': '*' }, json: { version: 'abcdef1', date: new Date().toISOString(), checksum: 'x', size: 860226, commits: [{ h: 'abcdef123456', p: [], t: ['Kurzer Punkt', 'Backup-Export mit Labor/Impfungen über Teilen-Menü, Morgen-Abruf nach Nachtdienst, Trainingsbelastungsauswertung', 'Zahlen hinter jeder Aussage'] }] } }))
  // VO2max: Einheiten mit sauberem Puls (Zahl und Vergleich); ohne sie setzt der Puls in allen Sekundenwerten aus (Leerstand)
  if (!nokey && theme !== 'window' && theme !== 'light' && !(w === 344 && theme === 'dark')) await p.addInitScript((m) => localStorage.setItem('fh-vo2', JSON.stringify({ state: { m, g: { a0: [312, 1900], a1: [420, 3600] } }, version: 3 })), Object.fromEntries(A.map((a) => [a.id, { hr: 145, x: a.type === 'Run' ? 3.1 : 200 }])))
  await p.addInitScript(([z, combo, nokey, sleeps, feels, place, taps]) => { if (!nokey && !localStorage.getItem('fh-look')) { const t = Date.now() - 864e5, d = new Date(t); localStorage.setItem('fh-look', JSON.stringify({ state: { base: null, last: { t, day: new Date(t - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 10), hrv: 20, rhr: 80, sleep: 20000, recovery: 40, ids: [] } }, version: 1 })) } if (taps) localStorage.setItem('fh-feel', JSON.stringify({ state: taps, version: 1 })); const [theme, bg = 'same', font = 'same'] = combo.split('+'); localStorage.setItem('fh-settings', JSON.stringify({ state: { apiKey: nokey ? '' : 'test', athleteId: '0', manual: { name: 'Alexander' }, textScale: z, theme, bg, font }, version: 1 })); localStorage.setItem('fh-tour-v1', '1'); if (sleeps || z !== 1) localStorage.setItem('fh-health', JSON.stringify({ state: { ...(sleeps ? { sleeps, lastSleep: sleeps.at(-1), hoursAt: Date.now(), hours: Object.fromEntries(Array.from({ length: 30 }, (_, i) => { const st = Array.from({ length: 24 }, (_, h) => (h < 7 || h > 22 ? 0 : 120 + 260 * ((h * 7 + i * 5) % 6))); return [new Date(Date.now() - i * 864e5).toLocaleDateString('sv'), { steps: st, hr: st.map((x, h) => Math.round(66 + x / 120 + ((h * 5 + i * 3) % 7) + (i < 2 && h === 10 ? 26 : 0))) }] })) } : {}), ...(z !== 1 ? { enabled: true, pulseOut: true, pulseAt: Date.now(), pulseError: 'Keine Verbindung, die App versucht es später noch einmal.', lastSync: Date.now(), probe: { flightsClimbed: 90, steps: 200 }, daily: Object.fromEntries(Array.from({ length: 60 }, (_, i) => [new Date(Date.now() - i * 864e5).toISOString().slice(0, 10), { floors: Math.round(9 + 6 * Math.sin(i)), steps: 9000 }])) } : {}) }, version: 1 })); localStorage.setItem('fh-extras', JSON.stringify({ state: { briefSeen: new Date().toLocaleDateString('sv'), place }, version: 2 })); localStorage.setItem('fh-journal', JSON.stringify({ state: { entries: feels }, version: 1 })) }, [z, theme, nokey, w === 360 ? null : SLEEPS, FEELS(w !== 390), w === 360 ? null : { name: 'Bad Neuenahr-Ahrweiler, Rheinland-Pfalz', lat: 50.54, lon: 7.11 }, w === 360 ? null : TAPS(w !== 390)])
  if (process.env.PERF) {
    for (const r of await perf(p, URL0, TABS)) {
      console.log(`${r.bad ? '✗' : '✓'} ${r.where.padEnd(10)} ${r.kind.padEnd(24)} ${String(r.val).padStart(5)} ${r.unit.padEnd(2)} (höchstens ${r.max})`)
      if (r.bad) report.push({ w, z, theme, where: r.where, kind: 'läuft nicht flüssig', el: `${r.kind} ${r.val} ${r.unit}` })
    }
    await p.close()
    continue
  }
  console.log("▶", w, z, theme, nokey ? "ohne Key" : ""); await p.goto(URL0); await p.waitForTimeout(2000)
  // alle kleinen i der sichtbaren Seite bzw. des offenen Blatts umschalten
  const toggleInfo = (on) => p.evaluate((on) => { const root = document.querySelector('[role="dialog"]:not([aria-hidden="true"])') || document; const l = [...root.querySelectorAll(`[data-i][aria-expanded="${!on}"]`)].filter((e) => e.checkVisibility({ visibilityProperty: true })); l.forEach((e) => e.click()); return l.length }, on)
  const check = async (where) => {
    await pass(where)
    const n = await toggleInfo(true)
    if (!n) return
    await pass(`${where} › i offen`)
    if ((await toggleInfo(false)) !== n) report.push({ w, z, theme, where, kind: 'Erklärung öffnet sich nicht', el: `${n} i` })
  }
  const pass = async (where) => {
    await p.waitForTimeout(700)
    // ganze Seite durchlaufen, damit verzögert gerenderte Abschnitte geprüft werden
    for (let y = 0; y < 8; y++) {
      const issues = await p.evaluate(audit)
      for (const i of issues) report.push({ w, z, theme, where, ...i })
      const more = await p.evaluate(() => { const s = [...document.querySelectorAll('main, [role="dialog"] *')].find((e) => e.scrollHeight > e.clientHeight + 10 && getComputedStyle(e).overflowY !== 'visible') || document.scrollingElement; const before = s.scrollTop; s.scrollBy(0, innerHeight * 0.85); return s.scrollTop !== before })
      if (!more) break
      await p.waitForTimeout(250)
    }
    await p.evaluate(() => { document.querySelectorAll('*').forEach((e) => { if (e.scrollTop) e.scrollTop = 0 }) })
    if (!(await p.locator('[role="dialog"]').count())) for (const i of await p.evaluate(untapped)) report.push({ w, z, theme, where, ...i })
  }
  // jede Zeile unter „Mehr dazu“ öffnen und das Blatt prüfen
  const checkMore = async (where) => {
    const rows = p.locator('[data-more]:visible')
    for (let i = 0, n = await rows.count(); i < n; i++) {
      const id = await rows.nth(i).getAttribute('data-more')
      const ok = await rows.nth(i).click({ timeout: 3000 }).then(() => p.locator('[role="dialog"]').first().waitFor({ timeout: 3000 })).then(() => true).catch(() => false)
      if (!ok) { report.push({ w, z, theme, where: `${where} › ${id}`, kind: 'Blatt öffnet nicht', el: id }); continue }
      await check(`${where} › ${id}`)
      // längster Zeitraum (1 Jahr) hat andere Beschriftungen
      for (const g of await p.locator('[role="dialog"]').first().getByRole('radiogroup', { name: 'Zeitraum', exact: true }).all()) {
        await g.getByRole('radio').last().click({ timeout: 3000 }).catch(() => {})
        await p.waitForTimeout(300)
        await check(`${where} › ${id} › lang`)
      }
      await p.keyboard.press('Escape')
      await p.locator('[role="dialog"]').first().waitFor({ state: 'detached', timeout: 3000 }).catch(() => report.push({ w, z, theme, where: `${where} › ${id}`, kind: 'Blatt schließt nicht', el: id }))
    }
  }
  // Trainings- und Wertanalyse: jeden Unterreiter prüfen, in „Werte“ zusätzlich jede Zeile aufgeklappt
  const checkSheet = async (where, loc, views) => {
    if (!(await loc.count())) return report.push({ w, z, theme, where, kind: 'Analyse nicht erreichbar', el: where })
    await loc.first().click()
    const dlg = p.locator('[role="dialog"]').first()
    await dlg.waitFor({ timeout: 3000 }).catch(() => {})
    if (!views.length) await check(where)
    for (const v of views) {
      await dlg.getByRole('tab', { name: v, exact: true }).click({ timeout: 3000 }).catch(() => report.push({ w, z, theme, where, kind: 'Unterreiter fehlt', el: v }))
      await check(`${where} › ${v}`)
      // jeder Zeitraum im Verlauf: Zahlen, Achse und Hinweis dürfen sich nirgends überlagern
      const spans = v === 'Verlauf' ? await dlg.getByRole('radiogroup', { name: 'Zeitraum' }).getByRole('radio').all() : []
      for (const r of spans) { await r.click(); await p.waitForTimeout(120); for (const x of await p.evaluate(audit)) report.push({ w, z, theme, where: `${where} › ${v} › ${await r.textContent()}`, ...x }) }
      const rows = dlg.locator('[data-value]')
      for (let i = 0, n = await rows.count(); i < n; i++) {
        await rows.nth(i).click()
        for (const x of await p.evaluate(audit)) report.push({ w, z, theme, where: `${where} › ${v} › Zeile ${i + 1}`, ...x })
      }
    }
    await p.keyboard.press('Escape')
    await dlg.waitFor({ state: 'detached', timeout: 3000 }).catch(() => {})
  }
  // Werte mit eigener Themenseite: jede einmal öffnen und prüfen, egal auf welcher Seite sie zuerst vorkommt
  const opened = new Set()
  const checkTopics = async (where) => {
    for (const k of await p.locator('[data-go]:visible').evaluateAll((l) => [...new Set(l.map((e) => e.dataset.go))])) {
      if (!k || opened.has(k)) continue
      opened.add(k)
      const e = p.locator(`[data-go="${k}"]:visible`).first()
      await e.evaluate((x) => x.scrollIntoView({ block: 'center' }))
      // Karten mit eigenem Inhalt öffnen über den Pfeil im Kopf
      const arrow = e.getByRole('button', { name: /: alles dazu$/ })
      await ((await arrow.count()) ? arrow.first() : e).click({ timeout: 3000 }).catch(() => {})
      if (!(await p.locator('[role="dialog"]').first().waitFor({ timeout: 3000 }).then(() => true).catch(() => false))) { report.push({ w, z, theme, where, kind: 'Wert öffnet nichts', el: k }); continue }
      await check(`${where} › alles zu ${k}`)
      await p.keyboard.press('Escape')
      await p.locator('[role="dialog"]').first().waitFor({ state: 'detached', timeout: 3000 }).catch(() => report.push({ w, z, theme, where, kind: 'Blatt schließt nicht', el: k }))
    }
  }
  const checkAnalyses = async (t) => {
    const seen = new Set()
    if (t === 'Training') for (const k of ['Ride', 'Run', 'WeightTraining']) await checkSheet(`Einheit ${k}`, p.locator(`[data-workout="${k}"]:visible`), ['Analyse', 'Verlauf', 'Vergleich', 'Werte'])
    const l = p.locator('[data-analysis]:visible')
    for (let i = 0, n = await l.count(); i < n; i++) {
      const k = await l.nth(i).getAttribute('data-analysis')
      if (seen.has(k)) continue
      seen.add(k)
      await checkSheet(`Wert ${k}`, p.locator(`[data-analysis="${k}"]:visible`), ['Analyse', 'Verlauf', 'Muster'])
    }
    // Jahressummen: Rad, Laufen und Schritte nacheinander auf der Karte
    const way = p.locator('[data-journey]:visible')
    // Anfang Januar ist das neue Jahr noch leer: dann das Vorjahr prüfen
    if (t === 'Bericht › Dein Jahr' && (await way.count()) !== 3) { await p.getByRole('radiogroup', { name: 'Jahr', exact: true }).first().getByRole('radio').nth(-2).click({ timeout: 3000 }).catch(() => {}); await p.waitForTimeout(600) }
    if (t === 'Bericht › Dein Jahr' && (await way.count()) !== 3) report.push({ w, z, theme, where: t, kind: 'Jahressummen fehlen', el: t })
    for (let i = 0, n = await way.count(); i < n; i++) {
      await way.nth(i).click()
      // Symbol auf der Karte antippen: der Fakt darf nichts sprengen
      const cv = p.locator('[data-way]:visible')
      await p.locator('[data-way][data-spots]:visible').waitFor({ timeout: 5000 }).catch(() => {})
      const [x, y] = ((await cv.getAttribute('data-spots')) || '').split(' ')[0].split(',').map(Number)
      // Symbole stehen in den Maßen der Karte; bei größerer Schrift ist die Seite vergrößert
      const k = await cv.evaluate((e) => e.getBoundingClientRect().width / e.clientWidth)
      if (y) await cv.click({ position: { x: x * k, y: y * k } })
      await p.locator('[data-sight]:visible').waitFor({ timeout: 2000 }).catch(() => {})
      if (!y || !(await p.locator('[data-sight]:visible').count())) report.push({ w, z, theme, where: `${t} › Jahr ${i + 1}`, kind: 'Sehenswürdigkeit fehlt', el: 'Karte' })
      for (const x of await p.evaluate(audit)) report.push({ w, z, theme, where: `${t} › Jahr ${i + 1}`, ...x })
    }
    if (await p.locator('[data-kcal]:visible').count()) await checkSheet('Kalorien', p.locator('[data-kcal]:visible'), [])
    // Rang: Blatt mit dem nächsten Schritt
    if (t === 'Fitness' && !nokey) {
      const rang = p.locator('button[aria-label^="Rang "]:visible')
      if (process.env.SHOT && await rang.count()) { await rang.first().click(); await p.waitForTimeout(1200); await p.getByText(/^Das fehlt bis|hat den größten Hebel/).first().scrollIntoViewIfNeeded().catch(() => {}); await p.screenshot({ path: `${process.env.SHOT}/rang-${w}-${theme.split('+')[0]}.png` }); await p.keyboard.press('Escape'); await p.waitForTimeout(400) }
      await checkSheet('Rang', rang, [])
    }
    // Wissenskarte: Blatt mit Quelle öffnen (auf jeder Seite außer Startseite, Bericht und Coach Pflicht)
    if (!/^(Heute|Bericht|Coach)/.test(t)) await checkSheet(`Wissen ${t}`, p.locator('[data-fact]:visible'), [])
    const inf = p.locator('[data-info]:visible')
    for (let i = 0, n = await inf.count(); i < n; i++) await checkSheet(`Erklärung ${await inf.nth(i).getAttribute('data-info')}`, inf.nth(i), [])
  }
  // Morgen-Abfrage um 9 Uhr: Gefühl, wenige Fragen (eine davon aus dem Gespräch mit dem Coach), dann die Werte; danach kommt sie nicht wieder
  const morning = async () => {
    const bad = (el) => report.push({ w, z, theme, where: 'Morgen-Abfrage', kind: 'Morgen-Abfrage', el })
    const look = async (n) => { await p.waitForTimeout(600); for (const x of await p.evaluate(audit)) report.push({ w, z, theme, where: `Morgen-Abfrage › ${n}`, ...x }); if (process.env.SHOT) await p.screenshot({ path: `${process.env.SHOT}/morgen-${n}-${w}${z !== 1 ? 'x' + z : ''}-${theme.split('+')[0]}.png` }) }
    await p.addInitScript(() => {
      if (sessionStorage.getItem('morgen')) return
      sessionStorage.setItem('morgen', '1')
      const set = (k, f) => { const o = JSON.parse(localStorage.getItem(k) ?? '{"state":{},"version":1}'); f(o.state); localStorage.setItem(k, JSON.stringify(o)) }
      set('fh-extras', (s) => { s.briefSeen = '' })
      const today = new Date().toLocaleDateString('sv')
      set('fh-feel', (s) => { for (const k of ['log', 'answers']) s[k] = (s[k] ?? []).filter((x) => new Date(x.t).toLocaleDateString('sv') !== today) })
      set('fh-journal', (s) => { if (s.entries) delete s.entries[today] })
      set('fh-coach', (s) => { s.chat = [{ t: Date.now() - 864e5, by: 'you', text: 'Warum schlafe ich so schlecht?' }] })
    })
    const at = new Date(); at.setHours(9, 0, 0, 0)
    await p.clock.install({ time: at })
    await p.goto(URL0)
    const dlg = p.getByRole('dialog', { name: /^Guten Morgen/ })
    await dlg.waitFor({ timeout: 15000 }).catch(() => bad('geht nicht von selbst auf'))
    await look('gefuehl')
    await dlg.locator('[data-feel-pick="good"]').click({ timeout: 5000 }).catch(() => bad('Gefühl fehlt'))
    const q = dlg.locator('[data-quiz-q]')
    await q.first().waitFor({ timeout: 5000 }).catch(() => bad('Fragen fehlen'))
    await look('fragen')
    const n = await q.count()
    if (n < 9 || n > 16) bad(`${n} Fragen`)
    if (!(await dlg.getByText('zuletzt beim Coach').count())) bad('Thema aus dem Gespräch fehlt')
    if (!(await p.evaluate(() => document.documentElement.hasAttribute('data-veil')))) bad('Werte dahinter lesbar')
    await dlg.getByRole('button', { name: 'Ja', exact: true }).first().click({ timeout: 5000 }).catch(() => bad('Ja fehlt'))
    await look('beantwortet')
    await dlg.locator('[data-quiz-done]').scrollIntoViewIfNeeded().catch(() => {}); await look('ende')
    await dlg.locator('[data-quiz-done]').click({ timeout: 5000 }).catch(() => bad('Fertig fehlt'))
    await dlg.getByText('Bereitschaft').first().waitFor({ timeout: 5000 }).catch(() => bad('Werte fehlen danach'))
    await look('werte')
    const e = await p.evaluate(() => JSON.parse(localStorage.getItem('fh-journal'))?.state.entries[new Date().toLocaleDateString('sv')])
    if (!e?.shown?.length || Object.values(e.asked).join() !== '1') bad('Antwort nicht gespeichert')
  }
  // SEITEN=Ordner: nur Bilder jeder Seite in voller Länge und ob jeder Wert antippbar ist
  if (process.env.SEITEN) {
    await p.setViewportSize({ width: w, height: +process.env.HOCH || 2400 })
    for (const t of TABS) {
      if (t === 'Bericht') await p.getByRole('tab', { name: 'Fitness', exact: true }).first().click()
      await p.getByRole('tab', { name: t, exact: true }).first().click()
      for (const s of SUBS[t] ?? ['']) {
        if (s) await p.getByRole('tab', { name: s, exact: true }).first().click().catch(() => {})
        await p.waitForTimeout(1500)
        for (const i of await p.evaluate(untapped)) report.push({ w, z, theme, where: `${t} ${s}`, ...i })
        await p.screenshot({ path: `${process.env.SEITEN}/${t}${s && '-' + s.replace(/\W/g, '')}-${theme.split('+')[0]}.jpg`, type: 'jpeg', quality: 70 })
      }
    }
    await p.close(); continue
  }
  if (process.env.TAB === 'Morgen') { await morning(); await p.close(); continue }
  for (const t of TABS) {
    if (t === 'Bericht') await p.getByRole('tab', { name: 'Fitness', exact: true }).first().click({ timeout: 5000 }).catch(() => {})
    await p.getByRole('tab', { name: t, exact: true }).first().click({ timeout: 5000 }).catch(() => report.push({ w, z, theme, where: t, kind: 'Reiter fehlt', el: t }))
    // sechs Reiter: jeder groß genug zum Tippen
    for (const q of await p.locator('nav [role="tab"]').evaluateAll((l) => l.map((e) => e.getBoundingClientRect()).map((r) => [r.width, r.height]))) if (q[0] < (w < 344 ? 40 : 44) || q[1] < 48) report.push({ w, z, theme, where: t, kind: 'Reiter zu schmal', el: `${Math.round(q[0])} × ${Math.round(q[1])}` })
    console.log("  ", t); await check(t)
    // Übersicht: die wichtigen Werte stehen da; verlegte Karten stehen auf ihrer Seite
    if (t === 'Heute' && !nokey) for (const k of ['hero', 'coach', 'steps', 'hrv', 'rhr', 'weight', 'points', 'form', 'energy', 'kcal', 'week', 'training']) if (!(await p.locator(`[data-item="${k}"] > *`).count())) report.push({ w, z, theme, where: t, kind: 'Kachel fehlt', el: k })
    for (const [k, on] of [['outdoor', 'Training'], ['yearago', 'Training'], ['look', 'Bericht']]) if (t === on && !nokey && !(await p.locator(`[data-${k}]:visible`).count())) report.push({ w, z, theme, where: t, kind: 'Karte fehlt', el: k })
    if (t === 'Heute' && !nokey) {
      const bad = (el) => report.push({ w, z, theme, where: t, kind: 'Kacheln bearbeiten', el })
      const home = () => p.evaluate(() => JSON.parse(localStorage.getItem('fh-home'))?.state.widgets ?? [])
      await p.getByRole('button', { name: 'Startseite bearbeiten' }).click(); await p.waitForTimeout(400)
      await pass(`${t} › Bearbeiten`)
      if (process.env.SHOT) await p.screenshot({ path: `${process.env.SHOT}/bearbeiten-${w}${z !== 1 ? 'x' + z : ''}-${theme.split('+')[0]}.png` })
      // am Griff auf eine andere Kachel ziehen: sie landet an deren Platz, die Kachel selbst klebt dabei am Zeiger
      const grip = (n) => p.getByRole('button', { name: `${n} verschieben`, exact: true })
      await grip('HRV').evaluate((e) => e.scrollIntoView({ block: 'center' })); await p.waitForTimeout(200)
      const mid = (r) => [r.x + r.width / 2, r.y + r.height / 2]
      const [x0, y0] = mid(await grip('HRV').boundingBox()), [x1, y1] = mid(await grip('Gewicht').boundingBox())
      await p.mouse.move(x0, y0); await p.mouse.down()
      for (let i = 1; i <= 10; i++) { await p.mouse.move(x0 + ((x1 - x0) * i) / 10, y0 + ((y1 - y0) * i) / 10); await p.waitForTimeout(40) }
      await p.waitForTimeout(350)
      const [gx, gy] = mid(await grip('HRV').boundingBox())
      if (Math.hypot(gx - x1, gy - y1) > 12) bad(`Kachel folgt nicht dem Finger (${Math.round(gx - x1)}, ${Math.round(gy - y1)})`)
      if (process.env.SHOT) await p.screenshot({ path: `${process.env.SHOT}/ziehen-${w}${z !== 1 ? 'x' + z : ''}-${theme.split('+')[0]}.png` })
      await p.mouse.up(); await p.waitForTimeout(300)
      const ids = (await home()).map((x) => x.id)
      if (ids.indexOf('hrv') < ids.indexOf('weight') - 1 || ids.indexOf('hrv') < ids.indexOf('rhr')) bad(`Verschieben wirkt nicht: ${ids.join(' ')}`)
      await grip('HRV').press('ArrowUp')
      if ((await home()).findIndex((x) => x.id === 'hrv') !== ids.indexOf('hrv') - 1) bad('Verschieben mit der Tastatur wirkt nicht')
      await p.getByRole('button', { name: 'Gewicht breiter machen' }).click()
      if ((await home()).find((x) => x.id === 'weight')?.size !== 'full') bad('Breite ändert sich nicht')
      await p.getByRole('button', { name: 'Gewicht entfernen' }).click()
      if ((await home()).some((x) => x.id === 'weight')) bad('Entfernen wirkt nicht')
      // Kachelauswahl: jede Kachel gezeichnet, antippen fügt sie hinzu
      await p.getByRole('button', { name: 'Kacheln und Stil' }).click(); await p.waitForTimeout(600)
      for (const x of await p.evaluate(audit)) report.push({ w, z, theme, where: `${t} › Kachelauswahl`, ...x })
      if (process.env.SHOT) await p.screenshot({ path: `${process.env.SHOT}/auswahl-${w}${z !== 1 ? 'x' + z : ''}-${theme.split('+')[0]}.png` })
      for (const n of ['Gewicht', 'Dein Gefühl', 'Frag deine Daten']) await p.getByRole('button', { name: `${n} hinzufügen`, exact: true }).click().catch(() => bad(`${n} fehlt in der Auswahl`))
      await p.keyboard.press('Escape'); await p.waitForTimeout(400); await p.getByRole('button', { name: 'Bearbeiten beenden' }).click(); await p.waitForTimeout(400)
      // Frag deine Daten: Summe, Rangliste, Balken und nicht verstandenes Wort
      const card = p.locator('[data-item="ask"]')
      for (const [q, ok] of [['Wie viele Kilometer bin ich dieses Jahr Rad gefahren?', true], ['Was waren meine längsten Fahrten?', true], ['In welchem Monat bin ich am meisten gelaufen?', true], ['Wie viel bin ich an Weihnachten gefahren?', false]]) {
        await card.getByRole('textbox').fill(q, { timeout: 3000 }).catch(() => {})
        await card.getByRole('button', { name: 'Antwort zeigen' }).click({ timeout: 3000 }).catch(() => {})
        const live = card.locator('[aria-live]')
        if (!(await live.count()) || !!(await live.getByRole('button', { name: /^Ohne/ }).count()) === ok) report.push({ w, z, theme, where: t, kind: 'Frage falsch beantwortet', el: q })
        for (const x of await p.evaluate(audit)) report.push({ w, z, theme, where: `${t} › ${q}`, ...x })
      }
    }
    // Gefühl: zweimal tippen gibt zwei Einträge, danach ist kein Knopf mehr markiert, Löschen entfernt genau einen
    if (t === 'Heute' && !nokey) {
      const card = p.locator('[data-feel]:visible').first(), rows = () => p.evaluate(() => JSON.parse(localStorage.getItem('fh-feel'))?.state.log.length ?? 0)
      const bad = (el) => report.push({ w, z, theme, where: t, kind: 'Gefühl tippen', el })
      const shotHome = async (n, scroll = true) => { if (!process.env.SHOT) return; if (scroll) await card.evaluate((e) => e.scrollIntoView({ block: 'center' })); await p.screenshot({ path: `${process.env.SHOT}/${n}-${w}${z !== 1 ? 'x' + z : ''}-${theme.split('+')[0]}.png` }) }
      const n0 = await rows()
      await card.locator('[data-feel-pick="tired"]').click()
      if (!(await card.getByRole('status').innerText()).includes('gespeichert')) bad('keine Bestätigung')
      for (const x of await p.evaluate(audit)) report.push({ w, z, theme, where: `${t} › Gefühl getippt`, ...x })
      await card.locator('[data-feel-pick="good"]').click()
      if ((await rows()) !== n0 + 2) bad('zwei Tipps, nicht zwei Einträge')
      await p.waitForTimeout(2900)
      if (await card.locator('[data-feel-pick][aria-pressed="true"]').count()) bad('Auswahl bleibt markiert')
      await card.getByRole('button', { name: /löschen$/ }).first().click()
      if ((await rows()) !== n0 + 1) bad('Löschen wirkt nicht')
      // Frage nach dem Abend: ein Tipp speichert, Ändern holt die Auswahl zurück
      const ask = card.locator('[data-evening]'), got = () => p.evaluate(() => JSON.parse(localStorage.getItem('fh-journal'))?.state.entries[new Date().toLocaleDateString('sv')] ?? {})
      if (!(await ask.count())) bad('Frage nach dem Abend fehlt')
      else {
        await shotHome('frage')
        await ask.nth(1).click()
        const e = await got()
        if (!e.evening || !e.alcohol || e.lateMeal) bad('Abend nicht gespeichert')
        for (const x of await p.evaluate(audit)) report.push({ w, z, theme, where: `${t} › Abend beantwortet`, ...x })
        await shotHome('antwort')
        await card.getByRole('button', { name: 'Ändern', exact: true }).click(); await ask.nth(2).click()
        if (!(await got()).lateMeal || (await got()).alcohol) bad('Ändern wirkt nicht')
      }
      await check(`${t} › Gefühl`)
    }
    // Dienste im Vergleich: jede Zeile aufgeklappt prüfen
    const duty = p.locator('[data-duty]:visible')
    if (t === 'Erholung' && !nokey && !(await duty.count())) report.push({ w, z, theme, where: t, kind: 'Dienstvergleich fehlt', el: t })
    for (let i = 0, n = await duty.count(); i < n; i++) {
      await duty.nth(i).click()
      for (const x of await p.evaluate(audit)) report.push({ w, z, theme, where: `${t} › Dienst ${i + 1}`, ...x })
    }
    // Energiekurve und Dauertempo müssen gezeichnet sein
    if (t === 'Erholung' && !nokey && !(await p.locator('[data-energy] svg').count())) report.push({ w, z, theme, where: t, kind: 'Karte fehlt', el: 'Energie im Tagesverlauf' })
    await checkMore(t); if (!nokey) { await checkAnalyses(t); await checkTopics(t) }
    // Bericht: jede Aussage aufgeklappt prüfen
    if (t === 'Bericht' && !nokey) {
      const rows = p.locator('[data-value]:visible')
      const n = await rows.count()
      if (!n) report.push({ w, z, theme, where: t, kind: 'Bericht ohne Aussagen', el: t })
      for (let i = 0; i < n; i++) {
        await rows.nth(i).click()
        for (const x of await p.evaluate(audit)) report.push({ w, z, theme, where: `${t} › Zeile ${i + 1}`, ...x })
      }
      if (await p.getByText('Frag deine Daten').filter({ visible: true }).count()) report.push({ w, z, theme, where: t, kind: 'Frage-Karte steht noch da', el: 'Frag deine Daten' })
    }
    if (t === 'Fitness' && !nokey) {
      const s = p.locator('[data-whatif]:visible input[type="range"]').first()
      if (!(await s.count())) report.push({ w, z, theme, where: t, kind: 'Karte fehlt', el: 'Was wäre, wenn' })
      else for (const k of ['Home', 'End']) { await s.press(k); for (const x of await p.evaluate(audit)) report.push({ w, z, theme, where: `${t} › Was wäre, wenn ${k}`, ...x }) }
    }
    for (const s of SUBS[t] ?? []) {
      const ok = await p.getByRole('tab', { name: s, exact: true }).first().click({ timeout: 1500 }).then(() => true).catch(() => false)
      if (!ok && !nokey) report.push({ w, z, theme, where: t, kind: 'Unterreiter fehlt', el: s })
      if (ok && s !== SUBS[t][0]) { await check(`${t} › ${s}`); await checkMore(`${t} › ${s}`); if (!nokey) await checkTopics(`${t} › ${s}`) }
      if (ok && s === 'Dein Jahr' && !nokey) await checkAnalyses(`${t} › ${s}`)
      // Über dich: jede Zeile und jeden Dienst antippen
      if (ok && s === 'Über dich' && !nokey) {
        const see = async (k) => { for (const x of await p.evaluate(audit)) report.push({ w, z, theme, where: `${t} › ${s} › ${k}`, ...x }) }
        for (const loc of [p.locator('main [data-value]:visible'), p.getByRole('radiogroup', { name: 'Dienst' }).getByRole('radio')]) for (let i = 0, n = await loc.count(); i < n; i++) { await loc.nth(i).click(); await see(i + 1) }
      }
      // Stabi-Ablauf: jede Übung einmal zeigen, dann der Abschluss
      if (ok && s === 'Kraft') {
        for (const f of ['Knie', 'Hüfte', 'Schulter']) {
          await p.getByRole('radio', { name: f, exact: true }).first().click({ timeout: 3000 }).catch(() => report.push({ w, z, theme, where: t, kind: 'Schwerpunkt fehlt', el: f }))
          const rows = p.locator('main li button[aria-expanded="false"]:visible')
          while (await rows.count()) await rows.first().click()
          await check(`${t} › ${s} › ${f}`)
          await p.getByRole('button', { name: '15 Minuten starten' }).click({ timeout: 3000 }).catch(() => report.push({ w, z, theme, where: t, kind: 'Stabi startet nicht', el: f }))
          const dlg = p.getByRole('dialog', { name: 'Stabi-Routine' })
          for (let i = 0; i < 19 && (await dlg.count()); i++) {
            for (const x of await dlg.evaluate(audit)) report.push({ w, z, theme, where: `Stabi › ${f} ${i + 1}`, ...x })
            const next = dlg.getByRole('button', { name: 'Nächste Übung' })
            if (await next.count()) await next.click()
          }
          await p.keyboard.press('Escape')
        }
      }
    }
  }
  // Schlaf an einem Tag mit Nachtdienst: statt „Heute Nacht“ steht dort der Fahrplan
  if (!nokey && TABS.includes('Schlaf')) {
    await p.goto(URL0.replace(/\?.*|$/, '?shifts=night')); await p.waitForTimeout(1500)
    await p.getByRole('tab', { name: 'Schlaf', exact: true }).first().click()
    await check('Schlaf › Nachtdienst')
    if (!(await p.locator('[data-nightroute]').count())) report.push({ w, z, theme, where: 'Schlaf', kind: 'Karte fehlt', el: 'Fahrplan für die Nacht' })
  }
  // Reiter Plan: jeder Tag aufgeklappt; danach die Coach-Seite mit allen Bereichen und einem echten Gespräch
  if (!nokey && (!process.env.TAB || process.env.TAB === 'Coach')) {
    const bad = (kind, el) => report.push({ w, z, theme, where: 'Coach', kind, el })
    const shot = async (n) => { if (process.env.SHOT) await p.screenshot({ path: `${process.env.SHOT}/${n}-${w}${z !== 1 ? 'x' + z : ''}-${theme.split('+')[0]}.png` }) }
    const audited = async (where) => { for (const x of await p.evaluate(audit)) report.push({ w, z, theme, where: `Coach › ${where}`, ...x }) }
    await p.goto(URL0); await p.waitForTimeout(2000)
    await shot('start')
    // Plus unten rechts: Menü prüfen, von dort zum Gespräch und zurück auf die Startseite
    await p.getByRole('button', { name: 'Coach fragen oder eintragen' }).click().catch(() => bad('Plus nicht erreichbar', 'Start')); await p.waitForTimeout(600); await shot('plus'); await audited('Plus-Menü')
    await p.getByRole('dialog').getByRole('button', { name: /^Coach fragen/ }).click().catch(() => bad('Coach fehlt im Plus', 'Start')); await p.waitForTimeout(700); await shot('plus-coach')
    if (!(await p.getByRole('dialog', { name: 'Coach' }).isVisible())) bad('Plus öffnet den Coach nicht', 'Start')
    await p.keyboard.press('Escape'); await p.waitForTimeout(600)
    if (await p.getByRole('dialog').count()) bad('Zurück schließt den Coach nicht', 'Start')
    await p.locator('[data-coach]:visible').first().evaluate((e) => e.scrollIntoView({ block: 'center' })).catch(() => {}); await shot('start-tag')
    await p.locator('[data-coach]:visible').first().click().catch(() => bad('Coach nicht erreichbar', 'Wochenplan'))
    await p.waitForTimeout(600); await shot('coach'); await check('Coach › Wochenplan')
    // krank und wieder gesund: dieselbe Phase wie auf der Startseite, der Plan macht so lange Pause
    const phaseNow = () => p.evaluate(() => JSON.parse(localStorage.getItem('fh-extras'))?.state.phase?.kind ?? null)
    for (const [k, off] of [['sick', true], ['injured', false], ['vacation', true], ['stress', false], ['travel', false]]) {
      if (!(await p.locator(`[data-phase-set="${k}"]`).count())) await p.locator('[data-phase-open]').click().catch(() => bad('Phase lässt sich nicht öffnen', k))
      await p.locator(`[data-phase-set="${k}"]`).click().catch(() => bad('Phase fehlt', k)); await p.waitForTimeout(500)
      if ((await phaseNow()) !== k || (off && await p.locator('[data-calendar] [data-state="planned"]').count())) bad('Phase wirkt nicht', k)
      await audited(k); await shot(`phase-${k}`)
      if (k === 'vacation') { await p.locator('[data-calendar]').evaluate((e) => e.closest('section').scrollIntoView()); await p.waitForTimeout(200); await shot('urlaub-kalender') }
      await p.locator('[data-phase-end]').click().catch(() => bad('Phase lässt sich nicht beenden', k)); await p.waitForTimeout(400)
      if ((await phaseNow()) !== null) bad('Phase endet nicht', k)
    }
    const page = p.locator('[data-plan]'), plan = page.locator('[data-daypanel]'), cal = page.locator('[data-calendar]')
    // Becken und Fuß: Zeile im Kalender, Übungsseite mit und ohne Hilfsmittel, Ablauf, Abschluss
    const row = p.locator('button[data-stabrow]:visible').first()
    if (!(await row.count())) bad('Stabi-Zeile fehlt', 'Kalender')
    else {
      await row.scrollIntoViewIfNeeded(); await shot('stab-kalender'); await row.click(); await p.waitForTimeout(700); await shot('stab')
      const page = p.locator('[data-stabpage]')
      const look = async (k) => { for (const x of await page.evaluate(audit)) report.push({ w, z, theme, where: `Übungsseite › ${k}`, ...x }) }
      await look('auf')
      await page.locator('[data-i]').first().click(); await p.waitForTimeout(300); await look('Erklärung'); await shot('stab-i'); await page.locator('[data-i]').first().click()
      for (const k of ['Balance-Kissen', 'Bänder', 'Yoga-Klötze']) await page.getByRole('button', { name: k, exact: true }).click().catch(() => bad('Hilfsmittel fehlt', k))
      await page.locator('h3').last().scrollIntoViewIfNeeded(); await p.waitForTimeout(300); await look('mit Hilfsmitteln'); await shot('stab-kit')
      await page.getByRole('button', { name: '15 Minuten starten' }).click().catch(() => bad('Startet nicht', 'Übungsseite'))
      const run = p.getByRole('dialog', { name: 'Stabi-Routine' })
      for (let i = 0; i < 20 && (await run.getByRole('button', { name: 'Nächste Übung' }).count()); i++) {
        for (const x of await run.evaluate(audit)) report.push({ w, z, theme, where: `Becken und Fuß › ${i + 1}`, ...x })
        if (i === 3) await shot('stab-lauf')
        await run.getByRole('button', { name: 'Nächste Übung' }).click()
      }
      for (const x of await run.evaluate(audit)) report.push({ w, z, theme, where: 'Becken und Fuß › Ende', ...x })
      await shot('stab-ende')
      await p.keyboard.press('Escape'); await p.waitForTimeout(500)
      if (await page.count()) { await p.keyboard.press('Escape'); await p.waitForTimeout(500) }
    }
    // geplante Kraft: dieselbe Seite mit Sätzen
    const power = p.locator('[data-day][data-state="planned"][aria-label*="Kraft"]:visible').first()
    if (await power.count()) {
      if ((await power.getAttribute('aria-expanded')) !== 'true') await power.click()
      await p.locator('[data-moves]').first().click().catch(() => bad('Übungen fehlen', 'Kraft')); await p.waitForTimeout(600); await shot('kraft')
      for (const x of await p.evaluate(audit)) report.push({ w, z, theme, where: 'Übungsseite › Kraft', ...x })
      await p.keyboard.press('Escape'); await p.waitForTimeout(500); await shot('kraft-tag')
      await power.click()
    }
    // Nachfrage des Coaches mit allen Themen, Schmerz bis zur Körperfigur
    await page.locator('[data-feel-more]').click().catch(() => bad('Themen fehlen', 'Schmerzen, Stress'))
    await p.waitForTimeout(250); await audited('Themen')
    await page.locator('[data-topic="pain"]').click(); await page.locator('[data-answer="2"]').last().click(); await p.waitForTimeout(150); await audited('Schmerz')
    if (!(await page.locator('[data-body]').count())) bad('Körperfigur fehlt', 'Schmerz')
    await shot('schmerz')
    await page.locator('[data-feel-more]').click()
    await cal.evaluate((e) => e.closest('section').scrollIntoView()); await p.waitForTimeout(300); await shot('woche')
    // Monat: jeder Tag ein Feld, auch der Vormonat
    const view = async (t) => { await cal.locator('xpath=ancestor::section').getByRole('radio', { name: t, exact: true }).click(); await p.waitForTimeout(250) }
    await view('Monat'); await audited('Monat'); await shot('monat')
    const back = cal.getByRole('button', { name: 'Monat zurück' })
    if (await back.isEnabled()) { await back.click(); await p.waitForTimeout(250); await audited('Vormonat'); if (await cal.locator('[data-day]').count() < 28) bad('Monat unvollständig', 'Vormonat'); await cal.locator('[data-state="done"]').first().click().catch(() => bad('keine erledigte Einheit', 'Vormonat')); await p.waitForTimeout(250); await audited('Vormonat, Tag'); await shot('vormonat') }
    await view('Woche')
    // diese und nächste Woche: jeden Tag öffnen
    const today = await p.evaluate(() => new Date().toLocaleDateString('sv'))
    const rows = cal.locator('[data-day]'), list = []
    const next = cal.getByRole('button', { name: 'Woche vor' })
    for (let k = 0; k < 2; k++) {
      if (await rows.count() !== 7) bad('Woche hat nicht sieben Tage', String(k))
      if (k) { await audited('Nächste Woche'); await shot('naechste') }
      list.push(...(await rows.evaluateAll((l) => l.map((e) => [e.dataset.day, e.dataset.state]))))
      if (!(await next.isEnabled())) break
      await next.click(); await p.waitForTimeout(200)
    }
    if (list.filter(([d, s]) => d >= today && s !== 'open').length !== 7) bad('Plan hat nicht sieben Tage', JSON.stringify(list))
    await cal.getByRole('button', { name: 'Woche zurück' }).click(); await p.waitForTimeout(200)
    const n = list.length
    let chosen = false, shown = false, varied = false
    for (let j = 0; j < n; j++) {
      const i = j % 7
      if (j === 7) { await next.click(); await p.waitForTimeout(200) }
      await rows.nth(i).click(); await p.waitForTimeout(250)
      // Ablauf, Änderungen und Verschieben aufklappen; die Härte ist nur Anzeige, nichts zum Auswählen
      const flow = plan.locator('[data-workout]')
      if (await flow.count()) { await flow.click(); await p.waitForTimeout(80) }
      const other = plan.locator('[data-variant]')
      if (!varied && await other.count()) {
        varied = true
        await plan.scrollIntoViewIfNeeded(); await shot('workout')
        const name = (await other.first().innerText()).trim(); await other.first().click(); await p.waitForTimeout(400)
        if (!(await flow.innerText()).includes(name)) bad('anderes Workout wird nicht übernommen', name)
      }
      for (const name of ['Passt mir nicht', 'Verschieben']) { const b = plan.getByRole('button', { name, exact: true }); if (await b.count()) { await b.click(); await p.waitForTimeout(80) } }
      if (await plan.getByRole('radio').count()) bad('Härte lässt sich auswählen', `Tag ${i + 1}`)
      await audited(`Woche, Tag ${i + 1}`)
      const run = plan.getByRole('button', { name: 'Lieber laufen', exact: true })
      if (!shown && await plan.locator('[data-change]').count()) { shown = true; await plan.scrollIntoViewIfNeeded(); await shot('woche-tag') }
      if (!chosen && await run.count()) {
        chosen = true
        // auf Laufen wechseln: dort steht die Obergrenze in km
        await run.click(); await p.waitForTimeout(400); await audited(`Woche, Tag ${i + 1} Laufen`); await shot('lauf')
      }
      await rows.nth(i).click(); await p.waitForTimeout(80)
    }
    if (!varied) bad('keine Workouts zur Wahl', 'Plan')
    if (!shown) bad('kein geplanter Tag zum Ändern', 'Plan')
    // Belege jeder Beobachtung aufgeklappt (Werte, Zeitraum, Stufe, Studien)
    if (await page.locator('[data-more="more"]').count()) {
      await page.locator('[data-more="more"]').click(); await p.waitForTimeout(500)
      const notes = p.locator('[role="dialog"] button[aria-expanded="false"].items-start')
      for (let i = 0; i < 9 && await notes.count(); i++) await notes.first().click().catch(() => {})
      await p.waitForTimeout(250); await audited('Belege'); await shot('belege')
      await p.keyboard.press('Escape'); await p.waitForTimeout(500)
    }
    await p.getByRole('tab', { name: 'Über dich', exact: true }).first().click(); await p.waitForTimeout(400); await shot('gelernt')
    // Gewohnheiten liegen zugeklappt, erste der fünf Fragen öffnen und mitprüfen
    await p.locator('[data-big] > button').nth(1).click().catch(() => bad('Frage öffnet nicht', 'Fünf Fragen')); await p.waitForTimeout(300); await audited('Frage offen')
    await p.locator('[data-more="habits"]:visible').click().catch(() => {}); await p.waitForTimeout(500)
    if (await p.locator('[data-habit]').count()) { await p.locator('[data-habit]').first().evaluate((e) => e.scrollIntoView({ block: 'center' })); await shot('abende') } else if (w !== 390) bad('Karte fehlt', 'Alkohol, spätes Essen')
    await p.keyboard.press('Escape'); await p.waitForTimeout(400)
    await p.getByRole('tab', { name: 'Wochenplan', exact: true }).first().click(); await p.waitForTimeout(300)
    await page.locator('[data-chat]').click(); await p.waitForTimeout(600)
    const dlg = p.getByRole('dialog', { name: 'Coach' })
    await shot('gespraech0'); await audited('Gespräch leer')
    for (const q of ['Plane meine Woche.', 'Warum?', 'Warum bin ich heute so müde?', 'Woher weißt du das?', 'Mach es morgen kürzer']) {
      await dlg.getByRole('textbox').fill(q); await dlg.getByRole('button', { name: 'Senden' }).click()
      await dlg.locator('[data-typing]').waitFor({ timeout: 2000 }).catch(() => bad('Schreibanimation fehlt', q))
      await p.waitForTimeout(1200); await shot('schreibt'); await audited(`Gespräch schreibt „${q}“`)
      await dlg.locator('[data-typing]').waitFor({ state: 'detached', timeout: 5000 }).catch(() => bad('Schreibanimation endet nicht', q))
      await p.waitForTimeout(350); await audited(`Gespräch „${q}“`)
    }
    if ((await p.evaluate(() => JSON.parse(localStorage.getItem('fh-coach'))?.state.chat.length)) !== 10) bad('Gespräch nicht gespeichert', 'Chat')
    await shot('gespraech')
    // Merkzettel: im Gespräch gesagt, unter „Über dich“ zu sehen
    await dlg.getByRole('textbox').fill('Merk dir, dass ich montags nach dem Frühdienst nur wenig Zeit für ein Training habe und lieber abends fahre'); await dlg.getByRole('button', { name: 'Senden' }).click(); await p.waitForTimeout(600)
    await p.keyboard.press('Escape'); await p.waitForTimeout(500)
    await p.getByRole('tab', { name: 'Über dich', exact: true }).first().click(); await p.waitForTimeout(400)
    const memo = p.getByText('dass ich montags nach dem Frühdienst').first()
    if (await memo.count()) { await memo.evaluate((e) => e.scrollIntoView({ block: 'center' })); await audited('Merkzettel'); await shot('merkzettel') } else bad('Karte fehlt', 'Das hast du mir gesagt')
    await p.getByRole('tab', { name: 'Wochenplan', exact: true }).first().click(); await p.waitForTimeout(300)
    if (await dlg.count()) bad('Seite schließt nicht', 'Zurück')
  }
  if (process.env.TAB === 'Coach') { await p.close(); continue }
  await p.getByRole('button', { name: 'Einstellungen' }).first().click().catch(() => {})
  await p.waitForTimeout(600)
  for (const s of SETTINGS) {
    await p.getByRole('button', { name: s, exact: true }).first().click().catch(() => {})
    await check(`Einstellungen › ${s}`); if (process.env.SHOT) await p.screenshot({ path: `${process.env.SHOT}/einst-${s}-${w}-${theme.split('+')[0]}.png` })
  }
  await p.getByRole('button', { name: 'Nach Update suchen' }).click().catch(() => {})
  const upd = p.getByRole('dialog', { name: 'App-Update' })
  if (await upd.getByRole('button', { name: 'Installieren' }).waitFor({ timeout: 5000 }).then(() => true).catch(() => false)) {
    await p.waitForTimeout(500)
    // nur das Blatt prüfen (die Einstellungen liegen dahinter)
    for (const x of await upd.evaluate(audit)) report.push({ w, z, theme, where: 'App-Update', ...x })
  } else report.push({ w, z, theme, where: 'Einstellungen › System', kind: 'Update-Blatt fehlt', el: 'App-Update' })
  if (!nokey && !process.env.TAB) await morning()
  await p.close()
}
await b.close()
const uniq = [...new Map(report.map((r) => [`${r.w}/${r.z}/${r.theme}|${r.where}|${r.kind}|${r.el}`, r])).values()]
const fs = await import('fs')
fs.writeFileSync(`/tmp/${process.env.PERF ? 'perf' : 'layout'}-report${process.env.ONLY ?? ''}.json`, JSON.stringify(uniq, null, 1))
const by = {}
for (const r of uniq) (by[`${r.kind} · ${r.el}`] ??= []).push(`${r.where} @${r.w}${r.z !== 1 ? '×' + r.z : ''}${r.theme === 'dark' ? '' : ' ' + r.theme}`)
for (const [k, v] of Object.entries(by)) console.log(`${k}\n    ${[...new Set(v)].slice(0, 6).join(' | ')}${v.length > 6 ? ` (+${v.length - 6})` : ''}`)
console.log(`\n${uniq.length} Befunde`)
process.exit(uniq.length ? 1 : 0)
