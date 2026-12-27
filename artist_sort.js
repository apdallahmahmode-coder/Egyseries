/* ترتيب أعمال الفنان: مقارنة صرفة بدون DOM ولا شبكة.
   كل عمل ممكن يحمل: t (العنوان)، y (السنة)، rt (التقييم من ١٠ من ريكورد التقييمات، أو 0 لو مفيش)،
   pv (عدد المقيّمين من نفس الريكورد، أو 0 لو مفيش). الصفر معناه «مفيش قيمة»، فبيروح آخر القايمة
   في كل الاتجاهات. الترتيب ثابت: لو كل المفاتيح متساوية بيفضل ترتيب الدخل.
   Popularity proxy: عدد المقيّمين على elcinema (pv). Rating: تقييم elcinema (rt). */
(function (root) {
  "use strict";

  var MODES = ["new", "old", "rating_desc", "rating_asc", "pop_desc", "pop_asc"];
  var DEFAULT_MODE = "new";

  function norm(mode) {
    return MODES.indexOf(mode) >= 0 ? mode : DEFAULT_MODE;
  }

  function yr(w) {
    var n = parseInt(w && w.y, 10);
    return n > 0 ? n : 0;
  }

  function rt(w) {
    var n = Number(w && w.rt);
    return n > 0 ? n : 0;
  }

  function pv(w) {
    var n = Number(w && w.pv);
    return n > 0 ? n : 0;
  }

  function titleCmp(a, b) {
    var ta = a && a.t == null ? "" : String(a && a.t);
    var tb = b && b.t == null ? "" : String(b && b.t);
    return ta.localeCompare(tb, "ar");
  }

  /* السنة: الأحدث الأول، والسنة الناقصة آخر القايمة */
  function yearDesc(a, b) { return yr(b) - yr(a) }

  /* السنة: الأقدم الأول، والسنة الناقصة آخر القايمة */
  function yearAsc(a, b) {
    var A = yr(a), B = yr(b);
    if (!A && B) return 1;
    if (A && !B) return -1;
    return A - B;
  }

  function rateDesc(a, b) { return rt(b) - rt(a) }
  function popDesc(a, b) { return pv(b) - pv(a) }

  /* الناقص (صفر) بعد الموجود في كل الاتجاهات */
  function missingLast(hasA, hasB) {
    if (hasA === hasB) return 0;
    return hasA ? -1 : 1;
  }

  function compare(a, b, mode) {
    var c, d;
    mode = norm(mode);
    if (mode === "new") return yearDesc(a, b) || titleCmp(a, b);
    if (mode === "old") return yearAsc(a, b) || titleCmp(a, b);
    if (mode === "rating_desc" || mode === "rating_asc") {
      c = missingLast(rt(a) > 0, rt(b) > 0);
      if (c) return c;
      d = mode === "rating_desc" ? rateDesc(a, b) : -rateDesc(a, b);
      if (d) return d;
      return popDesc(a, b) || yearDesc(a, b) || titleCmp(a, b);
    }
    /* pop_desc / pop_asc */
    c = missingLast(pv(a) > 0, pv(b) > 0);
    if (c) return c;
    d = mode === "pop_desc" ? popDesc(a, b) : -popDesc(a, b);
    if (d) return d;
    return rateDesc(a, b) || yearDesc(a, b) || titleCmp(a, b);
  }

  /* بترجّع نسخة مرتّبة من القايمة، من غير ما تعدّل القايمة الأصلية */
  function sortWorks(list, mode) {
    var m = norm(mode);
    return (list || []).slice().sort(function (a, b) { return compare(a, b, m) });
  }

  var API = {
    MODES: MODES.slice(),
    DEFAULT_MODE: DEFAULT_MODE,
    norm: norm,
    compare: compare,
    sortWorks: sortWorks
  };
  if (typeof module !== "undefined" && module.exports) module.exports = API;
  if (root) root.CZArtistSort = API;
})(typeof window !== "undefined" ? window : (typeof globalThis !== "undefined" ? globalThis : this));
