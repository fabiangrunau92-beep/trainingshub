/*
 * Fitness Hub – Hintergrund-Läufer (fest in der APK).
 * Die eigentliche Logik liefert die App als Text in CapacitorKV ("fh.bg.code") –
 * so lassen sich Hintergrund-Funktionen per Live-Update ändern.
 * Fallback ohne Code: neue Schlafdaten in Intervals → Morgen-Hinweis.
 */
function kv(k) {
  try {
    var r = CapacitorKV.get(k)
    return r && r.value != null ? r.value : null
  } catch (e) {
    return null
  }
}

async function fallback() {
  var cfg = JSON.parse(kv('fh.bg.cfg') || '{}')
  if (!cfg.key || !cfg.athlete || !cfg.morning) return
  var today = new Date().toISOString().slice(0, 10)
  if (kv('fh.bg.morningSent') === today) return
  var h = new Date().getHours()
  if (h < 5 || h > 12) return
  var res = await fetch('https://intervals.icu/api/v1/athlete/' + cfg.athlete + '/wellness/' + today, {
    headers: { Authorization: 'Basic ' + cfg.auth },
  })
  if (!res.ok) return
  var w = await res.json()
  if (!w || !w.sleepSecs) return
  var hrs = Math.floor(w.sleepSecs / 3600)
  var min = Math.round((w.sleepSecs % 3600) / 60)
  CapacitorNotifications.schedule([
    {
      id: 1001,
      title: 'Guten Morgen',
      body: 'Schlaf ' + hrs + ':' + String(min).padStart(2, '0') + ' h' + (w.hrv ? ' · HRV ' + Math.round(w.hrv) + ' ms' : '') + ' – tippe für deinen Morgen-Check.',
      scheduleAt: new Date(Date.now() + 1000),
    },
  ])
  CapacitorKV.set('fh.bg.morningSent', today)
}

addEventListener('tick', async function (resolve, reject) {
  try {
    var code = kv('fh.bg.code')
    if (code) {
      var fn = new Function('kv', 'fetch', 'notify', 'KV', code)
      await fn(kv, fetch, function (list) { CapacitorNotifications.schedule(list) }, CapacitorKV)
    } else {
      await fallback()
    }
    resolve()
  } catch (e) {
    try { await fallback() } catch (e2) {}
    reject(e)
  }
})

/* App → Läufer: Code und Konfiguration hinterlegen */
addEventListener('configure', function (resolve, reject, args) {
  try {
    if (args && args.code != null) CapacitorKV.set('fh.bg.code', String(args.code))
    if (args && args.cfg != null) CapacitorKV.set('fh.bg.cfg', JSON.stringify(args.cfg))
    resolve({ ok: true })
  } catch (e) {
    reject(e)
  }
})
