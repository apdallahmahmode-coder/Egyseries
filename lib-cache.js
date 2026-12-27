/* ==========================================================================
   Cinemazika — كاش المكتبة القديمة على الجهاز (تقليل قراءات فايرستور)
   RULE (٢٧ ديسمبر، استهلاك القراءات): الحساب اللي مكتبته لسه في users/{uid}/items
   (مفيش `lib` في مستند المستخدم) كان بيقرا المكتبة كلها في **كل** فتحة للتطبيق —
   مستخدم عنده ٥٠٠٠ عنصر = ٥٠٠٠ قراءة لكل فتحة. الكود الحالي مابيكتبش في items خالص،
   فالنسخة دي ثابتة: بنحفظها على الجهاز لكل uid ونستخدمها بدل السحب الكامل.
   - مفيش أي تغيير في شكل البيانات على السيرفر.
   - أي فشل في التخزين = مفيش كاش = نفس السلوك القديم بالظبط.
   الدوال الصافية (من غير متصفح) متغطية بـ tests/lib-cache.test.js.
   ========================================================================== */
(function (root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  if (root) root.CZLibCache = api;
})(typeof window !== "undefined" ? window : null, function () {
  const TTL = 7 * 864e5;           /* بعد أسبوع بنسحب تاني مرة واحدة للأمان */
  const MIG_GAP = 6 * 36e5;        /* إعادة محاولة هجرة المكتبة للمستند: مرة كل ٦ ساعات بالكتير */
  const DB = "czlib", ST = "legacy";

  function isObj(x) { return !!x && typeof x === "object" && !Array.isArray(x); }

  /* سجل الكاش: نسخة السحب القديم + هل كان كامل + آخر محاولة هجرة */
  function makeRecord(uid, map, complete, tooBig, now) {
    return {
      uid: String(uid || ""),
      at: +now || 0,
      map: isObj(map) ? map : {},
      complete: complete !== false,
      tooBig: !!tooBig,
      migAt: 0,
      migFail: 0
    };
  }

  /* بنرجّع السجل بس لو بتاع نفس الحساب، مش أقدم من الـTTL، ومش من المستقبل (ساعة الجهاز اتغيرت) */
  function pickUsable(rec, uid, now, ttl) {
    if (!isObj(rec) || !uid || rec.uid !== String(uid)) return null;
    if (!isObj(rec.map)) return null;
    const age = (+now || 0) - (+rec.at || 0);
    if (!(rec.at > 0) || age < 0 || age > (ttl == null ? TTL : ttl)) return null;
    return rec;
  }

  /* هل لازم نتأكد من السيرفر بقراءة واحدة قبل ما نستخدم الكاش؟
     مكتبة فاضية مش محتاجة: مفيش كود بيكتب في items، فالفاضي بيفضل فاضي. */
  function needsProbe(rec) { return !!(rec && isObj(rec.map) && Object.keys(rec.map).length); }

  /* الهجرة فشلت بخطأ دايم (المستند أكبر من المسموح / رفض صلاحيات)؟ مانعيدش كل فتحة.
     غير كده: مرة كل ٦ ساعات بالكتير بدل كل فتحة. */
  function shouldRetryMigration(rec, now) {
    if (!rec) return true;
    const st = +rec.migFail || 0;
    if (st === 400 || st === 403 || st === 413) return false;
    if (rec.migAt && ((+now || 0) - rec.migAt) >= 0 && ((+now || 0) - rec.migAt) < MIG_GAP) return false;
    return true;
  }

  /* إعادة قراءة مستند المستخدم بعد فشل: ٢٫٥ ثانية، بعدين ٥ ثواني، وبعدين نوقف (-1).
     قبل كده كانت بتعيد كل ٢٫٥ ثانية للأبد طول ما القراءة فاشلة. */
  function udocRetryDelay(attempt) {
    attempt = +attempt || 0;
    if (attempt === 1) return 2500;
    if (attempt === 2) return 5000;
    return -1;
  }

  /* مسموح نعيد التحديث؟ (أقل فاصل بين طلبين) */
  function throttleOk(lastAt, now, gap) {
    lastAt = +lastAt || 0; now = +now || 0;
    if (!lastAt || now < lastAt) return true;
    return (now - lastAt) >= (+gap || 0);
  }

  /* ---------- التخزين في المتصفح (IndexedDB) — أي فشل = null ---------- */
  function idb() {
    return new Promise(res => {
      let done = false;
      const fin = v => { if (!done) { done = true; res(v) } };
      try {
        if (typeof indexedDB === "undefined") return fin(null);
        const t = setTimeout(() => fin(null), 2500);
        const rq = indexedDB.open(DB, 1);
        rq.onupgradeneeded = () => { try { rq.result.createObjectStore(ST) } catch (e) {} };
        rq.onsuccess = () => { clearTimeout(t); if (done) { try { rq.result.close() } catch (e) {} return } fin(rq.result) };
        rq.onerror = () => { clearTimeout(t); fin(null) };
        rq.onblocked = () => { clearTimeout(t); fin(null) };
      } catch (e) { fin(null) }
    });
  }
  function tx(mode, fn) {
    return idb().then(db => new Promise(res => {
      if (!db) return res(null);
      try {
        const t = db.transaction(ST, mode);
        const out = fn(t.objectStore(ST));
        t.oncomplete = () => { try { db.close() } catch (e) {} res(out && "result" in out ? out.result : true) };
        t.onerror = t.onabort = () => { try { db.close() } catch (e) {} res(null) };
      } catch (e) { try { db.close() } catch (x) {} res(null) }
    })).catch(() => null);
  }
  function load(uid) { if (!uid) return Promise.resolve(null); return tx("readonly", s => s.get(String(uid))).then(r => r || null); }
  function save(rec) { if (!rec || !rec.uid) return Promise.resolve(null); return tx("readwrite", s => s.put(rec, rec.uid)); }
  function clear() { return tx("readwrite", s => s.clear()); }

  return { TTL, MIG_GAP, makeRecord, pickUsable, needsProbe, shouldRetryMigration, udocRetryDelay, throttleOk, load, save, clear };
});
