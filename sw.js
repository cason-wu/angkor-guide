const VERSION='6f6e6a3999';
const CACHE='angkor-'+VERSION;
const CORE=["./", "app.js", "basemap.svg", "data.json", "icon-180.png", "icon-192.png", "icon-512.png", "index.html", "manifest.webmanifest", "style.css", "precache.json"];
self.addEventListener('install',e=>{
  e.waitUntil(caches.open(CACHE).then(c=>Promise.all(CORE.map(u=>c.add(new Request(u,{cache:'reload'})).catch(()=>{})))).then(()=>self.skipWaiting()));
});
self.addEventListener('activate',e=>{
  // Migrate already-downloaded images from older caches before deleting
  // them, so an update never forces a full re-download before a trip.
  e.waitUntil((async()=>{
    const ks=await caches.keys();
    const old=ks.filter(k=>k.startsWith('angkor-')&&k!==CACHE);
    if(old.length){
      const cur=await caches.open(CACHE);
      for(const k of old){
        const oc=await caches.open(k);
        for(const req of await oc.keys()){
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
