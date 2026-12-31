/**
 * Voller Gerätespeicher: Eigene Eingaben (Gefühl, Journal, Labor …) gehen vor. Passt etwas nicht mehr hinein,
 * weicht der Zwischenspeicher der Intervals-Daten, der sich jederzeit neu laden lässt.
 */
export const CACHE_KEY = 'fh-query-cache'

export function guardStorage(proto: Pick<Storage, 'setItem' | 'removeItem'>) {
  const set = proto.setItem
  proto.setItem = function (this: Storage, k: string, v: string) {
    try {
      set.call(this, k, v)
    } catch (e) {
      if (k === CACHE_KEY) throw e
      proto.removeItem.call(this, CACHE_KEY)
      set.call(this, k, v)
    }
  }
}

if (typeof Storage !== 'undefined') guardStorage(Storage.prototype)
