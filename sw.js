const VERSION='a51aecc418';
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
          if(!path.includes('/img/') && !path.includes('/audio/')) continue;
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
  // Audio: Safari asks for byte ranges and needs 206 answers to play and seek,
  // so serve ranges from the cached file (fetching the whole file once if needed).
  const range=req.headers.get('range');
  if(range && url.pathname.includes('/audio/')){
    e.respondWith(caches.open(CACHE).then(async c=>{
      let r=await c.match(url.pathname.replace(/^.*?\/audio\//,'audio/'),{ignoreSearch:true})||await c.match(req.url,{ignoreSearch:true});
      if(!r){ try{ const n=await fetch(req.url); if(!n.ok) return n; await c.put(req.url,n.clone()); r=n; }catch(err){ return new Response('',{status:503}); } }
      const buf=await r.arrayBuffer(), size=buf.byteLength;
      const m=/bytes=(\d*)-(\d*)/.exec(range)||[];
      let start=m[1]?parseInt(m[1],10):0, end=m[2]?parseInt(m[2],10):size-1;
      if(!m[1]&&m[2]){ start=Math.max(0,size-parseInt(m[2],10)); end=size-1; }
      end=Math.min(end,size-1);
      if(start>end||start>=size) return new Response('',{status:416,headers:{'Content-Range':'bytes */'+size}});
      return new Response(buf.slice(start,end+1),{status:206,headers:{'Content-Type':r.headers.get('Content-Type')||'audio/mp4',
        'Content-Range':'bytes '+start+'-'+end+'/'+size,'Content-Length':String(end-start+1),'Accept-Ranges':'bytes'}});
    }));
    return;
  }
  e.respondWith(caches.open(CACHE).then(async c=>{
    let r=await c.match(req,{ignoreSearch:true});
    if(!r && url.pathname.endsWith('/')) r=await c.match(url.pathname+'index.html');
    if(r) return r;
    try{ const n=await fetch(req); if(n.ok) c.put(req,n.clone()); return n; }
    catch(err){ return (await c.match('./index.html'))||new Response('離線中，這一頁還沒存到手機。',{status:503,headers:{'Content-Type':'text/plain; charset=utf-8'}}); }
  }));
});
