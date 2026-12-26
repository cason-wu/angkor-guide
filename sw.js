const VERSION='1564d32e10';
const CACHE='angkor-'+VERSION;
const CORE=["./", "app.js", "basemap.svg", "data.json", "icon-180.png", "icon-192.png", "icon-512.png", "index.html", "manifest.webmanifest", "style.css", "precache.json"];
self.addEventListener('install',e=>{
  // Every core file must arrive. If one fails (flaky Wi-Fi) the install
  // fails and the browser retries on the next visit, so old and new
  // app.js / data.json are never mixed in one cache.
  e.waitUntil(caches.open(CACHE)
    .then(c=>c.addAll(CORE.map(u=>new Request(u,{cache:'reload'}))))
    .then(()=>self.skipWaiting()));
});
self.addEventListener('activate',e=>{
  // Move already-downloaded photos from older caches so an update never
  // forces a full re-download. Only photos the new version still lists
  // are moved (photo files carry a content hash in their name, so a
  // changed photo gets a new name and is downloaded fresh); old core
  // files and photos that are no longer used are dropped.
  e.waitUntil((async()=>{
    const ks=await caches.keys();
    const old=ks.filter(k=>k.startsWith('angkor-')&&k!==CACHE);
    if(old.length){
      const cur=await caches.open(CACHE);
      let keep=null;
      try{
        const r=await cur.match('precache.json');
        if(r){ const pc=await r.json(); keep=new Set(pc.images.map(u=>new URL(u,self.registration.scope).pathname)); }
      }catch(err){ keep=null; }
      for(const k of old){
        const oc=await caches.open(k);
        for(const req of await oc.keys()){
          const path=new URL(req.url).pathname;
          if(!path.includes('/img/')) continue;
          if(keep && !keep.has(path)) continue;
          if(!(await cur.match(req,{ignoreSearch:true}))){
            const r=await oc.match(req);
            if(r) await cur.put(req,r);
          }
        }
        await caches.delete(k);
      }
    }
    await self.clients.claim();
  })());
});
self.addEventListener('fetch',e=>{
  const req=e.request; if(req.method!=='GET') return;
  const url=new URL(req.url); if(url.origin!==location.origin) return;
  e.respondWith(caches.open(CACHE).then(async c=>{
    let r=await c.match(req,{ignoreSearch:true});
    if(!r && url.pathname.endsWith('/')) r=await c.match(url.pathname+'index.html');
    if(r) return r;
    try{ const n=await fetch(req); if(n.ok) c.put(req,n.clone()); return n; }
    catch(err){ return (await c.match('./index.html'))||new Response('離線中，這一頁還沒存到手機。',{status:503,headers:{'Content-Type':'text/plain; charset=utf-8'}}); }
  }));
});
