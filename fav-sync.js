/* fav-sync.js — منطق مزامنة المفضلات بين الجهاز والسيرفر (دوال نقية، من غير Firebase ولا DOM).
   بيتحمّل قبل social.js في index.html، ويتجرّب في Node عن طريق tests/fav-sync.test.js.
   الفكرة: المفضلة = عنصر فيه l:true جوه المكتبة. الدمج بيقارن بالختم الزمني (ts على الجهاز، u على السيرفر). */
(function (root) {
  "use strict";

  function hasOwn(o, k) { return !!o && Object.prototype.hasOwnProperty.call(o, k); }

  /* كل المفضلات اللي على السيرفر (مرآة users/{uid}.favs) بتتقري كقائمة ids واحدة */
  function favIdsFromMirror(favs) {
    const out = [];
    if (!favs || typeof favs !== "object") return out;
    ["film", "series", "song"].forEach(function (k) {
      const arr = Array.isArray(favs[k]) ? favs[k] : [];
      arr.forEach(function (id) { if (id != null && String(id) !== "" && out.indexOf(String(id)) < 0) out.push(String(id)); });
    });
    return out;
  }

  /* استرجاع المفضلات اللي على السيرفر وملهاش أي سجل في المكتبة.
     - لو للعنصر سجل في المكتبة (حتى لو l:false) يبقى اتشال عمدًا من جهاز تاني → مايترجعش أبدًا.
     - لو الجهاز عنده المفضلة أصلًا مايتعملش حاجة.
     بيرجّع الستور الجديد (نسخة) وقائمة الـids اللي اتضافت. */
  function planServerRestore(localStore, serverLib, serverFavs, nowTs) {
    const store = Object.assign({}, localStore || {});
    const lib = serverLib || {};
    const now = (typeof nowTs === "number") ? nowTs : Date.now();
    const restored = [];
    favIdsFromMirror(serverFavs).forEach(function (id) {
      if (hasOwn(lib, id)) return;
      const cur = store[id] || {};
      if (cur.l) return;
      store[id] = Object.assign({}, cur, { l: true, ts: (typeof cur.ts === "number" && cur.ts) ? cur.ts : now });
      restored.push(id);
    });
    return { store: store, restored: restored };
  }

  /* العناصر اللي الجهاز فيها أحدث من السيرفر (ts محلي > u على السيرفر) — دي اللي لازم ترفع.
     cap: أقصى عدد في الدفعة الواحدة. */
  function selectNewer(localMap, remoteLib, cap) {
    const loc = localMap || {}, rem = remoteLib || {};
    const max = (typeof cap === "number" && cap > 0) ? cap : 200;
    const ids = [];
    Object.keys(loc).forEach(function (id) {
      const l = loc[id] || {};
      const lts = (typeof l.ts === "number") ? l.ts : 0;
      const r = rem[id] || {};
      const ru = (typeof r.u === "number") ? r.u : 0;
      if (lts > ru) ids.push(id);
    });
    return { ids: ids.slice(0, max), more: Math.max(0, ids.length - max) };
  }

  /* تأخير إعادة المحاولة: بيتضاعف وبيقف عند الحد الأقصى (مفيش حلقة لا نهائية) */
  function retryDelayMs(attempt, baseMs, maxMs) {
    const base = (typeof baseMs === "number" && baseMs > 0) ? baseMs : 4000;
    const max = (typeof maxMs === "number" && maxMs > 0) ? maxMs : 120000;
    const a = Math.max(0, Math.min(10, Math.floor(attempt || 0)));
    return Math.min(max, base * Math.pow(2, a));
  }

  const API = { favIdsFromMirror: favIdsFromMirror, planServerRestore: planServerRestore, selectNewer: selectNewer, retryDelayMs: retryDelayMs };
  if (typeof module !== "undefined" && module.exports) module.exports = API;
  if (root) root.CZFavSync = API;
})(typeof window !== "undefined" ? window : (typeof globalThis !== "undefined" ? globalThis : this));
