/* ترتيب صفحة «الأعمال» الافتراضي: دوال صرفة بدون DOM ولا شبكة.
   RULE: الزائر أول ما يفتح «الأعمال» من غير ما يختار ترتيب بنفسه، بيشوف الأعمال اللي نزلت فعلاً
   الأول (الأحدث فالأقدم)، والأعمال اللي لسه «قريبا» بتيجي بعدها. لو المستخدم داس على أي زرار
   ترتيب بنفسه (حتى «الأحدث») أو فتح لينك فيه ترتيب (so=)، الترتيب بيفضل زي ما كان بالظبط.
   «قريبا» = سنة أكبر من LAST_RELEASED_YEAR، ونفس القاعدة اللي yl() في js/inline_06.js
   بتكتب بيها كلمة «قريبا» على الكارت. لو الرقم اتغيّر هناك لازم يتغيّر هنا كمان. */
(function (root) {
  "use strict";

  var LAST_RELEASED_YEAR = 2026;

  function yearOf(w) {
    var n = parseInt(w && w.y, 10);
    return isNaN(n) ? null : n;
  }

  /* عمل لسه ما نزلش: سنته بعد آخر سنة نازلة. السنة الناقصة مش «قريبا». */
  function isUpcoming(w, lastYear) {
    var n = yearOf(w);
    if (n === null) return false;
    var last = typeof lastYear === "number" ? lastYear : LAST_RELEASED_YEAR;
    return n > last;
  }

  /* تقسيم ثابت: النازل الأول ثم «قريبا»، وكل مجموعة بتحتفظ بترتيبها الداخلي زي ما هو.
     بترجّع نسخة جديدة ومبتعدّلش القايمة الأصلية. */
  function releasedFirst(list, lastYear) {
    var out = [], soon = [];
    list = list || [];
    for (var i = 0; i < list.length; i++) {
      (isUpcoming(list[i], lastYear) ? soon : out).push(list[i]);
    }
    return out.concat(soon);
  }

  /* الترتيب الافتراضي بيشتغل بس لما الترتيب «الأحدث» ومحدش اختاره بنفسه */
  function useDefaultOrder(sort, picked) {
    return (sort === "new" || !sort) && !picked;
  }

  var API = {
    LAST_RELEASED_YEAR: LAST_RELEASED_YEAR,
    isUpcoming: isUpcoming,
    releasedFirst: releasedFirst,
    useDefaultOrder: useDefaultOrder
  };
  if (typeof module !== "undefined" && module.exports) module.exports = API;
  if (root) root.CZWorksSort = API;
})(typeof window !== "undefined" ? window : (typeof globalThis !== "undefined" ? globalThis : this));
