var SCH=null,SCHL=0;
function schBuild(){
  var host=document.getElementById('schrail'); if(!host) return;
  if(SCHL) return; SCHL=1;
  fetch('schedule_section.json?v='+BUILD).then(function(r){ if(!r.ok) throw 0; return r.json() })
    .then(function(j){ SCH=(j&&j.works&&j.works.length)?j:null; schPaint() })
    .catch(function(){ SCH=null; schPaint() });
}
/* RULE (١٨ ديسمبر، بطلب عبدالله): «على القنوات» = الستة اللي حدّدهم بالترتيب اللي في مرجعه،
   والساعة بس على الكارت — مفيش تاريخ ولا «فات/الجاي» مكتوبين على الكارت.
   الملف بقى قايمة معتمدة (v3: works[]) مش جدول أيام، فمفيش ترتيب تلقائي بالميعاد الجاي:
   الترتيب هو ترتيب الملف نفسه (أول عمل = أقصى اليمين في الشبكة).
   حساب المواعيد (اللي عدّى واللي جاي) لسه شغال في schNextAt، وبيستخدمه زرار «ذكّرني»
   اللي بيظهر جوه التطبيق بس. */
function schNum(x){ return String(x).replace(/[0-9]/g,function(d){return '٠١٢٣٤٥٦٧٨٩'[+d]}) }
function schAr(x){ return schNum(String(x).padStart(2,'0')) }
function sch12(t){ var p=t.split(':'), H=+p[0], ap=(H<12?'ص':'م'), hh=H%12; if(hh===0) hh=12; return schAr(hh)+':'+schAr(p[1])+' '+ap }
function schMillis(day,hm){ var dp=String(day||'').split('-'), tp=String(hm||'').split(':'); if(dp.length<3||tp.length<2) return 0; var t=new Date(+dp[0],(+dp[1])-1,+dp[2],+tp[0],+tp[1],0,0).getTime(); return isNaN(t)?0:t }
function schDayKey(d){ var m=d.getMonth()+1, y=d.getDate(); return d.getFullYear()+'-'+(m<10?'0':'')+m+'-'+(y<10?'0':'')+y }
/* أقرب ميعاد لسه مجاش للساعة دي (المواعيد بتتكرر كل يوم) */
function schNextAt(hm){
  var now=new Date(), best=0, bestDay='';
  for(var i=0;i<2;i++){
    var d=new Date(now.getFullYear(),now.getMonth(),now.getDate()+i), day=schDayKey(d), t=schMillis(day,hm);
    if(t>now.getTime() && (!best||t<best)){ best=t; bestDay=day }
  }
  return {at:best,day:bestDay};
}
function schPaint(){
  var host=document.getElementById('schrail'), rh=document.getElementById('rhsch'); if(!host) return;
  if(!SCH||!SCH.works||!SCH.works.length){
    host.innerHTML=''; host.style.display='none';
    if(rh) rh.style.display='none';
    return;
  }
  var works=SCH.works;
  /* RULE (١٨ ديسمبر، طلب عبدالله): اللي ليه بوستر الأول، واللي من غير بوستر آخر القايمة. */
  try{ if(typeof pfirst==='function') works=pfirst(works,function(w){ return !!(w&&w.poster) }); }catch(e){}
  var h='<div class="nowrow">';
  for(var n=0;n<works.length;n++){
    var w=works[n]||{}, id=w.work_key; if(!id) continue;
    var tl=(w.times||[]).slice().sort();
    var ps='';
    for(var m=0;m<tl.length;m++){
      var hm=String(tl[m]||''); if(!hm) continue;
      var nx=schNextAt(hm);
      ps+='<span class="tp">'+sch12(hm)
        +((window.CzReminder&&nx.at)?'<button type="button" class="tpbtn" data-rem="'+esc(id)+'|'+esc(nx.day)+'|'+esc(hm)+'">ذكّرني</button>':'')+'</span>';
    }
    h+='<div class="ccard" data-sch="'+esc(id)+'"><div class="cb">'
      +(w.poster?(function(){var _pid=String(w.poster).split('/').pop().replace(/\.[a-z0-9]+(\?.*)?$/i,'');var _td=/^an\d/.test(_pid)?'a':(/^Q\d/.test(_pid)?'f':'p');var _tb='https://apdallahmahmode-coder.github.io/cz-assets3/t/'+_td+'/'+_pid;var _tset=_pid?(_tb+'_200.webp 200w,'+_tb+'_240.webp 240w,'+_tb+'_400.webp 400w'):'';return '<img src="'+(_pid?_tb+'_240.webp':esc(w.poster))+'" data-fb="'+esc(w.poster)+'" data-srcset="'+_tset+'" sizes="160px" alt="" loading="lazy" decoding="async" onerror="if(!this.getAttribute(\'data-fbfb\')){this.setAttribute(\'data-fbfb\',\'1\');this.src=this.getAttribute(\'data-fb\')}">'})():'')
      +'</div><div class="ct">'+esc(w.title)+'</div><div class="schch">'+esc(w.channel)+'</div><div class="tps">'+ps+'</div></div>';
  }
  h+='</div>';
  host.innerHTML=h;
  if(rh) rh.style.display='';
  host.style.display='';
}
/* RULE (١٥ ديسمبر): التذكير بيتسجّل في التطبيق بس عبر window.CzReminder؛ في المتصفح مفيش زرار أصلًا. */
function schRemind(btn){
  try{
    if(!window.CzReminder||!window.CzReminder.schedule) return;
    var p=String(btn.getAttribute('data-rem')||'').split('|');
    var wid=p[0], day=p[1], hm=p[2]; if(!wid||!day||!hm) return;
    var ms=schMillis(day,hm); if(!(ms>Date.now())) return;
    var card=btn.closest?btn.closest('.ccard'):null;
    var ttl=card&&card.querySelector('.ct')?String(card.querySelector('.ct').textContent||'').trim():'';
    window.CzReminder.schedule(String(wid)+'@'+day+'T'+hm, ttl, 'حلقة النهاردة الساعة '+sch12(hm), ms);
    btn.className='tpbtn done'; btn.textContent='✓ اتسجّل'; btn.disabled=true;
  }catch(e){}
}
document.addEventListener('click',function(ev){
  var rb=ev.target.closest&&ev.target.closest('[data-rem]');
  if(rb){ ev.preventDefault(); ev.stopPropagation(); schRemind(rb); return }
  var pc=ev.target.closest&&ev.target.closest('.czc');
  if(pc&&pc.getAttribute('data-pn')&&window.popen){ popen(pc.getAttribute('data-pn')); return }
  var c=ev.target.closest&&ev.target.closest('[data-sch]');
  if(c){ var id=c.getAttribute('data-sch'); if(window.wopen) wopen(id,1); }
});
schBuild();
/* لو التطبيق بيحقن الجسر بعد تحميل الصفحة، نعيد رسم الشريط مرة واحدة عشان الزرار يظهر */
if(!window.CzReminder) setTimeout(function(){ try{ if(window.CzReminder&&SCH) schPaint() }catch(e){} },800);
