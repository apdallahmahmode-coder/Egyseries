
/* ---------- بطاقة المشاركة: رسم محلي على canvas، مشاركة أو تنزيل PNG ---------- */
/* RULE (١٥ ديسمبر): صفحة العمل الأجنبي بقى فيها «⤴ شارك» زي المصرية — فالبطاقة بقت تعرف
   ترسم عملاً أجنبياً (بوستر من foreign/posters + العنوان الأصلي + النوع + السنة). */
function fxCardHit(id){
  var r=null;
  try{ var a=(window.FX&&FX.idx&&FX.idx.films)||[]; for(var i=0;i<a.length;i++){ if(String(a[i][0])===String(id)){ r=a[i]; break } } }catch(e){}
  if(!r) return null;
  var pu=(r[6]===1)?fxPosterURL(id):'';
  return {w:{i:id,t:r[1],y:r[2],k:(r[3]==='series'?'series':'film'),u:pu},p:null};
}
function czCardDraw(id, cb){
  var hit=null; try{ hit=wfind(id) }catch(e){ hit=null }
  if((!hit||!hit.w)&&/^Q\d+$/.test(String(id))) hit=fxCardHit(id);
  if(!hit||!hit.w){ cb(null); return }
  var w=hit.w, node=hit.p||w;
  var t=String(node.t||w.t||''), y=String(node.y||''), src=node.u||node.v||w.u||w.v||null;
  var r=rec(id), stars=Math.max(0,Math.min(5,Number(r.r||0)));
  var W=1080,H=1350, cv=document.createElement('canvas'); cv.width=W; cv.height=H;
  var g=cv.getContext('2d');
  function ar(v){ return String(v==null?'':v).replace(/[0-9]/g,function(d){ return '٠١٢٣٤٥٦٧٨٩'.charAt(+d) }) }
  function rr(x,y2,w2,h2,rad){ g.beginPath(); g.moveTo(x+rad,y2); g.arcTo(x+w2,y2,x+w2,y2+h2,rad); g.arcTo(x+w2,y2+h2,x,y2+h2,rad); g.arcTo(x,y2+h2,x,y2,rad); g.arcTo(x,y2,x+w2,y2,rad); g.closePath() }
  /* قص الحدود البيضا/الفاتحة حوالين البوستر (آثار الطيّ والإطار) — بحد أقصى ١٤٪ من كل ناحية */
  function cropWhite(img){
    var mw=200, mh=Math.max(1,Math.round(img.height*mw/img.width));
    var c2=document.createElement('canvas'); c2.width=mw; c2.height=mh;
    var x2=c2.getContext('2d'), d;
    try{ x2.drawImage(img,0,0,mw,mh); d=x2.getImageData(0,0,mw,mh).data }catch(e){ return [0,0,img.width,img.height] }
    function light(px,py){ var i=(py*mw+px)*4, R=d[i],G2=d[i+1],B=d[i+2], mn=Math.min(R,G2,B), mx=Math.max(R,G2,B); return mn>=214 && (mx-mn)<=30 }
    /* سطر/عمود بيتحسب حدّا لو ٩٢٪ منه فاتح — عشان آثار الطيّ والخرم الصغير مايوقفوش القص */
    function rowLight(py){ var n=0; for(var px=0;px<mw;px++) if(!light(px,py)) n++; return n<=Math.round(mw*0.08) }
    function colLight(px){ var n=0; for(var py=0;py<mh;py++) if(!light(px,py)) n++; return n<=Math.round(mh*0.08) }
    var top=0,bot=mh-1,left=0,right=mw-1;
    var maxV=Math.round(mh*0.14), maxH=Math.round(mw*0.14);
    while(top<maxV && rowLight(top)) top++;
    while(bot>mh-1-maxV && rowLight(bot)) bot--;
    while(left<maxH && colLight(left)) left++;
    while(right>mw-1-maxH && colLight(right)) right--;
    if(bot-top<mh*0.55||right-left<mw*0.55) return [0,0,img.width,img.height];
    return [Math.round(left*img.width/mw),Math.round(top*img.height/mh),
            Math.round((right-left+1)*img.width/mw),Math.round((bot-top+1)*img.height/mh)];
  }
  function draw(img){
    var grd=g.createLinearGradient(0,0,0,H); grd.addColorStop(0,'#141b2a'); grd.addColorStop(1,'#0a0d14');
    g.fillStyle=grd; g.fillRect(0,0,W,H);
    /* العنوان: سطرين كتير */
    g.textAlign='center'; g.font='800 58px AlmX, Alm, sans-serif';
    var words=String(t||'').split(/\s+/), lines=[], cur='';
    for(var i=0;i<words.length;i++){ var test=cur?cur+' '+words[i]:words[i];
      if(cur&&g.measureText(test).width>W-150){ lines.push(cur); cur=words[i] } else cur=test }
    if(cur) lines.push(cur);
    if(lines.length>2){ lines=lines.slice(0,2); lines[1]=lines[1]+'…' }
    var pw=600, ph2=(lines.length>1?840:900), px=(W-pw)/2, py=64;
    var srcBox=[0,0,img?img.width:1,img?img.height:1];
    if(img) srcBox=cropWhite(img);
    g.save(); rr(px,py,pw,ph2,30); g.clip();
    if(img){
      var sx=srcBox[0],sy=srcBox[1],sw=srcBox[2],sh=srcBox[3], dAsp=pw/ph2;
      var cw,ch,cx,cy;
      if(sw/sh>dAsp){ cw=sh*dAsp; ch=sh; cx=sx+(sw-cw)/2; cy=sy } else { cw=sw; ch=sw/dAsp; cx=sx; cy=sy+(sh-ch)/2 }
      try{ g.drawImage(img,cx,cy,cw,ch,px,py,pw,ph2) }catch(e){ g.fillStyle='#1b2233'; g.fillRect(px,py,pw,ph2) }
    } else { g.fillStyle='#1b2233'; g.fillRect(px,py,pw,ph2) }
    g.restore();
    g.strokeStyle='rgba(255,255,255,.14)'; g.lineWidth=3; rr(px,py,pw,ph2,30); g.stroke();
    /* الاسم تحت البوستر */
    var ty=py+ph2+86, step=68;
    g.fillStyle='#f4f7fc'; g.font='800 58px AlmX, Alm, sans-serif'; g.textAlign='center';
    for(var li=0;li<lines.length;li++) g.fillText(lines[li], W/2, ty+li*step);
    var my=ty+(lines.length-1)*step+58;
    /* النوع + السنة بأرقام عربية */
    var kd=(String(w.k||'')==='series'||String(node.k||'')==='series')?'مسلسل':'فيلم';
    g.font='600 40px Alm, sans-serif';
    var kw=g.measureText(kd).width, yw=y?g.measureText(ar(y)).width:0, gap=26, tot=kw+gap+yw;
    g.textAlign='right'; g.fillStyle='#7c8598'; g.fillText(kd, W/2+tot/2, my);
    if(y){ g.textAlign='left'; g.fillStyle='#9aa6ba'; g.fillText(ar(y), W/2-tot/2, my) }
    /* النجوم + الرقم ٤/٥ — المليان من اليمين */
    var sy2=my+82;
    if(stars){
      var sf=54, sg=6, sw2=5*sf+4*sg, rt=String(ar(stars))+'/'+ar(5);
      g.font='800 44px Alm, sans-serif'; var rw=g.measureText(rt).width;
      var totW=sw2+34+rw, x0=W/2-totW/2;
      g.textAlign='center'; g.font='700 '+sf+'px Alm, sans-serif';
      for(var si=0;si<5;si++){ var xx=x0+sw2-sf/2-si*(sf+sg);
        g.fillStyle=(si<stars)?'#e8b64a':'rgba(232,182,74,.28)';
        g.fillText(si<stars?'★':'☆', xx, sy2) }
      g.textAlign='left'; g.font='800 44px Alm, sans-serif'; g.fillStyle='#e8b64a';
      g.fillText(rt, x0+sw2+34, sy2+2);
    }
    /* الهوية */
    g.textAlign='center'; g.font='800 46px AlmX, Alm, sans-serif'; g.fillStyle='#e8b64a';
    g.fillText('سينمازيكا', W/2, H-70);
    g.fillStyle='rgba(232,182,74,.45)'; g.fillRect(W/2-72,H-44,144,4);
    cb(cv);
  }
  /* لو البوستر من أصل تاني، الكانفس بيتلوّث وtoDataURL بيرمي — في الحالة دي نرسم البطاقة من غير بوستر */
  var safe=function(){ try{ cv.toDataURL('image/png'); cb(cv) }catch(e){ try{ draw(null) }catch(e2){} cb(cv) } };
  var go=function(){ if(!src){ draw(null); cb(cv); return }
    var im=new Image(); try{ im.crossOrigin='anonymous' }catch(e){} im.onload=function(){ draw(im); safe() }; im.onerror=function(){ draw(null); cb(cv) }; im.src=src };
  try{ if(document.fonts&&document.fonts.ready){ document.fonts.ready.then(go).catch(go) } else go() }catch(e){ go() }
}
function czShare(id){
  /* RULE (١٥ ديسمبر): العمل الأجنبي بيتشارك برابطه الصح #/fx/<Qid> — كان بياخد #/w/ ويفتح صفحة غلط */
  var _isFx=/^Q\d+$/.test(String(id));
  var link=location.origin+location.pathname+(_isFx?('#/fx/'+encodeURIComponent(id)):('#/w/'+id));
  var copyLink=function(){
    var ok=function(){ toast('اتنسخ اللينك') };
    var legacy=function(){
      try{ var t=document.createElement('textarea'); t.value=link; t.style.position='fixed'; t.style.top='-1000px';
        document.body.appendChild(t); t.focus(); t.select();
        var r=document.execCommand('copy'); t.remove();
        if(r) ok(); else toast('اللينك: '+link);
      }catch(e){ toast('اللينك: '+link) }
    };
    try{
      if(navigator.clipboard&&navigator.clipboard.writeText){
        navigator.clipboard.writeText(link).then(ok).catch(legacy); return }
    }catch(e){}
    legacy();
  };
  czCardDraw(id,function(cv){
    if(!cv){ copyLink(); return }
    cv.toBlob(function(b){
      if(!b){ copyLink(); return }
      var name='cinemazika-'+id+'.png';
      try{ var f=new File([b],name,{type:'image/png'});
        if(navigator.canShare&&navigator.canShare({files:[f]})&&navigator.share){
          navigator.share({files:[f]}).catch(function(){ copyLink() }); return }
      }catch(e){}
      copyLink();
    },'image/png');
  });
}
window.czShareData=function(id){ return new Promise(function(res){ czCardDraw(id,function(cv){ res(cv?cv.toDataURL('image/png'):null) }) }) };
document.addEventListener('click',function(e){
  var b=e.target.closest&&e.target.closest('[data-share]'); if(!b) return;
  e.preventDefault(); e.stopPropagation(); czShare(b.getAttribute('data-share'));
},true);
