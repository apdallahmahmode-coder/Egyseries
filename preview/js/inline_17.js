
var SCH=null,SCHL=0,OLDDAY='';
function schBuild(){
  var host=document.getElementById('schrail'); if(!host) return;
  if(SCHL) return; SCHL=1;
  fetch('schedule_section.json?v='+BUILD).then(function(r){ if(!r.ok) throw 0; return r.json() })
    .then(function(j){ SCH=(j&&j.days)?j:null; schPaint() })
    .catch(function(){ SCH=null; schPaint() });
}
/* RULE (١٥ ديسمبر ١١:٢٢): صورة عبدالله فيها صفر قبل الساعة للأوقات أقل من ١٠ («٠٧:٠٠ ص»)،
   فالساعة بخانتين زي الدقايق. */
function schNum(x){ return String(x).replace(/[0-9]/g,function(d){return '٠١٢٣٤٥٦٧٨٩'[+d]}) }
function schAr(x){ return schNum(String(x).padStart(2,'0')) }
function sch12(t){ var p=t.split(':'), H=+p[0], ap=(H<12?'ص':'م'), hh=H%12; if(hh===0) hh=12; return schAr(hh)+':'+schAr(p[1])+' '+ap }
/* RULE (مراجعة): ميعاد بعد نص الليل مش «النهاردة» — لو الميعاد على يوم جاي بنكتب يومه جنبه (١٦/١٢)،
   و«فات» بتتحسب على أقرب يوم لسه مجاش، مش على أول يوم في الملف. */
function schDay(k){ var p=String(k||'').split('-'); if(p.length<3) return ''; return schAr(p[2])+'/'+schAr(p[1]) }
function schPaint(){
  var host=document.getElementById('schrail'), rh=document.getElementById('rhsch'); if(!host) return;
  var ks=[];
  var t0=new Date(), y0=t0.getFullYear(), m0=t0.getMonth()+1, d0=t0.getDate();
  var today=y0+'-'+(m0<10?'0':'')+m0+'-'+(d0<10?'0':'')+d0;
  OLDDAY='';
  if(SCH&&SCH.days){
    var up=Date.parse(SCH.updated||'')||0;
    var all=Object.keys(SCH.days).sort();
    for(var q=0;q<all.length;q++){ if(all[q]>=today) ks.push(all[q]) }
    /* RULE (١٦ ديسمبر، بطلب عبدالله): القسم مايختفيش لمجرد إن مفيش يوم جاي — بيعرض آخر يوم معروف
       بتاريخه الحقيقي مكتوب في الهيدر، ومفيش أي تلاعب في الـupdated. الاختفاء بس لو الملف نفسه
       مش موجود/مقروء أو أقدم من ٧ أيام. */
    if(!ks.length && all.length){ OLDDAY=all[all.length-1]; ks=[OLDDAY] }
    if(!ks.length || (up && (Date.now()-up) > 7*24*3600*1000)){ SCH=null; ks=[]; OLDDAY='' }
  }
  var map={}, order=[], _now=Date.now();
  for(var i=0;i<ks.length;i++){
    var rows=SCH.days[ks[i]]||[];
    for(var j=0;j<rows.length;j++){
      var e=rows[j], id=e.work_key; if(!id) continue;
      if(!map[id]){ map[id]={t:e['title'],ch:e['channel'],po:e['poster'],ts:{},nx:''}; order.push(id) }
      var _day=ks[i];
      for(var k=0;k<(e.times||[]).length;k++){
        var _t=e.times[k]; if(!_t||!_t.start) continue;
        /* RULE (مراجعة): المواعيد اللي عدّت بتفضل معروضة ومعلّمة «فات» بدل ما تختفي،
           واللي جاي بيتعلّم — ونفس الميعاد بيتكرر في أكتر من يوم، فبناخد أقرب يوم لسه مجاش.
           RULE (b812، ١٨ ديسمبر): «فات» و«الجاي» بيتحسبوا من ساعة الجهاز وقت الرسم، مش من
           حقول جاهزة في الملف — الملف بيتحدّث مرتين في اليوم، فالحقل الجاهز كان بيفضل
           بيقول «جاي» على ميعاد عدّى، و«الجاي» بيشاور على يوم تاني خالص. */
        var _np=schMillis(_day,_t.start)>_now, _o2=map[id].ts[_t.start];
        if(!_o2){ map[id].ts[_t.start]={p:!_np,d:_day} }
        else if(_o2.p&&_np){ _o2.p=false; _o2.d=_day }
      }
    }
  }
  /* الجاي = أقرب ميعاد لسه مجاش للعمل ده على أي يوم (مش أول ميعاد في الملف) */
  for(var _wid in map){ if(!map.hasOwnProperty(_wid)) continue;
    var _w=map[_wid], _best='';
    for(var _hm in _w.ts){ if(!_w.ts.hasOwnProperty(_hm)) continue;
      if(!_w.ts[_hm].p){ var _s=(_w.ts[_hm].d||'')+'|'+_hm; if(!_best||_s<_best) _best=_s } }
    _w.nx=_best }
  /* RULE (١٤ ديسمبر، بطلب عبدالله): الكارت اللي كل مواعيده عدّت مايتعرضش في «على القنوات»؛
     ولو مفيش ولا كارت عنده موعد جاي، القسم كله يختفي (بيحصل تحت خلاص). */
  order=order.filter(function(id){
    var ts=map[id].ts, k;
    for(k in ts){ if(ts.hasOwnProperty(k) && !ts[k].p) return true }
    return !!OLDDAY;
  });
  function first(id){ var s=Object.keys(map[id].ts).sort(); return s.length?s[0]:'99:99' }
  /* الترتيب بالميعاد الجاي الأول (يوم + ساعة)، ولو مفيش جاي نرجع لأول ميعاد */
  function key(id){ var n=map[id].nx; return n?n:('9999-99-99|'+first(id)) }
  order.sort(function(a,b){ var x=key(a), y=key(b); return x<y?-1:(x>y?1:0) });
  var h='<div class="nowrow">';
  for(var n=0;n<order.length;n++){
    var w=map[order[n]];
    var tl=Object.keys(w.ts).sort(function(a,b){ var A=w.ts[a]||{},B=w.ts[b]||{}; if((A.d||'')!==(B.d||'')) return (A.d||'')<(B.d||'')?-1:1; return a<b?-1:(a>b?1:0) });
    var ps='';
    for(var m=0;m<tl.length;m++){
      var _o=w.ts[tl[m]]||{}, _p=!!_o.p, _nx=!!(w.nx&&w.nx===((_o.d||today)+'|'+tl[m]));
      var _dl=(!_p&&_o.d&&_o.d!==today)?schDay(_o.d):'';
      ps+='<span class="tp'+(_p?' past':'')+(_nx?' nxt':'')+(_dl?' day':'')+'">'+( _dl?'<b class="tpd">'+_dl+'</b> ':'')+sch12(tl[m])
        +(_p?'<i class="tpk">فات</i>':(_nx?'<i class="tpk nx">الجاي</i>':''))
        +((!_p&&window.CzReminder&&schMillis(_o.d||today,tl[m])>Date.now())?'<button type="button" class="tpbtn" data-rem="'+esc(order[n])+'|'+esc(_o.d||today)+'|'+esc(tl[m])+'">ذكّرني</button>':'')+'</span>';
    }
    h+='<div class="ccard" data-sch="'+esc(order[n])+'"><div class="cb">'
      +(w.po?'<img src="'+esc(w.po)+'" alt="" loading="lazy" decoding="async">':'')
      +'</div><div class="ct">'+esc(w.t)+'</div><div class="schch">'+esc(w.ch)+'</div><div class="tps">'+ps+'</div></div>';
  }
  h+='</div>';
  host.innerHTML=order.length?h:'';
  if(rh) rh.style.display=order.length?'':'none';
  host.style.display=order.length?'':'none';
  try{ var _sn=document.getElementById('schold');
    if(_sn){ if(OLDDAY){ _sn.textContent='بيانات '+schDay(OLDDAY); _sn.style.display='' } else { _sn.textContent=''; _sn.style.display='none' } } }catch(e){}
}
/* RULE (١٥ ديسمبر): التذكير بيتسجّل في التطبيق بس عبر window.CzReminder؛ في المتصفح مفيش زرار أصلًا. */
function schMillis(day,hm){ var dp=String(day||'').split('-'), tp=String(hm||'').split(':'); if(dp.length<3||tp.length<2) return 0; var t=new Date(+dp[0],(+dp[1])-1,+dp[2],+tp[0],+tp[1],0,0).getTime(); return isNaN(t)?0:t }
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
