const PREFIX='margin-scope:'+self.registration.scope+':';
const CACHE=PREFIX+'v31';
const ASSETS=['./index.html','./boot.js','./style.css','./modules/daily.js','./modules/savings-view.js','./modules/records-view.js','./modules/ui.js','./modules/assistant.js','./modules/engine.js','./modules/storage.js','./modules/workspace.js','./modules/workflow.js','./modules/draft-guard.js','./modules/financial-view.js','./modules/reports.js','./modules/backup.js','./manifest.webmanifest','./icon.svg'];
const shell=new URL('./index.html',self.registration.scope).href;
const urls=new Set(ASSETS.map(path=>new URL(path,self.registration.scope).href));
self.addEventListener('install',event=>event.waitUntil(caches.open(CACHE).then(cache=>cache.addAll(ASSETS.map(path=>new Request(new URL(path,self.registration.scope).href,{cache:'reload'}))))));
self.addEventListener('activate',event=>event.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(key=>key.startsWith(PREFIX)&&key!==CACHE).map(key=>caches.delete(key)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',event=>{
 const req=event.request;if(req.method!=='GET')return;
 const url=new URL(req.url);
 // Support the directory entry point on static hosts, including offline launch.
 if(req.mode==='navigate' && url.origin===self.location.origin && url.pathname===new URL(self.registration.scope).pathname){
  event.respondWith(caches.open(CACHE).then(cache=>cache.match(shell)).then(cached=>cached||fetch(req)));return;
 }
 if(!urls.has(req.url))return;
 // Serve matching release assets; never cache API responses or financial records.
 event.respondWith(caches.open(CACHE).then(cache=>cache.match(req)).then(cached=>cached||fetch(req)));
});
