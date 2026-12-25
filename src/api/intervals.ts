import type { Activity, WellnessDay } from '../utils/biometricsEngine'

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

async function get<T>(key: string, path: string, signal?: AbortSignal): Promise<T> {
  if (!key) throw new IntervalsError('nokey')
  let r: Response
  try {
    r = await fetch(API + path, {
      headers: { Authorization: 'Basic ' + btoa('API_KEY:' + key), Accept: 'application/json' },
      signal,
    })
  } catch (e) {
    if ((e as Error).name === 'AbortError') throw e
    throw new IntervalsError('net', String(e))
  }
  if (r.status === 401 || r.status === 403) throw new IntervalsError('badkey')
  if (r.status === 429) throw new IntervalsError('rate')
  if (!r.ok) throw new IntervalsError('http', 'HTTP ' + r.status)
  return r.json() as Promise<T>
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
    steps: n(r.steps),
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
    distanceM: n(r.distance),
    load: n(r.icu_training_load),
    hrZoneSecs: zones,
    hrZones: nums(r.icu_hr_zones),
    powerZoneSecs: powerSecs(r.icu_zone_times),
    powerZones: nums(r.icu_power_zones),
    ftp: n(r.icu_ftp),
    eftp: n(r.icu_rolling_ftp),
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
}

/** HISTORY_START Tage Wellness + Aktivitäten parallel laden */
const tSec = (iso: string) => Date.parse(iso + 'Z') / 1000
/** Informationsgehalt einer Aufnahme (für die Wahl zwischen Duplikaten) */
const richness = (a: Activity) => (a.load ?? 0) + (a.hrZoneSecs?.length ? 50 : 0) + (a.powerZoneSecs?.length ? 50 : 0) + (a.source === 'GARMIN_CONNECT' ? 5 : 0)

/**
 * Doppelte Aufnahmen derselben Einheit (z. B. Uhr-Upload + Garmin-Import) zusammenführen:
 * überlappen sich zwei Einheiten zu mehr als 50 % der kürzeren, bleibt die mit mehr Daten.
 * Leere Einträge (ohne Typ, z. B. von Strava gesperrte Details) und 0-Minuten-Einträge fallen weg.
 */
export function dedupeActivities(list: Activity[]): Activity[] {
  const acts = list.filter((a) => a.type && (a.durationSec ?? 0) > 0).sort((x, y) => x.start.localeCompare(y.start))
  const out: Activity[] = []
  for (const a of acts) {
    const a0 = tSec(a.start)
    const a1 = a0 + (a.durationSec ?? 0)
    let i = -1
    // sortiert: nur Einträge desselben Tags am Ende prüfen
    for (let j = out.length - 1; j >= 0 && out[j].date === a.date; j--) {
      const b0 = tSec(out[j].start)
      const b1 = b0 + (out[j].durationSec ?? 0)
      if (Math.min(a1, b1) - Math.max(a0, b0) > 0.5 * Math.min(a1 - a0, b1 - b0)) {
        i = j
        break
      }
    }
    if (i < 0) out.push(a)
    else if (richness(a) > richness(out[i])) out[i] = a
  }
  return out
}

/**
 * Im Hintergrund (nativer WorkManager) geholte Rohdaten der letzten Tage in den Cache einfügen.
 * Tage im Ausschnitt ersetzen den Cache; ältere bleiben.
 */
export function mergeSnap(prev: IntervalsData, rawW: unknown, rawA: unknown, at: number): IntervalsData {
  const nw = (Array.isArray(rawW) ? rawW : []).map(toWellness).filter((x): x is WellnessDay => x != null)
  const na = (Array.isArray(rawA) ? rawA : []).map(toActivity).filter((x): x is Activity => x != null)
  if (!nw.length && !na.length) return prev
  const from = [...nw.map((x) => x.date), ...na.map((x) => x.date)].sort()[0]
  return {
    ...prev,
    wellness: [...prev.wellness.filter((x) => x.date < from || !nw.some((y) => y.date === x.date)), ...nw].sort((x, y) => x.date.localeCompare(y.date)),
    activities: dedupeActivities([...prev.activities.filter((x) => x.date < from), ...na]),
    fetchedAt: Math.max(prev.fetchedAt, at),
  }
}

/**
 * Komplette Historie laden. Mit `prev` (Cache) nur die letzten REHISTORY_START Tage holen und
 * einfügen; einmal täglich Komplettabruf.
 */
export async function fetchIntervals(key: string, athleteId: string, signal?: AbortSignal, prev?: IntervalsData | null): Promise<IntervalsData> {
  const newest = isoDay(new Date())
  const inc = !!prev?.fullAt && Date.now() - prev.fullAt < FULL_EVERY_MS
  const oldest = inc ? isoDay(new Date(Date.now() - REHISTORY_START * 86400000)) : HISTORY_START
  const q = `oldest=${oldest}&newest=${newest}`
  const [w, a] = await Promise.all([
    get<Raw[]>(key, `athlete/${athleteId}/wellness?${q}`, signal),
    get<Raw[]>(key, `athlete/${athleteId}/activities?${q}`, signal),
  ])
  const nw = (Array.isArray(w) ? w : []).map(toWellness).filter((x): x is WellnessDay => x != null)
  const na = (Array.isArray(a) ? a : []).map(toActivity).filter((x): x is Activity => x != null)
  const keepW = inc && prev ? prev.wellness.filter((x) => x.date < oldest) : []
  const keepA = inc && prev ? prev.activities.filter((x) => x.date < oldest) : []
  return {
    wellness: [...keepW, ...nw].sort((x, y) => x.date.localeCompare(y.date)),
    activities: dedupeActivities([...keepA, ...na]),
    fetchedAt: Date.now(),
    fullAt: inc && prev ? prev.fullAt : Date.now(),
  }
}

export { isoDay }

/** Profil für Fitness-Alter/VO2max (Geburtsjahr, Geschlecht, Größe, Gewicht, FTP, HFmax) */
export interface Profile {
  birthYear: number | null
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
  const r = await fetch(`${API}athlete/${athleteId || '0'}/wellness/${date}`, {
    method: 'PUT',
    headers: { Authorization: 'Basic ' + btoa('API_KEY:' + key), 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify({ id: date, ...body }),
  })
  if (r.status === 401 || r.status === 403) throw new IntervalsError('badkey')
  if (!r.ok) throw new IntervalsError('http', 'HTTP ' + r.status)
}

export interface Route {
  /** [lat, lng] */
  pts: [number, number][]
  alt: number[]
}

/** GPS-Strecke + Höhe einer Aktivität (null, wenn keine Positionsdaten) */
export async function fetchRoute(key: string, id: string, signal?: AbortSignal): Promise<Route | null> {
  const raw = await get<{ type: string; data?: unknown[]; data2?: unknown[] }[]>(key, `activity/${id}/streams.json?types=latlng,altitude`, signal)
  const ll = raw.find((x) => x.type === 'latlng')
  const altS = raw.find((x) => x.type === 'altitude')
  if (!ll?.data?.length) return null
  let pts: [number, number][]
  if (Array.isArray(ll.data[0])) pts = (ll.data as [number, number][]).filter((p) => p && n(p[0]) != null && n(p[1]) != null)
  else {
    const lat = ll.data as (number | null)[]
    const lng = (ll.data2 ?? []) as (number | null)[]
    pts = lat.map((a, i) => [a, lng[i]] as [number | null, number | null]).filter((p): p is [number, number] => n(p[0]) != null && n(p[1]) != null)
  }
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
    hrr: pos(hrr.hrr),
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

export async function fetchActivityDetail(key: string, id: string, signal?: AbortSignal): Promise<ActivityDetail> {
  return toDetail(await get<Raw>(key, `activity/${id}?intervals=true`, signal))
}

export const STREAM_TYPES = ['time', 'watts', 'heartrate', 'cadence', 'velocity_smooth', 'distance', 'altitude'] as const
export type RawStreams = Partial<Record<(typeof STREAM_TYPES)[number], (number | null)[]>>

/** Aufzeichnung einer Einheit (Sekundenwerte); null, wenn es keine gibt */
export async function fetchStreams(key: string, id: string, signal?: AbortSignal): Promise<RawStreams | null> {
  const raw = await get<{ type: string; data?: unknown[] }[]>(key, `activity/${id}/streams.json?types=${STREAM_TYPES.join(',')}`, signal)
  if (!Array.isArray(raw)) return null
  const out: RawStreams = {}
  for (const x of raw) if ((STREAM_TYPES as readonly string[]).includes(x.type) && Array.isArray(x.data)) out[x.type as keyof RawStreams] = x.data.map(n)
  return out.time?.length ? out : null
}

/* ----------------------------- Leistungskurve ---------------------------- */

export interface PowerCurve {
  id: string
  label: string
  secs: number[]
  watts: number[]
  activityId: string[]
  /** Intervals' eigenes Modell (CP, W', eFTP), falls vorhanden */
  cp: number | null
  wPrime: number | null
  ftp: number | null
}

export async function fetchPowerCurves(key: string, athleteId: string, signal?: AbortSignal): Promise<PowerCurve[]> {
  const r = await get<Raw>(key, `athlete/${athleteId}/power-curves.json?type=Ride&curves=42d,90d,1y,all`, signal)
  const list = Array.isArray(r?.list) ? (r.list as Raw[]) : []
  return list.map((c) => {
    const pm = (Array.isArray(c.powerModels) ? (c.powerModels as Raw[]) : [])[0] ?? {}
    return {
      id: s(c.id),
      label: s(c.label),
      secs: nums(c.secs) ?? [],
      watts: nums(c.watts) ?? nums(c.values) ?? [],
      activityId: Array.isArray(c.activity_id) ? (c.activity_id as unknown[]).map(String) : [],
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
export async function postWorkout(key: string, athleteId: string, ev: { date: string; name: string; type: string; description: string; movingSec: number }): Promise<void> {
  if (!key) throw new IntervalsError('nokey')
  const r = await fetch(`${API}athlete/${athleteId || '0'}/events`, {
    method: 'POST',
    headers: { Authorization: 'Basic ' + btoa('API_KEY:' + key), 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify({ category: 'WORKOUT', start_date_local: `${ev.date}T00:00:00`, name: ev.name, type: ev.type, description: ev.description, moving_time: ev.movingSec }),
  })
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
