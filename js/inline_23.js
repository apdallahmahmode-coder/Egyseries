
/* =====================================================================
   b497 — لوحة التحرير: تعديل نصوص الأعمال (العنوان · القصة · «ليه تشوفه»)
   المصدر: مستند واحد overrides/main في Firestore.
   التكلفة: قراءة واحدة في الجلسة (ومتخزنة على الجهاز)، وكتابة واحدة لكل حفظ.
   الحماية: (١) في الكود — أول حفظ بيملك المستند بـownerUid، وأي uid تاني بيترفض.
             (٢) في الـrules — الكتابة على overrides/main مقفولة على ownerUid.
   الصور: مفيش رفع من المتصفح. لو المستند فيه posters، المسار بيتستبدل في نقطة
   الصور الواحدة (window.czOvPosters) — جاهزة ومش شغالة لحد ما تتحط فيها روابط.
   ===================================================================== */
(function(){
  var OV=null, OVK='cz_ov_v1', BID='overrides/main', LOADED=false;
  /* b762: اللوحة مقفولة على uid صاحب التطبيق. أي حساب تاني: مفيش فتح، مفيش قراءة
     للمستند، مفيش حفظ — حتى لو المستند لسه من غير مالك. */
  var OWNER_UID='mJXpoeeRRBeNkTW6Q3DX4Npfl833';
  function api(){ return window.czSocial||null }
  function uid(){ try{ var u=api()&&api().user(); return (u&&u.uid)||'' }catch(e){ return '' } }
  function E(s){ return String(s==null?'':s).replace(/[&<>"']/g,function(c){ return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c] }) }
  function cacheGet(){ try{ var j=JSON.parse(localStorage.getItem(OVK)||'null'); return (j&&j.data)?j.data:null }catch(e){ return null } }
  function cachePut(d){ try{ localStorage.setItem(OVK,JSON.stringify({t:Date.now(),data:d})) }catch(e){} }
  function isOwner(){ return !!uid() && uid()===OWNER_UID }
  function mayUse(){ return isOwner() }

  function ovLoad(){
    if(LOADED) return Promise.resolve(OV);
    LOADED=true;
    var c=cacheGet(); if(c) OV=c;
    var a=api(); if(!a||!a.fsReq) return Promise.resolve(OV);
    return a.fsReq('/'+BID).then(function(d){
      if(d&&d.fields){ OV=a.fsDecFields(d.fields)||{}; cachePut(OV) }
      return OV
    }).catch(function(){ return OV });
  }

  /* تطبيق النصوص على السجلات وعلى WHY — مرة واحدة بعد تحميل الداتا */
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
    /* b499: المطربين — الاسم والنبذة على نفس السجلات اللي الصفحة والقوايم بتقرا منها */
    var sg=OV.singers||{};
    try{ if(window.SD&&SD.singers&&SD.singers.length){ SD.singers.forEach(function(r){ var o=sg[r.id]; if(!o) return; if(o.n) r.name=o.n; if(o.b!=null) r.b=o.b }) } }catch(e){}
  }

  /* نقطة الصور الواحدة: أي رابط بوستر في الـoverride بيحل محل p/<id>.webp في كل مكان */
  window.czOvPosters=function(v){
    var p=OV&&OV.posters; if(!p) return v;
    if(typeof v!=='string'||v.indexOf('/p/')<0) return v;
    return v.replace(/(?:\.\.\/)?p\/([A-Za-z0-9_\-]+)\.webp/g,function(m,id){ return p[id]?p[id]:m });
  };

  window.czOvApply=applyText;
  window.czOvBoot=function(){ if(!isOwner()) return Promise.resolve(null); return ovLoad().then(function(){ applyText(); return OV }) };

  /* ---------------- الواجهة ---------------- */
  function box(){ return document.getElementById('czAdmBd') }
  function open(){
    if(!mayUse()){ try{ api().toast('لوحة التحرير متاحة لصاحب التطبيق بس') }catch(e){} return }
    document.getElementById('czAdm').classList.add('on');
    document.getElementById('czAdm').setAttribute('aria-hidden','false');
    list('');
  }
  function close(){
    document.getElementById('czAdm').classList.remove('on');
    document.getElementById('czAdm').setAttribute('aria-hidden','true');
  }
  function header(){
    var u=uid(), o=(OV&&OV.ownerUid)||'';
    var s='<div class="note">التعديلات بتظهر لكل الناس من أول فتحة جديدة — من غير نشر.</div>';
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
      h+='<div class="r" data-adm-pick="'+E(w.i)+'"><img src="'+E((window.AZ?window.AZ('p/'+w.i+'.webp'):'p/'+w.i+'.webp'))+'" alt="" loading="lazy" decoding="async"><div class="t">'+E(w.t||w.i)+' <span style="color:#6f7789">· '+E(w.y||'')+'</span></div></div>';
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
  function edit(id){
    var h=null; try{ h=window.wfind?window.wfind(id):null }catch(e){}
    if(!h){ list(''); return }
    var rec=h.p||h.w, curT=(OV&&OV.titles&&OV.titles[id]!=null)?OV.titles[id]:(rec.t||h.w.t||'');
    var curD=(OV&&OV.descs&&OV.descs[id]!=null)?OV.descs[id]:((rec.d||h.w.d)||'');
    var curW=(OV&&OV.why&&OV.why[id]!=null)?OV.why[id]:((window.WHY&&window.WHY[id])||'');
    var s='<div><button id="czAdmBack" type="button">‹ رجوع للبحث</button></div>';
    s+='<div class="cur"><img src="'+E((window.AZ?window.AZ('p/'+h.w.i+'.webp'):'p/'+h.w.i+'.webp'))+'" alt=""><div><div class="t">'+E(h.w.t||h.w.i)+'</div><div class="uid">'+E(h.w.i)+' · '+E(h.w.y||'')+'</div></div></div>';
    s+='<div><span class="lb">العنوان</span><input id="czAdmT" type="text" value="'+E(curT)+'"></div>';
    s+='<div><span class="lb">القصة</span><textarea id="czAdmD">'+E(curD)+'</textarea></div>';
    s+='<div><span class="lb">سطر «ليه تشوفه الليلة»</span><textarea id="czAdmW" style="min-height:64px">'+E(curW)+'</textarea></div>';
    s+='<div class="row"><button class="go" id="czAdmSave" type="button">حفظ</button><button id="czAdmRevert" type="button">رجوع للأصل</button></div>';
    s+='<div id="czAdmMsg"></div>';
    box().innerHTML=s;
    document.getElementById('czAdmBack').onclick=function(){ list('') };
    document.getElementById('czAdmSave').onclick=function(){ save(id) };
    document.getElementById('czAdmRevert').onclick=function(){ revert(id) };
    window.scrollTo(0,0); box().scrollTop=0;
  }
  function msg(t,ok){ var m=document.getElementById('czAdmMsg'); if(m){ m.className=ok?'ok':'err'; m.textContent=t } }
  function patch(id,vals){
    var u=uid();
    if(!isOwner()){ msg('لوحة التحرير لصاحب التطبيق بس.'); return Promise.reject(new Error('not-owner')) }
    if(OV&&OV.ownerUid&&OV.ownerUid!==u){ msg('الحفظ مرفوض: المستند مملوك لحساب تاني ('+OV.ownerUid+').'); return Promise.reject(new Error('not-owner')) }
    var next={ v:Date.now(), ownerUid:(OV&&OV.ownerUid)||u,
      titles:Object.assign({},(OV&&OV.titles)||{}), descs:Object.assign({},(OV&&OV.descs)||{}),
      why:Object.assign({},(OV&&OV.why)||{}) };
    Object.keys(vals).forEach(function(k){
      var v=(vals[k]||'').trim();
      var tgt=next[{t:'titles',d:'descs',w:'why'}[k]];
      if(v) tgt[id]=v; else delete tgt[id];
    });
    var a=api(); if(!a||!a.fsSave) return Promise.reject(new Error('no-api'));
    return a.fsSave(BID,next).then(function(){ OV=next; cachePut(OV); applyText(); repaint(); return next });
  }
  function repaint(){
    try{ if(window.WCUR&&typeof window.wopen==='function') window.wopen(window.WCUR,false) }catch(e){}
  }
  function save(id){
    var t=document.getElementById('czAdmT'), d=document.getElementById('czAdmD'), w=document.getElementById('czAdmW');
    var btn=document.getElementById('czAdmSave'); if(btn) btn.disabled=true;
    msg('بيتحفظ…',true);
    patch(id,{t:t?t.value:'',d:d?d.value:'',w:w?w.value:''}).then(function(){
      msg('اتحفظ. هيظهر لكل الناس من أول فتحة جديدة.',true);
      try{ api().toast('اتحفظ') }catch(e){}
    }).catch(function(e){
      var st=(e&&e.status)||'';
      if(st===403||st==='403') msg('الحفظ اترفض من القاعدة (403). الـrules لسه مابتسمحش بالكتابة على overrides/main — لازم يتضاف الـrule من الكونسول.');
      else if(st===429) msg('الحصة مشدودة دلوقتي (429) — جرّب تاني بعد شوية.');
      else if(e&&e.message==='not-owner'){}
      else msg('مقدرناش نحفظ: '+((e&&(e.message||e.status))||'خطأ غير معروف'));
    }).then(function(){ if(btn) btn.disabled=false });
  }
  function revert(id){
    if(!OV){ msg('مفيش تعديلات محفوظة.',true); return }
    if(!isOwner()){ msg('لوحة التحرير لصاحب التطبيق بس.'); return }
    var u=uid();
    if(OV.ownerUid&&OV.ownerUid!==u){ msg('مرفوض: المستند مملوك لحساب تاني.'); return }
    var next={ v:Date.now(), ownerUid:OV.ownerUid||u,
      titles:Object.assign({},OV.titles||{}), descs:Object.assign({},OV.descs||{}), why:Object.assign({},OV.why||{}) };
    delete next.titles[id]; delete next.descs[id]; delete next.why[id];
    var a=api(); if(!a||!a.fsSave){ msg('مفيش اتصال بالقاعدة.'); return }
    msg('بيرجع للأصل…',true);
    a.fsSave(BID,next).then(function(){ OV=next; cachePut(OV); applyText(); repaint(); msg('رجع للأصل.',true) })
      .catch(function(e){ msg('مقدرناش: '+((e&&(e.status===403)?'403 من القاعدة (rules)':(e&&e.status)||'خطأ'))) });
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
      h+='<div class="r" data-adm-spick="'+E(x.id)+'"><img src="'+E(spic(x.id))+'" alt="" decoding="async" loading="lazy" decoding="async"><div class="t">'+E(x.name||x.id)+'</div></div>';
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
    var h='<div class="row"><button id="czAdmBack" type="button">‹ رجوع للبحث</button></div>'+tabs();
    h+='<div class="cur"><img src="'+E(spic(id))+'" alt=""><div><div class="t">'+E(x.name||id)+'</div><div class="uid">'+E(id)+'</div></div></div>';
    h+='<div><span class="lb">الاسم</span><input id="czAdmSN" type="text" value="'+E(curN)+'"></div>';
    h+='<div><span class="lb">النبذة</span><textarea id="czAdmSB">'+E(curB)+'</textarea></div>';
    h+='<div class="row"><button class="go" id="czAdmSaveS" type="button">حفظ</button></div><div id="czAdmMsg"></div>';
    box().innerHTML=h; bindTabs();
    document.getElementById('czAdmBack').onclick=function(){ listS('') };
    document.getElementById('czAdmSaveS').onclick=function(){ saveS(id) };
    box().scrollTop=0;
  }
  function saveS(id){
    if(!isOwner()){ msg('لوحة التحرير لصاحب التطبيق بس.'); return }
    var u=uid();
    if(OV&&OV.ownerUid&&OV.ownerUid!==u){ msg('الحفظ مرفوض: المستند مملوك لحساب تاني ('+OV.ownerUid+').'); return }
    var n=document.getElementById('czAdmSN'), b=document.getElementById('czAdmSB');
    var next={ v:Date.now(), ownerUid:(OV&&OV.ownerUid)||u,
      titles:Object.assign({},(OV&&OV.titles)||{}), descs:Object.assign({},(OV&&OV.descs)||{}),
      why:Object.assign({},(OV&&OV.why)||{}), singers:Object.assign({},(OV&&OV.singers)||{}) };
    var cur=Object.assign({},next.singers[id]||{});
    var nv=(n?n.value:'').trim(), bv=(b?b.value:'');
    if(nv) cur.n=nv; else delete cur.n;
    if(bv&&bv.trim()) cur.b=bv; else delete cur.b;
    if(Object.keys(cur).length) next.singers[id]=cur; else delete next.singers[id];
    var a=api(); if(!a||!a.fsSave){ msg('مفيش اتصال بالقاعدة.'); return }
    msg('بيتحفظ…',true);
    a.fsSave(BID,next).then(function(){ OV=next; cachePut(OV); applyText(); msg('اتحفظ. هيظهر لكل الناس من أول فتحة جديدة.',true); try{ api().toast('اتحفظ') }catch(e){} })
      .catch(function(e){ var st=(e&&e.status)||'';
        if(st===403) msg('الحفظ اترفض من القاعدة (403). الـrules لسه مابتسمحش بالكتابة على overrides/main — لازم يتضاف الـrule من الكونسول.');
        else if(st===429) msg('الحصة مشدودة دلوقتي (٤٢٩) — جرّب تاني بعد شوية.');
        else msg('مقدرناش نحفظ: '+((e&&(e.message||e.status))||'خطأ')) });
  }

  document.addEventListener('DOMContentLoaded',function(){
    var x=document.getElementById('czAdmX'); if(x) x.onclick=close;
  });
  document.addEventListener('keydown',function(e){ if(e.key==='Escape'){ var p=document.getElementById('czAdm'); if(p&&p.classList.contains('on')) close() } });

  /* مدخل «حسابي» — بيظهر لصاحب المستند بس (أو لحد أول حفظ) */
  function mountEntry(){
    var host=document.getElementById('czAcct'); if(!host||!uid()) return;
    if(!isOwner()) return;
    if(host.querySelector('#czAdmGo')) return;
    ovLoad().then(function(){
      if(!mayUse()) return;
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

  /* التحميل والتطبيق: بعد ما داتا الأعمال تتحمّل */
  function boot(){
    if(isOwner()){ ovLoad().then(function(){ applyText() }) }
    else { try{ localStorage.removeItem(OVK) }catch(e){} }
    setTimeout(function(){ applyText() },1500);
    setTimeout(function(){ applyText() },4000);
    /* b499: songs.json (المطربين) بيتحمّل متأخر — نعيد التطبيق لحد ما يوصل */
    var n=0, iv=setInterval(function(){ applyText(); if(++n>8) clearInterval(iv) },2000);
  }
  if(document.readyState==='loading') document.addEventListener('DOMContentLoaded',boot); else boot();
})();
