import { useEffect } from 'react'
import { useUi } from '../store/uiStore'

/**
 * Tageswechsel in der offenen App: bei jeder Rückkehr und einmal kurz nach Mitternacht.
 * Ohne das blieben Datum und Tagesinhalte (z. B. die Karte „Wissen“) stehen, bis die App neu startet.
 */
export function useDayRoll() {
  useEffect(() => {
    let t = 0
    const roll = () => {
      window.clearTimeout(t)
      if (document.visibilityState !== 'visible') return
      useUi.getState().rollDay()
      const n = new Date()
      t = window.setTimeout(roll, new Date(n.getFullYear(), n.getMonth(), n.getDate() + 1, 0, 0, 2).getTime() - n.getTime())
    }
    roll()
    document.addEventListener('visibilitychange', roll)
    return () => {
      window.clearTimeout(t)
      document.removeEventListener('visibilitychange', roll)
    }
  }, [])
}
