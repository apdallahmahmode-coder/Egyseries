/* cold deep links: the last script on the page, so it runs after every other script and after the data files start loading */
(function(){try{
  var want=location.hash||'';
  if(!want||want==='#/home')return;
  var fire=function(){
    try{
      if(location.hash!==want)return;            /* the visitor moved on: leave them alone */
      var v=document.body.getAttribute('data-view');
      if(v&&v!=='home')return;                   /* already on a view */
      if(window.czColdRoute)window.czColdRoute();
    }catch(e){}
  };
  setTimeout(fire,250);setTimeout(fire,1200);
}catch(e){}})();
