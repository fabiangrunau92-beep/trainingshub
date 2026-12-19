// Fitness Hub Service Worker: Netz zuerst, Cache als Offline-Fallback.
// Löscht beim Aktivieren alle alten Caches (u. a. 'th-v4' der Vorgänger-App).
const C = 'fh-v3-1'
self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(C).then((c) => c.addAll(['./', 'index.html'])).catch(() => {}).then(() => self.skipWaiting()))
})
self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== C).map((k) => caches.delete(k)))).then(() => self.clients.claim()),
  )
})
self.addEventListener('fetch', (e) => {
  const r = e.request
  if (r.method !== 'GET') return
  const u = new URL(r.url)
  if (u.origin !== location.origin) return // Intervals.icu & Co. nie cachen
  e.respondWith(
    fetch(r)
      .then((net) => {
        if (net.status === 200) caches.open(C).then((c) => c.put(r, net.clone()))
        return net
      })
      .catch(async () => (await caches.match(r)) || (r.mode === 'navigate' ? caches.match('index.html') : Response.error())),
  )
})
