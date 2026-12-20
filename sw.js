// Only cache same-origin static demo UI files; never auth sessions or database responses.
const CACHE='procura-v2-20261220';
const FILES=['./','./index.html','./admin.html','./style.css','./app.js','./cloud.js','./config.js','./model.js','./manifest.webmanifest','./icons/icon-192.png','./icons/icon-512.png'];
self.addEventListener('install',e=>e.waitUntil(caches.open(CACHE).then(c=>c.addAll(FILES)).then(()=>self.skipWaiting())));
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith('procura-')&&k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',e=>{if(e.request.method!=='GET'||new URL(e.request.url).origin!==self.location.origin)return;const url=new URL(e.request.url);if(!FILES.some(x=>new URL(x,self.registration.scope).pathname===url.pathname))return;e.respondWith(fetch(e.request,{cache:'no-store'}).catch(()=>caches.match(e.request,{ignoreSearch:true}).then(r=>r||new Response('Offline — connect to the internet to use Procura.',{status:503}))));});
