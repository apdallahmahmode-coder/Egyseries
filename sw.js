/* سينمازيكا — service worker v2
   ------------------------------------------------------------------
   الفرق عن النسخة اللي قبله:
   ١) فتح التطبيق بقى من الكاش الأول (فوري) والتحديث بينزل في الخلفية ويظهر
      في الفتحة اللي بعدها. قبل كده كان «الشبكة الأول»، يعني على نت ضعيف
      الفتحة كانت بتستنى الشبكة قبل ما ترسم أي حاجة.
   ٢) ملفات JSON مابقتش بتتعدّي هنا خالص: cz-cache.js هو اللي بيخزّنها في
      IndexedDB بمفتاح من غير رقم الإصدار، فالنشر الجديد مايجبرش حد يعيد
      تحميل ميجابايتات.
   ٣) الصور والسكربتات: من الكاش فورًا، بتحديث في الخلفية، وبحد أقصى للحجم
      (مش عدد ملفات) عشان ما نملّيش جهاز المستخدم.
   ٤) الصور اللي بتفشل أوفلاين بترجع فشل عادي، والتطبيق بيرسم كارت العنوان
      المصمم بدالها (أحسن من صورة مكسورة).
   ------------------------------------------------------------------ */
var VER='cz2-202612281450';
var SHELL='cz2-shell-'+VER, ASSET='cz2-asset-'+VER;
var SHELL_FILES=['./','./index.html','./offline.html','./manifest.json',
  './icon-192.png','./icon-512.png','./apple-touch-icon.png',
  './cz-cache.js','./list-store.js?v=2026-12-28-1229','./ov-media.js?v=2026-12-28-1229','./fav-sync.js','./lib-cache.js','./artist_sort.js','./social.js','./profile-public.js','./singer_filters.js','./numerals.js','./i18n.js','./works_sort.js','./welcome.js'];
var ASSET_MAX_ENTRIES=700;
var ASSET_MAX_BYTES=60*1024*1024;
var SHELL_MAX_AGE=7*24*3600*1000;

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
    await Promise.all(ks.map(function(k){ return (k===SHELL||k===ASSET)?null:caches.delete(k) }));
    await self.clients.claim();
    pruneAssets();
  })());
});

/* ------- حد المساحة للصور (بالحجم، والأقدم استخدامًا بيتشال الأول) ------- */
function pruneAssets(){
  return caches.open(ASSET).then(async function(c){
    var ks=await c.keys();
    if(!ks.length) return;
    var total=0, rows=[];
    for(var i=0;i<ks.length;i++){
      var r=await c.match(ks[i]);
      var sz=r?(parseInt(r.headers.get('Content-Length')||'0',10)||0):0;
      total+=sz; rows.push([ks[i],sz]);
    }
    var n=ks.length;
    for(var j=0;j<rows.length && (total>ASSET_MAX_BYTES*0.85 || n>ASSET_MAX_ENTRIES*0.85);j++){
      total-=rows[j][1]; n--;
      await c.delete(rows[j][0]);
    }
  }).catch(function(){});
}

function isAsset(url){
  return /\.(webp|png|jpe?g|svg|gif|ico|woff2?|ttf|otf|js|css)$/i.test(url.pathname);
}

self.addEventListener('fetch',function(e){
  var req=e.request;
  if(req.method!=='GET') return;
  var url;
  try{ url=new URL(req.url) }catch(err){ return }
  if(url.origin!==self.location.origin) return;
  if(req.headers.get('range')) return;
  /* RULE (18 Dec, root migration): the app lives at the root now and /preview/ is a redirect
     page. Without this the SW hijacked /preview/index.html and served the cached app shell,
     which then loaded assets from the old path and 404'd. Anything under /preview/ goes to
     the network untouched. */
  if(url.pathname.indexOf('/preview/')>=0) return;

  /* ---- فتح التطبيق: الكاش الأول ---- */
  if(req.mode==='navigate'){
    /* RULE (١٥ ديسمبر): الصفحات الثابتة (privacy.html / community-rules.html / delete-account.html)
       كانت بتتخطف بالشل، فالعنوان يبقى privacy.html#/home والمحتوى الرئيسية — ولينك «حذف الحساب»
       مطلوب في المتجر. أي تنقّل مش على شل التطبيق نفسه بيتفتح من الشبكة زي ما هو. */
    var _last = url.pathname.split('/').pop();
    if(_last && !/^index\.html?$/i.test(_last)) return;
    e.respondWith((async function(){
      var c=await caches.open(SHELL);
      var m=await c.match('./index.html')||await c.match('./');
      /* RULE (قرار المالك): الكاش بيتعرض فورًا، والتحديث بينزل في الخلفية لو الكاش عمره
         أكبر من ١٠ دقايق. ولو النسخة الجديدة مختلفة فعلاً (ETag) بنقول للصفحة، عشان لينك
         عميق (مطرب/عمل/فنان) يتفتح من الهاش بدل ما يقعد على الرئيسية بنسخة قديمة. */
      /* RULE: stale-while-revalidate — الكاش بيتعرض فورًا، والتحديث بينزل في الخلفية،
         فالفتحة الجاية بتبقى على أحدث بيلد. من غير أي انتظار على الشبكة. */
      var _net=fetch(req,{cache:'no-cache'}).then(function(r){ if(r&&r.ok){ try{ c.put('./index.html',r.clone()) }catch(x){} } return r });
      if(m){ e.waitUntil(_net.catch(function(){})); return m }
      try{ return await _net }catch(err){}

      try{
        var r=await fetch(req);
        if(r&&r.ok){ var c2=await caches.open(SHELL); c2.put('./index.html',r.clone()) }
        return r;
      }catch(err){
        var off=await c.match('./offline.html');
        if(off) return off;
        return new Response('<!doctype html><meta charset="utf-8"><title>مفيش اتصال</title><body style="background:#1f1a2e;color:#fff;font-family:system-ui;text-align:center;padding:40px">مفيش اتصال بالإنترنت</body>',{status:503,headers:{'Content-Type':'text/html; charset=utf-8'}});
      }
    })());
    return;
  }

  /* ---- JSON: cz-cache.js بيتعامل معاه، مش بنلمسه هنا ---- */
  if(/\.json$/i.test(url.pathname)) return;

  /* ---- صور وسكربتات: من الكاش فورًا + تحديث في الخلفية ---- */
  if(isAsset(url)){
    e.respondWith((async function(){
      var c=await caches.open(ASSET);
      var m=await c.match(req);
      if(m){
        fetch(req).then(function(r){ if(r&&r.ok) c.put(req,r.clone()) }).catch(function(){});
        return m;
      }
      try{
        var r2=await fetch(req);
        if(r2&&r2.ok){ c.put(req,r2.clone()); if(Math.random()<0.05) pruneAssets() }
        return r2;
      }catch(err){ throw err }
    })());
  }
});

self.addEventListener('message',function(e){
  var d=e.data;
  if(d==='skip-waiting'||(d&&d.t==='czSkip')){ try{ self.skipWaiting() }catch(err){} return }
  if(d==='cz-clear'){
    e.waitUntil(caches.keys().then(function(ks){ return Promise.all(ks.map(function(k){ return caches.delete(k) })) }));
    return;
  }
  if(d&&d.type==='cz-stats'){
    e.waitUntil((async function(){
      var out={};
      var ks=await caches.keys();
      for(var i=0;i<ks.length;i++){ var c=await caches.open(ks[i]); out[ks[i]]=(await c.keys()).length }
      if(e.source) e.source.postMessage({type:'cz-stats-reply',caches:out});
    })());
  }
});
