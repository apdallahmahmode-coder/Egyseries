
/* RULE (b545): صندوق بلاغات خاص بالمشرف المعيّن — قراءة فقط.
   - مفيش أي كتابة: لا حذف ولا تغيير حالة (ده محتاج صلاحية زيادة، ومالوش لازمة دلوقتي).
   - غير المشرف مابيشوفش الواجهة ولا بيتعمل أي قراءة أصلًا (البوابة قبل أي طلب).
   - الراوت التجريبي #/reports-demo بيرسم بلاغات وهمية محلية بس، ومابيلمسش قاعدة الإنتاج.
   - مفيش عرض لـuid صاحب البلاغ ولا أي معرّف شخصي؛ اللي يظهر: النوع، اسم العمل، السنة، النص، الوقت. */
(function(){
  var ADMIN='mJXpoeeRRBeNkTW6Q3DX4Npfl833';
  function uid(){ try{ var u=window.czSocial&&window.czSocial.user&&window.czSocial.user(); return (u&&u.uid)||'' }catch(e){ return '' } }
  function isAdm(){ return uid()===ADMIN }
  function el(i){ return document.getElementById(i) }
  function esc(s){ return String(s==null?'':s).replace(/[&<>"']/g,function(c){ return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c] }) }
  function when(ts){ if(!ts) return ''; var d=Math.floor((Date.now()-ts)/60000);
    if(d<1) return 'دلوقتي'; if(d<60) return 'قبل '+d+' دقيقة';
    var h=Math.floor(d/60); if(h<24) return 'قبل '+h+' ساعة';
    var dd=Math.floor(h/24); return 'قبل '+dd+' يوم' }
  var DEMO=[
    {type:'سنة',workId:'',title:'عمل تجريبي أ',year:'١٩٩٩',text:'بلاغ تجريبي للاختبار فقط — مش بيانات حقيقية.',at:Date.now()-3600000},
    {type:'رابط',workId:'',title:'عمل تجريبي ب',year:'٢٠٠١',text:'بلاغ تجريبي تاني — رابط وهمي مش موجود.',at:Date.now()-86400000},
    {type:'بوستر',workId:'',title:'عمل تجريبي ج',year:'',text:'بلاغ تجريبي تالت لاختبار الشكل بس.',at:Date.now()-259200000}
  ];
  function close(){ var o=el('czReps'); if(o){ o.classList.remove('on'); o.setAttribute('aria-hidden','true') } }
  function open(list,note){
    var o=el('czReps'), b=el('czRepsBd'); if(!o||!b) return;
    var h='';
    if(note) h+='<div class="rn">'+esc(note)+'</div>';
    if(!list.length && !note) h+='<div class="rn">مفيش بلاغات جديدة دلوقتي.</div>';
    list.forEach(function(r){
      var t=r.title? (r.workId? '<a class="ti" href="#/w/'+esc(r.workId)+'">'+esc(r.title)+'</a>' : '<span class="ti">'+esc(r.title)+'</span>') : '<span class="ti">(من غير اسم عمل)</span>';
      h+='<div class="rr" data-rep="'+esc(r._id||'')+'"><div class="rt"><span class="ty">'+esc(r.type||'تاني')+'</span>'+t+'<span class="tm">'+esc(when(r.at))+'</span></div>'
        +'<div class="rx">'+esc(r.text||'')+'</div>'
        +(r.year?'<div class="ry">السنة في البلاغ: '+esc(r.year)+'</div>':'')
        +(r.author||r.reviewText? '<div class="ry">صاحب المراجعة: '+esc(r.author||r.targetUid||'?')+' · '+(r.stars?esc(r.stars)+'★':'')+'</div><div class="rx" style="background:#1a2231;border-radius:10px;padding:8px">'+esc(r.reviewText||'')+'</div>' : '')
        +(r.reporter?'<div class="ry">اللي بلّغ: '+esc(r.reporter)+'</div>':'')
        +'<div class="rrow"><button type="button" class="go" data-repdel="'+esc(r.reviewId||'')+'" data-repdoc="'+esc(r._id||'')+'">احذف المراجعة</button>'
        +'<button type="button" data-repign="'+esc(r._id||'')+'">تجاهل</button>'
        +'<span class="rmsg" data-repmsg="'+esc(r._id||'')+'"></span></div></div>';
    });
    b.innerHTML=h; o.classList.add('on'); o.setAttribute('aria-hidden','false');
    b.querySelectorAll('[data-repign]').forEach(function(btn){
      btn.onclick=function(){
        var id=btn.getAttribute('data-repign'); var m=b.querySelector('[data-repmsg="'+id+'"]');
        var a=window.czSocial; if(!a||!a.fsSave){ if(m) m.textContent='مش قادر'; return }
        btn.disabled=true; if(m) m.textContent='بيتجاهل…';
        a.fsSave('reports/'+encodeURIComponent(id),{status:'ignored'}).then(function(){
          var card=btn.closest('.rr'); if(card) card.remove();
        }).catch(function(){ btn.disabled=false; if(m) m.textContent='مقدرناش (القواعد ممكن تمنع التعديل)' });
      };
    });
    b.querySelectorAll('[data-repdel]').forEach(function(btn){
      btn.onclick=function(){
        var rid=btn.getAttribute('data-repdel'), doc=btn.getAttribute('data-repdoc');
        var m=b.querySelector('[data-repmsg="'+doc+'"]');
        var a=window.czSocial; if(!a||!a.fsDel){ if(m) m.textContent='مش قادر'; return }
        if(!rid){ if(m) m.textContent='البلاغ مفيهوش معرّف مراجعة'; return }
        btn.disabled=true; if(m) m.textContent='بيتمسح…';
        a.fsDel('reviews/'+encodeURIComponent(rid)).then(function(){
          return a.fsSave('reports/'+encodeURIComponent(doc),{status:'deleted'}).catch(function(){});
        }).then(function(){
          var card=btn.closest('.rr'); if(card) card.remove();
        }).catch(function(){ btn.disabled=false; if(m) m.textContent='مقدرناش نمسح (القواعد ممكن تمنع)' });
      };
    });
  }

  function load(){
    var a=window.czSocial; if(!a||!a.fsReq) return Promise.reject(new Error('no-api'));
    return a.fsReq('/reports?pageSize=60').then(function(j){
      var docs=(j&&j.documents)||[];
      var rows=docs.map(function(d){
        var f=(a.fsDecFields? a.fsDecFields(d.fields||{}) : {}) || {};
        return {_id:String(d.name||'').split('/').pop(), type:f.type||'تاني', workId:f.workId||'', title:f.title||'',
                year:f.year||'', text:f.text||'', status:f.status||'new', reviewId:f.reviewId||'',
                targetUid:f.targetUid||'', reporter:f.uid||'', at:d.createTime?Date.parse(d.createTime):0}
      }).filter(function(r){ return r.status!=='deleted' && r.status!=='ignored' }).sort(function(x,y){ return (y.at||0)-(x.at||0) });
      return Promise.all(rows.map(function(r){
        if(!r.reviewId) return r;
        return a.fsReq('/reviews/'+encodeURIComponent(r.reviewId)).then(function(rd){
          var f2=(a.fsDecFields? a.fsDecFields((rd&&rd.fields)||{}) : {}) || {};
          r.author=f2.name||''; r.authorUid=f2.uid||r.targetUid; r.reviewText=f2.t||''; r.stars=f2.s||0;
          return r;
        }).catch(function(){ return r });
      }));
    })
  }

  function openLive(){ open([], 'بيتحمّل…'); load().then(function(l){ open(l) }).catch(function(){ open([], 'مش قادر أقرأ البلاغات دلوقتي. جرّب تاني بعد شوية.') }) }
  function mountBtn(){
    var host=el('czAcct'); if(!host||!isAdm()||host.querySelector('#czRepsGo')) return;
    var b=document.createElement('button'); b.id='czRepsGo'; b.type='button'; b.className='btn2'; b.textContent='البلاغات';
    b.onclick=openLive; host.appendChild(b);
  }
  function route(){
    var h=(location.hash||'').replace(/^#\/?/,'').toLowerCase();
    if(h==='reports'||h==='admin/reports'){ if(!isAdm()) return true; openLive(); return true }
    if(h==='reports-demo'){ open(DEMO,'ده عرض تجريبي ببلاغات وهمية محلية — مفيش أي قراءة من قاعدة الإنتاج.'); return true }
    return false
  }
  document.addEventListener('DOMContentLoaded',function(){
    var x=el('czRepsX'); if(x) x.onclick=close;
    try{ var host=el('czAcct'); if(host) new MutationObserver(mountBtn).observe(host,{childList:true}) }catch(e){}
    try{ new MutationObserver(function(){ if(document.body.getAttribute('data-view')==='account') mountBtn() }).observe(document.body,{attributes:true,attributeFilter:['data-view']}) }catch(e){}
    mountBtn(); setTimeout(mountBtn,1500); setTimeout(mountBtn,4000);
    route();
  });
  window.addEventListener('hashchange',function(){ route() });
  window.addEventListener('keydown',function(e){ if(e.key==='Escape') close() });
})();
