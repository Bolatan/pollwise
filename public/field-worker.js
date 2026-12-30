/* Only the generic collector shell and immutable Next.js static assets may be cached. */
const CACHE='fieldsense-collector-v1';
const allowed=u=>u.origin===self.location.origin&&(u.pathname==='/collect'&&u.search===''||u.pathname.startsWith('/_next/static/'));
self.addEventListener('install',e=>e.waitUntil(self.skipWaiting()));
self.addEventListener('activate',e=>e.waitUntil(self.clients.claim()));
self.addEventListener('message',e=>{
 if(e.data?.type!=='WARM'||!Array.isArray(e.data.urls))return;
 e.waitUntil((async()=>{try{const cache=await caches.open(CACHE);const urls=[...new Set(['/collect',...e.data.urls])].filter(x=>typeof x==='string').map(x=>new URL(x,self.location.origin)).filter(allowed).slice(0,200);
 for(const u of urls){const r=await fetch(u.href,{credentials:'omit',cache:'reload'});if(!r.ok)throw Error('Asset download failed');await cache.put(u.href,r);}
 e.ports[0]?.postMessage({ok:true});}catch{e.ports[0]?.postMessage({ok:false});}})());
});
self.addEventListener('fetch',e=>{
 if(e.request.method!=='GET'||!allowed(new URL(e.request.url)))return;
 e.respondWith((async()=>{const cache=await caches.open(CACHE);try{const response=await fetch(e.request);if(response.ok&&new URL(e.request.url).pathname.startsWith('/_next/static/'))await cache.put(e.request,response.clone());return response;}catch{const cached=await cache.match(e.request.url);return cached||Response.error();}})());
});
