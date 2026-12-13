/* Cinemazika: one numeral system everywhere. Converts 0-9 shown as text to Arabic-Indic ٠-٩.
   Touches only visible text nodes. Never touches ids, hashes, URLs, attributes, inputs, script or style. */
(function(){
  if(document.documentElement.getAttribute('lang')==='en') return; /* English mode keeps 0-9 */
  var D='٠١٢٣٤٥٦٧٨٩';
  var SKIP={SCRIPT:1,STYLE:1,TEXTAREA:1,INPUT:1,NOSCRIPT:1,CODE:1,PRE:1,SELECT:1,OPTION:1};
  var LAT=/[A-Za-z]/;
  function conv(s){
    if(!/[0-9]/.test(s)) return s;
    return s.replace(/[0-9]+(?:[,.][0-9]+)*/g,function(m,off,str){
      /* RULE (مراجعة): أي رقم جوّه عنوان لاتيني يفضل لاتيني — «Nawader, Vol. 1» مش «Vol. ١».
         بنبص على الكلمة اللي جنبه (مش الحرف بس) عشان «Pt. 2» و«Vol. 1» ميتحوّلوش. */
      var b=off; while(b>0&&str.charAt(b-1)!==' '&&str.charAt(b-1)!=='\n') b--;
      var a=off+m.length; while(a<str.length&&str.charAt(a)!==' '&&str.charAt(a)!=='\n') a++;
      var lw=str.slice(b,off), rw=str.slice(off+m.length,a);
      if(LAT.test(lw)||LAT.test(rw)) return m;
      var p1=off-1; while(p1>=0&&str.charAt(p1)===' ') p1--;
      var p2=off+m.length; while(p2<str.length&&str.charAt(p2)===' ') p2++;
      if((p1>=0&&LAT.test(str.charAt(p1)))||(p2<str.length&&LAT.test(str.charAt(p2)))) return m;
      /* a bare dotted number like 1.5 or 2.1.3 next to Latin is skipped above; here only plain numbers */
      return m.replace(/,/g,'٬').replace(/\./g,'٫').replace(/[0-9]/g,function(c){ return D.charAt(+c) });
    });
  }
  function fixNode(n){
    var p=n.parentNode; if(!p||SKIP[p.nodeName]) return;
    if(p.closest&&p.closest('[data-nonum],[contenteditable="true"]')) return;
    var v=n.nodeValue, r=conv(v); if(r!==v) n.nodeValue=r;
  }
  function walk(root){
    if(!root) return;
    if(root.nodeType===3){ fixNode(root); return }
    if(root.nodeType!==1||SKIP[root.nodeName]) return;
    var w=document.createTreeWalker(root,NodeFilter.SHOW_TEXT,null,false), n, list=[];
    while((n=w.nextNode())) list.push(n);
    for(var i=0;i<list.length;i++) fixNode(list[i]);
  }
  var pend=[], sched=0;
  function flush(){ sched=0; var l=pend; pend=[]; for(var i=0;i<l.length;i++){ try{ walk(l[i]) }catch(e){} } }
  function queue(n){ pend.push(n); if(!sched){ sched=1; (window.requestAnimationFrame||setTimeout)(flush) } }
  try{
    walk(document.body);
    new MutationObserver(function(ms){
      for(var i=0;i<ms.length;i++){
        var m=ms[i];
        if(m.type==='characterData') queue(m.target);
        else for(var j=0;j<m.addedNodes.length;j++) queue(m.addedNodes[j]);
      }
    }).observe(document.body,{childList:true,subtree:true,characterData:true});
  }catch(e){}
})();
