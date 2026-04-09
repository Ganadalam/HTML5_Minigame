const V='pq2-v1';
const A=['./','/index.html','/css/main.css','/js/game.js','/manifest.json','/favicon.ico'];
self.addEventListener('install',e=>{e.waitUntil(caches.open(V).then(c=>c.addAll(A)).catch(()=>{}));self.skipWaiting();});
self.addEventListener('activate',e=>{e.waitUntil(caches.keys().then(ks=>Promise.all(ks.filter(k=>k!==V).map(k=>caches.delete(k)))));self.clients.claim();});
self.addEventListener('fetch',e=>{e.respondWith(caches.match(e.request).then(r=>r||fetch(e.request).then(res=>{if(!res||res.status!==200||res.type==='opaque')return res;caches.open(V).then(c=>c.put(e.request,res.clone()));return res;}).catch(()=>r)));});
