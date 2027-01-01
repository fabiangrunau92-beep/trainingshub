/** Wetter von Open-Meteo (frei, ohne Schlüssel) */
export interface Hour {
  t: string
  temp: number
  rain: number
  wind: number
  /** WMO-Wettercode */
  code?: number
}

export async function geocode(q: string, signal?: AbortSignal): Promise<{ name: string; lat: number; lon: number }[]> {
  const r = await fetch(`https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(q)}&count=5&language=de`, { signal })
  if (!r.ok) return []
  const j = (await r.json()) as { results?: { name: string; latitude: number; longitude: number; admin1?: string }[] }
  return (j.results ?? []).map((x) => ({ name: x.admin1 ? `${x.name}, ${x.admin1}` : x.name, lat: x.latitude, lon: x.longitude }))
}

export async function forecast(lat: number, lon: number, signal?: AbortSignal): Promise<Hour[]> {
  const u = `https://api.open-meteo.com/v1/forecast?latitude=${lat.toFixed(3)}&longitude=${lon.toFixed(3)}&hourly=temperature_2m,precipitation_probability,wind_speed_10m,weather_code&forecast_days=2&timezone=${encodeURIComponent(Intl.DateTimeFormat().resolvedOptions().timeZone || 'auto')}`
  const r = await fetch(u, { signal })
  if (!r.ok) throw new Error('Wetter nicht erreichbar')
  const j = (await r.json()) as { hourly: { time: string[]; temperature_2m: number[]; precipitation_probability: (number | null)[]; wind_speed_10m: number[]; weather_code?: number[] } }
  // Open-Meteo nennt beim Regen die Stunde VOR dem Zeitstempel: für 9 bis 10 Uhr gilt der Wert von 10 Uhr
  const p = j.hourly.precipitation_probability
  return j.hourly.time.flatMap((t, i) => {
    const rain = p[i + 1] ?? p[i]
    // ohne Angabe zum Regen keine Aussage über diese Stunde
    return rain == null ? [] : [{ t, temp: j.hourly.temperature_2m[i], rain, wind: j.hourly.wind_speed_10m[i], code: j.hourly.weather_code?.[i] }]
  })
}

/** Güte einer Stunde 0–1: trocken, 8–18 °C ideal, wenig Wind */
export function hourScore(h: Hour): number {
  const dry = 1 - Math.min(1, h.rain / 60)
  const temp = h.temp >= 8 && h.temp <= 18 ? 1 : Math.max(0, 1 - Math.min(Math.abs(h.temp - 8), Math.abs(h.temp - 18)) / 15)
  const wind = 1 - Math.min(1, Math.max(0, h.wind - 10) / 30)
  return dry * 0.55 + temp * 0.3 + wind * 0.15
}

export type Sky = 'clear' | 'cloud' | 'rain' | 'snow' | 'storm' | 'fog'
/** WMO-Code → einfache Wetterlage */
export function sky(code: number | undefined, rain: number): Sky {
  if (code == null) return rain >= 60 ? 'rain' : 'clear'
  if (code >= 95) return 'storm'
  if ((code >= 71 && code <= 77) || code === 85 || code === 86) return 'snow'
  if ((code >= 51 && code <= 67) || (code >= 80 && code <= 82)) return 'rain'
  if (code === 45 || code === 48) return 'fog'
  if (code >= 2) return 'cloud'
  return 'clear'
}
export const SKY_LABEL: Record<Sky, string> = { clear: 'klar', cloud: 'bewölkt', rain: 'Regen', snow: 'Schnee', storm: 'Gewitter', fog: 'Nebel' }
