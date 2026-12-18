
/* عرض الأقسام: شبكة/صف + كبير/صغير — محفوظ لكل مستخدم، ومستقل عن الفلاتر */
(function(){
  var KEY='cz_view_v1', P={};
  try{ P=JSON.parse(localStorage.getItem(KEY)||'{}')||{} }catch(e){ P={} }
  var SECS=[{s:'films',v:'fview',z:'fsize',d:'grid'},{s:'singers',v:'sview',z:'ssize',d:'grid'},
            {s:'search',v:'gview',z:'gsize',d:'row'},{s:'singer',v:'svw',z:'svz',d:'row'},
            {s:'home',v:'hview',z:'hsize',d:'grid'},{s:'lists',v:'lview',z:'lsize',d:'grid'},
            {s:'clas',v:'clview',z:'clsize',d:'grid'},
            {s:'sched',v:'cview',z:'csize',d:'grid',dz:'small'}];
  var MAP={fview:'films',fsize:'films',sview:'singers',ssize:'singers',gview:'search',gsize:'search',svw:'singer',svz:'singer',hview:'home',hsize:'home',lview:'lists',lsize:'lists',cview:'sched',csize:'sched',clview:'clas',clsize:'clas'};
  function dfn(sec){ for(var i=0;i<SECS.length;i++){ if(SECS[i].s===sec) return SECS[i] } return {d:'grid'} }
  function pref(sec){ var v=P[sec]||{}, f=dfn(sec), d=f.d; return {o:(v.o==='row'||v.o==='grid')?v.o:d, z:(v.z==='small'||v.z==='big')?v.z:(f.dz||'big')} }
  function paint(){
    SECS.forEach(function(c){
      var v=pref(c.s), b=document.body;
      b.classList.toggle('vf-'+c.s+'-row', v.o==='row');
      b.classList.toggle('vf-'+c.s+'-grid', v.o==='grid');
      b.classList.toggle('vf-'+c.s+'-small', v.z==='small');
      var g=document.getElementById(c.v), z=document.getElementById(c.z);
      if(g) g.querySelectorAll('button').forEach(function(x){ x.classList.toggle('on', x.getAttribute('data-v')===v.o) });
      if(z) z.querySelectorAll('button').forEach(function(x){ x.classList.toggle('on', x.getAttribute('data-z')===v.z) });
    });
  }
  function set(sec,k,val){ var v=pref(sec); v[k]=val; P[sec]=v; try{ localStorage.setItem(KEY,JSON.stringify(P)) }catch(e){} paint() }
  document.addEventListener('click',function(e){
    var b=e.target.closest&&e.target.closest('#fview button,#fsize button,#sview button,#ssize button,#gview button,#gsize button,#svw button,#svz button,#hview button,#hsize button,#lview button,#lsize button,#cview button,#csize button,#clview button,#clsize button'); if(!b) return;
    e.preventDefault();
    var sec=MAP[b.parentNode.id]; if(!sec) return;
    if(b.hasAttribute('data-v')) set(sec,'o',b.getAttribute('data-v'));
    else if(b.hasAttribute('data-z')) set(sec,'z',b.getAttribute('data-z'));
  },true);
  if(document.readyState!=='loading') paint(); else document.addEventListener('DOMContentLoaded',paint);
  window.czViewPaint=paint;
})();
