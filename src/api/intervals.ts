import type { WindTrack } from '../utils/wind'
import type { Activity, WellnessDay } from '../utils/biometricsEngine'
import { decodePulse, PULSE_FIELD } from '../utils/pulseCode'
import { daySteps, STEP_FIELD } from '../utils/stepCode'
import { mergeRemoved, hiddenStrava, uniqueActivities, uniqueDays, type Removed } from '../utils/unique'

const API = 'https://intervals.icu/api/v1/'

export type IntervalsErrorCode = 'nokey' | 'badkey' | 'rate' | 'net' | 'http'

export class IntervalsError extends Error {
  code: IntervalsErrorCode
  constructor(code: IntervalsErrorCode, msg?: string) {
    super(msg ?? code)
    this.code = code
  }
}

export const errorText: Record<IntervalsErrorCode, string> = {
  nokey: 'Kein API-Key hinterlegt',
  badkey: 'API-Key ungültig',
  rate: 'Zu viele Anfragen – später erneut',
  net: 'Keine Verbindung – zeige gespeicherte Daten',
  http: 'Intervals.icu-Fehler',
}

/** ohne Grenze hinge der Abruf bei schlechtem Netz endlos und sperrte jede weitere Aktualisierung */
const TIMEOUT_MS = 30000
/** die ganze Historie darf länger dauern */
const TIMEOUT_ALL_MS = 90000

/** fetch samt Lesen der Antwort mit Zeitgrenze; Abbruch von außen bleibt ein AbortError */
async function timed<T>(ms: number, signal: AbortSignal | undefined, run: (s: AbortSignal) => Promise<T>): Promise<T> {
  const c = new AbortController()
  let late = false
  const id = setTimeout(() => ((late = true), c.abort()), ms)
  const stop = () => c.abort()
  if (signal?.aborted) stop()
  signal?.addEventListener('abort', stop)
  try {
    return await run(c.signal)
  } catch (e) {
    if (e instanceof IntervalsError) throw e
    if (late) throw new IntervalsError('net', 'timeout')
    if (signal?.aborted || (e as Error).name === 'AbortError') throw e
    // kein JSON: Wartungsseite statt Daten; alles andere ist die Verbindung
    throw new IntervalsError(e instanceof SyntaxError ? 'http' : 'net', String(e))
  } finally {
    clearTimeout(id)
    signal?.removeEventListener('abort', stop)
  }
}

const get = <T>(key: string, path: string, signal?: AbortSignal, ms = TIMEOUT_MS) => timed(ms, signal, (s) => load<T>(key, path, s))

/** Antwort als Text, zum unveränderten Speichern */
export const fetchText = (key: string, path: string, signal?: AbortSignal) => timed(TIMEOUT_MS, signal, async (s) => (await request(key, path, s)).text())

const load = async <T>(key: string, path: string, signal: AbortSignal) => (await (await request(key, path, signal)).json()) as T

async function request(key: string, path: string, signal: AbortSignal): Promise<Response> {
  if (!key) throw new IntervalsError('nokey')
  const r = await fetch(API + path, {
    headers: { Authorization: 'Basic ' + btoa('API_KEY:' + key), Accept: 'application/json' },
    signal,
  })
  if (r.status === 401 || r.status === 403) throw new IntervalsError('badkey')
  if (r.status === 429) throw new IntervalsError('rate')
  if (!r.ok) throw new IntervalsError('http', 'HTTP ' + r.status)
  return r
}

/* --------------------------- Null-tolerantes Mapping --------------------------- */

type Raw = Record<string, unknown>
const n = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null)
const s = (v: unknown): string => (typeof v === 'string' ? v : '')

/** sportInfo: [{ type: 'Ride', eftp, … }] → eFTP fürs Rad (nie die Laufleistung: andere Skala) */
function rideEftp(v: unknown): number | null {
  if (!Array.isArray(v)) return null
  const rows = v as { type?: unknown; eftp?: unknown }[]
  const ride = rows.find((x) => x?.type === 'Ride' && n(x.eftp) != null)
  return ride ? n(ride.eftp) : null
}

export function toWellness(r: Raw): WellnessDay | null {
  const date = s(r.id).slice(0, 10)
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return null
  return {
    date,
    hrv: n(r.hrv),
    hrvSDNN: n(r.hrvSDNN),
    restingHR: n(r.restingHR),
    sleepSecs: n(r.sleepSecs),
    sleepScore: n(r.sleepScore),
    respiration: n(r.respiration),
    spO2: n(r.spO2),
    ctl: n(r.ctl),
    atl: n(r.atl),
    weight: n(r.weight),
    vo2max: n(r.vo2max),
    steps: daySteps(n(r.steps), r[STEP_FIELD]),
    // Feldname nicht am echten Konto geprüft (dort bisher leer); fehlt er, gelten die Etagen aus Health Connect
    floors: n(r.floorsClimbed),
    bodyFat: n(r.bodyFat),
    sleepQuality: n(r.sleepQuality),
    avgSleepingHR: n(r.avgSleepingHR),
    readiness: n(r.readiness),
    rampRate: n(r.rampRate),
    eftp: rideEftp(r.sportInfo),
    stress: n(r.stress),
    fatigue: n(r.fatigue),
    soreness: n(r.soreness),
    mood: n(r.mood),
    motivation: n(r.motivation),
    injury: n(r.injury),
    hydration: n(r.hydration),
    hydrationVolume: n(r.hydrationVolume),
    kcalConsumed: n(r.kcalConsumed),
    carbohydrates: n(r.carbohydrates),
    protein: n(r.protein),
    fatTotal: n(r.fatTotal),
    systolic: n(r.systolic),
    diastolic: n(r.diastolic),
    bloodGlucose: n(r.bloodGlucose),
    lactate: n(r.lactate),
    baevskySI: n(r.baevskySI),
    abdomen: n(r.abdomen),
    comments: typeof r.comments === 'string' ? r.comments : null,
    ...(decodePulse(r[PULSE_FIELD]) ? { pulse: s(r[PULSE_FIELD]) } : {}),
  }
}

const nums = (v: unknown): number[] | null => (Array.isArray(v) && v.length ? v.map((x) => n(x) ?? 0) : null)

/** icu_zone_times: [{ id: 'Z1', secs }, …, { id: 'SS', … }] → Sekunden je Zone Z1..Zn */
function powerSecs(v: unknown): number[] | null {
  if (!Array.isArray(v)) return null
  const out: number[] = []
  for (const z of v as Raw[]) {
    const m = /^Z(\d+)$/.exec(s(z?.id))
    if (m) out[Number(m[1]) - 1] = n(z.secs) ?? 0
  }
  return out.length ? Array.from(out, (x) => x ?? 0) : null
}

const sweetSecs = (v: unknown): number | null => (Array.isArray(v) ? n((v as Raw[]).find((z) => z?.id === 'SS')?.secs) : null)

export function toActivity(r: Raw): Activity | null {
  const start = s(r.start_date_local).slice(0, 19)
  const date = start.slice(0, 10)
  if (!date) return null
  const zones = Array.isArray(r.icu_hr_zone_times) ? (r.icu_hr_zone_times as unknown[]).map((z) => n(z) ?? 0) : null
  return {
    id: String(r.id ?? start),
    date,
    start,
    type: s(r.type),
    name: s(r.name),
    source: s(r.source) || null,
    durationSec: n(r.moving_time) ?? n(r.elapsed_time),
    elapsedSec: n(r.elapsed_time),
    distanceM: n(r.distance),
    load: n(r.icu_training_load),
    hrZoneSecs: zones,
    hrZones: nums(r.icu_hr_zones),
    powerZoneSecs: powerSecs(r.icu_zone_times),
    powerZones: nums(r.icu_power_zones),
    sweetSec: sweetSecs(r.icu_zone_times),
    ftp: n(r.icu_ftp),
    eftp: n(r.icu_rolling_ftp),
    pmFtp: n(r.icu_pm_ftp),
    avgHr: n(r.average_heartrate),
    maxHr: n(r.max_heartrate),
    kcal: n(r.calories),
    np: n(r.icu_weighted_avg_watts),
    avgWatts: n(r.icu_average_watts) ?? n(r.average_watts),
    intensity: n(r.icu_intensity),
    ef: n(r.icu_efficiency_factor),
    elevationM: n(r.total_elevation_gain),
    avgSpeed: n(r.average_speed),
    decoupling: n(r.decoupling),
    cadence: n(r.average_cadence),
    trimp: n(r.trimp),
    vi: n(r.icu_variability_index),
    rpe: n(r.icu_rpe),
    commute: r.commute === true,
    indoor: r.trainer === true || /Virtual/.test(s(r.type)),
    gearId: r.gear && typeof r.gear === 'object' ? String((r.gear as { id?: unknown }).id ?? '') || null : null,
    feel: n(r.feel),
    avgTemp: n(r.average_temp),
  }
}

const isoDay = (d: Date) => {
  const z = new Date(d.getTime() - d.getTimezoneOffset() * 60000)
  return z.toISOString().slice(0, 10)
}

/** komplette Historie: ab diesem Datum einmal laden, danach nur die letzten Tage nachholen */
export const HISTORY_START = '2010-01-01'
/** bei jedem Abruf erneut geladene Tage (spät synchronisierte Uhr-Daten, Nachbearbeitung) */
export const REHISTORY_START = 14
/** täglich einmal komplett neu laden: findet nachträglich importierte alte Daten (z. B. Garmin-Historie) */
const FULL_EVERY_MS = 20 * 3600000

export interface IntervalsData {
  wellness: WellnessDay[]
  activities: Activity[]
  fetchedAt: number
  /** Zeitpunkt des letzten Komplettabrufs; fehlt bei alten Caches → Komplettabruf */
  fullAt?: number
  /** entfernte Doppelaufnahmen (utils/unique); fehlt bei alten Caches → Komplettabruf */
  removed?: Removed[]
  /** Strava-Einträge ohne Inhalt: Strava erlaubt die Weitergabe über Intervals nicht */
  hidden?: string[]
}

/** HISTORY_START Tage Wellness + Aktivitäten parallel laden */
/**
 * Im Hintergrund (nativer WorkManager) geholte Rohdaten der letzten Tage in den Cache einfügen.
 * Tage im Ausschnitt ersetzen den Cache; ältere bleiben.
 */
export function mergeSnap(prev: IntervalsData, rawW: unknown, rawA: unknown, at: number): IntervalsData {
  const nw = (Array.isArray(rawW) ? rawW : []).map(toWellness).filter((x): x is WellnessDay => x != null)
  const na = (Array.isArray(rawA) ? rawA : []).map(toActivity).filter((x): x is Activity => x != null)
  if (!nw.length && !na.length) return prev
  const from = [...nw.map((x) => x.date), ...na.map((x) => x.date)].sort()[0]
  const u = uniqueActivities([...prev.activities.filter((x) => x.date < from), ...na])
  return {
    ...prev,
    wellness: uniqueDays([...prev.wellness.filter((x) => x.date < from || !nw.some((y) => y.date === x.date)), ...nw]),
    activities: u.kept,
    removed: prev.removed && mergeRemoved(prev.removed.filter((x) => x.date < from), u.removed),
    fetchedAt: Math.max(prev.fetchedAt, at),
  }
}

/**
 * Komplette Historie laden. Mit `prev` (Cache) nur die letzten REHISTORY_START Tage holen und
 * einfügen; einmal täglich Komplettabruf.
 */
export async function fetchIntervals(key: string, athleteId: string, signal?: AbortSignal, prev?: IntervalsData | null): Promise<IntervalsData> {
  const newest = isoDay(new Date())
  const inc = !!prev?.fullAt && !!prev.removed && Date.now() - prev.fullAt < FULL_EVERY_MS
  const oldest = inc ? isoDay(new Date(Date.now() - REHISTORY_START * 86400000)) : HISTORY_START
  const q = `oldest=${oldest}&newest=${newest}`
  const [w, a] = await Promise.all([
    get<Raw[]>(key, `athlete/${athleteId}/wellness?${q}`, signal, TIMEOUT_ALL_MS),
    get<Raw[]>(key, `athlete/${athleteId}/activities?${q}`, signal, TIMEOUT_ALL_MS),
  ])
  // eine unerwartete Antwort darf die gespeicherte Historie nicht leeren
  if (!Array.isArray(w) || !Array.isArray(a)) throw new IntervalsError('http', 'unerwartete Antwort')
  const nw = w.map(toWellness).filter((x): x is WellnessDay => x != null)
  const na = a.map(toActivity).filter((x): x is Activity => x != null)
  const keepW = inc && prev ? prev.wellness.filter((x) => x.date < oldest) : []
  const keepA = inc && prev ? prev.activities.filter((x) => x.date < oldest) : []
  // liefert Intervals beim vollen Abruf plötzlich keine Einheiten mehr, ist das eine Störung und kein Löschen
  if (!inc && prev && prev.activities.length > 20 && !na.length) throw new IntervalsError('http', 'Historie fehlt')
  // Tageswerte löscht man in Intervals nicht: Fehlt ein Tag auf einmal, bleibt der gespeicherte
  const got = new Set(nw.map((x) => x.date))
  const lost = prev ? prev.wellness.filter((x) => x.date >= oldest && !got.has(x.date)) : []
  const u = uniqueActivities([...keepA, ...na])
  return {
    wellness: uniqueDays([...keepW, ...lost, ...nw]),
    activities: u.kept,
    hidden: [...(inc ? (prev?.hidden ?? []).filter((x) => x.slice(0, 10) < oldest) : []), ...hiddenStrava(na, u.kept)].sort(),
    removed: mergeRemoved(inc ? prev?.removed?.filter((x) => x.date < oldest) : [], u.removed),
    fetchedAt: Date.now(),
    fullAt: inc && prev ? prev.fullAt : Date.now(),
  }
}

export { isoDay }

/** Profil für Fitness-Alter/VO2max (Geburtsjahr, Geschlecht, Größe, Gewicht, FTP, HFmax) */
export interface Profile {
  birthYear: number | null
  /** YYYY-MM-DD; fehlt in älterem Zwischenspeicher */
  birthDate?: string | null
  sex: 'M' | 'F'
  heightCm: number | null
  weight: number | null
  ftp: number | null
  maxHr: number | null
  sports: SportZones[]
}

/** Zonen je Sportart aus den Intervals-Einstellungen */
export interface SportZones {
  types: string[]
  hrZones: number[] | null
  hrZoneNames: string[] | null
  powerZones: number[] | null
  powerZoneNames: string[] | null
  ftp: number | null
  lthr: number | null
  maxHr: number | null
  /** Schwellen-Tempo in m/s (Intervals threshold_pace) */
  thresholdPace?: number | null
}

export async function fetchProfile(key: string, athleteId: string, signal?: AbortSignal): Promise<Profile> {
  const [a, ss] = await Promise.all([
    get<Raw>(key, `athlete/${athleteId}`, signal),
    get<Raw[]>(key, `athlete/${athleteId}/sport-settings`, signal).catch(() => [] as Raw[]),
  ])
  let ftp: number | null = null
  const sports: SportZones[] = []
  const strs = (v: unknown) => (Array.isArray(v) && v.length ? v.map((x) => s(x)) : null)
  let maxHr: number | null = null
  for (const s of Array.isArray(ss) ? ss : []) {
    const types = Array.isArray(s.types) ? (s.types as string[]).join(' ') : ''
    sports.push({ types: Array.isArray(s.types) ? (s.types as string[]) : [], hrZones: nums(s.hr_zones), hrZoneNames: strs(s.hr_zone_names), powerZones: nums(s.power_zones), powerZoneNames: strs(s.power_zone_names), ftp: n(s.ftp), lthr: n(s.lthr), maxHr: n(s.max_hr), thresholdPace: n(s.threshold_pace) })
    if (/Ride/.test(types)) ftp = n(s.ftp) ?? ftp
    maxHr = Math.max(maxHr ?? 0, n(s.max_hr) ?? 0) || maxHr
  }
  const h = n(a.height)
  return {
    birthYear: s(a.icu_date_of_birth) ? Number(s(a.icu_date_of_birth).slice(0, 4)) || null : null,
    birthDate: /^\d{4}-\d{2}-\d{2}/.test(s(a.icu_date_of_birth)) ? s(a.icu_date_of_birth).slice(0, 10) : null,
    sex: s(a.sex).toUpperCase() === 'F' ? 'F' : 'M',
    heightCm: h == null ? null : h < 3 ? Math.round(h * 100) : h,
    weight: n(a.icu_weight) ?? n(a.weight),
    ftp,
    maxHr,
    sports,
  }
}

/** Wellness-Felder eines Tages in Intervals.icu schreiben (z. B. Gewicht) */
export async function putWellness(key: string, athleteId: string, date: string, body: Record<string, number | string | null>): Promise<void> {
  if (!key) throw new IntervalsError('nokey')
  const r = await timed(TIMEOUT_MS, undefined, (signal) => fetch(`${API}athlete/${athleteId || '0'}/wellness/${date}`, {
    method: 'PUT',
    headers: { Authorization: 'Basic ' + btoa('API_KEY:' + key), 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify({ id: date, ...body }),
    signal,
  }))
  if (r.status === 401 || r.status === 403) throw new IntervalsError('badkey')
  if (!r.ok) throw new IntervalsError('http', 'HTTP ' + r.status)
}

/** Schreiben mit JSON-Körper; gleiche Fehler wie beim Lesen */
async function send(key: string, method: 'PUT' | 'POST', path: string, body: unknown): Promise<void> {
  if (!key) throw new IntervalsError('nokey')
  const r = await timed(TIMEOUT_MS, undefined, (signal) => fetch(API + path, {
    method,
    headers: { Authorization: 'Basic ' + btoa('API_KEY:' + key), 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify(body),
    signal,
  }))
  if (r.status === 401 || r.status === 403) throw new IntervalsError('badkey')
  if (r.status === 429) throw new IntervalsError('rate')
  if (!r.ok) throw new IntervalsError('http', 'HTTP ' + r.status)
}

/** Eigenes, privates Textfeld für den Puls je Stunde anlegen, falls es fehlt */
export async function ensurePulseField(key: string, athleteId: string): Promise<void> {
  const path = `athlete/${athleteId || '0'}/custom-item`
  const l = await get<Raw[]>(key, path)
  if (!Array.isArray(l)) throw new IntervalsError('http', 'unerwartete Antwort')
  if (l.some((x) => x.type === 'INPUT_FIELD' && (x.content as Raw | undefined)?.code === PULSE_FIELD)) return
  await send(key, 'POST', path, {
    type: 'INPUT_FIELD',
    visibility: 'PRIVATE',
    name: 'Puls je Stunde (Fitness Hub)',
    description: 'Von Fitness Hub angelegt: überträgt den Puls je Stunde auf dein anderes Handy. Bitte nicht von Hand ändern.',
    content: { code: PULSE_FIELD, type: 'text' },
  })
}

/** Puls je Tag schreiben; Intervals ändert dabei nur dieses Feld */
export const putPulse = (key: string, athleteId: string, days: Record<string, string>) =>
  send(key, 'PUT', `athlete/${athleteId || '0'}/wellness-bulk`, Object.entries(days).map(([id, v]) => ({ id, [PULSE_FIELD]: v })))

export async function readPulse(key: string, athleteId: string, oldest: string, newest: string): Promise<Record<string, string>> {
  const l = await get<Raw[]>(key, `athlete/${athleteId || '0'}/wellness?oldest=${oldest}&newest=${newest}`)
  if (!Array.isArray(l)) throw new IntervalsError('http', 'unerwartete Antwort')
  return Object.fromEntries(l.map((r) => [s(r.id).slice(0, 10), s(r[PULSE_FIELD])]))
}

export interface Route {
  /** [lat, lng] */
  pts: [number, number][]
  alt: number[]
}

type RawStream = { type: string; data?: unknown[]; data2?: unknown[] }

/** Positionen aus dem latlng-Stream: je nach Aufnahme als Paare oder als zwei Listen */
function latlngOf(raw: RawStream[]): [number, number][] {
  return posOf(raw).filter((p): p is [number, number] => p != null)
}

/** wie latlngOf, aber mit Lücken: gleiche Stelle wie Zeit und Strecke */
function posOf(raw: RawStream[]): ([number, number] | null)[] {
  const ll = raw.find((x) => x.type === 'latlng')
  if (!ll?.data?.length) return []
  const lng = (ll.data2 ?? []) as (number | null)[]
  const all = Array.isArray(ll.data.find((x) => x != null)) ? (ll.data as ([number, number] | null)[]) : (ll.data as (number | null)[]).map((a, i) => [a, lng[i]] as [number | null, number | null])
  return all.map((p) => (p != null && n(p[0]) != null && n(p[1]) != null ? (p as [number, number]) : null))
}

/** Position, Strecke, Höhe und Zeit einer Radfahrt für die Windrechnung (utils/wind); null ohne GPS */
export async function fetchWindTrack(key: string, id: string, signal?: AbortSignal): Promise<WindTrack | null> {
  const raw = await get<RawStream[]>(key, `activity/${id}/streams.json?types=time,distance,altitude,latlng`, signal)
  if (!Array.isArray(raw)) return null
  const of = (t: string) => (raw.find((x) => x.type === t)?.data ?? []).map(n)
  const pos = posOf(raw)
  return pos.length > 1 ? { time: of('time'), dist: of('distance'), alt: of('altitude'), pos } : null
}

/** nur die Positionen einer Einheit, ungekürzt (Landkarte); leer = ohne GPS */
export async function fetchLatlng(key: string, id: string, signal?: AbortSignal): Promise<[number, number][]> {
  return latlngOf(await get<RawStream[]>(key, `activity/${id}/streams.json?types=latlng`, signal))
}

/** GPS-Strecke + Höhe einer Aktivität (null, wenn keine Positionsdaten) */
export async function fetchRoute(key: string, id: string, signal?: AbortSignal): Promise<Route | null> {
  const raw = await get<RawStream[]>(key, `activity/${id}/streams.json?types=latlng,altitude`, signal)
  const pts = latlngOf(raw)
  const altS = raw.find((x) => x.type === 'altitude')
  if (pts.length < 2) return null
  // auf max. 600 Punkte ausdünnen
  const step = Math.max(1, Math.floor(pts.length / 600))
  const alt = ((altS?.data ?? []) as (number | null)[]).filter((v): v is number => n(v) != null)
  const astep = Math.max(1, Math.floor(alt.length / 200))
  return { pts: pts.filter((_, i) => i % step === 0), alt: alt.filter((_, i) => i % astep === 0) }
}

/* ------------------------- Einzelheiten einer Einheit ------------------------ */

/** Intervall-Zeile aus Intervals (WORK = Belastung, RECOVERY = Pause) */
export interface ActInterval {
  work: boolean
  sec: number
  watts: number | null
  hr: number | null
  cadence: number | null
  speed: number | null
}

/** Werte, die nur beim Öffnen einer Einheit geladen werden (Einheiten: W, kJ, m/s, °C, mm) */
export interface ActivityDetail {
  elapsedSec: number | null
  coastingSec: number | null
  maxSpeed: number | null
  gap: number | null
  elevationLoss: number | null
  minAlt: number | null
  maxAlt: number | null
  workKj: number | null
  workAboveFtpKj: number | null
  wbalDropKj: number | null
  wPrimeKj: number | null
  eftp: number | null
  actEftp: number | null
  pmax: number | null
  strainScore: number | null
  ssAerobic: number | null
  ssGlyco: number | null
  ssNeuro: number | null
  carbsUsed: number | null
  carbsIn: number | null
  hrr: number | null
  hrrFrom: number | null
  powerHrZ2: number | null
  powerHrZ2Min: number | null
  polarization: number | null
  compliance: number | null
  lrBalance: number | null
  strideM: number | null
  lthr: number | null
  weight: number | null
  ctl: number | null
  atl: number | null
  weatherTemp: number | null
  feelsLike: number | null
  windMps: number | null
  /** Himmelsrichtung, aus der der Wind kommt, in Grad */
  windDeg: number | null
  headwindPct: number | null
  rainMm: number | null
  deviceTemp: number | null
  device: string | null
  gear: string | null
  indoor: boolean
  race: boolean
  intervals: ActInterval[]
}

const kj = (v: unknown) => (n(v) == null ? null : (n(v) as number) / 1000)
/** 0 bedeutet bei diesen Feldern „nicht berechnet“ */
export const HRR_MAX = 70
const pos = (v: unknown) => (n(v) != null && (n(v) as number) > 0 ? (n(v) as number) : null)

export function toDetail(r: Raw): ActivityDetail {
  const hrr = (r.icu_hrr && typeof r.icu_hrr === 'object' ? r.icu_hrr : {}) as Raw
  const gear = (r.gear && typeof r.gear === 'object' ? r.gear : {}) as Raw
  return {
    elapsedSec: pos(r.elapsed_time),
    coastingSec: n(r.coasting_time),
    maxSpeed: pos(r.max_speed),
    gap: pos(r.gap),
    elevationLoss: pos(r.total_elevation_loss),
    minAlt: n(r.min_altitude),
    maxAlt: n(r.max_altitude),
    workKj: kj(pos(r.icu_joules)),
    workAboveFtpKj: kj(r.icu_joules_above_ftp),
    wbalDropKj: kj(pos(r.icu_max_wbal_depletion)),
    wPrimeKj: kj(pos(r.icu_rolling_w_prime) ?? pos(r.icu_w_prime)),
    eftp: pos(r.icu_rolling_ftp),
    actEftp: pos(r.icu_pm_ftp),
    pmax: pos(r.icu_pm_p_max),
    strainScore: pos(r.strain_score),
    ssAerobic: n(r.ss_cp),
    ssGlyco: n(r.ss_w_prime),
    ssNeuro: n(r.ss_p_max),
    carbsUsed: pos(r.carbs_used),
    carbsIn: pos(r.carbs_ingested),
    // mehr als 70 Schläge in einer Minute ist ein Pulsaussetzer, keine Erholung (eigene Grenze)
    hrr: (pos(hrr.hrr) ?? 0) > HRR_MAX ? null : pos(hrr.hrr),
    hrrFrom: pos(hrr.start_bpm),
    powerHrZ2: pos(r.icu_power_hr_z2),
    powerHrZ2Min: pos(r.icu_power_hr_z2_mins),
    polarization: pos(r.polarization_index),
    compliance: pos(r.compliance),
    lrBalance: pos(r.avg_lr_balance),
    strideM: pos(r.average_stride),
    lthr: pos(r.lthr),
    weight: pos(r.icu_weight),
    ctl: n(r.icu_ctl),
    atl: n(r.icu_atl),
    weatherTemp: n(r.average_weather_temp),
    feelsLike: n(r.average_feels_like),
    windMps: n(r.average_wind_speed),
    windDeg: n(r.prevailing_wind_deg),
    headwindPct: n(r.headwind_percent),
    rainMm: n(r.max_rain),
    deviceTemp: n(r.average_temp),
    device: s(r.device_name) || null,
    gear: s(gear.name) || null,
    indoor: r.trainer === true || /Virtual/.test(s(r.type)),
    race: r.race === true || s(r.sub_type) === 'RACE',
    intervals: (Array.isArray(r.icu_intervals) ? (r.icu_intervals as Raw[]) : []).map((i) => ({
      work: s(i.type) === 'WORK',
      sec: n(i.moving_time) ?? n(i.elapsed_time) ?? 0,
      watts: pos(i.average_watts),
      hr: pos(i.average_heartrate),
      cadence: pos(i.average_cadence),
      speed: pos(i.average_speed),
    })),
  }
}

export const STREAM_TYPES = ['time', 'watts', 'heartrate', 'cadence', 'velocity_smooth', 'distance', 'altitude'] as const
export type RawStreams = Partial<Record<(typeof STREAM_TYPES)[number], (number | null)[]>>

/** Aufzeichnung einer Einheit (Sekundenwerte); null, wenn es keine gibt */
export function streamsFrom(raw: unknown): RawStreams | null {
  if (!Array.isArray(raw)) return null
  const out: RawStreams = {}
  for (const x of raw as { type: string; data?: unknown[] }[]) if ((STREAM_TYPES as readonly string[]).includes(x.type) && Array.isArray(x.data)) out[x.type as keyof RawStreams] = x.data.map(n)
  return out.time?.length ? out : null
}

/* ----------------------------- Leistungskurve ---------------------------- */

export interface PowerCurve {
  id: string
  label: string
  secs: number[]
  watts: number[]
  activityId: string[]
  /** beste Watt pro kg je Dauer mit dem Gewicht vom Tag der Fahrt, samt Einheit (kann eine andere sein als bei den Watt) */
  wkg?: number[]
  wkgActivityId?: string[]
  /** Zeitraum der Kurve, YYYY-MM-DD */
  from?: string | null
  to?: string | null
  /** Intervals' eigenes Modell (CP, W', eFTP), falls vorhanden */
  cp: number | null
  wPrime: number | null
  ftp: number | null
}

/** s0 = diese Saison, s1 = letzte Saison (Grenzen aus Intervals); Intervals lässt leere Zeiträume weg */
export async function fetchPowerCurves(key: string, athleteId: string, signal?: AbortSignal): Promise<PowerCurve[]> {
  const r = await get<Raw>(key, `athlete/${athleteId}/power-curves.json?type=Ride&curves=42d,90d,s0,s1,1y,all`, signal)
  const list = Array.isArray(r?.list) ? (r.list as Raw[]) : []
  return list.map((c) => {
    const models = Array.isArray(c.powerModels) ? (c.powerModels as Raw[]) : []
    // FFT_CURVES ist das Modell, aus dem Intervals die eFTP anzeigt; die anderen weichen davon ab
    const pm = models.find((m) => m.type === 'FFT_CURVES') ?? models[0] ?? {}
    return {
      id: s(c.id),
      label: s(c.label),
      secs: nums(c.secs) ?? [],
      watts: nums(c.watts) ?? nums(c.values) ?? [],
      activityId: Array.isArray(c.activity_id) ? (c.activity_id as unknown[]).map(String) : [],
      wkg: nums(c.watts_per_kg) ?? undefined,
      wkgActivityId: Array.isArray(c.wkg_activity_id) ? (c.wkg_activity_id as unknown[]).map(String) : undefined,
      from: s(c.start_date_local).slice(0, 10) || null,
      to: s(c.end_date_local).slice(0, 10) || null,
      cp: n(pm.criticalPower),
      wPrime: n(pm.wPrime),
      ftp: n(pm.ftp),
    }
  })
}

export interface PaceCurve {
  id: string
  label: string
  distance: number[]
  secs: number[]
  activityId: string[]
}

/** Pace-Kurven Lauf (1 Jahr, gesamt): beste Zeit je Distanz */
export async function fetchPaceCurves(key: string, athleteId: string, signal?: AbortSignal): Promise<PaceCurve[]> {
  const r = await get<Raw>(key, `athlete/${athleteId}/pace-curves.json?type=Run&curves=90d,1y,all`, signal)
  const list = Array.isArray(r?.list) ? (r.list as Raw[]) : []
  return list.map((c) => ({
    id: s(c.id),
    label: s(c.label),
    distance: nums(c.distance) ?? [],
    secs: nums(c.values) ?? nums(c.secs) ?? [],
    activityId: Array.isArray(c.activity_id) ? (c.activity_id as unknown[]).map(String) : [],
  }))
}

/** Geplante Einheit in den Intervals-Kalender legen (nur auf ausdrücklichen Tipp) */
export async function postWorkout(key: string, athleteId: string, ev: { date: string; name: string; type: string; description: string; movingSec: number; /** drinnen: nur so übernimmt Zwift das Workout */ indoor?: boolean }): Promise<void> {
  if (!key) throw new IntervalsError('nokey')
  const r = await timed(TIMEOUT_MS, undefined, (signal) => fetch(`${API}athlete/${athleteId || '0'}/events`, {
    method: 'POST',
    headers: { Authorization: 'Basic ' + btoa('API_KEY:' + key), 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify({ category: 'WORKOUT', start_date_local: `${ev.date}T00:00:00`, name: ev.name, type: ev.type, description: ev.description, moving_time: ev.movingSec, ...(ev.indoor ? { indoor: true } : {}) }),
    signal,
  }))
  if (r.status === 401 || r.status === 403) throw new IntervalsError('badkey')
  if (!r.ok) throw new IntervalsError('http', 'HTTP ' + r.status)
}

/** Ausrüstung (Schuhe, Räder …) aus Intervals – defensiv gelesen */
export interface Gear {
  id: string
  name: string
  type: string
  km: number
  hours: number | null
  retired: boolean
  /** Erinnerungs-Grenze in km aus Intervals (falls gesetzt) */
  limitKm: number | null
}

export async function fetchGear(key: string, athleteId: string, signal?: AbortSignal): Promise<Gear[]> {
  const raw = await get<Raw[]>(key, `athlete/${athleteId}/gear`, signal)
  return (Array.isArray(raw) ? raw : []).map((g) => {
    const rem = Array.isArray(g.reminders) ? (g.reminders as Raw[]) : []
    const lim = rem.map((x) => n(x.distance)).find((x): x is number => x != null && x > 0) ?? null
    return {
      id: String(g.id ?? ''),
      name: s(g.name) || s(g.type) || 'Ausrüstung',
      type: s(g.type),
      km: (n(g.distance) ?? 0) / 1000,
      hours: n(g.time) != null ? (n(g.time) as number) / 3600 : null,
      retired: g.retired === true || !!g.retired,
      limitKm: lim != null ? lim / 1000 : null,
    }
  }).filter((g) => g.id)
}
