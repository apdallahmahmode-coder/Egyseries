
var mid = location.search.indexOf('splash') >= 0;
var still = location.search.indexOf('still') >= 0;
if (still) document.body.classList.add('still');
var sp = document.getElementById('sp');
if (mid) { document.body.classList.add('mid'); }
else if (still) { sp.style.display = 'none'; }
else {
  setTimeout(function(){ sp.classList.add('go'); }, 900);
  setTimeout(function(){ sp.style.display = 'none'; }, 1900);
}
(function(){
  var el = document.getElementById('cnt');
  if (!el) return;
  if (still) { el.textContent = '4,980,716'; return; }
  el.textContent = '4,980,716'; return;
  function fmt(n){ return n.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ',') }
  setTimeout(function(){
    var st = performance.now();
    function step(t){ var p = Math.min(1,(t-st)/dur), e = 1-Math.pow(1-p,3); el.textContent = fmt(Math.round(end*e)); if (p<1) requestAnimationFrame(step) }
    requestAnimationFrame(step);
  }, t0);
})();
