
/* RULE: صور الكروت اللي بتيجي كـbackground-image بتتحمّل لما تقرب من الشاشة،
   مش بمجرد ما الكارت يتضاف للصفحة. الموبايل هو اللي بيشيل التطبيق. */
(function(){
  if(!('IntersectionObserver' in window)||!('MutationObserver' in window)) return;
  var A='data-lzbg';
  var io=new IntersectionObserver(function(list){
    for(var i=0;i<list.length;i++){
      var e=list[i]; if(!e.isIntersecting) continue;
      var el=e.target, u=el.getAttribute(A);
      if(u){ el.style.backgroundImage=u; el.removeAttribute(A); el.setAttribute('data-lz-done','1') }
      io.unobserve(el);
    }
  },{rootMargin:'1200px 0px 1200px 0px',threshold:0});
  function hold(el){
    if(!el||el.nodeType!==1||!el.style) return;
    var bg=el.style.backgroundImage;
    if(bg&&bg.indexOf('url(')===0&&!el.hasAttribute(A)&&!el.hasAttribute('data-lz-done')){
      el.setAttribute(A,bg); el.style.backgroundImage='none'; io.observe(el);
    }
  }
  function walk(n){
    if(!n||n.nodeType!==1) return;
    hold(n);
    var k=n.querySelectorAll?n.querySelectorAll('*'):[];
    for(var i=0;i<k.length;i++) hold(k[i]);
  }
  var mo=new MutationObserver(function(muts){
    for(var i=0;i<muts.length;i++){
      var m=muts[i];
      if(m.type==='attributes'){ hold(m.target); continue }
      for(var j=0;j<m.addedNodes.length;j++) walk(m.addedNodes[j]);
    }
  });
  function start(){
    try{ mo.observe(document.body,{childList:true,subtree:true,attributes:true,attributeFilter:['style']}) }catch(e){}
    walk(document.body);
  }
  if(document.readyState==='loading') document.addEventListener('DOMContentLoaded',start); else start();
  window.czLazyScan=function(){ walk(document.body) };
})();
