const C='th-v4';const CORE=['./','index.html','app.css','app.js','manifest.webmanifest','icon-192.png','icon-512.png','icon-maskable-512.png'];
const EXTRA=['https://cdnjs.cloudflare.com/ajax/libs/Chart.js/4.4.1/chart.umd.min.js'];
self.addEventListener('install',e=>{e.waitUntil((async()=>{const c=await caches.open(C);
  await Promise.all(CORE.concat(EXTRA).map(u=>c.add(u).catch(()=>{})));await self.skipWaiting()})())});
self.addEventListener('activate',e=>{e.waitUntil((async()=>{const ks=await caches.keys();
  await Promise.all(ks.filter(k=>k!==C).map(k=>caches.delete(k)));await self.clients.claim()})())});
self.addEventListener('fetch',e=>{const r=e.request;if(r.method!=='GET')return;
  const u=new URL(r.url);if(u.hostname==='intervals.icu')return;
  e.respondWith((async()=>{try{const net=await fetch(r);
      if(net&&net.status===200&&(u.origin===location.origin||net.type==='cors')){const c=await caches.open(C);c.put(r,net.clone())}
      return net}
    catch(err){const hit=await caches.match(r);if(hit)return hit;
      if(r.mode==='navigate'){const i=await caches.match('index.html')||await caches.match('./');if(i)return i}
      throw err}})())});
