/* ==========================================================================
   Cinemazika — إشعارات داخل التطبيق (بدون أي تصريح نظام)
   الفكرة: التطبيق بيقارن أرقام بوستات المستخدم (إعجابات/تعليقات) بآخر snapshot
   شافه، وبيعرض الفرق كإشعار. مفيش كتابة على السيرفر ومفيش انتظار لتصريح.
   لما تصريح النظام يتفعّل، نفس القايمة تتستخدم للإشعارات بره التطبيق.
   ========================================================================== */
(function () {
  const SEEN = "cz_notif_seen_v2";
  const C = { on: false, items: [], busy: false, ready: false };

  function soc() { return window.czSocial || null; }
  function me() { const s = soc(); return s && s.state ? s.state.user : null; }
  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  }
  function arNum(n) { return String(n == null ? 0 : n).replace(/[0-9]/g, d => "٠١٢٣٤٥٦٧٨٩"[+d]); }
  function isEn() { try { return window.czLang && window.czLang() === "en"; } catch (e) { return false } }
  function seenGet() { try { return JSON.parse(localStorage.getItem(SEEN) || "{}") || {}; } catch (e) { return {}; } }
  function seenSet(o) { try { localStorage.setItem(SEEN, JSON.stringify(o)); } catch (e) {} }

  function decVal(v) {
    if (!v || typeof v !== "object") return null;
    if (v.nullValue !== undefined) return null;
    if (v.integerValue !== undefined) return +v.integerValue;
    if (v.doubleValue !== undefined) return +v.doubleValue;
    if (v.booleanValue !== undefined) return !!v.booleanValue;
    if (v.stringValue !== undefined) return v.stringValue;
    if (v.timestampValue !== undefined) return Date.parse(v.timestampValue);
    if (v.arrayValue !== undefined) return (v.arrayValue.values || []).map(decVal);
    if (v.mapValue !== undefined) { const o = {}; const f = v.mapValue.fields || {}; Object.keys(f).forEach(k => { o[k] = decVal(f[k]) }); return o }
    return null;
  }
  function decDoc(d) {
    const o = { id: String(d.name || "").split("/").pop() };
    const f = d.fields || {};
    Object.keys(f).forEach(k => { o[k] = decVal(f[k]) });
    return o;
  }

  /* ---------- البيانات ---------- */
  /* RULE (١٥ ديسمبر b478، من مراجعة المالك: «خفّف القراءات»): الإشعارات كانت بتنزّل **١٠٠ بوست**
     وتفلترهم على الجهاز عشان تلاقي بوستات المستخدم نفسه — يعني ~١٠٠ قراءة في كل فتحة تطبيق
     قبل ما المستخدم يعمل أي حاجة. بقت استعلام واحد مفلتر على uid بتاعه وبالحقول اللي بتستخدم بس. */
  async function myPosts() {
    const s = soc();
    if (!s || !s.fsReq) return [];
    const u = me();
    if (!u || !u.uid) return [];
    const sq = { structuredQuery: {
      from: [{ collectionId: "posts" }],
      where: { fieldFilter: { field: { fieldPath: "uid" }, op: "EQUAL", value: { stringValue: u.uid } } },
      select: { fields: ["uid", "lk", "cm", "ts", "text"].map(f => ({ fieldPath: f })) },
      limit: 50
    } };
    const res = await s.fsReq(":runQuery", { method: "POST", body: sq, auth: false });
    const out = [];
    (res || []).forEach(row => { if (row && row.document) out.push(decDoc(row.document)) });
    return out.filter(p => p && p.uid === u.uid);
  }

  async function refresh() {
    if (C.busy) return;
    const u = me();
    if (!u) { C.items = []; paintBadge(); paintList(); return }
    C.busy = true;
    C.lastAt = Date.now();
    try {
      const posts = await myPosts();
      const seen = seenGet();
      const items = [];
      posts.forEach(p => {
        const prev = seen[p.id];
        if (!prev) return;
        const lk = +p.lk || 0, cm = +p.cm || 0;
        if (cm > (+prev.cm || 0)) items.push({ k: "cm", n: cm - (+prev.cm || 0), pid: p.id, ts: p.ts || 0, txt: String(p.text || "").slice(0, 70) });
        if (lk > (+prev.lk || 0)) items.push({ k: "lk", n: lk - (+prev.lk || 0), pid: p.id, ts: p.ts || 0, txt: String(p.text || "").slice(0, 70) });
      });
      items.sort((a, b) => (b.ts || 0) - (a.ts || 0));
      C.items = items;
      C.ready = true;
      /* RULE (مراجعة): الرقم على الجرس = عدد الإشعارات غير المقروءة فعلاً.
         مفيش snapshot سابق أو الأساس أقدم من ٧ أيام = نبدأ من صفر بدل ما نخترع إشعارات قديمة. */
      const keys = Object.keys(seen);
      const stale = keys.length ? keys.some(k => (Date.now() - (+seen[k].ts || 0)) > 7 * 864e5) : true;
      if (!keys.length || stale) { markAllRead(posts); C.items = []; }
    } catch (e) {
      C.items = [];
    }
    C.busy = false;
    paintBadge();
    paintList();
  }

  function markAllRead(posts) {
    const o = {};
    (posts || []).forEach(p => { o[p.id] = { lk: +p.lk || 0, cm: +p.cm || 0, ts: Date.now() } });
    seenSet(o);
    C.items = [];
    paintBadge();
    paintList();
  }

  /* ---------- الواجهة ---------- */
  function css() {
    return ''
      + '#czBell{position:fixed;top:10px;left:10px;z-index:70;width:38px;height:38px;border-radius:999px;background:rgba(27,33,48,.92);border:1px solid rgba(232,194,116,.32);display:none;align-items:center;justify-content:center;cursor:pointer;box-shadow:0 6px 18px rgba(0,0,0,.35)}'
      + '#czBell.on{display:flex}'
      + '#czBell svg{width:19px;height:19px;fill:none;stroke:#e8c274;stroke-width:1.8}'
      + '#czBell b{position:absolute;top:-4px;right:-4px;min-width:17px;height:17px;border-radius:999px;background:#e8b64a;color:#12161f;font:800 10.5px Alm,sans-serif;display:none;align-items:center;justify-content:center;padding:0 4px}'
      + '#czBell b.on{display:flex}'
      + '#czNotif{position:fixed;inset:0;z-index:80;background:#12161f;display:none;flex-direction:column}'
      + '#czNotif.on{display:flex}'
      + '#czNotif .nh{display:flex;align-items:center;gap:10px;padding:14px 14px 10px;border-bottom:1px solid #2a3242}'
      + '#czNotif .nh h1{flex:1;font:800 16px Alm,sans-serif;color:#e9edf6;margin:0}'
      + '#czNotif .nh button{background:none;border:0;color:#8b93a7;font:800 20px Alm,sans-serif;cursor:pointer}'
      + '#czNotif .nb{flex:1;overflow:auto;padding:12px 14px 90px}'
      + '#czNotif .ni{display:flex;gap:10px;align-items:flex-start;background:#1b2130;border:1px solid #2a3242;border-radius:14px;padding:11px 12px;margin-bottom:9px}'
      + '#czNotif .ni i{flex:none;width:30px;height:30px;border-radius:999px;background:rgba(232,182,74,.14);color:#e8b64a;display:flex;align-items:center;justify-content:center;font-style:normal;font-size:14px}'
      + '#czNotif .ni div{flex:1;min-width:0}'
      + '#czNotif .ni b{display:block;font:700 12.5px Alm,sans-serif;color:#e9edf6;line-height:1.7}'
      + '#czNotif .ni span{display:block;font:600 11px Alm,sans-serif;color:#8b93a7;margin-top:3px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}'
      + '#czNotif .ne{text-align:center;color:#8b93a7;font:600 12.5px Alm,sans-serif;line-height:1.9;padding:40px 18px}'
      + '#czNotif .ne b{display:block;color:#e9edf6;font:800 14px Alm,sans-serif;margin-bottom:6px}'
      + '#czNotif .nf{position:fixed;bottom:0;left:0;right:0;padding:10px 14px 16px;background:linear-gradient(180deg,rgba(18,22,31,0),#12161f 40%)}'
      + '#czNotif .nf button{width:100%;background:#283042;border:1px solid #3a4358;color:#e9edf6;border-radius:12px;padding:11px;font:800 12.5px Alm,sans-serif;cursor:pointer}';
  }

  function inject() {
    const st = document.createElement("style");
    st.id = "czNotifCss";
    st.textContent = css();
    document.head.appendChild(st);

    const bell = document.createElement("div");
    bell.id = "czBell";
    bell.setAttribute("role", "button");
    bell.setAttribute("aria-label", "الإشعارات");
    bell.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 4a5.2 5.2 0 0 1 5.2 5.2v3.1l1.6 2.6H5.2l1.6-2.6V9.2A5.2 5.2 0 0 1 12 4z"/><path d="M9.7 18.2a2.3 2.3 0 0 0 4.6 0"/></svg><b id="czBellN"></b>';
    document.body.appendChild(bell);

    const box = document.createElement("div");
    box.id = "czNotif";
    box.innerHTML = '<div class="nh"><button class="nx" data-nx="1" aria-label="قفل">×</button><h1>الإشعارات</h1></div>'
      + '<div class="nb" id="czNotifBody"></div>'
      + '<div class="nf"><button id="czNotifRead">علّم الكل كمقروء</button></div>';
    document.body.appendChild(box);
  }

  function paintBadge() {
    const b = document.getElementById("czBellN");
    const bell = document.getElementById("czBell");
    if (!bell) return;
    bell.classList.toggle("on", !!me());
    if (b) { b.textContent = arNum(C.items.length); b.classList.toggle("on", C.items.length > 0); }
  }

  function paintList() {
    const host = document.getElementById("czNotifBody");
    if (!host) return;
    const en = isEn();
    const readBtn = document.getElementById("czNotifRead");
    if (readBtn) readBtn.style.display = (me() && C.items.length) ? "" : "none";
    if (!me()) {
      host.innerHTML = '<div class="ne"><b>' + (en ? "Sign in to see notifications" : "سجّل دخولك تشوف إشعاراتك") + '</b>' + (en ? "Your notifications follow your account." : "إشعاراتك بتوصل مع حسابك.") + '</div>';
      return;
    }
    if (!C.items.length) {
      host.innerHTML = '<div class="ne"><b>' + (en ? "Nothing new yet" : "مفيش جديد لسه") + '</b>'
        + (en ? "When someone likes or comments on your posts, you will see it here." : "أول ما حد يعجب ببوست ليك أو يعلّق عليه، هتلاقيه هنا.") + '</div>';
      return;
    }
    host.innerHTML = C.items.map(it => {
      const icon = it.k === "lk" ? "♡" : "💬";
      const head = it.k === "lk"
        ? (en ? (it.n + (it.n === 1 ? " like on your post" : " likes on your post")) : (arNum(it.n) + (it.n === 1 ? " إعجاب ببوستك" : " إعجابات ببوستك")))
        : (en ? (it.n + (it.n === 1 ? " comment on your post" : " comments on your post")) : (arNum(it.n) + (it.n === 1 ? " تعليق جديد على بوستك" : " تعليقات جديدة على بوستك")));
      return '<div class="ni" data-np="' + esc(it.pid) + '"><i>' + icon + '</i><div><b>' + esc(head) + '</b><span>' + esc(it.txt || "") + '</span></div></div>';
    }).join("");
  }

  async function open() {
    const box = document.getElementById("czNotif");
    if (box) box.classList.add("on");
    C.on = true;
    try { if (location.hash !== "#/notifications") history.replaceState(null, "", "#/notifications"); } catch (e) {}
    paintList();
    await refresh();
  }
  function close() {
    const box = document.getElementById("czNotif");
    if (box) box.classList.remove("on");
    C.on = false;
    try { if (location.hash === "#/notifications") history.replaceState(null, "", "#/home"); } catch (e) {}
  }

  function boot() {
    inject();
    document.addEventListener("click", async e => {
      const t = e.target;
      if (!t || !t.closest) return;
      if (t.closest("#czBell")) { e.preventDefault(); open(); return }
      if (t.closest("[data-nx]")) { close(); return }
      if (t.closest("#czNotifRead")) { try { markAllRead(await myPosts()); } catch (err) { markAllRead([]); } return }
      const ni = t.closest("[data-np]");
      if (ni) {
        close();
        try { if (window.czComm && window.czComm.open) window.czComm.open() } catch (err) {}
        return;
      }
    }, true);
    /* أول تحميل بعد الدخول */
    let n = 0;
    const tick = () => { paintBadge(); if (me()) { refresh(); return } if (++n < 12) setTimeout(tick, 1500) };
    setTimeout(tick, 2500);
    /* RULE (٢٧ ديسمبر، القراءات): الرجوع للتطبيق كان بيعمل استعلام كامل كل مرة (قراءة لكل بوست).
       دلوقتي مرة كل ٣ دقايق بالكتير؛ فتح الجرس نفسه بيحدّث على طول زي الأول. */
    document.addEventListener("visibilitychange", () => {
      if (document.hidden || !me()) return;
      const ok = (window.CZLibCache && window.CZLibCache.throttleOk) ? window.CZLibCache.throttleOk(C.lastAt, Date.now(), 180000) : true;
      if (ok) refresh();
    });
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot);
  else boot();

  window.czNotif = { open, close, refresh, get items() { return C.items; } };
})();
