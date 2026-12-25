const CACHE='money-pwa-v1';
self.addEventListener('install',e=>{self.skipWaiting();});
self.addEventListener('activate',e=>{e.waitUntil(self.clients.claim());});
self.addEventListener('fetch',e=>{
  if(e.request.method!=='GET')return;
  e.respondWith(fetch(e.request).then(res=>{
    if(res&&res.ok){const c=res.clone();caches.open(CACHE).then(k=>k.put(e.request,c));}
    return res;
  }).catch(()=>caches.match(e.request)));
});
