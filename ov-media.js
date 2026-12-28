/* =====================================================================
   ov-media.js — منطق التعديلات اليدوية للصور (بوستر الأعمال وصور المطربين)
   الدالّة دي بتشتغل في المتصفح (window.CZOvMedia) وفي node للتيست (module.exports).
   - الدوال الأساسية (الحجم، الـids، دمج المستند، تطبيق البوستر، الكاش) كلها نقية.
   - الجزء اللي بيلمس الكانڤس والملفات في آخر الملف، وبيتنادى من لوحة التحرير بس.
   ===================================================================== */
(function(g,factory){
  var api=factory();
  if(typeof module==='object'&&module&&module.exports) module.exports=api;
  g.CZOvMedia=api;
})(typeof window!=='undefined'?window:(typeof globalThis!=='undefined'?globalThis:this),function(){
  var MAX_SIDE=600;                 /* أطول ضلع بعد التصغير */
  var TARGET_BYTES=160*1024;        /* الهدف: صورة ما تعدّيش ١٦٠ ك.ب */
  var MAX_UPLOAD_BYTES=300*1024;    /* سقف القاعدة في storage.rules */
  var MAX_SOURCE_BYTES=25*1024*1024;
  var QUALITY=[0.85,0.75,0.65,0.55];
  var BUCKET='cinemazika.firebasestorage.app';
  var STORE_PREFIX='https://firebasestorage.googleapis.com/v0/b/'+BUCKET+'/o/';
  var MAP_KEYS=['titles','descs','why','singers','posters','artists'];
  var ID_RE=/^[A-Za-z0-9_\-]{1,80}$/;
  /* الـregex بيمسك p/<id>.webp، ولو قبلها رابط كامل لـcz-assets أو ../ بياخده كله */
  var POSTER_RE=/(https?:\/\/[^\/"'\s()]+\/(?:[^"'\s()]*\/)?|\.\.\/)?p\/([A-Za-z0-9_\-]+)\.webp/g;
  var SG_RE=/(?:^|\/)sg\/([A-Za-z0-9_\-]+)\.webp(?:[?#].*)?$/;

  function hasOwn(o,k){ return !!o && Object.prototype.hasOwnProperty.call(o,k) }
  function isValidId(id){ return typeof id==='string' && ID_RE.test(id) }

  /* ---------- حجم الصورة بعد التصغير ---------- */
  function resizeDims(w,h,max){
    max=max||MAX_SIDE;
    w=Number(w); h=Number(h);
    if(!(w>0)||!(h>0)||!isFinite(w)||!isFinite(h)) return null;
    var long=Math.max(w,h);
    if(long<=max) return {w:Math.round(w)||1,h:Math.round(h)||1,scaled:false};
    var k=max/long;
    return {w:Math.max(1,Math.round(w*k)),h:Math.max(1,Math.round(h*k)),scaled:true};
  }

  /* ---------- المسار في التخزين والرابط العام ---------- */
  function storagePath(kind,id,stamp,mime){
    if(kind!=='posters'&&kind!=='artists') throw new Error('bad-kind');
    if(!isValidId(id)) throw new Error('bad-id');
    if(!/^\d+$/.test(String(stamp))) throw new Error('bad-stamp');
    var ext=(mime==='image/jpeg')?'jpg':'webp';
    return 'ov/'+kind+'/'+id+'-'+String(stamp)+'.'+ext;
  }
  function downloadUrl(path){
    return STORE_PREFIX+encodeURIComponent(path)+'?alt=media';
  }
  function isStorageUrl(u){
    return typeof u==='string' && u.indexOf(STORE_PREFIX)===0;
  }

  /* ---------- دمج المستند (من غير ما يمس الخرايط التانية) ---------- */
  function isEmptyVal(v){
    if(v==null||v==='') return true;
    if(typeof v==='object'&&!Array.isArray(v)&&Object.keys(v).length===0) return true;
    return false;
  }
  function cloneDoc(doc){
    var src=doc||{}, out={};
    Object.keys(src).forEach(function(k){ if(MAP_KEYS.indexOf(k)<0) out[k]=src[k] });
    MAP_KEYS.forEach(function(k){ out[k]=Object.assign({},(src[k]&&typeof src[k]==='object')?src[k]:{}) });
    return out;
  }
  /* يرجّع مستند جديد: الخريطة المطلوبة فيها id متحط أو متشال، والباقي زي ما هو */
  function mergeEntry(doc,map,id,value){
    if(MAP_KEYS.indexOf(map)<0) throw new Error('bad-map');
    if(typeof id!=='string'||!id) throw new Error('bad-id');
    var next=cloneDoc(doc);
    if(isEmptyVal(value)) delete next[map][id];
    else next[map][id]=value;
    return next;
  }
  /* يختم المستند بوقت الحفظ وبمالك المستند (أول حفظ بيملكه صاحب الحساب) */
  function stampDoc(doc,ownerUid,now){
    var next=cloneDoc(doc);
    next.v=now||Date.now();
    next.ownerUid=(doc&&doc.ownerUid)||ownerUid||'';
    return next;
  }

  /* ---------- تطبيق البوستر على أي نص (innerHTML أو src أو data-o) ---------- */
  function applyPosterUrls(v,posters){
    if(typeof v!=='string'||!posters||v.indexOf('p/')<0) return v;
    return v.replace(POSTER_RE,function(m,prefix,id){
      var u=hasOwn(posters,id)?posters[id]:null;
      return isStorageUrl(u)?u:m;
    });
  }

  /* ---------- صور المطربين: __PICS ---------- */
  /* pics: الخريطة الحية (window.__PICS)، originals: الأصل قبل أول تغيير، artists: الـoverride */
  function applyArtistPics(pics,originals,artists){
    var a=artists||{};
    Object.keys(originals).forEach(function(id){
      if(isStorageUrl(a[id])) return;
      if(originals[id]===undefined) delete pics[id]; else pics[id]=originals[id];
      delete originals[id];
    });
    Object.keys(a).forEach(function(id){
      if(!isStorageUrl(a[id])) return;
      if(!hasOwn(originals,id)) originals[id]=hasOwn(pics,id)?pics[id]:undefined;
      pics[id]=a[id];
    });
    return pics;
  }
  function artistIdFromSrc(s){
    var m=typeof s==='string'?SG_RE.exec(s):null;
    return m?m[1]:null;
  }

  /* ---------- الكاش ---------- */
  function cacheFresh(c,now,ttl){
    if(!c||typeof c.t!=='number') return false;
    var age=now-c.t;
    return age>=0 && age<ttl;
  }

  /* ---------- الجزء اللي في المتصفح بس ---------- */
  function loadImage(file){
    return new Promise(function(res,rej){
      var url=URL.createObjectURL(file), im=new Image();
      im.onload=function(){ res({img:im,url:url,w:im.naturalWidth,h:im.naturalHeight}) };
      im.onerror=function(){ URL.revokeObjectURL(url); rej(new Error('bad-image')) };
      im.src=url;
    });
  }
  function canvasBlob(c,type,q){
    return new Promise(function(res){ c.toBlob(function(b){ res(b) },type,q) });
  }
  /* webp أولًا، ولو المتصفح رجّع png (زي سفاري القديم) بنستخدم jpeg. بنقلل الجودة لحد ما نوصل للهدف */
  function encodeCanvas(c){
    var mode='image/webp';
    function step(i){
      return canvasBlob(c,mode,QUALITY[i]).then(function(b){
        if(!b) throw new Error('encode-failed');
        if(b.type!==mode){
          if(mode==='image/jpeg') throw new Error('encode-failed');
          mode='image/jpeg'; return step(0);
        }
        if(b.size<=TARGET_BYTES||i+1>=QUALITY.length) return b;
        return step(i+1);
      });
    }
    return step(0);
  }
  function resizeFile(file){
    if(!file) return Promise.reject(new Error('no-file'));
    if(file.type && file.type.indexOf('image/')!==0) return Promise.reject(new Error('not-image'));
    if(file.size>MAX_SOURCE_BYTES) return Promise.reject(new Error('too-big'));
    return loadImage(file).then(function(im){
      var d=resizeDims(im.w,im.h,MAX_SIDE);
      if(!d){ URL.revokeObjectURL(im.url); throw new Error('bad-image') }
      var c=document.createElement('canvas'); c.width=d.w; c.height=d.h;
      var ctx=c.getContext('2d');
      if(!ctx){ URL.revokeObjectURL(im.url); throw new Error('no-canvas') }
      ctx.drawImage(im.img,0,0,d.w,d.h);
      return encodeCanvas(c).then(function(b){
        URL.revokeObjectURL(im.url);
        if(b.size>MAX_UPLOAD_BYTES) throw new Error('too-big');
        return {blob:b,mime:b.type,w:d.w,h:d.h};
      });
    });
  }

  return {
    MAX_SIDE:MAX_SIDE, TARGET_BYTES:TARGET_BYTES, MAX_UPLOAD_BYTES:MAX_UPLOAD_BYTES, BUCKET:BUCKET,
    MAP_KEYS:MAP_KEYS,
    resizeDims:resizeDims, isValidId:isValidId, storagePath:storagePath, downloadUrl:downloadUrl,
    isStorageUrl:isStorageUrl, cloneDoc:cloneDoc, mergeEntry:mergeEntry, stampDoc:stampDoc,
    applyPosterUrls:applyPosterUrls, applyArtistPics:applyArtistPics, artistIdFromSrc:artistIdFromSrc,
    cacheFresh:cacheFresh, resizeFile:resizeFile
  };
});
