/* RULE (15 ديسمبر، بطلب عبدالله: الشاشة تحت ثانيتين): الصور كانت بتزاحم المستند
والسكربتات اللي بتبلوك الرسم، فأول رسم كان بيستنى ٤٫٧ ثانية. الصور بتتحجز (src → data-hold)
لحد ما الصفحة تخلص تحميل، وبعدها بترجع. مفيش صورة بتتشال — بس بتستنى دورها. */
(function(){
  window.__czIMG=0;
  /* RULE (15 ديسمبر): now.json وboxoffice.json صغيرين (٤١ عمل + ٥ أفلام) وبيهم «يعرض الآن»،
     فبنبدأ تحميلهم من أول البودي بدل ما نستنى آخر الملف حيث الدالة معرّفة. */
  window.__preF={};
  try{ fetch('now.json').then(function(r){ return r.ok?r.json():null }).then(function(j){ window.__preF.now=j||[] }).catch(function(){}) }catch(e){}
  /* RULE (١٦ ديسمبر، تصحيح): boxoffice.json موجود على جذر الموقع وبياناته متحققة من مصدرين منشورين.
     التحميل بيحصل من boLoad عبر ../boxoffice.json — مفيش ٤٠٤ ومفيش أرقام مخترعة. */
  window.__preF.bo=null;
  function hold(el){ try{ var s=el.getAttribute&&el.getAttribute('src'); if(!s) return; if(/^data:/.test(s)) return; el.setAttribute('data-hold',s); el.removeAttribute('src') }catch(e){} }
  try{
    new MutationObserver(function(ms){
      if(window.__czIMG) return;
      for(var i=0;i<ms.length;i++){ var m=ms[i];
        for(var j=0;j<(m.addedNodes||[]).length;j++){ var n=m.addedNodes[j];
          if(n.nodeType!==1) continue;
          if(n.tagName==='IMG') hold(n);
          else if(n.querySelectorAll){ var q=n.querySelectorAll('img[src]'); for(var k=0;k<q.length;k++) hold(q[k]) }
        }
      }
    }).observe(document.documentElement,{childList:true,subtree:true});
  }catch(e){}
  function release(){
    window.__czIMG=1;
    try{ var a=document.querySelectorAll('img[data-hold]'); for(var i=0;i<a.length;i++){ var e=a[i]; var v=e.getAttribute('data-hold'); if(v&&!e.getAttribute('src')){ e.setAttribute('src',v); e.removeAttribute('data-hold') } } }catch(e){}
    try{ if(typeof czTileBg==='function') czTileBg() }catch(e){}
  }
  if(document.readyState==='loading') document.addEventListener('DOMContentLoaded',function(){ setTimeout(release,0) });
  else setTimeout(release,0);
})();