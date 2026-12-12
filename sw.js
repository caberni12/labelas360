const scope = self.registration.scope;
const prefix = 'as-label360-' + encodeURIComponent(new URL(scope).pathname) + ':';
const cacheName = prefix + '1.1.10-licencias';
const assets = ['license-config.js','license.js','style.css','classic.js','theme.js','scanner.js','core.js','format.js','designer-menu.js','raw-print.js','app.js','agent.js','cloud.js','xlsx.js','data-sources.js','qr.js','patterns.js','zxing.js','sql-asm.js','manifest.webmanifest'];
const files = ['./','index.html','admin.html',...assets.map(name=>name+'?v=11010'),'icon.svg','icon-192.png','icon-512.png'];
self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache=await caches.open(cacheName);
    await cache.addAll(files.map(file=>new Request(new URL(file,scope),{cache:'reload'})));
    await self.skipWaiting();
  })());
});
self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const names=await caches.keys();
    await Promise.all(names.filter(name=>name.startsWith(prefix)&&name!==cacheName).map(name=>caches.delete(name)));
    await self.clients.claim();
  })());
});
self.addEventListener('fetch', event => {
  const {request}=event,url=new URL(request.url);
  if(request.method!=='GET'||!url.href.startsWith(scope))return;
  if(url.hostname==='127.0.0.1'&&url.port==='17360')return;
  if(request.mode==='navigate'){
    event.respondWith((async()=>{
      try{return await fetch(request,{cache:'no-store'});}catch(error){
        if(url.pathname.endsWith('/admin/')||url.pathname.endsWith('/admin/index.html')||url.pathname.endsWith('/admin.html'))throw error;return await (await caches.open(cacheName)).match(new URL('index.html',scope)) || Promise.reject(error);
      }
    })());return;
  }
  if(!files.some(file=>new URL(file,scope).href===url.href))return;
  event.respondWith((async()=>{
    const cache=await caches.open(cacheName);
    if(url.pathname.endsWith('/license-config.js')){try{const fresh=await fetch(request,{cache:'no-store'});if(fresh.ok)await cache.put(request,fresh.clone());return fresh;}catch{return await cache.match(request)||Response.error();}}
    return await cache.match(request)||fetch(request);
  })());
});
