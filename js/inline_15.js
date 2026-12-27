
/* البحث الموحّد: أعمال / مطربون / أغاني / مقالات / قوائم / مخرجون - تطبيع همزات و«ي/ى» و«ة/ه» عبر norm() */
(function(){
  var G={ready:0,loading:0,wait:[],type:'all',open:0,works:[],byId:{},singers:[],songs:[],arts:[],lists:[],crew:null};
  function el(i){return document.getElementById(i)}
  function E(s){return String(s==null?'':s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;')}
  function N(s){try{return norm(s||'')}catch(e){return String(s||'').toLowerCase()}}
  function hasP(x){return !!(x&&(x.u||x.v))}
  function kindTxt(x){ try{ var k=kindOf(x)||''; return x.y?(k?k+' · '+x.y:x.y):k }catch(e){ return x.y||'' } }
  function build(){ var F=window.FD||{}, a=(F.film||[]).concat(F.series||[]); G.works=a; G.byId={}; for(var i=0;i<a.length;i++) G.byId[a[i].i]=a[i];
    /* RULE (مراجعة): الناس فوق الأعمال. فهرس الممثلين مبني من حقل البطولة في كل عمل،
       عشان البحث بالاسم يرجع شخص قبل ما يرجع ٢٤٨ عمل. */
    G.cast=(function(){ var m={},out=[]; for(var i=0;i<a.length;i++){ var cs=String(a[i].c||'').split(/[،,]/);
      for(var k=0;k<cs.length;k++){ var nm=cs[k].trim(); if(nm.length<3) continue; if(!m[nm]){ m[nm]={n:nm,c:0}; out.push(m[nm]) } m[nm].c++ } } return out })() }
  var ML={busy:0,done:0,wait:[],timer:0};
  /* RULE (٢٧ ديسمبر): songs.json + albums_v10.json مع بعض ٣٦ ميجا. كانوا بيتنزّلوا بعد ٣.٥ ثانية
     من فتح الصفحة لأي حد، حتى اللي داخل يشوف فيلم بس. بقوا بيتنزّلوا بس على شاشة بتستخدمهم
     (المطربين، صفحة مطرب، ألبوم، أو البحث) — والتاب نفسه بينده czLoadMusic مباشرة. */
  function musicLater(){
    if(ML.done||ML.busy||ML.timer) return;
    var v=''; try{ v=document.body.getAttribute('data-view')||'' }catch(e){}
    if(v!=='singers'&&v!=='singer'&&v!=='album'&&v!=='gsearch') return;
    ML.timer=setTimeout(function(){ ML.timer=0; loadMusic() }, 600)
  }
  function loadMusic(cb){
    if(ML.done){ if(cb){ try{ cb() }catch(e){} } return }
    if(cb) ML.wait.push(cb);
    if(ML.busy) return;
    ML.busy=1;
    function flush(){ ML.done=1; ML.busy=0; var q=ML.wait; ML.wait=[]; for(var i=0;i<q.length;i++){ try{ q[i]() }catch(e){} } }
    fetch('songs.json?v='+BUILD).then(function(r){return r.json()}).then(function(j){
      var sg=(j&&j.singers)||[]; G.singers=sg; var ss=[];
      for(var i=0;i<sg.length;i++){ var sp=sg[i], arr=sp.s||[]; for(var k=0;k<arr.length;k++){ ss.push({id:arr[k][0],en:arr[k][1]||'',ar:arr[k][2]||'',si:sp.i,sn:sp.a||sp.e||''}) } }
      G.songs=ss;
      return fetch('albums_v10.json?v='+BUILD).then(function(r){return r.json()}).then(function(j){
        try{ var A=(j&&j.albums)||[], seen={}, extra=[];
          for(var i2=0;i2<G.songs.length;i2++){ seen[N(G.songs[i2].en)+'|'+N(G.songs[i2].sn)]=1 }
          for(var a=0;a<A.length;a++){ var al=A[a], tr=al.tracks||[];
            for(var q=0;q<tr.length;q++){ var t=(tr[q]&&tr[q].title)||(typeof tr[q]==='string'?tr[q]:''); if(!t) continue; var kk=N(t)+'|'+N(al.singer||'');
              if(seen[kk]) continue; seen[kk]=1;
              extra.push({id:'v10:'+al.album_id,en:t,ar:'',si:'',sn:al.singer||'',album:al.album_id}) } }
          G.songs=G.songs.concat(extra); G.v10=extra.length;
          try{ G.albs=[]; for(var ai=0;ai<A.length;ai++){ var aa=A[ai]; if(!aa||!aa.title||!aa.album_id) continue; G.albs.push({album_id:aa.album_id,title:aa.title,singer:aa.singer||''}) } }catch(e){}
        }catch(e){}
      })
    }).catch(function(){}).then(function(){ if(G.open){ try{ run() }catch(e){} } flush() });
  }
  window.czLoadMusic=loadMusic;

  function load(cb){
    if(G.ready){ if(cb)cb(); return }
    if(cb) G.wait.push(cb);
    if(G.loading) return;
    G.loading=1; var left=3;
    function tick(){ if(--left>0) return; build(); G.ready=1; G.loading=0; var q=G.wait; G.wait=[]; for(var i=0;i<q.length;i++){ try{ q[i]() }catch(e){} } }
    try{ fload('all',tick) }catch(e){ tick() }
    /* RULE (١٥ ديسمبر، بطلب المالك): songs.json (٨.٨ ميجا) وalbums_v10.json (٢٧ ميجا)
       مايتحمّلوش في المسار الحرج. كانوا بيتنزّلوا مع أول فتح وبيزاحموا films.json/series.json،
       فتاب «أعمال» كان يقعد فاضي دقيقة. بقوا في loadMusic() بعد أول رسم أو عند فتح البحث/المزيكا. */
    musicLater();
    fetch('articles.json?v='+BUILD).then(function(r){return r.json()}).then(function(j){ G.arts=j||[]; tick() }).catch(tick);
    fetch('lists.json?v='+BUILD).then(function(r){return r.json()}).then(function(j){ G.lists=j||[]; tick() }).catch(tick);
    fetch('crew_index.json?v='+BUILD).then(function(r){return r.json()}).then(function(j){
      /* RULE (مراجعة): سجل واحد لكل اسم — كان فيه صفّين لنفس المخرج (٧ أعمال / ١ عمل). */
      var mm={},oo=[]; (j||[]).forEach(function(c){ var k=N(c.n||''); if(!k) return;
        var cc=c.c||(c.w||[]).length;
        if(!mm[k]){ mm[k]={n:c.n,i:c.i||c.n,r:c.r||'',c:cc}; oo.push(mm[k]) }
        else { mm[k].c=Math.max(mm[k].c||0,cc); if(!mm[k].r&&c.r) mm[k].r=c.r } });
      G.crew=oo; if(G.open) run() }).catch(function(){ G.crew=[] });
  }
  function rw(x){
    var u=x.u||'';
    /* RULE: عمل من غير بوستر في نتايج البحث بياخد مربع مصمم (أيقونة + السنة)، مش حرف مفرد */
    var ph2='<span class="gth np"><svg viewBox="0 0 24 24" aria-hidden="true"><rect x="2.5" y="4.5" width="19" height="15" rx="2.5"/><path d="M7 4.5v15M17 4.5v15M2.5 9.5h4.5M2.5 14.5h4.5M17 9.5h4.5M17 14.5h4.5"/></svg>'+(x.y?('<i>'+E(String(x.y))+'</i>'):'')+'</span>';
    return '<div class="grow" data-gwork="'+E(x.i)+'">'+(u?'<span class="gth" style="background-image:url('+E(u)+')"></span>':ph2)+'<span class="gtx"><b>'+E(x.t||'')+'</b><i>'+E(kindTxt(x))+'</i></span></div>';
  }
  function rs(x){
    return '<div class="grow" data-gsing="'+E(x.i)+'"><span class="gth rd">'+E((x.a||x.e||'?').charAt(0))+'</span><span class="gtx"><b>'+E(x.a||x.e||'')+'</b><i>'+E(((x.s||[]).length)+' أغنية'+(x.y?' · '+x.y:''))+'</i></span></div>';
  }
  /* RULE (١٥ ديسمبر): البحث في الأجنبي — الفهرس صفوف [qid,title,year,kind,pop,countries,poster].
     الترتيب: العنوان يبدأ بالكلمة، ثم أول كلمة، ثم أي مكان، وبعدين الأحدث. */
  function fxSearch(q,toks){
    var a=(window.FX&&FX.idx&&FX.idx.films)||[], out=[];
    for(var i=0;i<a.length;i++){
      var z=a[i], t=String(z[1]||''), n=z._fxq;
      if(n==null){ n=t.toLowerCase(); try{ z._fxq=n }catch(eN){} }
      var ok=true;
      for(var k=0;k<toks.length;k++){ if(n.indexOf(toks[k])<0){ ok=false; break } }
      if(!ok) continue;
      var r=(n.indexOf(q)===0)?0:(((' '+n).indexOf(' '+q)>=0)?1:2);
      out.push({r:r,i:i,x:z});
    }
    out.sort(function(p,q2){ return p.r!==q2.r?p.r-q2.r:(((q2.x[2]||0)-(p.x[2]||0))||String(p.x[1]).localeCompare(String(q2.x[1]),'en')) });
    var res=[]; for(var j=0;j<out.length;j++) res.push(out[j].x);
    return res;
  }
  /* RULE (١٥ ديسمبر، بطلب المالك): البحث العام ماكانش بيشمّل الأنمي خالص — المستخدم بيكتب
     اسم عمل ومايتوقعش إن الأنمي قسم لوحده. الفهرس صفوف [id, title, year, kind, eps, countries, poster, ar]. */
  function anSearch(q,toks){
    var a=(window.AN&&AN.idx&&AN.idx.films)||[], out=[];
    for(var i=0;i<a.length;i++){
      var z=a[i], n=z._anq;
      if(n==null){ n=N(String(z[1]||'')+' '+String(z[7]||'')); try{ z._anq=n }catch(eN){} }
      var ok=true;
      for(var k=0;k<toks.length;k++){ if(n.indexOf(toks[k])<0){ ok=false; break } }
      if(!ok) continue;
      var r=(n.indexOf(q)===0)?0:(((' '+n).indexOf(' '+q)>=0)?1:2);
      out.push({r:r,i:i,x:z});
    }
    out.sort(function(p,q2){ return p.r!==q2.r?p.r-q2.r:(((q2.x[2]||0)-(p.x[2]||0))||String(p.x[1]).localeCompare(String(q2.x[1]),'en')) });
    var res=[]; for(var j=0;j<out.length;j++) res.push(out[j].x);
    return res;
  }
  function ran(x){
    var id=String(x[0]), y=x[2], ar=x[7]||'', en=x[1]||'', t=ar||en;
    var u=(x[6]===1)?anpurl(id):'';
    var ph2='<span class="gth np"><svg viewBox="0 0 24 24" aria-hidden="true"><rect x="2.5" y="4.5" width="19" height="15" rx="2.5"/><path d="M7 4.5v15M17 4.5v15M2.5 9.5h4.5M2.5 14.5h4.5M17 9.5h4.5M17 14.5h4.5"/></svg>'+(y?('<i>'+E(String(y))+'</i>'):'')+'</span>';
    var sub=((x[3]==='series')?'مسلسل أنمي':'فيلم أنمي')+(y?(' · '+E(String(y))):'')+((ar&&en)?(' · '+E(en)):'');
    return '<div class="grow" data-anf="'+E(id)+'">'+(u?'<span class="gth" style="background-image:url('+E(u)+')"></span>':ph2)
      +'<span class="gtx"><b dir="auto">'+E(t)+'</b><i dir="auto">'+sub+'</i></span></div>';
  }
  function rfx(x){
    var id=String(x[0]), y=x[2], u=(x[6]===1)?fxPosterURL(id):'';
    var ph2='<span class="gth np"><svg viewBox="0 0 24 24" aria-hidden="true"><rect x="2.5" y="4.5" width="19" height="15" rx="2.5"/><path d="M7 4.5v15M17 4.5v15M2.5 9.5h4.5M2.5 14.5h4.5M17 9.5h4.5M17 14.5h4.5"/></svg>'+(y?('<i>'+E(String(y))+'</i>'):'')+'</span>';
    return '<div class="grow" data-gfx="'+E(id)+'">'+(u?'<span class="gth" style="background-image:url('+E(u)+')"></span>':ph2)
      +'<span class="gtx"><b dir="ltr" style="unicode-bidi:isolate;text-align:start">'+E(x[1])+'</b><i>'+((x[3]==='series')?'مسلسل أجنبي':'فيلم أجنبي')+(y?(' · '+E(String(y))):'')+'</i></span></div>';
  }
  function rg(x){
    if(x.album) return '<div class="grow" data-galbum="'+E(x.album)+'" data-gsinger="'+E(x.sn)+'"><span class="gth rd">♪</span><span class="gtx"><b>'+E(x.en||'')+'</b><i>'+E(x.sn)+'</i></span></div>';
    return '<div class="grow" data-gtrk="'+E(x.id)+'" data-gsinger="'+E(x.si)+'"><span class="gth rd">♪</span><span class="gtx"><b>'+E(x.ar||x.en||'')+'</b><i>'+E(x.sn)+(x.en&&x.ar?' · '+E(x.en):'')+'</i></span></div>';
  }
  function ra(x){ return '<div class="grow" data-art="'+E(x.i)+'"><span class="gth">📄</span><span class="gtx"><b>'+E(x.t||'')+'</b><i>'+E(x.d||'')+'</i></span></div>' }
  function rl(x){ return '<div class="grow" data-list="'+E(x.id)+'"><span class="gth">≡</span><span class="gtx"><b>'+E(x.t||'')+'</b><i>'+E((((x.items||[]).length))+' عمل')+'</i></span></div>' }
  function rcast(x){ return '<div class="grow" data-gcast="'+E(x.n)+'"><span class="gth rd">'+(x.n||'?').charAt(0)+'</span><span class="gtx"><b>'+E(x.n)+'</b><i>'+x.c+' عمل</i></span></div>' }
  function rc(x){ var _c=x.c||(x.w||[]).length; return '<div class="grow" data-gcrew="'+E(x.i||x.n)+'"><span class="gth rd">'+(x.n||'?').charAt(0)+'</span><span class="gtx"><b>'+E(x.n)+'</b><i>'+E((x.r?x.r+' · ':'')+_c+' عمل')+'</i></span></div><div class="gwlist" id="gwl_'+E(x.i||x.n)+'"></div>' }
  /* RULE (مراجعة): عنوان لاتيني برقم عربي-هندي ملزوق («Vol.١») بيتظبط لـ«Vol. 1» */
  function czLatT(t){ var v=String(t||'');
    var ar=(v.match(/[\u0600-\u06FF]/g)||[]).length, la=(v.match(/[A-Za-z]/g)||[]).length;
    if(la>ar){ v=v.replace(/[\u0660-\u0669]/g,function(d){ return String(d.charCodeAt(0)-0x0660) });
      v=v.replace(/\b(Vol|No|Pt|Part|Chapter)\.(?=\S)/gi,'$1. ') }
    return v }
  function ral(x){ var _t=czLatT(x.title||''); return '<div class="grow" data-galb="'+E(x.album_id)+'" data-gsinger="'+E(x.singer||'')+'" data-gtitle="'+E(_t)+'"><span class="gth rd">◎</span><span class="gtx"><b>'+E(_t)+'</b><i>'+E(x.singer||'')+' · ألبوم</i></span></div>' }
  /* RULE: البحث بالكلمات كلها بأي ترتيب، والترتيب: بداية الاسم، ثم بداية كلمة، ثم أي مكان.
     الفهرس المطبَّع بيتخزن على العنصر نفسه فمش بيتحسب في كل ضغطة زرار. */
  function gmatch(list,txt,prim,q,toks,ck){
    var out=[];
    for(var i=0;i<list.length;i++){
      var x=list[i], n=x['_n_'+ck];
      if(n==null){ n=N(txt(x)); try{ x['_n_'+ck]=n }catch(eC){} }
      var ok=true;
      for(var k=0;k<toks.length;k++){ if(n.indexOf(toks[k])<0){ ok=false; break } }
      if(!ok) continue;
      var p=N(prim(x)), r=2;
      if(p.indexOf(q)===0) r=0; else if((' '+n).indexOf(' '+q)>=0) r=1;
      out.push({r:r,i:i,x:x});
    }
    out.sort(function(a,b){ return a.r!==b.r?a.r-b.r:a.i-b.i });
    var res=[]; for(var j=0;j<out.length;j++) res.push(out[j].x);
    return res;
  }
  function sec(t,rows,total,more){
    if(!rows.length) return '';
    var h='<div class="gsec"><h2>'+t+'</h2><span>'+total+'</span></div>'+rows.join('');
    if(more) h+='<button class="gmore" data-gmore="'+more[0]+'">عرض كل '+total+' ›</button>';
    return h;
  }
  function run(){
    G.open=1;
    var host=el('gres'); if(!host) return;
    if(!G.ready){ load(run); host.innerHTML='<div class="gempty">بيجهّز الفهرس…</div>'; return }
    var qi=el('gq'), q=N(qi?qi.value:'');
    var yi=el('gyr'), yr=((yi&&yi.value)||'').trim(), yn=yr?parseInt(yr,10):null;
    if(yn!==null&&isNaN(yn)) yn=null;
    var T=G.type, qq=q.length>0, any=qq||yn!==null;
    var toks=qq?q.split(/\s+/).filter(function(t){return t.length>0}):[];
    var R={work:[],singer:[],alb:[],song:[],art:[],list:[],crew:[],cast:[],fx:[],an:[]}, i, x;
    if(any){
      if(T==='all'||T==='work'){ var wl=[];
        for(i=0;i<G.works.length;i++){ x=G.works[i]; if(yn!==null&&parseInt(x.y,10)!==yn) continue; wl.push(x) }
        if(qq) R.work=gmatch(wl,function(z){return (z.t||'')+' '+(z.c||'')},function(z){return z.t||''},q,toks,'work');
        else { R.work=wl; R.work.sort(function(a,b){ var pa=hasP(a)?0:1, pb=hasP(b)?0:1; if(pa!==pb) return pa-pb; return (parseInt(b.y,10)||0)-(parseInt(a.y,10)||0) }) } }
      if(qq){
        if(T==='all'||T==='singer') R.singer=gmatch(G.singers||[],function(z){return (z.a||'')+' '+(z.e||'')},function(z){return z.a||z.e||''},q,toks,'sing');
        if(T==='all'||T==='alb') R.alb=gmatch(G.albs||[],function(z){return (z.title||'')+' '+(z.singer||'')},function(z){return z.title||''},q,toks,'alb');
        if(T==='all'||T==='song') R.song=gmatch(G.songs||[],function(z){return (z.ar||'')+' '+(z.en||'')+' '+(z.sn||'')},function(z){return z.ar||z.en||''},q,toks,'song');
        if(T==='all'||T==='art') R.art=gmatch(G.arts||[],function(z){return (z.t||'')+' '+(z.ps||'')},function(z){return z.t||''},q,toks,'art');
        if(T==='all'||T==='list') R.list=gmatch(G.lists||[],function(z){return (z.t||'')+' '+(z.d||'')},function(z){return z.t||''},q,toks,'list');
        if(T==='all'||T==='crew') R.cast=gmatch(G.cast||[],function(z){return z.n},function(z){return z.n},q,toks,'cast');
        if(T==='all'||T==='crew') R.crew=gmatch(G.crew||[],function(z){return z.n||''},function(z){return z.n||''},q,toks,'crew');
        /* RULE (١٥ ديسمبر، من جولة المالك): البحث العام ماكانش بيشمّل الأجنبي خالص —
           «Band of Brothers» كان بيرجّع «مفيش نتائج» مع إن ١٦٬٤٧٧ عمل أجنبي في الكتالوج.
           الفهرس بيتحمّل مرة واحدة، والبحث بيطابق العنوان الأصلي بالحروف اللاتينية. */
        if((T==='all'||T==='work')&&window.FX&&FX.idx){
          /* فلتر السنة بيتطبّق على الأجنبي كمان، وإلا اختيار سنة كان بيسيب نتايج من سنين تانية. */
          R.fx=fxSearch(q,toks);
          if(yn!==null) R.fx=R.fx.filter(function(z){ return parseInt(z[2],10)===yn });
        }
        if((T==='all'||T==='work')&&window.AN&&AN.idx){
          R.an=anSearch(q,toks);
          if(yn!==null) R.an=R.an.filter(function(z){ return parseInt(z[2],10)===yn });
        }
        if((T==='all'||T==='work')&&qq&&!(window.AN&&AN.idx)){ try{ anload(function(){ if(G.open) run() }) }catch(e){} }
      }
      if((T==='all'||T==='work')&&qq&&!(window.FX&&FX.idx)){ try{ fxload(function(){ if(G.open) run() }) }catch(e){} }
    }
    var cap=(T==='all')?12:80, total=R.work.length+R.singer.length+R.alb.length+R.song.length+R.art.length+R.list.length+R.crew.length+R.cast.length+R.fx.length+R.an.length;
    var gm=el('gmeta'); if(gm) gm.textContent=any?(total?total+' نتيجة':''):'';
    if(!any){ host.innerHTML='<div class="gempty">اكتب اسم عمل أو مطرب أو أغنية أو مقال أو قائمة أو مخرج.<br>وبيتحقّق الهمزات و«ي/ى» و«ة/ه» تلقائيًا، وتقدر تحدّد سنة واحدة.</div>'; return }
    if(!total){
      var wtxt=q?('«'+(qi?qi.value.trim():'')+'»'):('سنة '+(yi?yi.value:''));
      host.innerHTML='<div class="gempty">مفيش نتائج لـ'+E(wtxt)+'.<br>جرّب كلمة أقصر، أو شيل فلتر السنة، أو اكتب الاسم من غير «ال» التعريف.</div>';
      tryAccounts();
      return;
    }
    var h='';
    h+=sec('ممثلون',R.cast.slice(0,cap).map(rcast),R.cast.length,(T==='all'&&R.cast.length>cap)?['crew']:null);
    h+=sec('مخرجون',R.crew.slice(0,cap).map(rc),R.crew.length,(T==='all'&&R.crew.length>cap)?['crew']:null);
    h+=sec('مطربون',R.singer.slice(0,cap).map(rs),R.singer.length,(T==='all'&&R.singer.length>cap)?['singer']:null);
    h+=sec('أعمال',R.work.slice(0,cap).map(rw),R.work.length,(T==='all'&&R.work.length>cap)?['work']:null);
    h+=sec('أعمال أجنبية',R.fx.slice(0,cap).map(rfx),R.fx.length,(T==='all'&&R.fx.length>cap)?['work']:null);
    h+=sec('أنمي',R.an.slice(0,cap).map(ran),R.an.length,(T==='all'&&R.an.length>cap)?['work']:null);
    h+=sec('أغاني',R.song.slice(0,cap).map(rg),R.song.length,(T==='all'&&R.song.length>cap)?['song']:null);
    h+=sec('ألبومات',R.alb.slice(0,cap).map(ral),R.alb.length,(T==='all'&&R.alb.length>cap)?['alb']:null);
    h+=sec('مقالات',R.art.slice(0,cap).map(ra),R.art.length,(T==='all'&&R.art.length>cap)?['art']:null);
    h+=sec('قوائم',R.list.slice(0,cap).map(rl),R.list.length,(T==='all'&&R.list.length>cap)?['list']:null);
    host.innerHTML=h;
    tryAccounts();
  }
  /* RULE (المالك، 19 Dec): البحث يلاقي حسابات المستخدمين بالاسم — قسم «حسابات» فوق
     النتايج، والدوسة على الحساب بتفتح بروفايله (#/u/{uid}). بيظهر كمان لما مفيش
     نتايج في الكتالوج، لأن الاسم ممكن يكون اسم حساب مستخدم مش عمل. */
  function tryAccounts(){
    var host=el('gres'); if(!host) return;
    var qi=el('gq');
    var q0=(qi&&qi.value.trim())||'';
    if(q0.length<2 || !window.czSocial || !window.czSocial.searchProfiles) return;
    var box=document.createElement('div'); box.id='czaccts';
    box.innerHTML='<div class="gsec"><h2>حسابات</h2><span>…</span></div>';
    host.insertBefore(box, host.firstChild);
    window.czSocial.searchProfiles(q0).then(function(list){
      if(!box.parentNode) return;
      if(!list||!list.length){ box.parentNode.removeChild(box); return }
      var hh='<div class="gsec"><h2>حسابات</h2><span>'+list.length+'</span></div>';
      for(var i=0;i<list.length;i++){ var u=list[i], nm=String(u.nick||u.n||'مستخدم');
        hh+='<div class="grow" data-czuser="'+E(u._id)+'"><span class="gth rd">'+E(nm.charAt(0))+'</span><span class="gtx"><b>'+E(nm)+'</b><i>حساب</i></span></div>' }
      box.innerHTML=hh;
    }).catch(function(){ try{ box.parentNode.removeChild(box) }catch(e){} });
  }
  function setType(t){ G.type=t; var c=el('gchips'); if(c){ var b=c.querySelectorAll('.gc'); for(var i=0;i<b.length;i++) b[i].classList.toggle('on', b[i].getAttribute('data-gt')===t) } run() }
  function openSinger(id){
    /* RULE (مراجعة): صفحة المطرب كانت بتفتح فاضية لأنها كانت بتاخد سجل البحث (فيه a/e/sn) مش سجل الكتالوج (فيه name/s/albums)،
       والهاش كان بيفضل ثابت فالتنقّل لمطرب تاني ماكانش بيعيد الرسم. بقى يحلّ سجل الكتالوج بالـid ويكتب الهاش. */
    if(!id) return;
    if(!(window.SD&&SD.singers&&SD.singers.length)){
      if(window.sdLoad && !openSinger._r){ openSinger._r=1; window.sdLoad(function(){ openSinger._r=0; openSinger(id) }) }
      return;
    }
    var rec=null;
    try{ for(var i=0;i<SD.singers.length;i++){ if(SD.singers[i].id===id){ rec=SD.singers[i]; break } } }catch(e){}
    if(!rec){ var sg=null; for(var j=0;j<G.singers.length;j++){ if(G.singers[j].i===id){ sg=G.singers[j]; break } }
      if(sg) rec={id:id,name:(sg.a||sg.e||''),en:sg.e||''}; }
    if(!rec) return;
    window.SCUR=rec;
    try{ if(window.singerPage) singerPage(rec) }catch(e){}
    try{ var h='#/singer/'+encodeURIComponent(rec.id); if(location.hash!==h) history.replaceState(Object.assign({},history.state||{},{v:'singer',sid:rec.id}),'',h) }catch(e){}
  }
  function toggleCrew(name){
    var c=null; for(var i=0;i<(G.crew||[]).length;i++){ if(G.crew[i].i===name){ c=G.crew[i]; break } }
    if(!c){ for(var i2=0;i2<(G.crew||[]).length;i2++){ if(G.crew[i2].n===name){ c=G.crew[i2]; break } } }
    if(!c) return;
    var box=el('gwl_'+((c.i||c.n)));
    if(!box) return;
    if(box.innerHTML){ box.innerHTML=''; return }
    var render=function(ids){ var h=''; for(var j=0;j<ids.length && j<40;j++){ var w=G.byId[ids[j]]; if(w) h+=rw(w) }
      box.innerHTML=h||'<div class="gempty">مفيش أعمال مربوطة بالمخرج ده في الكتالوج.</div>' };
    if(c.w && c.w.length) return render(c.w);
    /* RULE (المالك، 19 Dec): الفهرس بقى خفيف (عدد الأعمال بس) — الأعمال نفسها
       بتتجاب من ملف الـcrew وقت الفتح، عشان تحميل البحث مايكبرش. */
    box.innerHTML='<div class="gempty">بيتحمّل…</div>';
    fetch('crew/'+(c.i||'')+'.json?v='+BUILD).then(function(r){ return r.ok?r.json():null }).then(function(j){
      var ids=((j&&j.w)||[]).map(function(x){ return x&&x[4] }).filter(Boolean); render(ids);
    }).catch(function(){ box.innerHTML='<div class="gempty">مفيش أعمال مربوطة بالمخرج ده في الكتالوج.</div>' });
  }
  document.addEventListener('click',function(e){
    /* RULE (المالك، 19 Dec): كل واحد خلف الكاميرا بقى ليه صفحة — الدوسة على الاسم
       بتفتح الصفحة، والدوسة على باقي الصف بتفرد أعماله زي الأول. */
    try{
      var gcw=e.target&&e.target.closest?e.target.closest('[data-gcrew]'):null;
      if(gcw && e.target.closest('.gtx b') && window.popen){
        var nm0=(gcw.querySelector('.gtx b')||{}).textContent;
        if(nm0){ e.preventDefault(); e.stopPropagation(); window.popen(String(nm0).trim()); return }
      }
    }catch(err){}
    /* RULE (١٥ ديسمبر): `data-gfx` (نتايج الأجنبي) كانت ناقصة من قايمة الـclosest، فالفرع اللي
       بينادي fxwork كان مستحيل يشتغل — الصف بيتعرض والدوسة مابتعملش حاجة. */
    var cu=e.target&&e.target.closest?e.target.closest('[data-czuser]'):null;
    if(cu && window.czSocial && window.czSocial.openUser){ try{ window.czSocial.openUser(cu.getAttribute('data-czuser')); return }catch(err){} }
    var t=e.target&&e.target.closest?e.target.closest('[data-gwork],[data-gfx],[data-anf],[data-gsing],[data-gsong],[data-gtrk],[data-galbum],[data-galb],[data-gcrew],[data-gmore]'):null;
    if(!t) return;
    if(t.hasAttribute('data-gfx')){ var _fxid=t.getAttribute('data-gfx'); try{ if(window.fxwork) fxwork(_fxid) }catch(errF){} return }
    if(t.hasAttribute('data-anf')){ var _anid=t.getAttribute('data-anf'); try{ anwork(_anid) }catch(errN){} return }
    if(t.hasAttribute('data-gwork')){ try{ wopen(t.getAttribute('data-gwork')) }catch(err){} return }
    if(t.hasAttribute('data-galb')){ var gAid=t.getAttribute('data-galb')||'', gSg=t.getAttribute('data-gsinger')||'', gTi=t.getAttribute('data-gtitle')||'';
      try{ if(typeof alxLoad==='function'){ alxLoad(function(){ try{ albumOpen(gAid,gSg,gTi) }catch(e3){} }) } else albumOpen(gAid,gSg,gTi) }catch(errA){} return }
    if(t.hasAttribute('data-galbum')){ var anm=t.getAttribute('data-gsinger')||'', aid=t.getAttribute('data-galbum')||'';
      try{ if(typeof alxLoad==='function'){ alxLoad(function(){ try{ albumOpen(aid,anm,'') }catch(e4){} }) } else albumOpen(aid,anm,'') }catch(e2){} return }
    if(t.hasAttribute('data-gtrk')){ try{ songSheet(t.getAttribute('data-gtrk'), t.getAttribute('data-gsinger')||'') }catch(errT){} return }
    if(t.hasAttribute('data-gsing')){ openSinger(t.getAttribute('data-gsing')); return }
    if(t.hasAttribute('data-gcrew')){ toggleCrew(t.getAttribute('data-gcrew')); return }
    if(t.hasAttribute('data-gmore')){ setType(t.getAttribute('data-gmore')); return }
  });
  document.addEventListener('input',function(e){
    var id=e.target&&e.target.id;
    if(id==='gq'||id==='gyr'){ clearTimeout(G.tm); G.tm=setTimeout(run,140) }
  });
  document.addEventListener('click',function(e){
    var t=e.target;
    if(t&&t.id==='gqx'){ var q=el('gq'); if(q){ q.value=''; run() } return }
    if(t&&t.id==='gyrx'){ var y=el('gyr'); if(y){ y.value='' } var tg0=el('gyrtog'); if(tg0) tg0.textContent='كل السنوات'; var pp0=el('gyrp'); if(pp0) pp0.hidden=true; run(); return }
    if(t&&t.id==='gyrtog'){ var pp=el('gyrp'); if(pp){ pp.hidden=!pp.hidden; t.setAttribute('aria-expanded', pp.hidden?'false':'true') } return }
    var dc=t&&t.closest?t.closest('.gydec'):null;
    if(dc){
      var dd=dc.getAttribute('data-dec'), box=document.getElementById('gydec'+dd), wrap=el('gyrp');
      if(wrap){ wrap.querySelectorAll('.gydecb').forEach(function(b){ b.hidden=true }); wrap.querySelectorAll('.gydec').forEach(function(b){ b.setAttribute('aria-expanded','false'); var ii=b.querySelector('i'); if(ii) ii.textContent='+' }) }
      if(box&&!box.hidden){ } else if(box){ box.hidden=false; dc.setAttribute('aria-expanded','true'); var i2=dc.querySelector('i'); if(i2) i2.textContent='−' }
      return;
    }
    var yc=t&&t.closest?t.closest('.gychip'):null;
    if(yc){
      var yv=yc.getAttribute('data-yr'), inp=el('gyr');
      if(inp){ inp.value=yv }
      var tg=el('gyrtog'); if(tg) tg.textContent=gyAr(yv);
      var pn=el('gyrp'); if(pn) pn.hidden=true;
      run(); return;
    }
    var c=t&&t.closest?t.closest('.gc'):null; if(c&&c.getAttribute('data-gt')) setType(c.getAttribute('data-gt'));
  });
  function gyAr(n){ return String(n).replace(/[0-9]/g,function(d){ return '٠١٢٣٤٥٦٧٨٩'.charAt(+d) }) }
  function gyDecLabel(d){
    var m={'1920':'العشرينات','1930':'الثلاثينات','1940':'الأربعينات','1950':'الخمسينات','1960':'الستينات','1970':'السبعينات','1980':'الثمانينات','1990':'التسعينات','2000':'الألفينات'};
    return m[d] || gyAr(d);
  }
  /* RULE (مراجعة): فلتر السنة قايمة مطوية بعقود — قايمة select بـ١٠٠ اختيار تجربة سيئة على الموبايل.
     #gyr بيفضل موجود كـhidden input عشان منطق البحث مايتغيرش. */
  function fillYears(){
    var p=el('gyrp'); if(!p||p.getAttribute('data-filled')) return;
    var decs={}, y;
    for(y=2026;y>=1920;y--){ var d=Math.floor(y/10)*10; (decs[d]=decs[d]||[]).push(y) }
    var keys=Object.keys(decs).sort(function(a,b){ return b-a });
    var h='<div class="gydecwrap">';
    for(var i=0;i<keys.length;i++){
      var k=keys[i], first=(i===0);
      h+='<button type="button" class="gydec" data-dec="'+k+'" aria-expanded="'+(first?'true':'false')+'">'
        +'<span>'+esc(gyDecLabel(k))+'</span><i>'+(first?'−':'+')+'</i></button>'
        +'<div class="gydecb" id="gydec'+k+'"'+(first?'':' hidden')+'>';
      for(var j=0;j<decs[k].length;j++) h+='<button type="button" class="gychip" data-yr="'+decs[k][j]+'">'+esc(gyAr(decs[k][j]))+'</button>';
      h+='</div>';
    }
    h+='</div>';
    p.innerHTML=h; p.setAttribute('data-filled','1');
  }
  fillYears();
  document.addEventListener('change',function(e){ if(e.target&&e.target.id==='gyr') run() });
  try{ new MutationObserver(function(){ if(document.body.getAttribute('data-view')==='gsearch'){ fillYears(); load(function(){ run() }) } }).observe(document.body,{attributes:true,attributeFilter:['data-view']}) }catch(e){}
  window.czSearchRun=run;
})();
