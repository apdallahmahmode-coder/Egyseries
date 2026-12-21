/* كل حاجة بتحمّل بترقيم إصدار: أي نشر جديد بيجبر المتصفح يجيب الملفات الجديدة،
   فمستحيل حد يفضل على نسخة قديمة من غير ما يعرف. غيّر الرقم مع كل نشر. */
/* RULE (مراجعة): CZV بقى = BUILD نفسه، فبيتغيّر مع كل نشرة ويفرّق بين شل قديم وجديد وقت
   التحقق، من غير ما يظهر في الوش للزائر. تعريف BUILD اتنقل هنا عشان CZV ياخده. */
var BUILD='2026-12-21-1046';
/* RULE (19 ديسمبر): رقم الكاش مبقاش BUILD لوحده — بقى BUILD + نافذة زمنية ١٥ دقيقة،
   عشان أي داتا بتتحدّث من وكلاء تانيين (cz-assets, foreign/index.json, posters.json)
   تظهر للمستخدم في نفس الربع ساعة من غير ما البيلد بتاعي يتغيّر. */
window.CZV=BUILD;(function(){var f=window.fetch;if(!f)return;
/* RULE (19 ديسمبر، طلب عبدالله): أي ملف داتا بيفشل (شبكة واقعة أو ٥٠٣ من جيت هب بيدجز)
   بيتعاد طلبه مرتين بفاصل قصير قبل ما نسلم بالفشل — أول فتحة على نت ضعيف متطلعش صفحة فاضية. */
function czRetryable(r){ return !r || r.status>=500 || r.status===429 || r.status===408 }
window.fetch=function(u,o){try{
  if(typeof u==='string'&&/\.json($|\?)/.test(u)){
    if(u.indexOf('v=')<0&&u.indexOf('t=')<0){ u+=(u.indexOf('?')<0?'?':'&')+'v='+window.CZV }
    o=o||{}; if(!o.cache) o.cache='no-cache';
  }
}catch(e){}
var self=this;
function czAttempt(n){
  return f.call(self,u,o).then(function(r){
    if(!czRetryable(r)) return r;
    if(n>=2){ window.czLog&&window.czLog('data gave up '+r.status,u); return r }
    window.czLog&&window.czLog('data retry '+(n+1)+' ('+r.status+')',u);
    return new Promise(function(res){setTimeout(res,450*(n+1))}).then(function(){return czAttempt(n+1)});
  },function(err){
    if(n>=2){ window.czLog&&window.czLog('data gave up (network)',u); throw err }
    window.czLog&&window.czLog('data retry '+(n+1)+' (network)',u);
    return new Promise(function(res){setTimeout(res,450*(n+1))}).then(function(){return czAttempt(n+1)});
  });
}
return czAttempt(0)}})();
/* RULE (مراجعة b269): كل دالة بتتنادى من كولباك تحميل لازم تكون معرّفة في أول بلوك،
   لأن تعريف الدوال مش بيترفع بين بلوكات <script> المختلفة، والكولباك ممكن يسبق البلوك اللي بعده. */
window.czLatT=function(t){ var v=String(t||'');
  var ar=(v.match(/[\u0600-\u06FF]/g)||[]).length, la=(v.match(/[A-Za-z]/g)||[]).length;
  if(la>ar){ v=v.replace(/[\u0660-\u0669]/g,function(d){ return String(d.charCodeAt(0)-0x0660) });
    v=v.replace(/\b(Vol|No|Pt|Part|Chapter)\.(?=\S)/gi,'$1. ') }
  return v };
/* RULE (مراجعة): خريطة الـalbum ids القديمة → الجديدة، ملف صغير بيتحمّل مرة واحدة */
/* RULE (20 ديسمبر، طلب عبدالله بالفويس): البحث لازم يلاقي نفس الفنان بالعربي أو باللاتيني،
   ويشتغل لو الكويري مختلط (samy شيخ) أو من غير مسافات. التطبيع بيوحّد الهمزات وى/ي وة/ه
   ويشيل التشكيل والتطويل، والمطابقة بتقسّم الكويري كلمات وكل كلمة لازم تتلاقى في أي من
   الأسماء (عربي + لاتيني)، وكمان مطابقة مضغوطة من غير مسافات. */
window.czNormName=function(s){ return String(s==null?'':s)
  .replace(/[\u064B-\u0652\u0670\u0640\u0653-\u0655]/g,'')
  .replace(/[أإآٱ]/g,'ا').replace(/[ىیۍ]/g,'ي').replace(/ة/g,'ه')
  .replace(/ؤ/g,'و').replace(/ئ/g,'ي').replace(/ک/g,'ك')
  .replace(/[’'`´\-_.,،;:()\[\]]/g,' ')
  .replace(/\s+/g,' ').trim().toLowerCase() };
window.czNameHit=function(q,names){
  var nq=window.czNormName(q); if(!nq) return true;
  var hay=[], comp=[];
  (names||[]).forEach(function(n){ var v=window.czNormName(n); if(!v) return; hay.push(v); comp.push(v.replace(/ /g,'')) });
  if(!hay.length) return false;
  var H=hay.join(' '), C=comp.join('');
  var okAll=nq.split(' ').every(function(t){
    if(!t) return true;
    if(H.indexOf(t)>=0) return true;
    if(t.length>3 && t.indexOf('ال')===0 && H.indexOf(t.slice(2))>=0) return true;
    return false;
  });
  if(okAll) return true;
  var qc=nq.replace(/ /g,'');
  return qc.length>1 && C.indexOf(qc)>=0;
};
window.CZALBMAP=null;
/* RULE (٢٠ ديسمبر، الشبكة الضعيفة): أي ملف مش لازم لرسم أول شاشة بيتأجل لبعد ما الصفحة
   ترسم، وبعدها بيتحمّل واحد ورا التاني بفاصل — عشان مايزاحمش films.json على اتصالات
   المتصفح (٦ للمضيف). czLate هو الطابور المشترك لكل الملفات دي. */
(function(){
  var q=[],armed=0,step=900,lead=1200;
  function fire(){ var i=0; (function next(){ if(i>=q.length) return; var f=q[i++]; try{ f() }catch(e){} setTimeout(next,step) })() }
  window.czLate=function(fn){ if(typeof fn!=='function') return; q.push(fn); if(armed) return; armed=1;
    var arm=function(){ setTimeout(fire,lead) };
    try{ if(document.readyState==='complete') arm(); else window.addEventListener('load',arm) }catch(e){ arm() }
  };
})();
czLate(function(){ try{ fetch('album_id_map.json?v='+window.CZV).then(function(r){ return r.ok?r.json():null }).then(function(j){ if(j) window.CZALBMAP=j }).catch(function(){}) }catch(e){} });
/* RULE (مراجعة): هيرو الرئيسية بيفضل في الـDOM وهو مخفي على الصفحات التانية، فكان بيسيب
   h1#hkt بعنوان عمل تاني في شجرة الوصول. بنخفيه دلاليًا على غير الرئيسية. */
/* b495: أزرار هيرو الرئيسية (#hkb1..#hkb4) كانت بتفضل في الصفحة وهي مخفية وقت ما انت على
   صفحة عمل — قارئ الشاشة والكيبورد ممكن يوصلوا لزرار «قيّم» بتاع الرئيسية وانت في عمل تاني.
   بقت inert + aria-hidden + tabindex=-1 بره الرئيسية، وترجع طبيعية على الرئيسية. */
window.czHeroA11y=function(v){ try{ var ns=[],h=document.getElementById('hkt'),w=document.querySelector('.tb.an'); if(h) ns.push(h); if(w&&w!==h) ns.push(w); for(var i=0;i<ns.length;i++){ var n=ns[i]; if(v==='home'){ n.removeAttribute('aria-hidden'); n.removeAttribute('inert') } else { n.setAttribute('aria-hidden','true'); n.setAttribute('inert','') } }
  var hb=['hkb1','hkb2','hkb3','hkb4'];
  for(var j=0;j<hb.length;j++){ var b=document.getElementById(hb[j]); if(!b) continue;
    if(v==='home'){ b.removeAttribute('aria-hidden'); b.removeAttribute('inert'); b.removeAttribute('tabindex') }
    else { b.setAttribute('aria-hidden','true'); b.setAttribute('inert',''); b.setAttribute('tabindex','-1') } }
 }catch(e){} };
window.czBootRoute=function(){ if(window.__czBootDone) return; window.__czBootDone=1;
  var d=false; try{ if(typeof wroute==='function') d=wroute() }catch(e){}
  if(!d){ try{ if(typeof proute==='function') d=proute() }catch(e){} }
  if(!d && window.czColdRoute){ try{ czColdRoute() }catch(e){} } };
document.addEventListener('DOMContentLoaded',function(){ setTimeout(function(){ try{
  if(!window.__czRouted && location.hash && location.hash.length>2 && location.hash!=='#/home') window.czBootRoute();
}catch(e){} }, 500) });