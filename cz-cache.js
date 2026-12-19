/* سينمازيكا — طبقة الكاش المحلي للبيانات (cz-cache.js)
   ------------------------------------------------------------------
   المشكلة اللي بتحلها: الشل بيجيب films.json و series.json و posters.json ...
   من الشبكة في كل فتح، ومع كل نشر جديد الرقم CZV بيتغيّر فالملفات بتتحمّل تاني
   من الأول (ميجابايتات على نت موبايل). والـservice worker لوحده مايكفيش لو
   التطبيق شغال في WebView من غير دعم service worker.

   الحل: نخزّن كل ملف JSON في IndexedDB بمفتاح من غير رقم الإصدار (?v=).
   - أول فتح: بنجيب من الشبكة ونحفظ.
   - كل فتح بعده: بنعرض النسخة المحفوظة فورًا (صفر شبكة)، وبنطلب الجديدة في
     الخلفية؛ النسخة الجديدة بتتحفظ وبتظهر في الفتحة اللي بعدها.
   - لو النت قطع: النسخة المحفوظة بتشتغل عادي.
   - الملفات اللي مش بتتفتح بتتشال لوحدها (LRU) عشان ما نملّيش الجهاز.

   بيتحمّل بسكريبت تاج واحد في <head> ومحتاجش أي تعديل تاني في index.html.
   ------------------------------------------------------------------ */
(function(){
'use strict';
if(window.czCache) return;

var DBNAME='czcache', DBVER=1, BODY='f', INDEX='z';
var BUDGET=60*1024*1024;      /* أقصى حجم لملفات JSON المحفوظة (60 ميجا) */
var CORE=[
  /* ملفات صغيرة بس. films/series/songs مش هنا: التطبيق بيجيبهم لوحده وقت الحاجة،
     وتسخينهم في الخلفية على نت بطيء بيزاحم اللي المستخدم بيعمله. */
  'posters.json','posters_removed.json','hidden_ids.json','genres.json','countries.json',
  'types.json','film_totals.json','trending.json','now.json','pdim.json','lists.json',
  'articles.json','cartoons.json','plays.json','recent.json','schedule_section.json',
  'song_types.json'
];
var origFetch=window.fetch?window.fetch.bind(window):null;
if(!origFetch) return;

/* ---------- IndexedDB ---------- */
var dbp=null, DBWAIT=2500;
function db(){
  if(dbp) return dbp;
  dbp=new Promise(function(res,rej){
    if(!window.indexedDB){ rej(0); return }
    var r=indexedDB.open(DBNAME,DBVER), done=0;
    /* RULE (١٥ ديسمبر): فتح IndexedDB ممكن يتعلّق للأبد لو اتصال قديم (تاب تاني أو نسخة
       سابقة من التطبيق) فاتح النسخة القديمة — الـopen بيستنى onblocked ومبيوصلش لحاجة.
       قبل كده ده كان بيخلّي **كل** fetch لملف JSON معلّق، فالصفحة تفضل فاضية من غير أي خطأ.
       دلوقتي: مهلة ٢.٥ ثانية + onblocked = نرجع من غير كاش ونكمّل من الشبكة. */
    var tm=setTimeout(function(){ if(!done){ done=1; rej('timeout') } },DBWAIT);
    function fail(v){ if(done) return; done=1; clearTimeout(tm); rej(v) }
    r.onupgradeneeded=function(){
      var d=r.result;
      if(!d.objectStoreNames.contains(BODY)) d.createObjectStore(BODY);
      if(!d.objectStoreNames.contains(INDEX)) d.createObjectStore(INDEX);
    };
    r.onsuccess=function(){ if(done){ try{ r.result.close() }catch(e){} return } done=1; clearTimeout(tm); res(r.result) };
    r.onerror=function(){ fail(r.error) };
    r.onblocked=function(){ fail('blocked') };
  }).catch(function(){ dbp=null; return null });
  return dbp;
}
function getBody(k){ return db().then(function(d){ if(!d) return null;
  return new Promise(function(res){ var q=d.transaction(BODY,'readonly').objectStore(BODY).get(k);
    q.onsuccess=function(){ res(q.result||null) }; q.onerror=function(){ res(null) } }) }) }
function putBody(k,v){ return db().then(function(d){ if(!d) return;
  return new Promise(function(res){ var t=d.transaction(BODY,'readwrite'); t.objectStore(BODY).put(v,k);
    t.oncomplete=function(){ res(1) }; t.onerror=function(){ res(0) } }) }) }
function delBoth(k){ return db().then(function(d){ if(!d) return;
  return new Promise(function(res){ var t=d.transaction([BODY,INDEX],'readwrite');
    t.objectStore(BODY).delete(k); t.objectStore(INDEX).delete(k);
    t.oncomplete=function(){ res(1) }; t.onerror=function(){ res(0) } }) }) }
function putIdx(k,v){ return db().then(function(d){ if(!d) return;
  return new Promise(function(res){ var t=d.transaction(INDEX,'readwrite'); t.objectStore(INDEX).put(v,k);
    t.oncomplete=function(){ res(1) }; t.onerror=function(){ res(0) } }) }) }
function allIdx(){ return db().then(function(d){ if(!d) return [];
  return new Promise(function(res){ var out=[], q=d.transaction(INDEX,'readonly').objectStore(INDEX).openCursor();
    q.onsuccess=function(){ var c=q.result; if(!c){ res(out); return } out.push([c.key,c.value]); c.continue() };
    q.onerror=function(){ res(out) } }) }) }

/* ---------- المساحة: نشيل الأقدم استخدامًا لما نعدّي الحد ---------- */
var trimming=0;
function trim(){
  if(trimming) return Promise.resolve(); trimming=1;
  return allIdx().then(function(rows){
    var total=0, i;
    for(i=0;i<rows.length;i++) total+=(rows[i][1]&&rows[i][1].s)||0;
    if(total<=BUDGET){ trimming=0; return }
    rows.sort(function(a,b){ return ((a[1]&&a[1].u)||0)-((b[1]&&b[1].u)||0) });
    var k=0;
    return (function next(){
      if(total<=BUDGET*0.85 || k>=rows.length){ trimming=0; return Promise.resolve() }
      var r=rows[k++];
      total-=(r[1]&&r[1].s)||0;
      return delBoth(r[0]).then(next);
    })();
  }).catch(function(){ trimming=0 });
}

/* ---------- مساعدة ---------- */
function keyOf(u){
  try{ var a=new URL(u,location.href); if(a.origin!==location.origin) return null;
    /* RULE (١٥ ديسمبر): المفتاح كان بيرمي الـquery، فـ`albums_v10.json?v=BUILD` بيتخزن تحت
       نفس مفتاح النسخة القديمة — وأي تحديث لملف بيانات كبير مايبانش للمستخدم غير في زيارة
       تانية (لما التحديث الخلفي يخلص). المفتاح بقى بياخد v= معاه. */
    var v=a.searchParams.get('v');
    return v ? (a.pathname+'?v='+v) : a.pathname
  }catch(e){ return null }
}
function withVer(u){
  var v=window.CZV||'';
  if(!v) return u;
  return u+(u.indexOf('?')<0?'?v='+v:'&v='+v);
}
function cachedResponse(rec){
  return new Response(rec.b,{status:200,statusText:'OK',headers:{'Content-Type':rec.t||'application/json; charset=utf-8','X-CZ-Cache':'1'}});
}
function storeResp(k,r){
  var etag=r.headers.get('ETag'), lm=r.headers.get('Last-Modified'), ct=r.headers.get('Content-Type');
  return r.arrayBuffer().then(function(buf){
    return putBody(k,{b:buf,t:ct,e:etag,l:lm,v:build(),d:Date.now()}).then(function(ok){
      if(!ok) return;
      return putIdx(k,{s:buf.byteLength,u:Date.now()}).then(trim);
    });
  }).catch(function(){});
}

/* ---------- متى نجيب نسخة جديدة من الشبكة؟ ----------
   بنقارن رقم البناء اللي الملف اتحفظ بيه بالرقم الحالي (window.CZV).
   نفس الرقم = مفيش نشر جديد = مفيش داعي نلمس الشبكة خالص.
   رقم مختلف = فيه نشر جديد = نجيب في الخلفية واللي بيتعرض فورًا هو المحفوظ.
   وأي حال، أي ملف عدّى عليه ٢٤ ساعة بيتجدد لوحده كأمان. */
function build(){ return window.CZV||'' }
function stale(rec){
  if(!rec) return true;
  if(rec.v!==build()) return true;
  return (Date.now()-(rec.d||0)) > 24*3600*1000;
}

/* ---------- الملفات اليومية: الشبكة الأول ----------
   now.json و boxoffice.json و film_totals.json و schedule_section.json (جدول اللي بيتعرض) بيتغيّروا كل يوم. لو عرضناهم من الكاش
   الأول، المستخدم بيشوف أرقام إمبارح في أول فتحة والجديد في اللي بعدها. فدول بس
   بنجيبهم من الشبكة الأول؛ ولو النت قطع أو السيرفر رجّع خطأ، بنعرض النسخة المحفوظة.
   الباقي زي ما هو: الكاش الأول والتحديث في الخلفية. */
/* ملفات الأنمي (preview/anime/*.json) صغيرة ومحتواها بيتصلّح كتير (أسماء، بوسترات،
   ترتيب)، ولو عرضناها من الكاش الأول المستخدم بيشوف نسخة قديمة في أول فتحة بعد كل
   نشر. فبنجيبها من الشبكة الأول زي الملفات اليومية، والكاش بديل لو النت قطع. */
var FRESH=/(^|\/)(now|boxoffice|film_totals|schedule_section|recent|trending|posters|films|lists|songs|albums_v6|albums_v10|albums|crew_index|crew_index_names|artists_extra|actors_index|actor_foreign|pcrew|music_genres|articles|legacy|album_id_map|runtime|awards)\.json$|(^|\/)anime\/(index|genres|pindex|search|f\/\d+|p\/\d+)\.json$|(^|\/)foreign\/(index|genres|pindex|poster_ids|search|dir|f\/\d+|p\/\d+)\.json$/i;
function netFirst(k,input,init){
  /* cache:'no-store' مهم: من غيره المتصفح بيرد من كاش HTTP بتاعه (transferSize=0)
     ويفضل يعرض نسخة قديمة لحد ما الـmax-age يخلص. إحنا عايزين الشبكة بجد. */
  var o={}; try{ if(init) for(var q in init) o[q]=init[q] }catch(e){}
  /* RULE (19 ديسمبر): no-cache بدل no-store — المتصفح بيعمل revalidation بـIf-None-Match
     وبياخد ٣٠٤ من غير بودي لو الملف ما اتغيّرش، بدل ما ينزّل الملف كامل في كل فتحة. */
  o.cache='no-cache';
  return origFetch(input,o).then(function(r){
    if(r&&r.ok){ storeResp(k,r.clone()); return r }
    return getBody(k).then(function(rec){ return rec?cachedResponse(rec):r });
  }).catch(function(){
    return getBody(k).then(function(rec){ return rec?cachedResponse(rec):origFetch(input,init) });
  });
}

/* ---------- التحديث في الخلفية ---------- */
var inflight={};

/* ---------- إعادة تحقق خفيفة في كل فتحة ----------
   المشكلة اللي بتحلها: لو النشر لسه طازة والـCDN لسه بيرجّع النسخة القديمة،
   النسخة القديمة كانت بتتحفظ برقم البناء الجديد، فـstale() بترجّع false
   والملف يفضل قديم لحد ٢٤ ساعة. هنا بنبعت طلب شرطي (If-None-Match) مرة واحدة
   لكل ملف في كل فتحة: لو الملف زي ما هو (304) مفيش أي تحميل، ولو اتغيّر
   بنستبدل المحفوظ فورًا. الطلب الشرطي كلفته بايتات قليلة حتى على ملف ٣ ميجا. */
var revaled={};
function reval(k,href,rec){
  if(revaled[k]) return;
  revaled[k]=1;
  if(navigator.onLine===false) return;
  if(slowNet()) return;
  var h={};
  try{ if(rec.e) h['If-None-Match']=rec.e; else if(rec.l) h['If-Modified-Since']=rec.l; }catch(e){}
  origFetch(withVer(href),{cache:'no-store',headers:h}).then(function(r){
    if(!r) return;
    if(r.status===304){ putIdx(k,{s:(rec.b&&rec.b.byteLength)||0,u:Date.now()}); return }
    if(r.ok) return storeResp(k,r);
  }).catch(function(){});
}
function refresh(k,href,rec){
  if(inflight[k]) return inflight[k];
  if(navigator.onLine===false) return Promise.resolve();
  /* على نت بطيء أو Save-Data: مانسحبش ميجابايتات في الخلفية مع كل نشر.
     بنستنى لحد ما النسخة المحفوظة تبقى أقدم من ٢٤ ساعة. */
  if(slowNet() && !(rec && (Date.now()-(rec.d||0))>24*3600*1000)) return Promise.resolve();
  inflight[k]=origFetch(withVer(href)).then(function(r){
    if(!r) return;
    if(r.status===304) return;
    if(r.ok) return storeResp(k,r);
  }).catch(function(){}).then(function(){ delete inflight[k] });
  return inflight[k];
}

/* ---------- الـfetch ---------- */
function race(p,ms){
  return new Promise(function(res){
    var done=0, t=setTimeout(function(){ if(!done){ done=1; res(null) } },ms);
    p.then(function(v){ if(!done){ done=1; clearTimeout(t); res(v) } },
           function(){ if(!done){ done=1; clearTimeout(t); res(null) } });
  });
}
window.fetch=function(input,init){
  var url, method='GET';
  try{
    if(typeof input==='string'){ url=input }
    else if(input&&input.url){ url=input.url; method=(input.method||'GET') }
    if(init&&init.method) method=init.method;
  }catch(e){ return origFetch(input,init) }

  if(method.toUpperCase()!=='GET' || !url) return origFetch(input,init);
  if(!/\.json(\?|$)/i.test(url)) return origFetch(input,init);

  var k=keyOf(url);
  if(!k) return origFetch(input,init);
  /* الملفات اليومية: من الشبكة الأول، والكاش بديل لو النت قطع */
  if(FRESH.test(k)) return netFirst(k,input,init);

  /* أي قراءة من الكاش ليها سقف زمني: لو الكاش نفسه اتعلّق، الشبكة هي اللي ترد */
  return race(getBody(k),2000).then(function(rec){
    if(rec){
      putIdx(k,{s:(rec.b&&rec.b.byteLength)||0,u:Date.now()});
      if(stale(rec)) refresh(k,url,rec);      /* الجديد ينزل في الخلفية */
      else reval(k,url,rec);                  /* فتحة جديدة: تحقق شرطي رخيص بدل انتظار ٢٤ ساعة */
      return cachedResponse(rec);
    }
    return origFetch(input,init).then(function(r){
      if(r&&r.ok) storeResp(k,r.clone());
      return r;
    });
  }).catch(function(){ return origFetch(input,init) });
};

/* ---------- تسخين الكاش بعد أول فتح (بس على نت محترم) ---------- */
var warmed=0;
function slowNet(){
  try{
    var c=navigator.connection||{};
    if(c.saveData) return true;
    if(/^(slow-2g|2g|3g)$/.test(c.effectiveType||'')) return true;
  }catch(e){}
  return false;
}
function warm(){
  if(warmed) return warmed;
  warmed=1;
  if(slowNet()) return Promise.resolve();
  var i=0;
  return (function next(){
    if(i>=CORE.length) return Promise.resolve();
    var p=CORE[i++];
    var k=keyOf(p);
    return getBody(k).then(function(rec){
      if(rec) return;
      return origFetch(withVer(p)).then(function(r){ if(r&&r.ok) return storeResp(k,r) }).catch(function(){});
    }).then(function(){ return new Promise(function(res){ setTimeout(res,200) }) }).then(next);
  })();
}

/* ---------- معلومات للاختبار ---------- */
window.czCache={
  warm:warm,
  stats:function(){ return allIdx().then(function(rows){
    var b=0, i; for(i=0;i<rows.length;i++) b+=(rows[i][1]&&rows[i][1].s)||0;
    return {files:rows.length, bytes:b, budget:BUDGET, keys:rows.map(function(r){return r[0]})};
  }) },
  clear:function(){ return db().then(function(d){ if(!d) return;
    return new Promise(function(res){ var t=d.transaction([BODY,INDEX],'readwrite');
      t.objectStore(BODY).clear(); t.objectStore(INDEX).clear();
      t.oncomplete=function(){ res(1) }; t.onerror=function(){ res(0) } }) }) },
  version:1
};

/* ---------- التشغيل ---------- */
function boot(){
  try{ if(navigator.storage&&navigator.storage.persist) navigator.storage.persist().catch(function(){}) }catch(e){}
  var go=function(){ setTimeout(function(){ try{ warm() }catch(e){} },5000) };
  if(document.readyState==='complete') go();
  else window.addEventListener('load',go);
}
boot();
})();
