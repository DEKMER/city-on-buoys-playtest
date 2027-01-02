'use strict';
const scope=self.registration.scope;
const prefix='buoys.'+new URL(scope).pathname+'.';
const version=prefix+'bbbbbfc597ef';
const shell=['index.html','manifest.webmanifest','icon-180.png','icon-192.png','icon-512.png'];
const content=["./Build/bbbbbfc597ef/Web.loader.js","./Build/bbbbbfc597ef/Web.data.unityweb","./Build/bbbbbfc597ef/Web.framework.js.unityweb","./Build/bbbbbfc597ef/Web.wasm.unityweb"];
const lengths=[110582,15399643,65946,6060169];
const sizes=new Map(content.map((file,i)=>[new URL(file,scope).href,lengths[i]]));
// A host can send a 200 HTML error page or a partial response during deployment.
// Never replace a complete working copy with those bytes.
function valid(url,response) {
  if(!response || response.status!==200 || response.type!=='basic')return false;
  if(!sizes.has(url))return true;
  const n=Number(response.headers.get('content-length'));
  return !/^text\/html/i.test(response.headers.get('content-type')||'') &&
    (!n || response.headers.has('content-encoding') || n===sizes.get(url));
}
const allowed=new Set([...content,...shell].map(href=>new URL(href,scope).href));
const start=new URL('index.html',scope).href;
async function complete(cache) {
  const keys=await cache.keys();
  if(keys.length!==allowed.size || keys.some(request=>!allowed.has(request.url)))return false;
  for(const url of sizes.keys())if(!valid(url,await cache.match(url)))return false;
  return true;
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
    if(!page || !(await page.text()).includes('content="bbbbbfc597ef"')) throw Error('Incomplete release on host');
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
  if(event.data!=='complete:bbbbbfc597ef') return;
  event.waitUntil((async()=>{
    const cache=await caches.open(version);
    for(const file of content) {
      const url=new URL(file,scope).href;
      if(!await cache.match(url)) {
        const response=await fetch(url);
        if(valid(url,response)) await cache.put(url,response);
      }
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
    if(valid(req.url,cached))return {body:cached};
    const body=await fetch(req);
    if(!valid(req.url,body))return {body};
    const save=cache.put(req,body.clone()).catch(()=>{});
    return {body,save};
  });
  event.respondWith(response.then(result=>result.body));
  event.waitUntil(response.then(result=>result.save));
});
