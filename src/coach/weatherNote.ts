import type { Hour } from '../utils/weather'
import { sky } from '../utils/weather'
import type { PlanDay } from './weekPlan'

/** Ein Satz zum Wetter, nur wenn es für diese Einheit etwas ändert. Stunden 8 bis 20 Uhr oder das freie Fenster. */
export function weatherNote(hours: Hour[] | undefined, d: PlanDay): string | null {
  if (!hours || !d.sport || d.sport === 'strength' || d.done) return null
  const from = d.win ? Math.floor(d.win.from / 60) : 8, to = d.win ? Math.ceil(d.win.to / 60) : 20
  const l = hours.filter((h) => h.t.startsWith(d.date) && +h.t.slice(11, 13) >= from && +h.t.slice(11, 13) < to)
  if (l.length < 3) return null
  const at = (h: Hour) => `${+h.t.slice(11, 13)} Uhr`
  const ride = d.sport === 'ride'
  const storm = l.find((h) => sky(h.code, h.rain) === 'storm')
  if (storm) return `Gegen ${at(storm)} ist Gewitter gemeldet, dann bitte nicht draußen sein.`
  const cold = Math.min(...l.map((h) => h.temp)), hot = Math.max(...l.map((h) => h.temp))
  const wet = l.filter((h) => h.rain >= 50).length
  if (cold <= 1 && wet) return ride ? 'Draußen kann es glatt werden, die Rolle ist heute die bessere Wahl.' : 'Draußen kann es glatt werden, lauf lieber kürzer und vorsichtig.'
  if (hot >= 28) return 'Es wird heiß. Fang früh oder spät an und geh nach Puls statt nach Tempo.'
  if (wet >= l.length * 0.7) return ride ? 'Es soll fast den ganzen Tag regnen, auf der Rolle geht die Einheit genauso.' : 'Es soll fast den ganzen Tag regnen, fürs Laufen ist das aber kein Hindernis.'
  return null
}
