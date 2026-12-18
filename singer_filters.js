/* singer_filters.js — tabs for the singer page: الكل / ألبومات / سينجل / حفلات
 *
 * Everything here is additive. index.html keeps one <script> tag and nothing else; the
 * functions below replace the two-line versions the page already has (sRelMap, sCounts,
 * sChips) and wrap singerPage, so no filter logic lives in the main file.
 *
 * The data comes from preview/song_types.json: for every singer, "t" holds one code per
 * track in the same order as the singer's s[] array.
 *     a = official album track (EP included)   s = single
 *     l = live / concert recording             u = uncertain, waiting on a human call
 * "u" is never a tab. Those tracks stay inside الكل until someone classifies them.
 * If the file is missing, slow or unreadable the page behaves exactly as it did before:
 * a track is an album track if an album holds it, a single if not.
 */
(function () {
  'use strict';

  var SGT = null, SGTALB = null, SGTQ = null;
  var URLKEY = { all: '', album: 'albums', single: 'singles', live: 'live' };
  var URLREV = { albums: 'album', singles: 'single', live: 'live' };

  function loadTypes(cb) {
    if (SGT) { if (cb) { try { cb(); } catch (e) {} } return; }
    if (SGTQ) { if (cb) SGTQ.push(cb); return; }
    SGTQ = [cb];
    var done = function () {
      var q = SGTQ; SGTQ = null;
      (q || []).forEach(function (f) { try { f && f(); } catch (e) {} });
    };
    var v = (typeof BUILD !== 'undefined' && BUILD) ? '?v=' + BUILD : '';
    fetch('song_types.json' + v)
      .then(function (r) { if (!r.ok) throw 0; return r.json(); })
      .then(function (j) {
        SGT = (j && j.singers && typeof j.singers === 'object') ? j.singers : {};
        SGTALB = (j && j.albums && typeof j.albums === 'object') ? j.albums : {};
      })
      .catch(function () { SGT = {}; SGTALB = {}; })
      .then(done);
  }

  var PENDING = null;   // deep link that still carries a tab, waiting for the page to open

  /* the chosen tab rides in the hash, so a shared link or a return to the page opens on the
     same tab: #/singer/<id> is الكل, #/singer/<id>/live is حفلات, and so on. An unknown
     suffix or another singer's id falls back to الكل instead of failing the deep link. */
  function readHash(x) {
    if (PENDING && x && PENDING.id === x.id) return PENDING.filter;
    var m = String(location.hash || '').match(/^#\/singer\/([^\/]+)(?:\/(albums|singles|live))?\/?$/);
    if (!m) return 'all';
    var hid = m[1];
    try { hid = decodeURIComponent(m[1]); } catch (e) {}
    if (x && hid !== x.id) return 'all';
    return (m[2] && URLREV[m[2]]) || 'all';
  }

  function writeHash() {
    try {
      var id = (window.SCUR && window.SCUR.id) || '';
      if (!id) return;
      var st = (typeof navState === 'function' ? navState() : {}) || {};
      var f = window.SFILT || 'all';
      st.v = 'singer'; st.sid = id; st.sf = f;
      history.replaceState(st, '', '#/singer/' + encodeURIComponent(id) + (URLKEY[f] ? '/' + URLKEY[f] : ''));
    } catch (e) {}
  }

  function relMap(x) {
    var m = {}, inAlb = {}, liveAlb = {};
    (x.albums || []).forEach(function (a) {
      /* the 95 concert releases in song_types.json are not typed Live in songs.json, so the
         map is what keeps their tracks inside حفلات even if a code says otherwise. */
      var concert = !!(SGTALB && a && a.id && SGTALB[a.id]);
      (a.tracks || []).forEach(function (t) { inAlb[t[2]] = 1; if (concert) liveAlb[t[2]] = 1; });
    });
    var codes = (SGT && SGT[x.id]) || '';
    for (var i = 0; i < x.s.length; i++) {
      var c = codes.charAt(i), rel;
      if (c === 'a') rel = 'album';
      else if (c === 's') rel = 'single';
      else if (c === 'l') rel = 'live';
      else if (c === 'u') rel = 'uncertain';
      else rel = inAlb[i] ? 'album' : 'single';
      if (liveAlb[i]) rel = 'live';
      m[i] = rel;
    }
    return m;
  }

  function counts() {
    var c = { album: 0, single: 0, live: 0, uncertain: 0 };
    var rel = window.SVREL || {};
    for (var k in rel) { if (rel.hasOwnProperty(k)) { var v = rel[k]; c[v] = (c[v] || 0) + 1; } }
    return c;
  }

  /* a tab with nothing behind it is a dead end, so a tab only shows when it has tracks */
  function chips() {
    var c = counts(), cur = window.SFILT || 'all';
    var out = [['all', 'الكل']];
    if (c.album) out.push(['album', 'ألبومات']);
    if (c.single) out.push(['single', 'سينجل']);
    /* «حفلات» اتشالت بقرار المستخدم: شريحة مالهاش محتوى بتوهم الزائر. الأغاني نفسها لسه في «الكل». */
    return out.map(function (q) {
      return '<button data-sf="' + q[0] + '"' + (cur === q[0] ? ' class="on"' : '') + '>' + q[1] + '</button>';
    }).join('');
  }

  /* the types file can land after the page painted: repaint the list and the tabs in place */
  function repaint() {
    if (!window.SCUR) return;
    window.SVREL = relMap(window.SCUR);
    var f = document.getElementById('sfilt');
    if (f) f.innerHTML = chips();
    var host = document.getElementById('songlist');
    if (!host) return;
    window.SV.entries = window.sQuery(window.sFilter(window.sBuild(window.SCUR)));
    window.SV.shown = 0;
    host.innerHTML = '';
    window.svRender();
    var ch = document.getElementById('schips');
    if (ch && window.sxChipsTop) { try { ch.innerHTML = window.sxChipsTop(window.SCUR); } catch (e) {} }
    try { window.sQcount(); } catch (e) {}
  }

  window.sgtLoad = loadTypes;
  window.sRelMap = relMap;
  window.sCounts = counts;
  window.sChips = chips;
  /* small read-only hook so the filters can be checked from a test without a browser UI */
  window.__czSingerFilters = { relMap: relMap, types: function () { return SGT; }, albums: function () { return SGTALB; } };

  var orig = window.singerPage;
  if (typeof orig === 'function') {
    window.singerPage = function (x) {
      try { window.SFILT = readHash(x); } catch (e) {}
      PENDING = null;
      var r = orig.apply(this, arguments);
      try { writeHash(); } catch (e) {}
      try { if (!SGT) loadTypes(function () { if (window.SCUR === x) repaint(); }); } catch (e) {}
      return r;
    };
  }

  /* the app's cold route only recognises #/singer/<id>, so a link that carries a tab is
     handed to it as the plain singer URL and the tab is re-applied on the way out. */
  var origCold = window.czColdRoute;
  if (typeof origCold === 'function') {
    window.czColdRoute = function () {
      var m = String(location.hash || '').match(/^#\/singer\/([^\/]+)\/([^\/]+)\/?$/);
      if (m) {
        var sid = m[1];
        try { sid = decodeURIComponent(m[1]); } catch (e) {}
        PENDING = { id: sid, filter: URLREV[m[2]] || 'all' };
        try { history.replaceState((typeof navState === 'function' ? navState() : {}) || {}, '', '#/singer/' + m[1]); } catch (e) {}
        var out = origCold.apply(this, arguments);
        if (PENDING) { try { writeHash(); } catch (e) {} }
        return out;
      }
      PENDING = null;
      return origCold.apply(this, arguments);
    };
  }

  /* the page's own chip handler runs first and sets SFILT; this only mirrors it into the URL */
  document.addEventListener('click', function (e) {
    var b = (e.target && e.target.closest) ? e.target.closest('#sfilt button') : null;
    if (!b) return;
    try { window.SFILT = b.getAttribute('data-sf') || 'all'; writeHash(); } catch (err) {}
  });

  function warm() { try { loadTypes(null); } catch (e) {} }
  if (document.readyState === 'complete') setTimeout(warm, 1200);
  else window.addEventListener('load', function () { setTimeout(warm, 1200); });
})();
