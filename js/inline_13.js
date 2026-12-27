
/* تنبيه لطيف مرة واحدة للي مش داخلين بحساب: مكتبتك على الجهاز بس */
(function(){
  var K='cz_signin_bar_v1';
  function el(i){return document.getElementById(i)}
  /* RULE (مراجعة): الحالة كانت بتتقرأ من window.S اللي مش موجود، فالشريط كان بيفضل يظهر
     حتى بعد الدخول (وبيوعد يبني نفسه كل ٢.٥ ثانية). بنقرأ من czSocial.user. */
  function signedIn(){ try{ return !!(window.czSocial && window.czSocial.user && window.czSocial.user()) }catch(e){ return false } }
  function hasData(){ try{ var raw=localStorage.getItem('cz_user_v1'); if(!raw) return false; var o=JSON.parse(raw); return !!(o&&Object.keys(o).length) }catch(e){ return false } }
  function build(){
    var d=document.createElement('div'); d.id='czSignBar';
    d.innerHTML='<span>مكتبتك محفوظة على الجهاز بس — الحساب بيحميها.</span><button id="czSignGo">سجّل الدخول</button><button id="czSignX" aria-label="قفل">×</button>';
    document.body.appendChild(d);
    el('czSignGo').onclick=function(){ try{ go('account') }catch(e){}; d.remove() };
    el('czSignX').onclick=function(){ d.remove() };
    try{ localStorage.setItem(K,'1') }catch(e){}
  }
  /* RULE (١٧ ديسمبر، مراجعة المالك): وقت التحميل مفيش «سجّل الدخول» — الجلسة لسه بترجع
     فـsignedIn() لسه false، والشريط كان بيطلع لحد للمسجّلين. بنستنى الحالة تتحسم الأول. */
  function pending(){ try{ return typeof czAcctState==='function' && czAcctState()==='pending' }catch(e){ return false } }
  function tick(n){
    if(signedIn()){ var b=el('czSignBar'); if(b) b.remove(); return }
    if(pending() && n<20){ setTimeout(function(){ tick(n+1) },2500); return }
    /* كارت الترحيب (welcome.js) ظاهر: استنى لحد ما يتقفل عشان الاتنين ميركبوش على بعض */
    if(el('czWelcome') && n<20){ setTimeout(function(){ tick(n+1) },2500); return }
    if(!el('czSignBar') && !localStorage.getItem(K) && hasData()){ build(); return }
    if(n<6) setTimeout(function(){ tick(n+1) },2500);
  }
  if(document.readyState!=='loading') setTimeout(function(){ tick(0) },3500);
  else document.addEventListener('DOMContentLoaded',function(){ setTimeout(function(){ tick(0) },3500) });
})();
