/* PWA: التثبيت على الشاشة + شاشة «مفيش اتصال» من الـservice worker.
   وفيه كمان حالة بداية في الهيستوري عشان زر الرجوع في أندرويد يرجع جوه التطبيق
   حتى لو المستخدم فتح التطبيق على لينك عمل مباشرة، بدل ما يقفل التطبيق. */
(function(){
  try{ if(!history.state) history.replaceState({d:0},'',location.href) }catch(e){}
  if(!('serviceWorker' in navigator)) return;
  window.addEventListener('load',function(){
    try{
      navigator.serviceWorker.register(window.CZSW||'sw-2026-12-17-2315.js',{scope:'./',updateViaCache:'none'}).then(function(reg){
        try{ reg.update() }catch(e){}
      }).catch(function(){});
    }catch(e){}
  });
})();
