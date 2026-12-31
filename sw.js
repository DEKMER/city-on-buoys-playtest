'use strict';
const scope=self.registration.scope;
const prefix='buoys.'+new URL(scope).pathname+'.';
const version=prefix+'c37481b29812';
const shell=['index.html','manifest.webmanifest','icon-180.png','icon-192.png','icon-512.png'];
const content=["./Build/c37481b29812/Web.loader.js","./Build/c37481b29812/Web.data.unityweb","./Build/c37481b29812/Web.framework.js.unityweb","./Build/c37481b29812/Web.wasm.unityweb"];
const allowed=new Set([...content,...shell].map(href=>new URL(href,scope).href));
const start=new URL('index.html',scope).href;
self.addEventListener('install',event=>{
  event.waitUntil((async()=>{
    const cache=await caches.open(version);
    await cache.addAll(shell.map(file=>new Request(new URL(file,scope),{cache:'reload'})));
    // Preserve a complete previous release if a later download is interrupted.
    const page=await cache.match(start);
    if(!(await page.text()).includes('content="c37481b29812"')) throw Error('Incomplete release on host');
    if(self.registration.active) await cache.addAll(content.map(file=>new URL(file,scope).href));
  })());
});
self.addEventListener('activate',event=>{
  event.waitUntil((async()=>{
    await self.clients.claim();
    // Only clean up our own namespace. A github.io origin can host multiple games.
    const keys=await caches.keys();
    for (const key of keys) if(key.startsWith(prefix)&&key!==version) await caches.delete(key);
  })());
});
// Complete the initial cache if the game started before the worker was ready.
self.addEventListener('message',event=>{
  if(event.data!=='complete:c37481b29812') return;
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
  if(!allowed.has(req.url)) return;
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
