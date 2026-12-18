
/* الفلاتر: مقفولة افتراضيًا ورا زرار «فلتر · N»، والحالة بتتحفظ للمستخدم */
(function(){
  var KEY='cz_fmore_open';
  var more=document.getElementById('fmore'), btn=document.getElementById('ffiltbtn');
  if(!more||!btn) return;
  var typew=document.getElementById('ftypew');
  var open=false;
  /* RULE (مراجعة): على الموبايل اللوحة بتتقفل دايمًا في البداية — الصفوف المطوية كانت
     بتاكل ٤٣٠px من ٨٤٤ قبل أول بوستر. صف «النوع» (اللي فيه «أجنبي») بره اللوحة وبيبان دايمًا. */
  try{ open=localStorage.getItem(KEY)==='1' && window.innerWidth>=900 }catch(e){}
  function count(){
    var c=0;
    try{
      if(typeof fmode!=='undefined'&&fmode&&fmode!=='all') c++;
      if(typeof fcty!=='undefined'&&fcty) c++;
      if(typeof fgen!=='undefined'&&fgen) c++;
      if(typeof fdec!=='undefined'&&fdec) c++;
      if(typeof fdur!=='undefined'&&fdur) c++;
      if(window.BWF&&BWF.length) c++;
      if(window.FX&&FX.open) c++;
    }catch(e){}
    return c;
  }
  function paint(){
    more.hidden=!open;
    var n=count();
    btn.textContent=n?('فلتر · '+n):'فلتر';
    btn.classList.toggle('on', open||n>0);
    btn.setAttribute('aria-expanded', open?'true':'false');
  }
  btn.addEventListener('click',function(e){
    e.preventDefault(); open=!open;
    try{ localStorage.setItem(KEY, open?'1':'0') }catch(e){}
    paint();
  });
  document.addEventListener('click',function(e){
    if(!more.contains(e.target)&&e.target!==btn&&!(typew&&typew.contains(e.target))) return;
    setTimeout(paint,30);
  },true);
  if(document.readyState!=='loading') paint(); else document.addEventListener('DOMContentLoaded',paint);
  window.czFmorePaint=paint;
})();

/* أبيض وأسود: فلتر شغال على is_bw من الداتا الحقيقية */
document.addEventListener('click',function(e){
  var b=e.target.closest&&e.target.closest('#fbw button[data-bw]'); if(!b) return;
  e.preventDefault();
  var on=b.classList.contains('on');
  document.querySelectorAll('#fbw button[data-bw]').forEach(function(x){ x.classList.remove('on') });
  if(on){ window.BWF=[] }
  else{
    b.classList.add('on');
    var all=((window.FD&&FD.film)||[]).concat((window.FD&&FD.series)||[]);
    window.BWF=all.filter(function(x){ return x&&x.is_bw===true }).map(function(x){ return x.i });
  }
  try{ fapply() }catch(err){}
  if(window.czFmorePaint) setTimeout(window.czFmorePaint,50);
},true);
