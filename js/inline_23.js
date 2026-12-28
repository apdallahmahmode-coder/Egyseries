
/* =====================================================================
   b500 — لوحة التحرير: تعديل نصوص الأعمال، صور البوستر، وصور المطربين
   المصدر: مستند واحد overrides/main في Firestore (قراءة عامة، كتابة للمالك بس).
   - الصور: المالك بيختار صورة من الموبايل → بتتصغّر في المتصفح (٦٠٠ بكسل تقريبًا)
     → بتترفع على Firebase Storage تحت ov/ → الرابط بيتحفظ في overrides/main.
   - الزيارات: البوستر وصورة المطرب بيتطبقوا على كل الناس. الكاش على الجهاز ٣٠ دقيقة،
     يعني قراءة واحدة للمستند كل ٣٠ دقيقة على الأكتر لكل جهاز (مش مع كل صفحة).
   - النصوص (العنوان والقصة وسطر «ليه تشوفه» والمطربين): للمالك بس زي ما كانت.
   - اللوحة بتتعمل في الصفحة لما المالك يفتحها بس. أي حد تاني مش هيشوف زرار ولا عنصر.
   الحماية الحقيقية في الـrules: firestore.rules و storage.rules (الكتابة على uid المالك بس).
   ===================================================================== */
(function(){
  var M=window.CZOvMedia;
  if(!M) return;
  var OV=null, OVK='cz_ov_v1', BID='overrides/main', LOADED=false, SERVER=false;
  var TTL=30*60*1000;
  /* b762: اللوحة مقفولة على uid صاحب التطبيق. أي حساب تاني: مفيش فتح، مفيش حفظ */
  var OWNER_UID='mJXpoeeRRBeNkTW6Q3DX4Npfl833';
  var ORIG_PICS={};
  function api(){ return window.czSocial||null }
  function uid(){ try{ var u=api()&&api().user(); return (u&&u.uid)||'' }catch(e){ return '' } }
  function E(s){ return String(s==null?'':s).replace(/[&<>"']/g,function(c){ return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c] }) }
  function cacheRaw(){ try{ var j=JSON.parse(localStorage.getItem(OVK)||'null'); return (j&&typeof j==='object')?j:null }catch(e){ return null } }
  function cachePut(d){ try{ localStorage.setItem(OVK,JSON.stringify({t:Date.now(),data:d})) }catch(e){} }
  function isOwner(){ return !!uid() && uid()===OWNER_UID }
  function setOV(d){ OV=d; cachePut(d) }

  /* التحميل: الزائر بيقرا المستند مرة في كل فتحة صفحة، ولو الكاش لسه طازة بيتخطى القراءة.
     المالك بيقرا لحد ما تنجح قراءة من السيرفر (SERVER)، ومن غيرها الحفظ بيتمنع عشان ما يمسحش الخرايط. */
  var PENDING=null;
  function ovLoad(){
    var owner=isOwner();
    var c=cacheRaw();
    if(!OV && c&&c.data) OV=c.data;
    var a=api(); if(!a||!a.fsReq) return Promise.resolve(OV);
    if(!owner && LOADED) return Promise.resolve(OV);
    if(!owner && M.cacheFresh(c,Date.now(),TTL)){ LOADED=true; return Promise.resolve(OV) }
    if(SERVER) return Promise.resolve(OV);
    if(PENDING) return PENDING;
    LOADED=true;
    PENDING=a.fsReq('/'+BID).then(function(d){
      setOV((d&&d.fields)?(a.fsDecFields(d.fields)||{}):{});
      SERVER=true; return OV;
    }).catch(function(e){
      if(e&&e.status===404){ setOV({}); SERVER=true; return OV }
      return OV;
    }).then(function(v){ PENDING=null; return v });
    return PENDING;
  }

  /* نصوص الأعمال والمطربين — للمالك بس */
  function applyText(){
    if(!OV) return;
    var t=OV.titles||{}, d=OV.descs||{}, w=OV.why||{}, ids={};
    Object.keys(t).forEach(function(k){ ids[k]=1 }); Object.keys(d).forEach(function(k){ ids[k]=1 });
    Object.keys(ids).forEach(function(id){
      var h=null; try{ h=window.wfind?window.wfind(id):null }catch(e){}
      if(!h) return;
      [h.w,h.p].forEach(function(r){ if(!r) return; if(t[id]!=null) r.t=t[id]; if(d[id]!=null) r.d=d[id] });
    });
    if(window.WHY){ Object.keys(w).forEach(function(k){ window.WHY[k]=w[k] }) }
    var sg=OV.singers||{};
    try{ if(window.SD&&SD.singers&&SD.singers.length){ SD.singers.forEach(function(r){ var o=sg[r.id]; if(!o) return; if(o.n) r.name=o.n; if(o.b!=null) r.b=o.b }) } }catch(e){}
  }

  /* الصور: صور المطربين في __PICS، والبوسترات في كل الصفحة (للكل) */
  var ATTRS=['src','data-src','data-o'];
  function applyMedia(){
    var pics=window.__PICS=window.__PICS||{};
    M.applyArtistPics(pics,ORIG_PICS,(OV&&OV.artists)||{});
    var posters=(OV&&OV.posters)||{};
    var imgs=document.querySelectorAll('img');
    for(var i=0;i<imgs.length;i++){
      var im=imgs[i];
      ATTRS.forEach(function(at){
        var v=im.getAttribute(at); if(!v) return;
        var nv=M.applyPosterUrls(v,posters);
        if(nv===v){
          var id=M.artistIdFromSrc(v);
          if(id&&window.spicSrc){ var want=window.spicSrc(id); if(want&&want!==v) nv=want }
        }
        if(nv!==v) im.setAttribute(at,nv);
      });
    }
  }
  function applyAll(){
    if(!OV) return;
    if(isOwner()) applyText();
    applyMedia();
  }
  function tick(){ ovLoad().then(applyAll) }

  /* نقطة الصور في inline_06 (innerHTML): بتستبدل رابط البوستر لو فيه override */
  window.czOvPosters=function(v){ try{ return M.applyPosterUrls(v,(OV&&OV.posters)||null) }catch(e){ return v } };
  window.czOvApply=applyAll;

  /* ---------------- اللوحة (للمالك بس — بتتعمل عند الفتح) ---------------- */
  function panel(){
    var p=document.getElementById('czAdm');
    if(p) return p;
    p=document.createElement('div'); p.id='czAdm'; p.setAttribute('aria-hidden','true');
    p.innerHTML='<div class="ah"><b>لوحة التحرير</b><button id="czAdmX" type="button">إغلاق</button></div><div class="bd" id="czAdmBd"></div>';
    document.body.appendChild(p);
    document.getElementById('czAdmX').onclick=close;
    return p;
  }
  function box(){ return document.getElementById('czAdmBd') }
  function open(){
    if(!isOwner()){ try{ api().toast('لوحة التحرير متاحة لصاحب التطبيق بس') }catch(e){} return }
    var p=panel(); p.classList.add('on'); p.setAttribute('aria-hidden','false');
    list('');
  }
  function close(){
    var p=document.getElementById('czAdm'); if(!p) return;
    p.classList.remove('on'); p.setAttribute('aria-hidden','true');
  }
  function header(){
    var u=uid(), o=(OV&&OV.ownerUid)||'';
    var s='<div class="note">الصور (البوستر وصورة المطرب) بتظهر لكل الناس من أول فتحة جديدة. تعديلات النصوص بتظهر لك بس.</div>';
    if(o) s+='<div class="uid">ownerUid: '+E(o)+'</div>';
    else if(u) s+='<div class="uid">لسه مفيش مالك — أول حفظ هيملك المستند بالـuid: '+E(u)+'</div>';
    return s;
  }
  var MODE='works';
  function tabs(){
    return '<div class="row"><button type="button" data-adm-tab="works" class="'+(MODE==='works'?'go':'')+'">الأعمال</button>'
      +'<button type="button" data-adm-tab="singers" class="'+(MODE==='singers'?'go':'')+'">المطربين</button></div>';
  }
  function bindTabs(){
    [].forEach.call(box().querySelectorAll('[data-adm-tab]'),function(x){
      x.onclick=function(){ var m=x.getAttribute('data-adm-tab'); if(m==='singers') listS(''); else list('') };
    });
  }
  function list(q){
    MODE='works';
    var h='<div>'+header()+'</div>'+tabs();
    h+='<div><span class="lb">ابحث عن عمل</span><input id="czAdmQ" type="search" placeholder="اسم الفيلم أو المسلسل" value="'+E(q||'')+'"></div>';
    var all=[]; try{ var ix=window.windex?window.windex():{}; Object.keys(ix).forEach(function(id){ var e=ix[id]; if(e&&e.w&&e.w.i===id) all.push(e.w) }) }catch(e){}
    var nq=(window.pnorm?window.pnorm(q||''):String(q||'').trim());
    if(nq) all=all.filter(function(w){ return (window.pnorm?window.pnorm(w.t||''):w.t||'').indexOf(nq)>=0 });
    h+='<div class="res">';
    all.slice(0,30).forEach(function(w){
      h+='<div class="r" data-adm-pick="'+E(w.i)+'"><img src="'+E(posterNow(w.i))+'" alt="" loading="lazy" decoding="async"><div class="t">'+E(w.t||w.i)+' <span style="color:#6f7789">· '+E(w.y||'')+'</span></div></div>';
    });
    if(!all.length) h+='<div class="note">مفيش نتايج.</div>';
    h+='</div>';
    box().innerHTML=h; bindTabs();
    var inp=document.getElementById('czAdmQ');
    if(inp){ inp.oninput=function(){ list(this.value) }; inp.focus() }
    [].forEach.call(box().querySelectorAll('[data-adm-pick]'),function(el){
      el.onclick=function(){ edit(el.getAttribute('data-adm-pick')) }
    });
  }
  function posterNow(id){
    var p=(OV&&OV.posters)||{};
    return M.isStorageUrl(p[id])?p[id]:(window.AZ?window.AZ('p/'+id+'.webp'):'p/'+id+'.webp');
  }
  function edit(id){
    var h=null; try{ h=window.wfind?window.wfind(id):null }catch(e){}
    if(!h){ list(''); return }
    var rec=h.p||h.w, curT=(OV&&OV.titles&&OV.titles[id]!=null)?OV.titles[id]:(rec.t||h.w.t||'');
    var curD=(OV&&OV.descs&&OV.descs[id]!=null)?OV.descs[id]:((rec.d||h.w.d)||'');
    var curW=(OV&&OV.why&&OV.why[id]!=null)?OV.why[id]:((window.WHY&&window.WHY[id])||'');
    var custom=M.isStorageUrl(((OV&&OV.posters)||{})[id]);
    var s='<div><button id="czAdmBack" type="button">‹ رجوع للبحث</button></div>';
    s+='<div class="cur"><img src="'+E(posterNow(id))+'" alt=""><div><div class="t">'+E(h.w.t||h.w.i)+'</div><div class="uid">'+E(h.w.i)+' · '+E(h.w.y||'')+'</div></div></div>';
    s+='<div><span class="lb">البوستر</span><div class="uid">'+(custom?'بوستر مرفوع من اللوحة':'البوستر الأصلي')+'</div>';
    s+='<input id="czAdmPFile" type="file" accept="image/*"><div class="row"><button id="czAdmPDel" type="button"'+(custom?'':' disabled')+'>رجوع للبوستر الأصلي</button></div></div>';
    s+='<div><span class="lb">العنوان</span><input id="czAdmT" type="text" value="'+E(curT)+'"></div>';
    s+='<div><span class="lb">القصة</span><textarea id="czAdmD">'+E(curD)+'</textarea></div>';
    s+='<div><span class="lb">سطر «ليه تشوفه الليلة»</span><textarea id="czAdmW" style="min-height:64px">'+E(curW)+'</textarea></div>';
    s+='<div class="row"><button class="go" id="czAdmSave" type="button">حفظ النص</button><button id="czAdmRevert" type="button">رجوع للنص الأصلي</button></div>';
    s+='<div id="czAdmMsg"></div>';
    box().innerHTML=s;
    document.getElementById('czAdmBack').onclick=function(){ list('') };
    document.getElementById('czAdmSave').onclick=function(){ save(id) };
    document.getElementById('czAdmRevert').onclick=function(){ revert(id) };
    document.getElementById('czAdmPFile').onchange=function(){ pickFile('posters',id,this) };
    document.getElementById('czAdmPDel').onclick=function(){ removeMedia('posters',id) };
    window.scrollTo(0,0); box().scrollTop=0;
  }
  function msg(t,ok){ var m=document.getElementById('czAdmMsg'); if(m){ m.className=ok?'ok':'err'; m.textContent=t } }
  function msgErr(e){
    var st=(e&&e.status)||'', m=(e&&e.message)||'';
    if(m==='not-owner') return;
    if(m==='owner-mismatch') msg('الحفظ مرفوض: المستند مملوك لحساب تاني.');
    else if(m==='not-loaded') msg('مقدرناش نقرا البيانات الحالية من السيرفر. جرّب تاني بعد شوية، عشان الحفظ ميمسحش اللي اتحفظ قبل كده.');
    else if(m==='no-api') msg('مفيش اتصال بالقاعدة دلوقتي. حدّث الصفحة وجرّب تاني.');
    else if(m==='too-big') msg('الصورة كبيرة أوي حتى بعد التصغير. جرّب صورة تانية.');
    else if(m==='not-image') msg('الملف ده مش صورة. اختار صورة JPG أو PNG أو WEBP.');
    else if(m==='bad-image') msg('مقدرناش نفتح الصورة دي. جرّب صورة JPG أو PNG (صور HEIC ممكن متتقراش).');
    else if(e&&e.phase==='upload'&&(st===403||st===401)) msg('الرفع اترفض من التخزين (403). اتأكد إن Storage اتفعّل وإن storage.rules اتنشرت.');
    else if(e&&e.phase==='upload'&&st===404) msg('مقدرناش نلاقي مكان التخزين (404). اتأكد إن Storage اتفعّل في الكونسول.');
    else if(st===403) msg('الحفظ اترفض من القاعدة (403). لازم تنشر firestore.rules من الكونسول.');
    else if(st===429) msg('الحصة مشدودة دلوقتي (429) — جرّب تاني بعد شوية.');
    else msg('مقدرناش نحفظ: '+(st||m||'خطأ غير معروف'));
  }

  /* الحفظ: كل الخرايط بتتنسخ، والتغيير بيتحط على الخريطة المطلوبة بس */
  function saveMany(list){
    if(!isOwner()) return Promise.reject(new Error('not-owner'));
    return ovLoad().then(function(){
      if(!SERVER) throw new Error('not-loaded');
      var u=uid();
      if(OV&&OV.ownerUid&&OV.ownerUid!==u) throw new Error('owner-mismatch');
      var next=M.stampDoc(OV,u,Date.now());
      list.forEach(function(x){ next=M.mergeEntry(next,x[0],x[1],x[2]) });
      var a=api(); if(!a||!a.fsSave) throw new Error('no-api');
      return a.fsSave(BID,next).then(function(){ setOV(next); applyAll(); return next });
    });
  }
  function save(id){
    var t=document.getElementById('czAdmT'), d=document.getElementById('czAdmD'), w=document.getElementById('czAdmW');
    var btn=document.getElementById('czAdmSave'); if(btn) btn.disabled=true;
    msg('بيتحفظ…',true);
    saveMany([['titles',id,(t?t.value:'').trim()],['descs',id,(d?d.value:'').trim()],['why',id,(w?w.value:'').trim()]]).then(function(){
      msg('اتحفظ. هيظهر عندك من أول فتحة جديدة.',true);
      try{ api().toast('اتحفظ') }catch(e){}
      repaint();
    }).catch(msgErr).then(function(){ if(btn) btn.disabled=false });
  }
  function revert(id){
    if(!isOwner()){ msg('لوحة التحرير لصاحب التطبيق بس.'); return }
    msg('بيرجع للأصل…',true);
    saveMany([['titles',id,''],['descs',id,''],['why',id,'']]).then(function(){
      msg('رجع للأصل. الصفحة هتتحدّث…',true);
      setTimeout(function(){ location.reload() },800);
    }).catch(msgErr);
  }
  function repaint(){
    try{ if(window.WCUR&&typeof window.wopen==='function') window.wopen(window.WCUR,false) }catch(e){}
  }

  /* ---------- رفع الصورة ---------- */
  function pickFile(kind,id,input){
    var f=input&&input.files&&input.files[0];
    if(input) input.value='';
    if(!f) return;
    if(!isOwner()){ msg('لوحة التحرير لصاحب التطبيق بس.'); return }
    var u=uid();
    if(OV&&OV.ownerUid&&OV.ownerUid!==u){ msg('الحفظ مرفوض: المستند مملوك لحساب تاني.'); return }
    msg('بنجهّز الصورة…',true);
    M.resizeFile(f).then(function(r){
      msg('بترفع الصورة…',true);
      return putFile(kind,id,r).then(function(url){
        return saveMany([[kind,id,url]]).then(function(){ return url });
      });
    }).then(function(url){
      var im=document.getElementById(kind==='posters'?'czAdmPImg':'czAdmAImg');
      if(im) im.src=url;
      msg('اتحفظت الصورة. هتظهر لكل الناس من أول فتحة جديدة.',true);
      try{ api().toast('اتحفظت') }catch(e){}
    }).catch(msgErr);
  }
  function putFile(kind,id,r){
    var a=api(), u=a&&a.user&&a.user();
    if(!u) return Promise.reject(new Error('no-user'));
    return u.getIdToken().then(function(tok){
      var path=M.storagePath(kind,id,Date.now(),r.mime);
      var url='https://firebasestorage.googleapis.com/v0/b/'+M.BUCKET+'/o?name='+encodeURIComponent(path);
      return fetch(url,{method:'POST',headers:{'Authorization':'Firebase '+tok,'Content-Type':r.mime},body:r.blob})
        .then(function(res){ if(!res.ok){ var e=new Error('upload'); e.status=res.status; e.phase='upload'; throw e } return res.json() })
        .then(function(){ return M.downloadUrl(path) });
    }).catch(function(e){ if(e&&!e.phase&&e.status) e.phase='upload'; throw e });
  }
  function removeMedia(kind,id){
    if(!isOwner()) return;
    msg('بيرجع للأصل…',true);
    saveMany([[kind,id,'']]).then(function(){
      msg('رجع للأصل. الصفحة هتتحدّث…',true);
      setTimeout(function(){ location.reload() },800);
    }).catch(msgErr);
  }

  /* ---------------- المطربين ---------------- */
  function spic(id){ try{ return window.spicSrc?window.spicSrc(id):'' }catch(e){ return '' } }
  function listS(q){
    MODE='singers';
    var h='<div>'+header()+'</div>'+tabs();
    h+='<div><span class="lb">ابحث عن مطرب</span><input id="czAdmQ" type="search" placeholder="اسم المطرب أو الباند" value="'+E(q||'')+'"></div>';
    var all=[]; try{ all=(window.SD&&SD.singers)||[] }catch(e){}
    var nq=(window.pnorm?window.pnorm(q||''):String(q||'').trim());
    if(nq) all=all.filter(function(x){ return (window.pnorm?window.pnorm(x.name||''):(x.name||'')).indexOf(nq)>=0 });
    h+='<div class="res">';
    all.slice(0,30).forEach(function(x){
      h+='<div class="r" data-adm-spick="'+E(x.id)+'"><img src="'+E(spic(x.id))+'" alt="" loading="lazy" decoding="async"><div class="t">'+E(x.name||x.id)+'</div></div>';
    });
    if(!all.length) h+='<div class="note">'+(nq?'مفيش نتايج.':'بيتحمّل… جرّب تكتب حرف من الاسم.')+'</div>';
    h+='</div>';
    box().innerHTML=h; bindTabs();
    var inp=document.getElementById('czAdmQ');
    if(inp){ inp.oninput=function(){ listS(this.value) }; inp.focus() }
    [].forEach.call(box().querySelectorAll('[data-adm-spick]'),function(el){ el.onclick=function(){ editS(el.getAttribute('data-adm-spick')) } });
  }
  function editS(id){
    var x=null; try{ ((window.SD&&SD.singers)||[]).forEach(function(y){ if(y.id===id) x=y }) }catch(e){}
    if(!x){ listS(''); return }
    var o=(OV&&OV.singers&&OV.singers[id])||{};
    var curN=(o.n!=null)?o.n:(x.name||''), curB=(o.b!=null)?o.b:(x.b||'');
    var custom=M.isStorageUrl(((OV&&OV.artists)||{})[id]);
    var h='<div class="row"><button id="czAdmBack" type="button">‹ رجوع للبحث</button></div>'+tabs();
    h+='<div class="cur"><img id="czAdmAImg" src="'+E(spic(id))+'" alt=""><div><div class="t">'+E(x.name||id)+'</div><div class="uid">'+E(id)+'</div></div></div>';
    h+='<div><span class="lb">الصورة</span><div class="uid">'+(custom?'صورة مرفوعة من اللوحة':'الصورة الأصلية')+'</div>';
    h+='<input id="czAdmAFile" type="file" accept="image/*"><div class="row"><button id="czAdmADel" type="button"'+(custom?'':' disabled')+'>رجوع للصورة الأصلية</button></div></div>';
    h+='<div><span class="lb">الاسم</span><input id="czAdmSN" type="text" value="'+E(curN)+'"></div>';
    h+='<div><span class="lb">النبذة</span><textarea id="czAdmSB">'+E(curB)+'</textarea></div>';
    h+='<div class="row"><button class="go" id="czAdmSaveS" type="button">حفظ الاسم والنبذة</button></div><div id="czAdmMsg"></div>';
    box().innerHTML=h; bindTabs();
    document.getElementById('czAdmBack').onclick=function(){ listS('') };
    document.getElementById('czAdmSaveS').onclick=function(){ saveS(id) };
    document.getElementById('czAdmAFile').onchange=function(){ pickFile('artists',id,this) };
    document.getElementById('czAdmADel').onclick=function(){ removeMedia('artists',id) };
    box().scrollTop=0;
  }
  function saveS(id){
    if(!isOwner()){ msg('لوحة التحرير لصاحب التطبيق بس.'); return }
    var n=document.getElementById('czAdmSN'), b=document.getElementById('czAdmSB');
    var cur=Object.assign({},(OV&&OV.singers&&OV.singers[id])||{});
    var nv=(n?n.value:'').trim(), bv=(b?b.value:'');
    if(nv) cur.n=nv; else delete cur.n;
    if(bv.trim()) cur.b=bv; else delete cur.b;
    msg('بيتحفظ…',true);
    saveMany([['singers',id,cur]]).then(function(){ msg('اتحفظ. هيظهر من أول فتحة جديدة.',true); try{ api().toast('اتحفظ') }catch(e){} })
      .catch(msgErr);
  }

  document.addEventListener('keydown',function(e){ if(e.key==='Escape'){ var p=document.getElementById('czAdm'); if(p&&p.classList.contains('on')) close() } });

  /* مدخل «حسابي» — بيظهر للمالك بس */
  function mountEntry(){
    var host=document.getElementById('czAcct'); if(!host||!uid()) return;
    if(!isOwner()) return;
    if(host.querySelector('#czAdmGo')) return;
    ovLoad().then(function(){
      if(!isOwner()) return;
      var host2=document.getElementById('czAcct'); if(!host2||host2.querySelector('#czAdmGo')) return;
      var b=document.createElement('button'); b.id='czAdmGo'; b.type='button'; b.className='btn2'; b.textContent='لوحة التحرير';
      b.onclick=open; host2.appendChild(b);
    });
  }
  document.addEventListener('DOMContentLoaded',function(){
    try{
      var host=document.getElementById('czAcct');
      if(host) new MutationObserver(function(){ mountEntry() }).observe(host,{childList:true});
      new MutationObserver(function(){ if(document.body.getAttribute('data-view')==='account') mountEntry() })
        .observe(document.body,{attributes:true,attributeFilter:['data-view']});
      mountEntry();
    }catch(e){}
  });

  /* راوت #/admin */
  function route(){
    if(location.hash.replace(/^#\/?/,'').toLowerCase()==='admin'){
      if(!isOwner()){ try{ location.hash='#/' }catch(e){} return true }
      open(); return true
    }
    return false
  }
  window.addEventListener('hashchange',function(){ route() });
  document.addEventListener('DOMContentLoaded',function(){ setTimeout(function(){ try{ route() }catch(e){} },400) });

  /* التشغيل: الكاش يتطبق فورًا، والمستند بيتقرا (مرة) وبعدين الصور بتتطبق */
  function boot(){
    var p=ovLoad();
    applyAll();
    p.then(applyAll);
    setTimeout(tick,1500);
    setTimeout(tick,4000);
    /* songs.json (المطربين) بيتحمّل متأخر — نعيد التطبيق لحد ما يوصل */
    var n=0, iv=setInterval(function(){ tick(); if(++n>8) clearInterval(iv) },2000);
  }
  if(document.readyState==='loading') document.addEventListener('DOMContentLoaded',boot); else boot();
})();
