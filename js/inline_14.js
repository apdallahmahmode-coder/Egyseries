
/* تصدير واستعادة بيانات المستخدم: ملف JSON واحد لكل اللي محفوظ على الجهاز */
(function(){
  var PREF=['cz_user_v1','egy_my','egy_bo','cz_mig2'];
  function el(i){return document.getElementById(i)}
  function collect(){
    var out={};
    try{ var listKey=window.czListsExportKey&&window.czListsExportKey(); for(var i=0;i<localStorage.length;i++){ var k=localStorage.key(i); if(!k) continue; if(k==='cz_mylists_v1'||k==='cz_lists_owner'||(k.indexOf('cz_mylists_v2_')===0&&k!==listKey))continue; if(PREF.indexOf(k)>=0||/^cz_|^egy_/.test(k)) out[k]=localStorage.getItem(k) } }catch(e){}
    return out;
  }
  function mergeVal(cur,inc){
    if(cur==null) return inc;
    var a=null,b=null;
    try{ a=JSON.parse(cur) }catch(e){}
    try{ b=JSON.parse(inc) }catch(e){}
    if(a&&b&&typeof a==='object'&&typeof b==='object'){
      if(a instanceof Array&&b instanceof Array){ var seen={},m=[]; a.concat(b).forEach(function(v){ var k=JSON.stringify(v); if(!seen[k]){seen[k]=1;m.push(v)} }); return JSON.stringify(m) }
      if(!(a instanceof Array)&&!(b instanceof Array)){ for(var k in b){ if(Object.prototype.hasOwnProperty.call(b,k)) a[k]=b[k] } return JSON.stringify(a) }
    }
    return inc;
  }
  function render(){
    var host=el('czBk'); if(!host) return;
    host.innerHTML='<div class="wsec"><h2>بياناتك</h2>'
      +'<div class="bkrow"><button class="b2" id="czBkExp">نزّل نسخة JSON</button><button class="b3" id="czBkImp">استعادة من ملف</button></div>'
      +'<input id="czBkFile" type="file" accept="application/json,.json" style="display:none">'
      +'<div class="bkmsg" id="czBkMsg"></div><div id="czRestoreSlot"></div></div>';
    var msg=el('czBkMsg');
    el('czBkExp').onclick=function(){
      try{
        var data=collect(), n=Object.keys(data).length;
        var payload={app:'Cinemazika',kind:'user-backup',v:1,at:new Date().toISOString(),keys:n,data:data};
        var blob=new Blob([JSON.stringify(payload,null,1)],{type:'application/json'});
        var a=document.createElement('a'); a.href=URL.createObjectURL(blob);
        a.download='cinemazika-backup-'+new Date().toISOString().slice(0,10)+'.json';
        document.body.appendChild(a); a.click();
        setTimeout(function(){ URL.revokeObjectURL(a.href); a.remove() },1500);
        msg.textContent='اتنزّل ملف فيه '+n+' مجموعة بيانات.';
      }catch(e){ msg.textContent='مش قادر يصدّر دلوقتي.' }
    };
    /* RULE (b539): تحذير قبل الاستعادة، مش بعدها. لو مفيش حساب داخل: اللي هيترجع هيتحفظ على
       الجهاز بس ومش هيترفع على حساب، ولو المكتبة اللي على الجهاز لحساب تاني: الاستعادة هتدمج فيها.
       التحذير بيظهر مرة، والدوسة التانية بتفتح اختيار الملف. */
    var bkAck=0;
    el('czBkImp').onclick=function(){
      var u=null; try{ u=(window.czSocial&&window.czSocial.user)?window.czSocial.user():null }catch(e){}
      var own=''; try{ own=(window.czSocial&&window.czSocial.libOwner)?(window.czSocial.libOwner()||''):'' }catch(e){}
      /* RULE (b540): مكتبة الجهاز مربوطة بحساب تاني = المسار مقفول، مش تحذير ودوسة تانية.
         ممنوع ندمج مكتبة حد أو نعيد نسبتها للحساب الحالي من الواجهة قبل التحقق. المحلي زي ما هو. */
      if(u && own && own!=='local' && own!==u.uid){
        msg.textContent='المكتبة اللي على الجهاز ده مسجّلة لحساب تاني، فالاستعادة مقفولة هنا عشان ما ننسبش بيانات حد لحساب مختلف. مكتبتك الحالية زي ما هي. لو المكتبة دي بتاعتك، سجّل خروج وادخل بالحساب بتاعها.';
        return;
      }
      if(!u && bkAck!==2){ bkAck=2; msg.textContent='انت مش مسجّل دخول: اللي هيتارجع هيتحفظ على الجهاز ده بس، ومش هيترفع على أي حساب. سجّل دخول الأول لو عايزه يفضل معاك على أي جهاز. (دوس «استعادة من ملف» تاني لو موافق)'; return }
      bkAck=0;
      var f=el('czBkFile'); if(f){ f.value=''; f.click() }
    };
    el('czBkFile').onchange=function(){
      var f=this.files&&this.files[0]; if(!f) return;
      var r=new FileReader();
      r.onload=function(){
        try{
          var j=JSON.parse(String(r.result||'{}'));
          var d=(j&&j.data)?j.data:(j&&typeof j==='object'?j:null);
          if(!d||typeof d!=='object') throw new Error('shape');
          var n=0;
          for(var k in d){ if(!Object.prototype.hasOwnProperty.call(d,k)) continue; if(typeof d[k]!=='string') continue;
            if(k.indexOf('cz_mylists_v2_')===0 && k!==(window.czListsExportKey&&window.czListsExportKey()))continue;
            if((k==='cz_mylists_v1'||k==='cz_lists_owner')&&d.cz_lists_owner!==MYSTORE.owner())continue;
            var cur=null; try{ cur=localStorage.getItem(k) }catch(e){}
            try{ localStorage.setItem(k, mergeVal(cur,d[k])); n++ }catch(e){}
          }
          /* RULE (b537): الاستعادة كانت بتكتب cz_user_v1 بس ومبتختمش صاحب المكتبة. أول دخول بعدها
             كان بيلاقي المكتبة مش بتاعة الحساب (أو السيرفر عنده مكتبة) فيمسح المحلي كله ويرجّع
             اللي على السيرفر — وده اللي ضيّع ٣٣٨ عمل مستعاد. دلوقتي بنختم المكتبة بصاحبها:
             الحساب الداخل لو موجود، وغير كده «local» عشان حساب تاني مايورثهاش. */
          var _uid=''; try{ _uid=(window.czSocial&&window.czSocial.user&&window.czSocial.user())?(window.czSocial.user().uid||''):'' }catch(e){}
          try{ if(window.czSocial&&window.czSocial.libSetOwner) window.czSocial.libSetOwner(_uid||'local'); else localStorage.setItem('cz_lib_owner', _uid||'local') }catch(e){}
          msg.textContent='اترجّعت '+n+' مجموعة'+(window.czSocial&&window.czSocial.user&&window.czSocial.user()?' على حسابك':' على الجهاز')+'. الصفحة هتتحدّث دلوقتي…';
          setTimeout(function(){ location.reload() },900);
        }catch(e){ msg.textContent='الملف مش مقروء أو مش نسخة من التطبيق.' }
      };
      r.readAsText(f);
    };
  }
  function boot(){ if(!el('czBk')) return; render(); new MutationObserver(function(){ if(document.body.getAttribute('data-view')==='account') render() }).observe(document.body,{attributes:true,attributeFilter:['data-view']}); }
  if(document.readyState!=='loading') boot(); else document.addEventListener('DOMContentLoaded',boot);
})();
