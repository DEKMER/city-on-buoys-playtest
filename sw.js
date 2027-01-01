'use strict';
const scope=self.registration.scope;
const prefix='buoys.'+new URL(scope).pathname+'.';
const version=prefix+'48bddbbfa024';
const shell=['index.html','manifest.webmanifest','icon-180.png','icon-192.png','icon-512.png'];
const content=["./Build/48bddbbfa024/Web.loader.js","./Build/48bddbbfa024/Web.data.unityweb","./Build/48bddbbfa024/Web.framework.js.unityweb","./Build/48bddbbfa024/Web.wasm.unityweb"];
const allowed=new Set([...content,...shell].map(href=>new URL(href,scope).href));
const start=new URL('index.html',scope).href;
async function complete(cache) {
  const keys=await cache.keys();
  return keys.length===allowed.size && keys.every(request=>allowed.has(request.url));
}
self.addEventListener('install',event=>{
  event.waitUntil((async()=>{
    // In WebKit, retrying addAll on a failed installation can silently leave its cache empty.
    // Recreate only this incomplete candidate. Keep the previous playable release and user data.
    if(await caches.has(version) && !(await complete(await caches.open(version)))) {
      await caches.delete(version);
    }
    const cache=await caches.open(version);
    await cache.addAll(shell.map(file=>new Request(new URL(file,scope),{cache:'reload'})));
    // Preserve a complete previous release if a later download is interrupted.
    const page=await cache.match(start);
    if(!page || !(await page.text()).includes('content="48bddbbfa024"')) throw Error('Incomplete release on host');
    if(self.registration.active) {
      await cache.addAll(content.map(file=>new URL(file,scope).href));
      if(!(await complete(cache))) throw Error('Incomplete player cache');
      await self.skipWaiting();
    }
  })());
});
self.addEventListener('activate',event=>{
  event.waitUntil((async()=>{
    await self.clients.claim();
    // Only clean up our own namespace. A github.io origin can host multiple games.
    // An already open window can still ask for the previous version of the loader.
    // Keep exactly one complete previous release until the next successful update.
    const keys=(await caches.keys()).filter(k=>k.startsWith(prefix) && k!==version).reverse();
    let retained=false;
    for(const key of keys) {
      if(!retained && (await (await caches.open(key)).keys()).length===allowed.size) retained=true;
      else await caches.delete(key);
    }
  })());
});
// Complete the initial cache if the game started before the worker was ready.
self.addEventListener('message',event=>{
  if(event.data!=='complete:48bddbbfa024') return;
  event.waitUntil((async()=>{
    const cache=await caches.open(version);
    for(const file of content) {
      const url=new URL(file,scope).href;
      if(!await cache.match(url)) await cache.add(url);
    }
  })());
});
self.addEventListener('fetch',event=>{
  const req=event.request;
  if(req.method!=='GET') return;
  if(req.mode==='navigate' && (req.url.split('?')[0]===scope || req.url.split('?')[0]===start)) {
    // The cached page and its four Unity files must use the same version.
    // The registration checks for a replacement on each online launch.
    event.respondWith(caches.open(version).then(async cache=>(await cache.match(start))||fetch(req)));
    return;
  }
  if(!allowed.has(req.url)) {
    const assets=new URL('Build/',scope).href;
    if(!req.url.startsWith(assets)) return;
    const old=req.url.slice(assets.length).match(/^([a-f0-9]{12})\/Web\.(?:loader\.js|(?:data|framework\.js|wasm)\.unityweb)$/);
    if(old) event.respondWith(caches.match(req,{cacheName:prefix+old[1]}).then(hit=>hit||fetch(req)));
    return;
  }
  const response=caches.open(version).then(async cache=>{
    const cached=await cache.match(req);
    if(cached) return {body:cached};
    const body=await fetch(req);
    if(!body.ok || body.type!=='basic') return {body};
    const save=cache.put(req,body.clone()).catch(()=>{});
    return {body,save};
  });
  event.respondWith(response.then(result=>result.body));
  event.waitUntil(response.then(result=>result.save));
});
