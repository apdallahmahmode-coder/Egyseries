
/* ---------- اسمع حسب ذوقك: فلتر عقد + نوع على كتالوج الأغاني كله ----------
   العقد من سنين الألبومات (واللي من غير سنة بيتحسب «بدون تاريخ»)، والنوع من
   preview/music_genres.json (معرّف الأغنية → نوع). أي أغنية مش في الملف = «غير مصنّف».
   القائمة بتعرض كوفر المطرب + اسم الأغنية + اسم المطرب، من غير أي لينك. */
var TZ={rows:null,decN:null,dec:'',gen:'',q:'',shown:0,list:[],gm:null,gmTried:0};
var TZPER=60;
function tzDecOf(y){ return (y&&y>=1900)?(Math.floor(y/10)*10):0 }
function tzHash(str){ var h=0, i; str=String(str||''); for(i=0;i<str.length;i++){ h=(h*31+str.charCodeAt(i))|0 } return h }
function tzDecName(k){ return ({1950:'الخمسينات',1960:'الستينات',1970:'السبعينات',1980:'الثمانينات',1990:'التسعينات',2000:'٢٠٠٠',2010:'٢٠١٠',2020:'٢٠٢٠'})[k]||String(k) }
function tzFmt(n){ try{ return Number(n).toLocaleString('ar-EG') }catch(e){ return String(n) } }
function tzBuild(){
  if(TZ.rows) return TZ.rows;
  if(!window.SD||!SD.singers) return null;
  var rows=[], seen={}, dec={}, i, j, k;
  for(i=0;i<SD.singers.length;i++){
    var g=SD.singers[i], ss=g.s||[], albs=g.albums||[], yr={};
    for(j=0;j<albs.length;j++){
      var a=albs[j], y=parseInt(a&&a.year,10)||0, tr=(a&&a.tracks)||[];
      for(k=0;k<tr.length;k++){ var id=tr[k]&&tr[k][3]; if(id&&!yr[id]) yr[id]=y }
    }
    for(k=0;k<ss.length;k++){
      var so=ss[k]; if(!so||!so[0]||seen[so[0]]) continue;
      seen[so[0]]=1;
      var yy=yr[so[0]]||0;
      rows.push([i,k,yy]);
      var dd=tzDecOf(yy); dec[dd]=(dec[dd]||0)+1;
    }
  }
  /* ترتيب مخلوط وثابت: من غير كده أول مطرب في الكتالوج بيملا أول ٦٠ صف كلهم */
  rows.sort(function(a,b){ return tzHash(SD.singers[a[0]].s[a[1]][0])-tzHash(SD.singers[b[0]].s[b[1]][0]) });
  TZ.rows=rows; TZ.decN=dec;
  return rows;
}
function tzLoadGenres(cb){
  if(TZ.gm!==null||TZ.gmTried){ if(cb) cb(); return }
  TZ.gmTried=1;
  fetch('music_genres.json?v='+BUILD).then(function(r){ if(!r.ok) throw 0; return r.json() })
    .then(function(j){ TZ.gm=(j&&typeof j==='object'&&!Array.isArray(j))?j:{} })
    .catch(function(){ TZ.gm={} })
    .then(function(){ if(cb) cb() });
}
function tzSongId(r){ try{ return SD.singers[r[0]].s[r[1]][0] }catch(e){ return '' } }
function tzGenreOf(id){ var m=TZ.gm; if(!m||!id) return ''; var v=m[id]; if(typeof v!=='string') return ''; v=v.trim(); if(!v||v==='غير مصنّف'||v==='غير مصنف') return ''; return v }
function tzDecChips(){
  var host=document.getElementById('tastedec'); if(!host) return;
  var d=TZ.decN||{}, out=['<button data-tzd=""'+(TZ.dec===''?' class="on"':'')+'>كل العقود</button>'];
  [1950,1960,1970,1980,1990,2000,2010,2020].forEach(function(k){
    var n=d[k]||0; if(!n) return;
    out.push('<button data-tzd="'+k+'"'+(String(TZ.dec)===String(k)?' class="on"':'')+'>'+tzDecName(k)+' '+tzFmt(n)+'</button>');
  });
  if(d[0]) out.push('<button data-tzd="0"'+(String(TZ.dec)==='0'?' class="on"':'')+'>بدون تاريخ '+tzFmt(d[0])+'</button>');
  host.innerHTML=out.join('');
}
function tzGenChips(){
  var row=document.getElementById('tastegenrow'), host=document.getElementById('tastegen');
  if(!row||!host||!TZ.rows) return;
  if(!TZ.gm){ row.style.display='none'; return }
  var cnt={}, none=0, i, r;
  for(i=0;i<TZ.rows.length;i++){ r=TZ.rows[i]; var gg=tzGenreOf(tzSongId(r)); if(gg) cnt[gg]=(cnt[gg]||0)+1; else none++ }
  var keys=Object.keys(cnt).sort(function(a,b){ return cnt[b]-cnt[a] });
  if(!keys.length){ row.style.display='none'; return }
  row.style.display='flex';
  var out=['<button data-tzg=""'+(TZ.gen===''?' class="on"':'')+'>كل الأنواع</button>'];
  keys.forEach(function(k2){ out.push('<button data-tzg="'+esc(k2)+'"'+(TZ.gen===k2?' class="on"':'')+'>'+esc(k2)+' '+tzFmt(cnt[k2])+'</button>') });
  if(none) out.push('<button data-tzg="__none"'+(TZ.gen==='__none'?' class="on"':'')+'>غير مصنّف '+tzFmt(none)+'</button>');
  host.innerHTML=out.join('');
}
function tzFilter(){
  var rows=TZ.rows||[], q=norm(TZ.q||''), out=[], i;
  for(i=0;i<rows.length;i++){
    var r=rows[i], g=SD.singers[r[0]], so=(g&&g.s)?g.s[r[1]]:null; if(!so) continue;
    if(TZ.dec!==''){ if(String(tzDecOf(r[2]))!==String(TZ.dec)) continue }
    if(TZ.gen!==''){
      var gg=tzGenreOf(so[0]);
      if(TZ.gen==='__none'){ if(gg) continue } else if(gg!==TZ.gen) continue;
    }
    if(q){ var hay=norm((so[1]||'')+' '+(g.name||'')+' '+(g.en||'')); if(hay.indexOf(q)<0) continue }
    out.push(r);
  }
  return out;
}
function tzRowHTML(r){
  var g=SD.singers[r[0]], so=g.s[r[1]], y=r[2];
  var meta=(g.name||'')+((y&&y>=1900)?(' · '+yl(y)):'');
  return '<div class="tzrow2">'+pic(g,'tzcv')+'<div class="tzinfo"><div class="tzt">'+esc(so[1]||'')+'</div><div class="tzs">'+esc(meta)+'</div></div></div>';
}
function tzPaint(reset){
  var host=document.getElementById('tastelist'); if(!host||!TZ.rows) return;
  if(reset!==false){ TZ.list=tzFilter(); TZ.shown=TZPER }
  var n=Math.min(TZ.shown,TZ.list.length), h='', i;
  for(i=0;i<n;i++) h+=tzRowHTML(TZ.list[i]);
  host.innerHTML = h || '<div class="tznone">مفيش أغاني بالفلتر ده</div>';
  var m=document.getElementById('tastemeta');
  if(m) m.textContent = tzFmt(TZ.list.length)+' أغنية';
  var more=document.getElementById('tastemore');
  if(more) more.style.display = TZ.list.length>TZ.shown ? 'flex' : 'none';
}
function tzInit(){
  if(!window.SD||!SD.singers) return;
  if(!tzBuild()) return;
  tzDecChips();
  if(!TZ.painted){ TZ.painted=1; tzPaint(true) }
  if(TZ.gm===null) tzLoadGenres(function(){ tzGenChips(); tzPaint(true) });
  else tzGenChips();
}
window.tzInit=tzInit;
(function(){
  var d=document.getElementById('tastedec'), g=document.getElementById('tastegen');
  if(d) d.addEventListener('click',function(e){ var b=e.target.closest&&e.target.closest('button'); if(!b) return; TZ.dec=b.getAttribute('data-tzd')||''; tzDecChips(); tzPaint(true) });
  if(g) g.addEventListener('click',function(e){ var b=e.target.closest&&e.target.closest('button'); if(!b) return; TZ.gen=b.getAttribute('data-tzg')||''; tzGenChips(); tzPaint(true) });
  var q=document.getElementById('tasteq');
  if(q){ var tm=null; q.addEventListener('input',function(){ TZ.q=this.value; clearTimeout(tm); tm=setTimeout(function(){ tzPaint(true) },220) }) }
  var mb=document.getElementById('tastemoreb');
  if(mb) mb.addEventListener('click',function(){ TZ.shown+=TZPER; tzPaint(false) });
})();
