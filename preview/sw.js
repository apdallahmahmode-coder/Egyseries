/* سينمازيكا — service worker
   الهدف: التطبيق يبقى قابل للتثبيت، والصفحات اللي اتزرت تفضل تفتح من غير نت.
   القواعد:
   - التنقّل (HTML) والـjson: الشبكة الأول، ولو النت قطع نستخدم آخر نسخة محفوظة.
   - الصور والسكربتات والاستايل: النسخة المحفوظة الأول (أسرع)، والتحديث في الخلفية.
   - أي طلب مش من نفس الموقع أو مش GET أو فيه Range (صوت/فيديو): بيعدي للشبكة زي ما هو.
   - الكاش بيتنضّف تلقائيًا: نسخ قديمة بتتشال، والصور بتتحفظ بحد أقصى. */
var VER='cz-2026-12-09-1';
var SHELL='cz-shell-'+VER, DATA='cz-data-'+VER, ASSET='cz-asset-'+VER;
var SHELL_FILES=['./','./index.html','./offline.html','./manifest.json','./icon-192.png','./icon-512.png','./apple-touch-icon.png'];
var ASSET_MAX=400;

self.addEventListener('install',function(e){
  e.waitUntil((async function(){
    var c=await caches.open(SHELL);
    for(var i=0;i<SHELL_FILES.length;i++){
      try{ var r=await fetch(SHELL_FILES[i],{cache:'reload'}); if(r&&r.ok) await c.put(SHELL_FILES[i],r) }catch(err){}
    }
    await self.skipWaiting();
  })());
});

self.addEventListener('activate',function(e){
  e.waitUntil((async function(){
    var ks=await caches.keys();
    await Promise.all(ks.map(function(k){ return (k===SHELL||k===DATA||k===ASSET)?null:caches.delete(k) }));
    await self.clients.claim();
  })());
});

async function prune(c,max){
  try{
    var ks=await c.keys();
    if(ks.length<=max) return;
    for(var i=0;i<ks.length-max;i++){ await c.delete(ks[i]) }
  }catch(e){}
}

self.addEventListener('fetch',function(e){
  var req=e.request;
  if(req.method!=='GET') return;
  var url;
  try{ url=new URL(req.url) }catch(err){ return }
  if(url.origin!==self.location.origin) return;
  if(req.headers.get('range')) return;

  if(req.mode==='navigate'){
    e.respondWith((async function(){
      try{
        var r=await fetch(req);
        try{ var c=await caches.open(SHELL); c.put('./index.html',r.clone()) }catch(err){}
        return r;
      }catch(err){
        var c2=await caches.open(SHELL);
        var m=await c2.match('./index.html')||await c2.match('./');
        if(m) return m;
        var off=await c2.match('./offline.html');
        if(off) return off;
        return new Response('<!doctype html><meta charset="utf-8"><title>مفيش اتصال</title><body style="background:#1b1f2a;color:#fff;font-family:system-ui;text-align:center;padding:40px">مفيش اتصال بالإنترنت</body>',{status:503,headers:{'Content-Type':'text/html; charset=utf-8'}});
      }
    })());
    return;
  }

  if(/\.json$/i.test(url.pathname)){
    e.respondWith((async function(){
      var c=await caches.open(DATA);
      try{
        var r=await fetch(req);
        if(r&&r.ok) c.put(req,r.clone());
        return r;
      }catch(err){
        var m=await c.match(req);
        if(m) return m;
        throw err;
      }
    })());
    return;
  }

  if(/\.(webp|png|jpe?g|svg|gif|woff2?|ttf|otf|js|css)$/i.test(url.pathname)){
    e.respondWith((async function(){
      var c=await caches.open(ASSET);
      var m=await c.match(req);
      if(m){
        fetch(req).then(function(r){ if(r&&r.ok){ c.put(req,r.clone()); prune(c,ASSET_MAX) } }).catch(function(){});
        return m;
      }
      try{
        var r2=await fetch(req);
        if(r2&&r2.ok){ c.put(req,r2.clone()); prune(c,ASSET_MAX) }
        return r2;
      }catch(err){
        var off2=await caches.open(SHELL);
        var o=await off2.match('./offline.html');
        if(o && req.destination==='image') return o;
        throw err;
      }
    })());
  }
});

self.addEventListener('message',function(e){
  if(e.data==='skip-waiting'){ try{ self.skipWaiting() }catch(err){} }
});
