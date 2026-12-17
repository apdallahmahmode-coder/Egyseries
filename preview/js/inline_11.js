
/* ---------- قوائم وترشيحات: lists.json ---------- */
var LISTS=null, LQUE=null, LCUR=null, ELISTS=null;

/* The current view is tied to exactly one local owner. A pending login has no view. */
var MYL=[], MYSTORE=window.CzListStore.create(localStorage,function(rows){ MYL=rows; mylPaintStatus() });
function mylText(){
  if(MYSTORE.warning())return 'ماقدرناش نحفظ التغيير على الجهاز. متقفلش الصفحة قبل ما تحاول تاني.';
  var p=MYSTORE.phase();
  if(p==='hidden')return 'بنستنى تأكيد الحساب قبل ما نعرض القوايم.';
  if(p==='loading')return 'بنحمّل قوايم حسابك…';
  if(p==='pending')return 'القوايم محفوظة على الجهاز. بنزامن مع حسابك…';
  if(p==='local-only')return 'مزامنة القوايم غير متاحة. أي نسخة على الجهاز لسه محفوظة.';
  if(p==='conflict')return 'في اختلاف بين نسخة الجهاز ونسخة الحساب. ما استبدلناش أي نسخة.';
  if(p==='synced')return 'القوايم الظاهرة متزامنة مع الحساب.';
  return p==='local'?'قوايمك محفوظة على الجهاز بس.':'';
}
function mylStatusHTML(){ return '<p class="mylsync" role="status"><span data-mylstatus>'+esc(mylText())+'</span><button class="btn2" type="button" data-mylretry hidden>حاول تاني</button><button class="btn2" type="button" data-mylreveal hidden>إظهار المخفية على الجهاز</button></p>' }
function mylPaintStatus(){
  document.querySelectorAll('[data-mylstatus]').forEach(function(x){x.textContent=mylText()});
  var retry=MYSTORE&&MYSTORE.owner()&&['local-only','conflict'].includes(MYSTORE.phase());
  document.querySelectorAll('[data-mylretry]').forEach(function(x){ x.hidden=!retry });
  document.querySelectorAll('[data-mylreveal]').forEach(function(x){ x.hidden=!MYSTORE.hiddenCount() });
}
function mylIdentity(owner){
  owner=owner||null;
  if(MYSTORE.owner()!==owner){
    var prev=LCUR&&LCUR.mine;
    MYL=[]; MYSTORE.open(owner);
    ['mylAdd','mylPick','czUndo'].forEach(function(id){var el=document.getElementById(id);if(el)el.remove()});
    if(prev){ LCUR=null; var h=document.getElementById('listOne'); if(h)h.textContent=''; go('lists') }
  }
  try{ listsIndex() }catch(e){}
}
function mylCanEdit(){
  if(MYSTORE.owner())return true;
  /* RULE (١٥ ديسمبر، بند ٣): زرار «＋ قائمة» كان بيقول للزائر «استنى لما الحساب يجهز» —
     رسالة مالهاش معنى لحساب عمره ما هيتجهز، والزرار كان بيبان كأنه ميّت. بقى يقول يسجّل دخول
     ويفتح صفحة الحساب، زي زرار المفضلة. */
  var _U=null; try{ _U=(window.czSocial&&window.czSocial.user)?window.czSocial.user():null }catch(e){}
  if(!_U){ try{ window.czSocial.toast('سجّل دخول عشان تضيف لقايمة'); window.czSocial.goAccount() }catch(e){ toast('سجّل دخول عشان تضيف لقايمة') } return false }
  toast('استنى لما الحساب يجهز.');return false;
}
function mylGet(id){ for(var i=0;i<MYL.length;i++){ if(MYL[i].id===id) return MYL[i] } return null }
function mylCreate(name,desc){
  var n=String(name||'').trim().slice(0,60); if(!n||!mylCanEdit()) return null;
  if(desc===undefined||desc===null){var el=document.getElementById('mylDesc')||document.getElementById('mylDesc2');desc=el?el.value:''}
  var L={id:'u'+Date.now().toString(36)+Math.random().toString(36).slice(2,8),t:n,d:String(desc||'').trim().slice(0,200),items:[],ts:Date.now()};
  MYSTORE.add(L); return L;
}
function mylToggle(id,workId){
  var L=mylGet(id); if(!L||!mylCanEdit())return null;
  var i=L.items.indexOf(workId), on=i<0;
  if(on)L.items.push(workId);else L.items.splice(i,1);
  L.ts=Date.now();mylPush(L);return on;
}
function mylDel(id){return MYSTORE.hide(id)}
function mylPush(L){return MYSTORE.update(L)}
function mylPull(uid){
  var M=window.czSocial;
  if(!uid||!M||!M.user||M.user()?.uid!==uid||!M.fsReq||!M.fsFields)return;
  mylIdentity(uid);
  var path='/users/'+encodeURIComponent(uid)+'/lists';
  return MYSTORE.pull(uid,{
    current:function(owner){return !!(M.user()&&M.user().uid===owner)},
    decode:M.fsDecFields,
    read:function(owner,token){return M.fsReq(path+'?pageSize=100'+(token?'&pageToken='+encodeURIComponent(token):''),{auth:true})},
    write:function(owner,id,data,base){
      var mask=['t','d','items','ts'].map(function(k){return 'updateMask.fieldPaths='+k}).join('&');
      var pre=base?'currentDocument.updateTime='+encodeURIComponent(base):'currentDocument.exists=false';
      return M.fsReq(path+'/'+encodeURIComponent(id)+'?'+mask+'&'+pre,{auth:true, method:'PATCH', body:{fields:M.fsFields(data)}});
    }
  }).then(function(){
    if(MYSTORE.owner()!==uid)return;
    listsIndex();
    if(LCUR&&LCUR.mine&&mylGet(LCUR.id))listOpen(LCUR.id);
  });
}
window.czListsPull=mylPull;
window.czListsIdentity=mylIdentity;
window.czListsForget=function(uid){ MYSTORE.forget(uid); mylIdentity(null) };
window.czListsExportKey=function(){var owner=MYSTORE.owner();return owner?window.CzListStore.key(owner):null};
var mylBootOwner='local';try{if(localStorage.getItem('cz_acct_on')==='1')mylBootOwner=null}catch(e){}
MYSTORE.open(mylBootOwner);
/* ورقة «أضف عمل» جوه صفحة القائمة — بحث في الكتالوج وضغط يضيف أو يشيل */
function mylAddSheet(listId){
  var L=mylGet(listId); if(!L) return;
  var old=document.getElementById('mylAdd'); if(old) old.remove();
  var ov=document.createElement('div'); ov.id='mylAdd';
  ov.style.cssText='position:fixed;inset:0;z-index:440;background:rgba(8,10,16,.9);display:flex;align-items:flex-end;justify-content:center';
  function pick(q){
    var all=(window.FD&&FD.film?FD.film:[]).concat(window.FD&&FD.series?FD.series:[]);
    q=String(q||'').trim(); var out=[];
    for(var i=0;i<all.length&&out.length<30;i++){ var w=all[i]; if(!w||!w.i||!w.t) continue;
      if(q && String(w.t).indexOf(q)<0 && String(w.i).indexOf(q)<0) continue; out.push(w) }
    return out;
  }
  function draw(q){
    var rows=pick(q), h='';
    for(var i=0;i<rows.length;i++){ var w=rows[i], on=(L.items||[]).indexOf(w.i)>=0;
      h+='<div class="mylrow" data-myladdrow="'+esc(w.i)+'" style="display:flex;align-items:center;justify-content:space-between;gap:10px;padding:11px 10px;border:1px solid #2b3346;border-radius:10px;margin-bottom:6px;cursor:pointer">'
        +'<span dir="auto" style="font:600 13px Alm,serif">'+esc(w.t)+'</span>'
        +'<b style="color:'+(on?'#e8b64a':'#8d97a8')+'">'+(on?'✓':'＋')+'</b></div>';
    }
    if(!rows.length) h='<div style="font-size:12.5px;color:#9aa3b5;padding:6px 2px">'+(q?'مفيش نتائج بالاسم ده.':'الكتالوج لسه بيتحمّل…')+'</div>';
    ov.innerHTML='<div style="background:#161b26;border:1px solid #2b3346;border-radius:16px 16px 0 0;width:100%;max-width:520px;padding:14px 14px 18px;color:#e9eef7;font-family:Alm,serif;max-height:78vh;overflow:auto">'
      +'<div style="font:800 15px AlmX,serif;margin-bottom:10px">أضف عمل لـ«'+esc(L.t)+'»</div>'
      +'<input id="mylAddQ" maxlength="40" placeholder="اكتب اسم العمل" autocomplete="off" value="'+esc(q||'')+'" style="width:100%;background:#0f141d;border:1px solid #2b3346;border-radius:10px;padding:10px;color:#e9eef7;font:600 13px Alm,serif">'
      +'<div style="margin-top:10px">'+h+'</div>'
      +'<button id="mylAddClose" type="button" style="margin-top:8px;width:100%;background:none;border:1px solid #3a4358;color:#c9cfdb;border-radius:10px;padding:10px;font:700 13px Alm,serif;cursor:pointer">خلصت</button></div>';
    var q2=document.getElementById('mylAddQ');
    if(q2){ q2.oninput=function(){ draw(q2.value) }; try{ if(!q) q2.focus() }catch(e){} }
    var cl=document.getElementById('mylAddClose');
    if(cl) cl.onclick=function(){ ov.remove(); try{ listOpen(listId) }catch(e){} };
    ov.querySelectorAll('[data-myladdrow]').forEach(function(r){
      r.onclick=function(){
        var id=r.getAttribute('data-myladdrow');
        var on=mylToggle(listId,id);
        try{ window.czSocial&&window.czSocial.toast(on?'اتضاف للقائمة':'اتشال من القائمة') }catch(e){}
        /* b490: نفس العيب — العداد يتحدّث لحظة الإضافة */
        try{ listsIndex() }catch(e){}
        try{ var _h=document.getElementById('listOne'); if(_h&&_h.offsetParent) listOpen(listId) }catch(e){}
        draw(q2?q2.value:'');
      };
    });
  }
  ov.addEventListener('click',function(e){ if(e.target===ov) ov.remove() });
  document.body.appendChild(ov); draw('');
  try{ if(!(window.FD&&FD.film)){ fload('all',function(){ try{ draw('') }catch(e){} }) } }catch(e){}
}
function mylAsList(L){
  return {id:L.id, t:L.t, d:L.d||'قائمتي', mine:1, items:(L.items||[]).map(function(id){
    /* RULE (١٥ ديسمبر): الأعمال الأجنبية (Q-ids) والأغاني كانت بتظهر في القايمة بالمعرّف
       وبحرف «Q» و«مش في المكتبة». بنحلّها بنفس محلّل المكتبة. */
    var t='', y='';
    try{ var f=window.wfind?wfind(id):null, w=f&&(f.w||f); if(w){ t=w.t||''; y=w.y||'' } }catch(e){}
    if(!t){ try{ var r=window.libResolve?libResolve(id):null; if(r&&r.x){ t=r.x.t||''; y=r.x.y||'' } else if(r&&r.t){ t=r.t } }catch(e){} }
    /* RULE (١٥ ديسمبر): لو العمل الأجنبي لسه مش محلول (الفهرس لسه ماجاش) منكتبش الـid ولا
       «؟» — بنسيب مكان الاسم skeleton لحد ما يجي. */
    if(!t && /^Q\d+$/.test(String(id))) return {i:id,t:'',y:'',sk:1};
    if(!t) t=String(id);
    return {i:id,t:t,y:y};
  })};
}
function listsLoad(cb){
  function build(){ LISTS=(MYL||[]).map(mylAsList).concat(ELISTS||[]) }
  if(ELISTS){ build(); cb&&cb(); return }
  if(LQUE){ if(cb) LQUE.push(cb); return }
  LQUE=[cb];
  fetch('lists.json?v='+BUILD).then(function(r){ if(!r.ok) throw 0; return r.json() })
    .then(function(j){ ELISTS=(j||[]).slice() })
    .catch(function(){ ELISTS=[] })
    .then(function(){ build(); var q=LQUE; LQUE=null; (q||[]).forEach(function(f){ f&&f() }) });
}
function lposter(id){
  /* RULE (١٥ ديسمبر): العمل الأجنبي في القايمة كان بيطلع بحرف بدل البوستر — البوستر موجود
     عندنا تحت foreign/posters/<Qid>.webp، فبنرجّعه هنا و lpic بيمرّره على AZ(). */
  if(/^Q\d+$/.test(String(id))) return fxPosterURL(id);
  try{ var h=window.wfind?wfind(id):null; return (h&&h.w&&h.w.u)||null }catch(e){ return null }
}
function lpic(it){ if(!it) return null; var p=it.p; if(typeof p==='string'&&p){ if(/^https?:/i.test(p)) return AZ(p); if(/^(p|a|alb|foreign)\//.test(p)) return AZ(p); return p } return lposter(it.i) }
function listsIndex(){
  var host=document.getElementById('lgrid'); if(!host) return;
  listsLoad(function(){
    var h=mylStatusHTML()+'<div class="lc2 mylnew" id="mylNew"><div class="lcv mylplus"><span>＋</span></div><div class="lt2">قائمة جديدة</div><div class="lc3">اعمل قايمة باسمك وضيف فيها أعمال</div></div>';
    var mine=0;
    for(var m0=0;m0<(MYL||[]).length;m0++){ var ML=MYL[m0], mn=(ML.items||[]).length, mpv=[];
      for(var k0=0;k0<ML.items.length&&mpv.length<4;k0++){ var u1=lposter(ML.items[k0]); if(u1) mpv.push(u1) }
      mine++;
      h+='<div class="lc2 mylcard" data-list="'+esc(ML.id)+'">'+
         '<div class="lcv"><div class="lcol c'+mpv.length+'">'+mpv.map(function(u){return '<img src="'+esc(u)+'" alt="" loading="lazy" decoding="async" decoding="async" onerror="this.remove()">'}).join('')+'</div><span class="lcnt">'+mn+' عمل</span></div>'+
         '<div class="lt2" dir="auto">'+esc(ML.t)+'</div><div class="lc3">قائمتي · '+mn+' عمل</div>'+
         (ML.d?'<div class="ld2">'+esc(ML.d)+'</div>':'')+
         '<button class="myldel" data-myldel="'+esc(ML.id)+'" aria-label="اخفِ القائمة على الجهاز" title="اخفِ القائمة على الجهاز">×</button></div>';
    }
    var ed=(ELISTS||[]);
    for(var i=0;i<ed.length;i++){ var L=ed[i], n=(L.items||[]).length;
      var pv=[];
      for(var k=0;k<(L.items||[]).length&&pv.length<4;k++){ var u0=lpic(L.items[k]); if(u0) pv.push(u0) }
      if(!pv.length&&L.cov) pv.push(L.cov);
      h+='<div class="lc2" data-list="'+esc(L.id)+'">'+
         '<div class="lcv"><div class="lcol c'+pv.length+'">'+pv.map(function(u){return '<img src="'+esc(u)+'" alt="" loading="lazy" decoding="async" decoding="async" onerror="this.remove()">'}).join('')+'</div><span class="lcnt">'+n+' عمل</span></div>'+
         '<div class="lt2" dir="auto">'+esc(L.t)+'</div><div class="lc3" dir="ltr">'+n+' عمل</div>'+
         '<div class="ld2">'+esc(L.d||'')+'</div></div>';
    }
    if(!ed.length&&!mine) h+='<div class="wempty">القوائم بتتجهز، ارجع كمان شوية.</div>';
    host.innerHTML=h; mylPaintStatus();
    var m=document.getElementById('lmeta'); if(m) m.textContent=(ed.length+mine)+' قائمة · '+(ed.reduce(function(a,x){return a+((x.items||[]).length)},0)+(MYL||[]).reduce(function(a,x){return a+(x.items||[]).length},0))+' عمل';
  });
}
/* اسم القائمة الجديدة — فورم جوه الخانة نفسها، مش prompt() */
function mylNewForm(){
  var el=document.getElementById('mylNew'); if(!el||!mylCanEdit()) return;
  el.innerHTML='<div class="mylform"><input id="mylName" type="text" maxlength="60" placeholder="اسم القائمة" autocomplete="off" enterkeyhint="done">'
    +'<input id="mylDesc" type="text" maxlength="200" placeholder="وصف (اختياري) — يعني إيه القايمة دي" autocomplete="off">'
    +'<div class="mylbtns"><button id="mylGo" type="button">أنشئ</button><button id="mylNo" type="button">إلغاء</button></div></div>';
  var inp=document.getElementById('mylName'); if(inp){ try{ inp.focus() }catch(e){} }
  /* RULE (١٥ ديسمبر): بنمسك العنصرين وقت بناء الفورم. البحث عن الوصف وقت الضغط كان بيرجع
     فاضي لو الخانة اتبدلت أو الفورم اتعاد بناؤه، فالوصف يتخزن "". */
  var dInp=document.getElementById('mylDesc');
  var go=document.getElementById('mylGo'), no=document.getElementById('mylNo');
  function create(){
    var L=mylCreate(inp?inp.value:'', dInp?dInp.value:''); if(!L){ if(inp) inp.focus(); return }
    listsIndex(); try{ window.czSocial&&window.czSocial.toast('اتعملت القائمة «'+L.t+'»') }catch(e){}
  }
  if(go) go.onclick=create;
  if(inp) inp.onkeydown=function(e){ if(e.key==='Enter'){ e.preventDefault(); create() } };
  if(no) no.onclick=function(){ listsIndex() };
}
/* ورقة «ضيف لقائمة» من صفحة العمل */
function mylPicker(workId){
  if(!mylCanEdit())return;
  var old=document.getElementById('mylPick'); if(old) old.remove();
  var ov=document.createElement('div'); ov.id='mylPick';
  ov.style.cssText='position:fixed;inset:0;z-index:430;background:rgba(8,10,16,.86);display:flex;align-items:flex-end;justify-content:center';
  function draw(){
    var h='<div style="background:#161b26;border:1px solid #2b3346;border-radius:16px 16px 0 0;width:100%;max-width:520px;padding:14px 14px 18px;color:#e9eef7;font-family:Alm,serif;max-height:74vh;overflow:auto">'
      +'<div style="font:800 15px AlmX,serif;margin-bottom:10px">ضيف لقائمة</div>'+mylStatusHTML();
    if(!MYL.length && MYSTORE.phase()!=='local-only' && MYSTORE.phase()!=='loading') h+='<div style="font-size:13px;color:#9aa3b5;margin:0 0 10px">لسه مفيش قوائم — اعمل واحدة من تحت.</div>';
    for(var i=0;i<MYL.length;i++){ var L=MYL[i], on=L.items.indexOf(workId)>=0;
      h+='<div class="mylrow" data-myltoggle="'+esc(L.id)+'"><span dir="auto">'+esc(L.t)+'</span><b class="'+(on?'on':'')+'">'+(on?'✓':'＋')+'</b></div>';
    }
    h+='<div style="display:flex;flex-direction:column;gap:8px;margin-top:12px"><input id="mylName2" maxlength="60" placeholder="اسم قائمة جديدة" autocomplete="off" style="width:100%;background:#0f141d;border:1px solid #2b3346;border-radius:10px;padding:10px;color:#e9eef7;font:600 13px Alm,serif"><div style="display:flex;gap:8px"><input id="mylDesc2" maxlength="200" placeholder="وصف (اختياري)" autocomplete="off" style="flex:1;min-width:0;background:#0f141d;border:1px solid #2b3346;border-radius:10px;padding:10px;color:#e9eef7;font:600 13px Alm,serif"><button id="mylGo2" type="button" style="background:#e8b64a;color:#1b1f2a;border:0;border-radius:10px;padding:10px 14px;font:800 13px Alm,serif;cursor:pointer">اعمل</button></div></div>'
      +'<button id="mylClose" type="button" style="margin-top:10px;width:100%;background:none;border:1px solid #3a4358;color:#c9cfdb;border-radius:10px;padding:10px;font:700 13px Alm,serif;cursor:pointer">خلصت</button></div>';
    ov.innerHTML=h; mylPaintStatus();
    ov.querySelectorAll('[data-myltoggle]').forEach(function(r){
      r.onclick=function(){
        var id=r.getAttribute('data-myltoggle'), on=mylToggle(id,workId);
        var L=mylGet(id);
        try{ window.czSocial&&window.czSocial.toast(on?('اتضاف لقائمة «'+(L?L.t:'')+'»'):'اتشال من القائمة') }catch(e){}
        /* b490: عدّاد الصفحة ورا الشيت كان بيفضل «٠ عمل» لحد ما الشيت يتقفل */
        try{ listsIndex() }catch(e){}
        try{ if(LCUR&&String(LCUR.id)===String(id)) listOpen(id) }catch(e){}
        draw();
      };
    });
    var cl=document.getElementById('mylClose'); if(cl) cl.onclick=function(){ ov.remove(); try{ listsIndex() }catch(e){} };
    var g2=document.getElementById('mylGo2');
    if(g2) g2.onclick=function(){
      var i2=document.getElementById('mylName2'), d2=document.getElementById('mylDesc2');
      var L=mylCreate(i2?i2.value:'', d2?d2.value:'');
      if(!L){ if(i2) i2.focus(); return }
      mylToggle(L.id, workId); draw();
      try{ window.czSocial&&window.czSocial.toast('اتعملت «'+L.t+'» واتضاف ليها العمل') }catch(e){}
    };
  }
  ov.addEventListener('click',function(e){ if(e.target===ov) ov.remove() });
  document.body.appendChild(ov); draw();
}
/* أي زرار «＋ قائمة» في أي صفحة، وأي «×» على قائمة المستخدم */
document.addEventListener('click',function(e){
  var t=e.target; if(!t||!t.closest) return;
  var reveal=t.closest('[data-mylreveal]'); if(reveal){e.preventDefault();if(MYSTORE.reveal())listsIndex();return;}
  var retry=t.closest('[data-mylretry]'); if(retry){ e.preventDefault(); var M=window.czSocial; if(M&&M.user())mylPull(M.user().uid); return; }
  var b=t.closest('[data-myl]'); if(b){ e.preventDefault(); mylPicker(b.getAttribute('data-myl')); return }
  var ad=t.closest('[data-myladd]'); if(ad){ e.preventDefault(); mylAddSheet(ad.getAttribute('data-myladd')); return }
  var d=t.closest('[data-myldel]');
  if(d){ e.preventDefault(); var id=d.getAttribute('data-myldel'), L=mylGet(id);
    if(L&&window.confirm('تخفي «'+L.t+'» على الجهاز ده بس؟ القايمة مش هتتمسح من الحساب، وتقدر ترجع تظهرها هنا.')){
      var _t=L.t;
      if(!mylDel(id))return;
      /* b479: بعد المسح ممنوع تفضل صفحة القائمة الممسوحة معروضة */
      try{ if(String((LCUR&&LCUR.id)||'')===String(id)){ LCUR=null } }catch(_e){}
      try{ history.replaceState(null,'','#/lists') }catch(_e){}
      try{ go('lists') }catch(_e){}
      listsIndex();
      try{ window.czSocial&&window.czSocial.toast('«'+_t+'» اتخفت على الجهاز ده بس') }catch(_e){}
    }
    return;
  }
  if(t.closest('#mylNew')){ e.preventDefault(); mylNewForm(); return }
},true);
function listOpen(id){
  listsLoad(function(){
    var L=null; (LISTS||[]).forEach(function(x){ if(String(x.id)===String(id)) L=x });
    if(!L) return;
    LCUR=L;
    var host=document.getElementById('listOne'); if(!host) return;
    /* القائمة المرتّبة بتفضل مرتّبة: الترتيب هو المحتوى، فمفيش بوستر-الأول هنا */
    var items=(L.items||[]).slice();
    items=pfirst(items,function(it){ return !!(it&&it.i&&isRealP(it.i)) });
    var h='<div class="archhd"><div class="backb" data-back><svg viewBox="0 0 24 24"><path d="M9 5l7 7-7 7"/></svg></div><h1>قوائم وترشيحات</h1><div class="meta">'+items.length+' عمل</div></div>';
    var u0=lpic(items[0])||L.cov||'';
    if(u0) h+='<div class="lband"><img src="'+esc(u0)+'" alt="" loading="lazy" decoding="async"></div>';
    h+='<div class="ahd"><h1 dir="auto">'+esc(L.t)+'</h1><div class="adate">'+items.length+' عمل</div></div>';
    /* b475: صفحة القائمة بقى فيها مدخل واضح للإضافة وحذف القائمة (لقوايم المستخدم بس) */
    if(L.mine) h+=mylStatusHTML()+'<div class="row" style="display:flex;gap:8px;margin:0 0 12px">'
      +'<button class="btn2" data-myladd="'+esc(L.id)+'" style="flex:1">＋ أضف عمل</button>'
      +'<button class="btn2" data-myldel="'+esc(L.id)+'" style="flex:0 0 auto">اخفِ على الجهاز</button></div>';
    if(L.d) h+='<p style="font-size:12.5px;line-height:1.95;color:var(--mut);margin:0 0 12px">'+esc(L.d)+'</p>';
    h+='<div class="lrows">';
    for(var j=0;j<items.length;j++){ var it=items[j], u=lpic(it), inlib=!!(it.i&&u!==undefined&&window.wfind&&wfind(it.i)), has=!!((it.cs&&it.cs.length)||(it.mu&&it.mu.length)||(it.cc&&it.cc.length));
      h+='<div class="lrow" data-lrow="'+j+'">'+

         '<div class="lrk" dir="ltr">'+(it.r||(j+1))+'</div>'+
         '<div class="lrp">'+(u?'<img src="'+esc(u)+'" alt="" loading="lazy" decoding="async" decoding="async" onerror="this.remove()">':(it.sk?'<div class="np3 skl2"></div>':'<div class="np3">'+esc(String(it.t||'?').charAt(0))+'</div>'))+'</div>'+
         '<div class="lrt">'+(it.sk?'<b class="skl" aria-label="بيتحمّل"></b>':'<b dir="auto">'+esc(it.t||'')+'</b>')+'<span>'+esc([it.y||'',(function(){ try{ var w=it.i?wfind(it.i):null; if(!w) return ''; var ww=w.w||w; var ep=(ww.ty||ww.k==='series')?(parseInt(ww.e,10)||epl(ww.d)||0):0; return ep?ep+' حلقة':'' }catch(e){ return '' } })(),it.dir||''].filter(Boolean).join(' · '))+'</span>'+((inlib||has||it.sk||(function(){ try{ var rr=window.libResolve?libResolve(it.i):null; return !!(rr&&(rr.k==='foreign'||rr.k==='song'||rr.k==='old')) }catch(e){ return false } })())?'':'<i>مش في المكتبة</i>')+'</div>'+
         '<div class="lrc">‹</div>'+
         (L.mine?'<button class="lrx" type="button" data-lrowdel="'+j+'" aria-label="امسح من القائمة" title="امسح من القائمة">×</button>':'')+
         '</div>';
    }
    h+='</div>';
    host.innerHTML=h; mylPaintStatus();
    var lbk=host.querySelector('[data-back]'); if(lbk) lbk.addEventListener('click',function(){ back() });
    host.querySelectorAll('[data-lrow]').forEach(function(el){
      el.addEventListener('click',function(){ var it=items[+el.getAttribute('data-lrow')];
        if(it&&it.i&&window.wfind&&wfind(it.i)){ openFid(it.i); return }
        listSheet(it);
      });
    });
    /* RULE (١٥ ديسمبر، من مراجعة عبدالله): مسح عمل من جوه صفحة القائمة — كان لازم تروح
       لصفحة العمل وتدوس العلامة تاني. بقى × على كل صف، بتراجع ٥ ثواني. الأعمال نفسها
       ما بتتأثرش — اللي بيتشال هو العلاقة بين العمل والقائمة بس. */
    host.querySelectorAll('[data-lrowdel]').forEach(function(b){
      b.addEventListener('click',function(ev){
        ev.preventDefault(); ev.stopPropagation();
        var it=items[+b.getAttribute('data-lrowdel')];
        if(it&&it.i) lrowDel(L.id,it.i);
      });
    });
    go('listone');
    try{ history.replaceState(null,'','#/list/'+encodeURIComponent(id)) }catch(e){}; window.scrollTo(0,0);
  });
}
/* × جوه صفحة القائمة: تشيل العمل من القائمة وتفتح «تراجع» ٥ ثواني. التراجع بيرجّع
   نفس ترتيب العناصر اللي كان قبل المسح (snapshot كامل مش إضافة في الآخر). */
function lrowDel(listId, workId){
  var L=mylGet(listId); if(!L||!L.items) return;
  var idx=L.items.indexOf(workId); if(idx<0) return;
  var snap=L.items.slice();
  mylToggle(listId, workId);
  try{ listOpen(listId) }catch(e){}
  try{ listsIndex() }catch(e){}
  lUndo(listId, snap);
}
function lUndo(listId, snap){
  var old=document.getElementById('czUndo'); if(old) old.remove();
  var owner=MYSTORE.owner();
  var d=document.createElement('div'); d.id='czUndo'; d.className='czundo';
  d.innerHTML='<span>اتشال من القائمة</span><button type="button">تراجع</button>';
  var t=setTimeout(function(){ try{ d.remove() }catch(e){} },5000);
  d.querySelector('button').onclick=function(){
    clearTimeout(t);
    if(MYSTORE.owner()!==owner){d.remove();return;}
    var L=mylGet(listId); if(L){ L.items=snap.slice(); L.ts=Date.now(); mylPush(L) }
    try{ d.remove() }catch(e){}
    try{ listOpen(listId) }catch(e){}
    try{ listsIndex() }catch(e){}
  };
  document.body.appendChild(d);
}
function listSheet(it){
  if(!it) return;
  var pu=lpic(it), cst=it.cs||[], mus=it.mu||[], cts=it.cc||[];
  function chips(a){ var o=''; for(var i=0;i<a.length;i++) o+='<span class="lsx-c">'+esc(a[i])+'</span>'; return '<div class="lsx-v">'+o+'</div>' }
  function row(l,a){ return a.length?'<div class="lsx-r"><span class="lsx-k">'+l+'</span>'+chips(a)+'</div>':'' }
  var body=row('الأبطال',cst)+row('الموسيقى',mus)+row('بلد الإنتاج',cts);
  if(!body) body='<div class="lsx-t">العمل ده مش موجود في مكتبتنا لحد الآن. اسمه في القائمة، ولسه مش عندنا صفحة ليه.</div>';
  var h='<div class="x">×</div><div class="lsx">'+
    '<div class="lsx-p">'+(pu?'<img src="'+esc(pu)+'" alt="" onerror="this.remove()">':'')+'</div>'+
    '<div class="lsx-i"><h2>'+esc(it.t||'')+'</h2>'+
    '<div class="lsx-m">'+esc([it.y||'',it.dir||''].filter(Boolean).join(' · '))+'</div>'+body+'</div></div>';
  document.getElementById('sheetin').innerHTML=h;
  pushNav({sheet:'w'});
  document.getElementById('sheet').classList.add('on');
}
document.addEventListener('click',function(e){
  var t=e.target;
  var c=t.closest&&t.closest('[data-list]'); if(c){ e.preventDefault(); listOpen(c.getAttribute('data-list')); return }
  var g=t.closest&&t.closest('[data-go="lists"]'); if(g){ setTimeout(function(){ listsIndex() },40); return }
});
