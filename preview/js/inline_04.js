
/* ===== أغلفة مصممة للأعمال الأجنبية اللي ملهاش بوستر حر: SVG من بيانات العمل نفسها ===== */
/* ===== Egyseries: designed typographic covers for foreign works without a free poster =====
   Pure SVG rendered from the work's own data (title, year, director, genres).
   No images, nothing stored per work, deterministic from the work id. */

var FXCOV = (function(){

  function hash(s){ var h=2166136261; s=String(s||''); for(var i=0;i<s.length;i++){ h^=s.charCodeAt(i); h=Math.imul(h,16777619) } return h>>>0 }

  function rgb(hx){ var n=parseInt(hx.slice(1),16); return [(n>>16)&255,(n>>8)&255,n&255] }
  function hex(c){ function p(v){ v=Math.round(v); v=v<0?0:v>255?255:v; return ('0'+v.toString(16)).slice(-2) } return '#'+p(c[0])+p(c[1])+p(c[2]) }
  function toHsl(c){
    var r=c[0]/255,g=c[1]/255,b=c[2]/255, mx=Math.max(r,g,b), mn=Math.min(r,g,b), h=0,s=0,l=(mx+mn)/2, d=mx-mn;
    if(d){ s=l>0.5?d/(2-mx-mn):d/(mx+mn);
      if(mx===r) h=((g-b)/d+(g<b?6:0)); else if(mx===g) h=(b-r)/d+2; else h=(r-g)/d+4; h*=60 }
    return [h,s*100,l*100]
  }
  function fromHsl(h,s,l){
    h=((h%360)+360)%360; s=Math.max(0,Math.min(100,s))/100; l=Math.max(0,Math.min(100,l))/100;
    var c=(1-Math.abs(2*l-1))*s, x=c*(1-Math.abs((h/60)%2-1)), m=l-c/2, r=0,g=0,b=0;
    if(h<60){r=c;g=x} else if(h<120){r=x;g=c} else if(h<180){g=c;b=x} else if(h<240){g=x;b=c} else if(h<300){r=x;b=c} else {r=c;b=x}
    return hex([(r+m)*255,(g+m)*255,(b+m)*255])
  }
  function shift(base,dh,ds,dl){ var c=toHsl(rgb(base)); return fromHsl(c[0]+dh, c[1]+ds, c[2]+dl) }
  function alpha(hx,a){ var c=rgb(hx); return 'rgba('+c[0]+','+c[1]+','+c[2]+','+a+')' }
  function esc(s){ return String(s==null?'':s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;') }

  /* --- visual families: palette, type voice, graphic device --- */
  var FAM={
    drama:      {g:'#151d2e', ink:'#f3ebd9', acc:'#c9a53c', serif:1, up:0, dev:'ring',    },
    comedy:     {g:'#dfa93f', ink:'#181a11', acc:'#1f4f46', serif:0, up:1, dev:'disc',    },
    action:     {g:'#101012', ink:'#f5f5f3', acc:'#e04a1e', serif:0, up:1, dev:'bands',   },
    thriller:   {g:'#171f25', ink:'#e2e9ed', acc:'#74b6cc', serif:0, up:1, dev:'slits',   },
    horror:     {g:'#14101c', ink:'#e9e2f4', acc:'#7d4fbf', serif:1, up:1, dev:'hair',    },
    animation:  {g:'#3fb6c9', ink:'#10222b', acc:'#f4c244', serif:0, up:1, dev:'bubbles', },
    documentary:{g:'#f0eadd', ink:'#191a1c', acc:'#a63f2a', serif:1, up:0, dev:'cols',    },
    archive:    {g:'#2a2d33', ink:'#e9e7e2', acc:'#9aa0a8', serif:1, up:0, dev:'frame',   }
  };
  var GENFAM={ drama:'drama', romance:'drama', comedy:'comedy', sport:'comedy', musical:'comedy',
    action:'action', adventure:'action', war:'action', western:'action', scifi:'action',
    thriller:'thriller', crime:'thriller', mystery:'thriller',
    horror:'horror', animation:'animation', family:'animation', fantasy:'animation',
    documentary:'documentary', history:'documentary', biography:'documentary' };

  /* --- era: decade decides temperature, type voice, tracking, period ornament --- */
  function eraOf(y){
    var d=y?Math.floor(y/10)*10:0;
    if(!d)     return {k:'none', dh:0,  ds:-4, dl:0,  serif:0, frame:0, track:0.6, warm:0};
    if(d<=1930)return {k:'pre',  dh:14, ds:-24,dl:4,  serif:1, frame:1, track:2.4, warm:1};
    if(d===1940)return{k:'40s',  dh:10, ds:-16,dl:3,  serif:1, frame:1, track:1.6, warm:1};
    if(d===1950)return{k:'50s',  dh:6,  ds:-8, dl:5,  serif:1, frame:1, track:1.0, warm:1};
    if(d===1960)return{k:'60s',  dh:0,  ds:10, dl:0,  serif:0, frame:0, track:0.6, warm:0};
    if(d===1970)return{k:'70s',  dh:10, ds:3,  dl:-2, serif:0, frame:0, track:1.6, warm:1};
    if(d===1980)return{k:'80s',  dh:-4, ds:18, dl:-3, serif:0, frame:0, track:0.2, warm:0};
    if(d===1990)return{k:'90s',  dh:-8, ds:-7, dl:-1, serif:0, frame:0, track:0.6, warm:0};
    if(d===2000)return{k:'00s',  dh:0,  ds:2,  dl:2,  serif:0, frame:0, track:0.4, warm:0};
    return       {k:'now',  dh:0,  ds:-3, dl:-4, serif:0, frame:0, track:1.4, warm:0};
  }

  var SERIF="Georgia,'Times New Roman',Times,'Noto Serif',serif";
  var SANS="'Helvetica Neue',Helvetica,Arial,'Noto Sans',sans-serif";
  var SERIF_C="Georgia,Times New Roman,Times,Noto Serif,serif";     /* canvas font shorthand, no inner quotes */
  var SANS_C="Helvetica Neue,Helvetica,Arial,Noto Sans,sans-serif";

  var MC=null, MCH={};
  function measure(str,size,bold,serif){
    var k=str+'|'+size+'|'+bold+'|'+serif;
    if(MCH[k]!==undefined) return MCH[k];
    if(!MC){ try{ MC=document.createElement('canvas').getContext('2d') }catch(e){ MC=null } }
    var w;
    if(!MC) w=str.length*size*(serif?0.50:0.58);
    else { MC.font=(bold?'700 ':'400 ')+size+'px '+(serif?SERIF_C:SANS_C); w=MC.measureText(str).width }
    MCH[k]=w; return w;
  }
  /* split into words, keeping 's / ’s glued to the word before it */
  function words(t){
    var raw=String(t||'').replace(/\s+/g,' ').trim().split(' '), out=[];
    for(var i=0;i<raw.length;i++){
      if(out.length && /^['\u2019]/.test(raw[i])) out[out.length-1]+=' '+raw[i];
      else out.push(raw[i]);
    }
    return out;
  }
  function wrapM(t,size,bold,serif,maxW,track){
    var w=words(t), lines=[], cur='', hard=false;
    function wid(str){ return measure(str,size,bold,serif)+Math.max(0,str.length-1)*(track||0) }
    for(var i=0;i<w.length;i++){
      var word=w[i];
      if(wid(word)>maxW){                       /* word alone is wider than the column */
        hard=true;
        var cut=word.length-1; while(cut>1 && wid(word.slice(0,cut))>maxW) cut--;
        if(cur){ lines.push(cur); cur='' }
        lines.push(word.slice(0,cut)); word=word.slice(cut);
      }
      var cand=cur?cur+' '+word:word;
      if(cur && wid(cand)>maxW){ lines.push(cur); cur=word } else cur=cand;
    }
    if(cur) lines.push(cur);
    return {lines:lines, hard:hard};
  }
  function fit(t,maxW,maxLines,serif,bold,maxS,minS,maxH,lhF,track){
    /* prefer two tight lines over three loose ones */
    for(var s=maxS;s>=Math.max(30,minS);s--){
      var r2=wrapM(t,s,bold,serif,maxW,track);
      if(!r2.hard && r2.lines.length<=2 && r2.lines.length*s*lhF<=maxH) return {s:s,lines:r2.lines};
    }
    for(var s3=maxS;s3>=minS;s3--){
      var r=wrapM(t,s3,bold,serif,maxW,track);
      if(!r.hard && r.lines.length<=maxLines && r.lines.length*s3*lhF<=maxH) return {s:s3,lines:r.lines};
    }
    return {s:minS,lines:wrapM(t,minS,bold,serif,maxW,track).lines.slice(0,maxLines)};
  }

  function device(kind,c,W,H,y0,y1){
    var o='', A=c.acc, I=c.ink, yc=(y0+y1)/2, hh=Math.max(40,y1-y0);
    if(kind==='ring'){
      o+='<circle cx="'+(W*0.64)+'" cy="'+yc+'" r="'+(hh*0.48)+'" fill="none" stroke="'+alpha(A,0.42)+'" stroke-width="1.4"/>';
      o+='<circle cx="'+(W*0.64)+'" cy="'+yc+'" r="'+(hh*0.32)+'" fill="none" stroke="'+alpha(A,0.20)+'" stroke-width="1"/>';
      o+='<circle cx="'+(W*0.64+hh*0.32)+'" cy="'+yc+'" r="2.6" fill="'+alpha(A,0.9)+'"/>';
    } else if(kind==='disc'){
      o+='<circle cx="'+(W*0.70)+'" cy="'+yc+'" r="'+(hh*0.46)+'" fill="'+alpha(A,0.78)+'"/>';
      o+='<circle cx="'+(W*0.24)+'" cy="'+(yc+hh*0.16)+'" r="'+(hh*0.14)+'" fill="'+alpha(I,0.13)+'"/>';
    } else if(kind==='bands'){
      o+='<path d="M-10 '+(y0+hh*0.34)+' L'+(W+10)+' '+(y0+hh*0.10)+' L'+(W+10)+' '+(y0+hh*0.245)+' L-10 '+(y0+hh*0.485)+' Z" fill="'+alpha(A,0.72)+'"/>';
      o+='<path d="M-10 '+(y0+hh*0.60)+' L'+(W+10)+' '+(y0+hh*0.36)+' L'+(W+10)+' '+(y0+hh*0.385)+' L-10 '+(y0+hh*0.625)+' Z" fill="'+alpha(I,0.20)+'"/>';
    } else if(kind==='slits'){
      for(var i=0;i<5;i++){
        var x=W*(0.44+i*0.11), h2=hh*(0.30+((i*7+3)%5)*0.12);
        o+='<rect x="'+x+'" y="'+(y0+hh*0.10)+'" width="1.8" height="'+h2+'" fill="'+alpha(I,0.26)+'"/>';
      }
      o+='<rect x="0" y="'+(y0+hh*0.16)+'" width="'+W+'" height="0.9" fill="'+alpha(A,0.45)+'"/>';
    } else if(kind==='hair'){
      o+='<circle cx="'+(W*0.62)+'" cy="'+yc+'" r="'+(hh*0.46)+'" fill="none" stroke="'+alpha(I,0.13)+'" stroke-width="0.9"/>';
      o+='<rect x="'+(W*0.10)+'" y="'+yc+'" width="'+(W*0.80)+'" height="1.2" fill="'+alpha(A,0.72)+'"/>';
      o+='<circle cx="'+(W*0.5)+'" cy="'+yc+'" r="2.6" fill="'+alpha(A,0.95)+'"/>';
      o+='<rect x="'+(W*0.10)+'" y="'+(yc+9)+'" width="'+(W*0.22)+'" height="0.7" fill="'+alpha(I,0.18)+'"/>';
      o+='<rect x="'+(W*0.10)+'" y="'+(yc-hh*0.30)+'" width="'+(W*0.52)+'" height="0.7" fill="'+alpha(I,0.10)+'"/>';
      o+='<rect x="'+(W*0.86)+'" y="'+y0+'" width="0.8" height="'+hh+'" fill="'+alpha(I,0.12)+'"/>';
    } else if(kind==='bubbles'){
      o+='<circle cx="'+(W*0.72)+'" cy="'+(yc-hh*0.05)+'" r="'+(hh*0.40)+'" fill="'+alpha(A,0.85)+'"/>';
      o+='<circle cx="'+(W*0.28)+'" cy="'+(yc+hh*0.12)+'" r="'+(hh*0.19)+'" fill="'+alpha(I,0.13)+'"/>';
      o+='<circle cx="'+(W*0.52)+'" cy="'+(yc-hh*0.26)+'" r="'+(hh*0.09)+'" fill="'+alpha(I,0.16)+'"/>';
    } else if(kind==='cols'){
      for(var j=1;j<6;j++) o+='<rect x="'+(j*W/6)+'" y="'+y0+'" width="0.7" height="'+hh+'" fill="'+alpha(I,0.13)+'"/>';
      o+='<rect x="'+(W*0.07)+'" y="'+y0+'" width="'+(W*0.86)+'" height="0.8" fill="'+alpha(A,0.55)+'"/>';
      o+='<rect x="'+(W*0.07)+'" y="'+y1+'" width="'+(W*0.86)+'" height="0.8" fill="'+alpha(A,0.35)+'"/>';
    } else {
      o+='<rect x="12" y="'+y0+'" width="'+(W-24)+'" height="'+hh+'" fill="none" stroke="'+alpha(I,0.16)+'" stroke-width="0.8"/>';
    }
    return o;
  }

  function cover(x, genreKeys, genreAr, director){
    var id=String((x&&x[0])||''), title=(x&&x[1])||'', year=(x&&x[2])||0;
    var rnd=hash(id), famName='archive', prim=(genreKeys&&genreKeys[0])||'';
    if(prim&&GENFAM[prim]) famName=GENFAM[prim];
    else { for(var i=0;i<(genreKeys||[]).length;i++){ if(GENFAM[genreKeys[i]]){ famName=GENFAM[genreKeys[i]]; break } } }
    var F=FAM[famName], E=eraOf(year);
    var c={
      g:  shift(F.g,  E.dh, E.ds, E.dl),
      ink:shift(F.ink,E.warm?6:0, E.warm?-6:0, 0),
      acc:shift(F.acc,E.dh*0.4, E.ds*0.8, E.dl*0.5)
    };
    var W=300,H=450,pad=20, serif=E.serif||F.serif, up=F.up;
    var fam=serif?SERIF:SANS;

    var t=up?String(title).toUpperCase():String(title);
    var trk=(up?-0.2:0)+E.track*0.35;
    var maxS = t.length<=10?62 : t.length<=16?52 : 42;
    var fitT=fit(t, W-pad*2-8, 3, serif, 1, maxS, 16, 150, serif?1.12:1.07, trk);
    var lh=fitT.s*(serif?1.12:1.07);
    var lines=fitT.lines;
    var firstBase=94, lastBase=firstBase+(lines.length-1)*lh;
    var anchor=rnd%7===0?'middle':'start', tx=anchor==='middle'?W/2:pad+4;

    var gAr=(genreAr&&genreAr.length)?genreAr.slice(0,2).join(' · '):'';
    var s='<svg class="fxcov" xmlns="http://www.w3.org/2000/svg" width="'+W+'" height="'+H+'" viewBox="0 0 '+W+' '+H+'" direction="ltr" role="img" aria-label="'+esc(title)+'">';
    s+='<rect width="'+W+'" height="'+H+'" fill="'+c.g+'"/>';
    var dTop=lastBase+38, dBot=H-62;
    s+=device(F.dev,c,W,H, dTop, dBot);
    /* ghosted year: texture only, kept well behind the title */
    if(year){
      var yl2=String(year).length;
      var gy=Math.min(72, Math.floor((W*0.80)/(0.60*Math.max(1,yl2))), Math.round((dBot-dTop)*0.50));
      s+='<text x="'+(W-12)+'" y="'+(dBot-2)+'" text-anchor="end" font-family="'+SANS+'" font-size="'+gy+'" font-weight="800" letter-spacing="-1" fill="'+alpha(c.ink,0.04)+'">'+esc(year)+'</text>';
    }
    s+='<rect x="0" y="0" width="6" height="'+H+'" fill="'+alpha(c.acc,0.95)+'"/>';
    if(E.frame){
      s+='<rect x="13" y="13" width="'+(W-26)+'" height="'+(H-26)+'" fill="none" stroke="'+alpha(c.ink,0.32)+'" stroke-width="0.9"/>';
      s+='<rect x="17" y="17" width="'+(W-34)+'" height="'+(H-34)+'" fill="none" stroke="'+alpha(c.ink,0.16)+'" stroke-width="0.6"/>';
    }
    s+='<text x="'+(pad+4)+'" y="32" font-family="'+SANS+'" font-size="12" letter-spacing="1.6" fill="'+alpha(c.ink,0.68)+'">'+esc(year||'')+'</text>';
    if(gAr) s+='<text x="'+(W-pad)+'" y="32" text-anchor="start" direction="rtl" font-family="'+SANS+'" font-size="10.5" letter-spacing="0.1" fill="'+alpha(c.acc,0.98)+'">'+esc(gAr)+'</text>';
    s+='<rect x="'+(pad+4)+'" y="41" width="'+(W-pad*2-4)+'" height="0.8" fill="'+alpha(c.ink,0.20)+'"/>';

    for(var i2=0;i2<lines.length;i2++){
      s+='<text x="'+tx+'" y="'+(firstBase+i2*lh)+'" text-anchor="'+anchor+'" font-family="'+fam+'" font-size="'+fitT.s+'" font-weight="'+(serif?700:800)+'" letter-spacing="'+trk+'" fill="'+c.ink+'">'+esc(lines[i2])+'</text>';
    }
    s+='<rect x="'+tx+'" y="'+(lastBase+13)+'" width="34" height="2.6" fill="'+alpha(c.acc,0.95)+'"/>';

    s+='<rect x="'+(pad+4)+'" y="'+(H-40)+'" width="'+(W-pad*2-4)+'" height="0.7" fill="'+alpha(c.ink,0.16)+'"/>';
    if(director){
      s+='<text x="'+(pad+4)+'" y="'+(H-25)+'" font-family="'+SANS+'" font-size="7.8" letter-spacing="1.5" fill="'+alpha(c.ink,0.50)+'">DIRECTED BY</text>';
      s+='<text x="'+(pad+4)+'" y="'+(H-13)+'" font-family="'+SANS+'" font-size="11.5" letter-spacing="0.1" fill="'+alpha(c.ink,0.92)+'">'+esc(director)+'</text>';
    }
    s+='</svg>';
    return s;
  }

  return {cover:cover, hash:hash, eraOf:eraOf, GENFAM:GENFAM};
})();
