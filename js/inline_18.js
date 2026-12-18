
/* استعادة مكتبة النسخة القديمة: يظهر الصندوق بس لو المكتبة فاضية */
(function(){
  var added=false;
  function hasData(){ try{ var u=window.UST||{}; for(var k in u){ var v=u[k]; if(v&&(v.r>0||v.w||v.l||v.rv||v.t||v.ls)) return true } return false }catch(e){ return true } }
  function mount(){
    if(document.getElementById('czRestore')) return;
    var st=document.getElementById('czRestoreSlot');
    if(!st||!st.parentNode) return;
    added=true;
    if(hasData()) return;
    var box=document.createElement('div');
    box.id='czRestore';
    box.style.cssText='margin:6px 0 16px;background:#1b2233;border:1px solid #3a4a6b;border-radius:14px;padding:12px;direction:rtl;text-align:right';
    box.innerHTML='<div style="font-size:14px;font-weight:800;color:#e8eefc;margin-bottom:6px">عندك مكتبة في التطبيق القديم؟</div>'
      +'<div style="font-size:12px;color:#b3b9c6;line-height:1.6;margin-bottom:8px">افتح التطبيق القديم ← مكتبتي ← «نسخ» ← الصق النص هنا.</div>'
      +'<textarea id="czRestoreTxt" placeholder="الصق النص هنا" style="width:100%;min-height:64px;background:#0f1219;color:#e8eefc;border:1px solid #3a4358;border-radius:10px;padding:8px;font:13px/1.5 inherit;direction:ltr"></textarea>'
      +'<div style="display:flex;gap:8px;align-items:center;margin-top:8px"><button id="czRestoreGo" style="background:#e8b64a;color:#101420;border:0;border-radius:10px;padding:9px 16px;font:800 14px inherit;cursor:pointer">استعادة</button><span id="czRestoreMsg" style="font-size:12px;color:#b3b9c6"></span></div>';
    st.appendChild(box);
    document.getElementById('czRestoreGo').onclick=function(){
      var msg=document.getElementById('czRestoreMsg');
      var txt=(document.getElementById('czRestoreTxt').value||'').trim();
      if(!txt){ msg.textContent='الصق النص الأول'; return }
      var j; try{ j=JSON.parse(txt) }catch(e){ msg.textContent='النص مش صالح'; return }
      if(!j||typeof j!=='object'||(!j.r&&!j.w)){ msg.textContent='النص مش نسخة مكتبة'; return }
      try{
        var cur={}; try{ cur=JSON.parse(localStorage.getItem('egy_my')||'{}')||{} }catch(e){ cur={} }
        var r=Object.assign({},cur.r||{},j.r||{}), ww=Object.assign({},cur.w||{},j.w||{});
        localStorage.setItem('egy_my',JSON.stringify({r:r,w:ww}));
        /* RULE (b536): الاستعادة كانت بتكتب egy_my وخلاص، والدمج (czOldMerge) مقفول بعد أول فتح
           بـcz_oldmerge_done — فالعناصر المستعادة كانت تظهر بعد الريفريش وتختفي بعد خروج ودخول.
           هنا بنفك القفل، بنمسح بصمة الدمج للعناصر دي، وبنعيد الدمج في نفس الجلسة قبل الريفريش. */
        try{ localStorage.removeItem('cz_oldmerge_done') }catch(e){}
        try{ var WM=JSON.parse(localStorage.getItem('cz_mig2')||'{}')||{}; var _k;
          for(_k in r){ if(r.hasOwnProperty(_k)) delete WM[_k] }
          for(_k in ww){ if(ww.hasOwnProperty(_k)) delete WM[_k] }
          localStorage.setItem('cz_mig2',JSON.stringify(WM)) }catch(e){}
        var got=0; try{ got=czOldMerge()||0 }catch(e){ got=0 }
        try{ if(window.czSocial&&window.czSocial.libSetOwner&&!window.czSocial.libOwner()) window.czSocial.libSetOwner('local') }catch(e){}
        try{ var _p; for(_p in (j.r||{})){ if(window.czCloudPush) window.czCloudPush(_p) }
          for(_p in (j.w||{})){ if(window.czCloudPush) window.czCloudPush(_p) } }catch(e){}
        msg.textContent='تم، اتسجل '+got+' عمل في مكتبتك'+(window.czSocial&&window.czSocial.user&&window.czSocial.user()?' وعلى حسابك':' على الجهاز')+'…';
        setTimeout(function(){ location.reload() },1100);
      }catch(e){ msg.textContent='تعذر الحفظ على الجهاز' }
    };
  }
  setInterval(mount,700);
  document.addEventListener('DOMContentLoaded',mount);
})();
