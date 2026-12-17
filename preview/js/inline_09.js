/* RULE (١٥ ديسمبر): __PICS بيتعرّف بعد سكربت التطبيق، فصفحة مطرب أجنبي باردة بتترسم
   أحيانًا قبل ما الصورة تكون معروفة وتفضل دايرة فاضية. هنا بنحط الصورة في مكانها بس، من غير
   إعادة رسم الصفحة كلها. */
try{var _czp=window.SCUR,_czu=_czp&&(window.__PICS||{})[_czp.id];
if(_czu){ _czp.pic=true; var _czb=document.querySelector('#singerView .bigp');
  if(_czb&&!_czb.querySelector('img')){ _czb.innerHTML=''; var _czi=document.createElement('img');
    _czi.src=_czu; _czi.alt=''; _czi.loading='lazy'; _czb.appendChild(_czi); } }}catch(e){}