/* ==========================================================================
   Cinemazika — قسم «مجتمع»
   فيد اجتماعي: بوست نص + لحد ٣ صور، لايك، كومنتات، وبلاغ على البوست والكومنت.
   الصور بتتضغط في المتصفح (أطول ضلع ١٠٨٠، أقل من ~٩٠ كيلو) وبتتخزن base64
   جوه مستند البوست، لأن Firebase Storage مش مفعّل على المشروع.
   النشر فوري — مفيش موافقة مسبقة. الحماية: سطر شروط + فلتر كلمات كامل-الكلمة
   + بلاغ + حذف فوري للمالك.
   ========================================================================== */
(function () {
  const P_LIMIT = 50;
  const MAX_IMGS = 3;
  const IMG_CAP = 90000;
  const MAX_TEXT = 2000;

  /* سطر الشروط اللي فوق صندوق الكتابة — النص بيتعدل من هنا */
  const TERMS = "بمجرد النشر أنت مسؤول عن كلامك. ممنوع: عري أو محتوى جنسي، كلام سياسي، طائفية، أو إساءة لأي شخص. البوستات المخالفة بتتشال.";

  /* قايمة الكلمات الممنوعة — مطابقة كلمة كاملة، مش substring.
     عايز تضيف كلمة؟ ضيفها هنا وبس. */
  const BAN = [
    "sex", "sexy", "porn", "nude", "nudes", "xxx", "erotic", "horny",
    "fuck", "fucking", "shit", "bitch", "bastard", "slut", "whore",
    "كلب", "كلبة", "حمار", "شرموط", "شرموطة", "قحبة", "عرص", "خول", "زاني", "زانية",
    "سياسه", "سياسة", "السياسة", "سياسي", "سياسية", "الحكومة", "الانقلاب", "الاخوان", "الإخوان",
    "الرئيس", "السيسي", "الجيش", "الشرطة", "شيعي", "سني", "طائفة", "طائفية", "كافر", "ملحد"
  ];

  function norm(s) {
    return String(s || "")
      .replace(/[\u064B-\u0652\u0670\u0640]/g, "")
      .replace(/[أإآٱ]/g, "ا").replace(/ى/g, "ي").replace(/ة/g, "ه")
      .toLowerCase();
  }
  const BANSET = new Set(BAN.map(norm));
  /* كلمة كاملة: نفصل على أي حاجة مش حرف/رقم، وندوّر على الكلمة نفسها بس */
  function badWord(text) {
    const parts = norm(text).split(/[^\p{L}\p{N}]+/u).filter(Boolean);
    for (let i = 0; i < parts.length; i++) if (BANSET.has(parts[i])) return parts[i];
    return "";
  }

  const C = { on: false, list: [], last: null, more: false, busy: false, host: null, pid: null, err: false };

  function css() {
    return `
#czComm{position:fixed;inset:0;background:#0f1219;z-index:280;display:none;flex-direction:column;overflow:hidden}
#czComm.on{display:flex}
#czComm .cmh{display:flex;align-items:center;gap:10px;padding:12px 14px;border-bottom:1px solid rgba(58,67,88,.7);flex:0 0 auto}
#czComm .cmh{padding-inline-start:56px}
#czComm .cmh h1{font-family:AlmX,serif;font-size:16px;margin:0;flex:1}
#czComm .cmrules{font-family:Alm,serif;font-size:11px;font-weight:700;color:#8d97a8;text-decoration:none;border:1px solid rgba(58,67,88,.7);border-radius:999px;padding:6px 10px;white-space:nowrap}
#czComm .cmb{position:absolute;top:11px;left:12px;width:32px;height:32px;border-radius:50%;border:1px solid var(--bd);background:#1b2230;color:var(--tx);font-size:17px;line-height:30px;text-align:center;cursor:pointer}
#czComm .cmbody{flex:1;overflow-y:auto;-webkit-overflow-scrolling:touch;padding:12px 14px 90px}
.czcmp{border:1px solid var(--bd);background:var(--card);border-radius:14px;padding:12px}
.czcmp .trm{font-size:10.5px;color:var(--mut);line-height:1.75;margin-bottom:9px}
.czcmp textarea{width:100%;min-height:74px;resize:vertical;background:#141a26;border:1px solid var(--bd);border-radius:11px;color:var(--tx);font-family:inherit;font-size:13px;padding:9px 11px;line-height:1.7}
.czcmp .row{display:flex;gap:8px;align-items:center;margin-top:9px;flex-wrap:wrap}
.czcmp .add{font-family:Alm,serif;font-size:12px;font-weight:700;color:var(--ac);background:none;border:1px dashed rgba(232,182,74,.5);border-radius:999px;padding:7px 13px;cursor:pointer}
.czcmp .pub{font-family:Alm,serif;font-size:12.5px;font-weight:700;color:#0d1018;background:var(--ac);border:0;border-radius:999px;padding:8px 18px;cursor:pointer;margin-inline-start:auto}
.czcmp .pub[disabled]{opacity:.5}
.czcmp .ims{display:flex;gap:7px;margin-top:9px;flex-wrap:wrap}
.czcmp .ims .im{position:relative;width:64px;height:64px;border-radius:9px;overflow:hidden;border:1px solid var(--bd)}
.czcmp .ims .im img{width:100%;height:100%;object-fit:cover}
.czcmp .ims .im b{position:absolute;top:0;left:0;width:18px;height:18px;border-radius:0 0 8px 0;background:rgba(9,11,16,.85);color:#fff;font-size:12px;line-height:18px;text-align:center;cursor:pointer}
.czcmp .err{font-size:11.5px;color:#ff8a80;margin-top:7px}
.czpost{border:1px solid var(--bd);background:var(--card);border-radius:14px;padding:12px;margin-top:12px}
.czpost .ph{display:flex;align-items:center;gap:9px;margin-bottom:8px}
.czpost .ph .av{width:34px;height:34px;border-radius:50%;background:#1b2230 center/cover no-repeat;border:1px solid var(--bd);flex:0 0 34px}
.czpost .ph .nm{font-family:AlmX,serif;font-weight:800;font-size:13px}
.czpost .ph .tm{font-size:10px;color:var(--mut)}
.czpost .tx{font-size:13px;line-height:1.85;white-space:pre-wrap;word-break:break-word}
.czpost .ig{display:grid;grid-template-columns:repeat(2,1fr);gap:6px;margin-top:9px}
.czpost .ig.one{grid-template-columns:1fr}
.czpost .ig img{width:100%;border-radius:10px;display:block;aspect-ratio:1/1;object-fit:cover;cursor:pointer}
.czpost .act{display:flex;gap:14px;align-items:center;margin-top:10px;font-size:12px;color:var(--mut)}
.czpost .act button{background:none;border:0;color:inherit;font:inherit;cursor:pointer;display:inline-flex;align-items:center;gap:5px;padding:4px 0}
.czpost .act button.on{color:var(--ac)}
.czpost .act .rep{margin-inline-start:auto;font-size:11px}
.czempty{color:var(--mut);font-size:12.5px;text-align:center;padding:26px 10px;line-height:1.9}
.czmore{display:flex;justify-content:center;margin-top:14px}
.czmore button{font-family:Alm,serif;font-size:12.5px;font-weight:700;color:var(--ac);background:none;border:1px solid rgba(232,182,74,.5);border-radius:999px;padding:9px 20px;cursor:pointer}
#czCmts{position:fixed;left:0;right:0;bottom:0;max-height:72vh;background:#131926;border-top:1px solid var(--bd);border-radius:16px 16px 0 0;z-index:290;display:none;flex-direction:column;box-shadow:0 -10px 30px rgba(0,0,0,.5)}
#czCmts.on{display:flex}
#czCmts .ch{display:flex;align-items:center;padding:11px 14px;border-bottom:1px solid rgba(58,67,88,.6)}
#czCmts .ch b{flex:1;font-family:AlmX,serif;font-size:14px}
#czCmts .ch span{cursor:pointer;color:var(--mut);font-size:18px}
#czCmts .cl{overflow-y:auto;padding:8px 14px;flex:1}
#czCmts .cr{padding:8px 0;border-bottom:1px solid rgba(58,67,88,.4);font-size:12.5px;line-height:1.75}
#czCmts .cr .cn{font-family:AlmX,serif;font-weight:800;font-size:12px;color:var(--ac)}
#czCmts .cr .ct{white-space:pre-wrap;word-break:break-word}
#czCmts .cr .cd{font-size:10px;color:var(--mut);margin-top:2px;display:flex;gap:10px}
#czCmts .cr .cd span{cursor:pointer}
#czCmts .cf{display:flex;gap:8px;padding:10px 14px;border-top:1px solid rgba(58,67,88,.6)}
#czCmts .cf input{flex:1;background:#141a26;border:1px solid var(--bd);border-radius:10px;color:var(--tx);font:inherit;font-size:12.5px;padding:9px 11px}
#czCmts .cf button{font-family:Alm,serif;font-size:12px;font-weight:700;color:#0d1018;background:var(--ac);border:0;border-radius:10px;padding:0 16px;cursor:pointer}
`;
  }

  function inject() {
    const st = document.createElement("style");
    st.id = "czCommCss";
    st.textContent = css();
    document.head.appendChild(st);
    const h = document.createElement("div");
    h.id = "czComm";
    h.innerHTML = '<div class="cmh"><button class="cmb" data-cmclose="1">×</button><h1>مجتمع</h1><a class="cmrules" href="rules.html" target="_blank" rel="noopener">قواعد المجتمع</a></div><div class="cmbody" id="czCommBody"></div>';
    document.body.appendChild(h);
    const cs = document.createElement("div");
    cs.id = "czCmts";
    cs.innerHTML = '<div class="ch"><b>التعليقات</b><span data-cmclose2="1">×</span></div><div class="cl" id="czCmtList"></div><div class="cf"><input id="czCmtIn" placeholder="اكتب تعليق…" maxlength="600"><button id="czCmtSend">نشر</button></div>';
    document.body.appendChild(cs);
    C.host = document.getElementById("czCommBody");
  }

  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  }
  function arNum(n) { return String(n == null ? 0 : n).replace(/[0-9]/g, d => "٠١٢٣٤٥٦٧٨٩"[+d]); }
  /* الوقت النسبي بيتكتب بلغة الواجهة نفسها: طبقة الترجمة بتترجم أي نص عربي بالكامل،
     فلو كتبناه عربي في الوضع الإنجليزي بيطلع «out of 5 min». */
  function isEn() { try { return window.czLang && window.czLang() === 'en'; } catch (e) { return false; } }
  function when(ts) {
    if (!ts) return "";
    const d = new Date(ts), diff = (Date.now() - ts) / 1000, en = isEn();
    const n = x => en ? String(x) : arNum(x);
    if (diff < 60) return en ? "now" : "الآن";
    if (diff < 3600) return en ? n(Math.floor(diff / 60)) + "m" : "من " + n(Math.floor(diff / 60)) + " دقيقة";
    if (diff < 86400) return en ? n(Math.floor(diff / 3600)) + "h" : "من " + n(Math.floor(diff / 3600)) + " ساعة";
    if (diff < 604800) return en ? n(Math.floor(diff / 86400)) + "d" : "من " + n(Math.floor(diff / 86400)) + " يوم";
    const mm = d.getMonth() + 1, dd = d.getDate(), yy = d.getFullYear();
    return en ? (mm + "/" + dd + "/" + yy) : (arNum(dd) + "/" + arNum(mm) + "/" + arNum(yy));
  }

  async function fbmods() { const s = soc(); if (!s) throw new Error("social not ready"); return await s.fb(); }
  function soc() { return window.czSocial || null; }
  function me() { const s = soc(); return s && s.state ? s.state.user : null; }
  function myNick() { const s = soc(); return (s && s.state && s.state.nick) || ""; }

  /* ---------------- images ---------------- */
  function shrink(img) {
    const sizes = [1080, 900, 720, 560], qs = [0.72, 0.62, 0.52, 0.44, 0.36, 0.3];
    const nw = img.naturalWidth || img.width, nh = img.naturalHeight || img.height;
    if (!nw || !nh) return null;
    for (let i = 0; i < sizes.length; i++) {
      const s = Math.min(1, sizes[i] / Math.max(nw, nh));
      const w = Math.max(1, Math.round(nw * s)), h = Math.max(1, Math.round(nh * s));
      const cv = document.createElement("canvas");
      cv.width = w; cv.height = h;
      const cx = cv.getContext("2d");
      cx.fillStyle = "#fff"; cx.fillRect(0, 0, w, h);
      cx.drawImage(img, 0, 0, w, h);
      for (let j = 0; j < qs.length; j++) {
        const d = cv.toDataURL("image/jpeg", qs[j]);
        if (d.length <= IMG_CAP) return d;
      }
    }
    return null;
  }
  function readImg(file) {
    return new Promise(res => {
      const fr = new FileReader();
      fr.onerror = () => res(null);
      fr.onload = () => {
        const im = new Image();
        im.onerror = () => res(null);
        im.onload = () => res(im);
        im.src = fr.result;
      };
      fr.readAsDataURL(file);
    });
  }

  /* ---------------- feed ---------------- */
  function composer() {
    const signed = !!me();
    if (!signed) {
      return '<div class="czcmp"><div class="trm">' + esc(TERMS) + '</div>'
        + '<div class="czempty">عايز تنشر في المجتمع؟ سجّل دخولك الأول.<br><button class="add" data-cmgoacct="1" style="margin-top:10px">تسجيل الدخول</button></div></div>';
    }
    return '<div class="czcmp"><div class="trm">' + esc(TERMS) + '</div>'
      + '<textarea id="czCmpTx" maxlength="' + MAX_TEXT + '" placeholder="اكتب حاجة…"></textarea>'
      + '<div class="ims" id="czCmpIms"></div>'
      + '<div class="row"><button class="add" id="czCmpAdd">＋ صورة</button><input type="file" id="czCmpFile" accept="image/*" multiple style="display:none"><button class="pub" id="czCmpPub">نشر</button></div>'
      + '<div class="err" id="czCmpErr"></div></div>';
  }

  const ADMIN_UID = "mJXpoeeRRBeNkTW6Q3DX4Npfl833";
  function canDel(p) { const u = me(); return !!(u && (u.uid === p.uid || u.uid === ADMIN_UID)); }
  function postCard(p) {
    const imgs = Array.isArray(p.imgs) ? p.imgs : [];
    let ig = "";
    if (imgs.length) {
      ig = '<div class="ig' + (imgs.length === 1 ? " one" : "") + '">' + imgs.map((src, i) =>
        '<img src="' + esc(src) + '" alt="" data-cmimg="' + esc(p.id + "|" + i) + '">').join("") + '</div>';
    }
    const av = p.av ? ' style="background-image:url(' + esc(p.av) + ')"' : "";
    return '<div class="czpost" data-pid="' + esc(p.id) + '">'
      + '<div class="ph"><div class="av"' + av + '></div><div><div class="nm" data-cmuid="' + esc(p.uid || "") + '">' + esc(p.nm || "مستخدم") + '</div><div class="tm">' + when(p.ts) + '</div></div></div>'
      + (p.text ? '<div class="tx">' + esc(p.text) + '</div>' : "")
      + ig
      + '<div class="act"><button data-cmlike="' + esc(p.id) + '">♡ <b>' + arNum(p.lk || 0) + '</b></button>'
      + '<button data-cmcmt="' + esc(p.id) + '">💬 <b>' + arNum(p.cm || 0) + '</b></button>'
      + (canDel(p) ? '<button class="rep" data-cmdel="' + esc(p.id) + '">حذف</button>' : '')
      + '<button class="rep" data-cmrep="' + esc(p.id) + '">بلاغ</button>'
        + '<button class="rep" data-cmrepu="' + esc(p.uid || "") + '">بلاغ على صاحب البوست</button>'
        /* RULE (٢٢ ديسمبر، شرط جوجل بلاي): زرار حجب على كل بوست — الحجب كان بينفّذ
           في الفلترة بس ماكانش ليه زرار هنا. نفس الزرار بيفكّ الحجب كمان. */
        + (p.uid && p.uid !== (me() && me().uid) ? '<button class="rep" data-cmblk="' + esc(p.uid) + '" data-cmnm="' + esc(p.nm || "") + '">' + (window.czBlocked && window.czBlocked(p.uid) ? 'إلغاء الحجب' : 'احجب') + '</button>' : '')
        + '</div></div>';
  }

  function renderFeed() {
    /* RULE (مراجعة): الهوست بيتمسك من الصفحة لو ضاع، والقسم مايفضلش فاضي أبداً */
    if (!C.host) C.host = document.getElementById("czCommBody");
    if (!C.host) return;
    let h = "";
    try { h = composer(); } catch (e) { h = '<div class="czempty">الصفحة لسه بتحمّل… جرّب تقفل وتفتح تاب «مجتمع» تاني.</div>'; }
    try {
      const vis = C.list.filter(p => !(window.czBlocked && window.czBlocked(p.uid)));
      if (vis.length) h += vis.map(postCard).join("");
      else h += '<div class="czempty">لسه مفيش بوستات — كن أول واحد ينشر.</div>';
    } catch (e) {}
    /* RULE (١٥ ديسمبر): حالة الفشل كانت نص من غير أي زرار، والقسم يفضل «بيتحمّل…» أو فاضي
       من غير مخرج. دلوقتي رسالة صريحة + زرار «جرّب تاني». */
    if (!C.list.length && C.err) h += '<div class="czempty" style="padding-top:0">تعذر تحميل المجتمع دلوقتي — جرّب تاني.<div style="margin-top:10px"><button class="ib" id="czCommRetry">جرّب تاني</button></div></div>';
    if (C.more) h += '<div class="czmore"><button id="czMore">حمّل المزيد</button></div>';
    C.host.innerHTML = h;
    bindComposer();
  }

  /* فك حقول Firestore REST (نفس شكل المستند في fsReq) */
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

  async function loadFeed(reset) {
    if (C.busy) return;
    C.busy = true;
    /* RULE (١٥ ديسمبر): حرس زمني — لو القراءة (REST ثم SDK) علّقت، بنطلع حالة فشل واضحة
       بدل «بيتحمّل…» للأبد. */
    clearTimeout(C.wd);
    C.wd = setTimeout(function () {
      if (!C.busy) return;
      C.busy = false; C.err = true;
      try { renderFeed() } catch (e) {}
    }, 12000);
    /* حالة تحميل واضحة بدل شاشة فاضية */
    try { if (C.host && !C.host.innerHTML.trim()) C.host.innerHTML = '<div class="czempty">بيتحمّل…</div>'; } catch (e) {}
    let done = false;
    /* RULE (مراجعة): الفيد على REST الأول — SDK كان بياخد ٢٨ ثانية ويسيب القسم على «بيتحمّل…» */
    try {
      const M = soc();
      if (!M || !M.fsReq) throw new Error("no-rest");
      C.limit = reset ? P_LIMIT : Math.min(300, (C.limit || P_LIMIT) + P_LIMIT);
      const j = (window.czPosts ? await window.czPosts(C.limit, { auth: false }) : await M.fsReq("/posts?pageSize=" + C.limit, { auth: false }));
      const got = ((j && j.documents) || []).map(decDoc);
      got.sort((a, b) => (b.ts || 0) - (a.ts || 0));
      C.list = got;
      C.more = false;
      C.err = false;
      done = true;
    } catch (e) { done = false; }
    if (!done) {
      try {
        const { collection, query, orderBy, limit, getDocs, startAfter } = await fbmods();
        const db = window.czSocial.state.db;
        let q;
        if (reset || !C.last) q = query(collection(db, "posts"), orderBy("ts", "desc"), limit(P_LIMIT));
        else q = query(collection(db, "posts"), orderBy("ts", "desc"), startAfter(C.last), limit(P_LIMIT));
        const snap = await getDocs(q);
        const got = [];
        snap.forEach(d => got.push(Object.assign({ id: d.id }, d.data())));
        C.list = reset ? got : C.list.concat(got);
        C.last = snap.docs.length ? snap.docs[snap.docs.length - 1] : C.last;
        C.more = got.length === P_LIMIT;
        C.err = false;
      } catch (e) {
        if (!C.list.length) C.list = [];
        C.more = false;
        C.err = true;
      }
    }
    C.busy = false;
    clearTimeout(C.wd);
    renderFeed();
  }

  /* ---------------- composer ---------------- */
  const DRAFT = { imgs: [] };

  function bindComposer() {
    const ta = document.getElementById("czCmpTx");
    const file = document.getElementById("czCmpFile");
    const add = document.getElementById("czCmpAdd");
    const pub = document.getElementById("czCmpPub");
    const err = document.getElementById("czCmpErr");
    if (!ta || !pub) return;
    add.onclick = () => file.click();
    file.onchange = async () => {
      const fs = Array.from(file.files || []).slice(0, MAX_IMGS - DRAFT.imgs.length);
      for (const f of fs) {
        if (!/^image\//.test(f.type || "")) continue;
        const im = await readImg(f);
        if (!im) { err.textContent = "الصورة دي مش مدعومة."; continue; }
        const d = shrink(im);
        if (!d) { err.textContent = "الصورة كبيرة أوي، جرّب صورة أصغر."; continue; }
        DRAFT.imgs.push(d);
      }
      file.value = "";
      paintDraft();
    };
    pub.onclick = publish;
  }

  function paintDraft() {
    const box = document.getElementById("czCmpIms");
    if (!box) return;
    box.innerHTML = DRAFT.imgs.map((d, i) => '<div class="im"><img src="' + esc(d) + '" alt=""><b data-cmrm="' + i + '">×</b></div>').join("");
  }

  async function publish() {
    /* موافقة مسجّلة على القواعد قبل أول بوست (متطلب جوجل بلاي للـUGC) */
    if (window.czAskTerms && !window.czTermsOk()) { window.czAskTerms(function () { try { publish() } catch (e) {} }); return; }
    const ta = document.getElementById("czCmpTx"), err = document.getElementById("czCmpErr"), pub = document.getElementById("czCmpPub");
    if (!ta || !me()) return;
    const text = String(ta.value || "").trim();
    if (!text && !DRAFT.imgs.length) { err.textContent = "اكتب حاجة أو ضيف صورة."; return; }
    if (text.length > MAX_TEXT) { err.textContent = "النص طويل أوي."; return; }
    const bad = badWord(text);
    if (bad) { err.textContent = "البوست مخالف لشروط النشر: فيه كلمة ممنوعة. عدّل النص وجرّب تاني."; return; }
    if (!myNick()) { err.textContent = "اكتب اسمك في صفحة حسابي الأول."; return; }
    pub.disabled = true;
    try {
      const { collection, addDoc } = await fbmods();
      const db = window.czSocial.state.db;
      const st = window.czSocial.state;
      const doc = await addDoc(collection(db, "posts"), {
        uid: me().uid, nm: myNick(), av: (window.PROFP && window.PROFP.photo) || null,
        text: text, imgs: DRAFT.imgs.slice(), ts: Date.now(), lk: 0, cm: 0
      });
      C.list.unshift({ id: doc.id, uid: me().uid, nm: myNick(), av: (window.PROFP && window.PROFP.photo) || null, text: text, imgs: DRAFT.imgs.slice(), ts: Date.now(), lk: 0, cm: 0 });
      DRAFT.imgs = [];
      renderFeed();
      window.czSocial.toast("اتنشر");
    } catch (e) {
      err.textContent = "مقدرناش ننشر، جرّب تاني.";
      pub.disabled = false;
    }
  }

  /* ---------------- likes / comments / report ---------------- */
  async function like(pid) {
    if (!me()) { window.czSocial.goAccount(); return; }
    const { doc, getDoc, setDoc, deleteDoc, updateDoc, increment } = await fbmods();
    const db = window.czSocial.state.db;
    const lid = me().uid + "_" + pid;
    const ref = doc(db, "postLikes", lid);
    const cur = await getDoc(ref);
    const post = C.list.find(p => p.id === pid);
    if (cur.exists()) {
      await deleteDoc(ref);
      try { await updateDoc(doc(db, "posts", pid), { lk: increment(-1) }) } catch (e) {}
      if (post) post.lk = Math.max(0, (post.lk || 1) - 1);
    } else {
      await setDoc(ref, { pid: pid, uid: me().uid, ts: Date.now() });
      try { await updateDoc(doc(db, "posts", pid), { lk: increment(1) }) } catch (e) {}
      if (post) post.lk = (post.lk || 0) + 1;
    }
    renderFeed();
  }

  async function openComments(pid) {
    C.pid = pid;
    const sheet = document.getElementById("czCmts");
    sheet.classList.add("on");
    const list = document.getElementById("czCmtList");
    list.innerHTML = '<div class="czempty">بنجيب التعليقات…</div>';
    try {
      const { collection, query, orderBy, limit, getDocs } = await fbmods();
      const db = window.czSocial.state.db;
      const snap = await getDocs(query(collection(db, "posts", pid, "comments"), orderBy("ts", "asc"), limit(100)));
      let h = "";
      snap.forEach(d => {
        const x = d.data();
        /* المحظور بتاعه مايبانش هنا كمان، مش في الفيد بس. */
        if (x && x.uid && window.czBlocked && window.czBlocked(x.uid)) return;
        h += '<div class="cr"><div class="cn">' + esc(x.nm || "مستخدم") + '</div><div class="ct">' + esc(x.text || "") + '</div>'
          + '<div class="cd"><span>' + when(x.ts) + '</span><span data-cmcrep="' + esc(d.id) + '">بلاغ</span></div></div>';
      });
      list.innerHTML = h || '<div class="czempty">مفيش تعليقات لسه.</div>';
    } catch (e) {
      list.innerHTML = '<div class="czempty">مقدرناش نجيب التعليقات.</div>';
    }
  }

  async function sendComment() {
    const inp = document.getElementById("czCmtIn");
    if (!inp || !C.pid) return;
    if (!me()) { window.czSocial.goAccount(); return; }
    const text = String(inp.value || "").trim();
    if (!text) return;
    /* RULE (18 Dec, Google Play review): التعليق كان بيتبعت من غير موافقة على قواعد المجتمع،
       عكس البوست والمراجعة. نفس البوابة هنا. */
    if (window.czAskTerms && !window.czTermsOk()) {
      window.czAskTerms(function () { try { sendComment() } catch (e) {} });
      return;
    }
    if (badWord(text)) { window.czSocial.toast("التعليق مخالف لشروط النشر."); return; }
    inp.value = "";
    try {
      const { collection, addDoc, doc, updateDoc, increment } = await fbmods();
      const db = window.czSocial.state.db;
      await addDoc(collection(db, "posts", C.pid, "comments"), { uid: me().uid, nm: myNick(), text: text, ts: Date.now() });
      try { await updateDoc(doc(db, "posts", C.pid), { cm: increment(1) }) } catch (e) {}
      const pp = C.list.find(x => x.id === C.pid);
      if (pp) { pp.cm = (pp.cm || 0) + 1; renderFeed(); }
      await openComments(C.pid);
    } catch (e) {
      window.czSocial.toast("مقدرناش نبعت التعليق.");
    }
  }

  async function report(kind, id) {
    try {
      const { collection, addDoc } = await fbmods();
      await addDoc(collection(window.czSocial.state.db, "reports"), {
        type: kind, workId: "", title: String(id || ""), year: "",
        text: kind === "author" ? "بلاغ على صاحب بوست في المجتمع"
            : (kind === "post" ? "بلاغ على بوست في المجتمع" : "بلاغ على تعليق في المجتمع"),
        uid: me() ? me().uid : null, ts: Date.now()
      });
      window.czSocial.toast("اتبلّغ، شكرًا. هنراجعه.");
    } catch (e) {
      window.czSocial.toast("مقدرناش نسجّل البلاغ.");
    }
  }

  async function delPost(pid) {
    const p = C.list.find(x => x.id === pid);
    if (!p || !canDel(p)) return;
    try {
      const { doc, deleteDoc } = await fbmods();
      await deleteDoc(doc(window.czSocial.state.db, "posts", pid));
      C.list = C.list.filter(x => x.id !== pid);
      renderFeed();
      window.czSocial.toast("اتشال");
    } catch (e) { window.czSocial.toast("مقدرناش نحذف البوست."); }
  }

  /* ---------------- open / close ---------------- */
  function open() {
    if (!C.host) C.host = document.getElementById("czCommBody");
    const box = document.getElementById("czComm");
    if (box) box.classList.add("on");
    /* RULE (مراجعة): تاب «مجتمع» لازم يبان فيه حاجة على طول — لو القايمة فاضية بنحمّل،
       ولو لسه بتحمّل بنكتب حالة واضحة بدل شاشة فاضية */
    if (!C.host || !C.host.innerHTML.trim() || (!C.list.length && !C.busy)) { if (!C.busy) loadFeed(true); }
    if (!C.on) C.on = true;
    /* الرابط يعكس المكان اللي المستخدم فيه */
    try { if (location.hash !== "#/community") history.replaceState(null, "", "#/community"); } catch (e) {}
  }
  function close() {
    const box = document.getElementById("czComm");
    if (box) box.classList.remove("on");
    const cm = document.getElementById("czCmts");
    if (cm) cm.classList.remove("on");
    try { if (location.hash === "#/community") history.replaceState(null, "", "#/home"); } catch (e) {}
  }

  function boot() {
    inject();
    /* RULE (١٥ ديسمبر): البانل كان بيفضل فوق الصفحة لما الـhash يتغيّر (تنقل أو زرار رجوع)،
       فيغطي البوتوم-ناف ويخفي الصفحة اللي تحته. أي تنقل بيقفله — زي بانل الإشعارات. */
    window.addEventListener("hashchange", function () {
      try {
        var b = document.getElementById("czComm");
        if (b && b.classList.contains("on") && location.hash !== "#/community") close();
      } catch (e) {}
    });
    document.addEventListener("click", e => {
      const t = e.target;
      if (t.closest && t.closest('.nv[data-tab="community"]')) { e.preventDefault(); e.stopPropagation(); open(); return; }
      if (t.closest && t.closest("[data-cmclose]")) { close(); return; }
      if (t.closest && t.closest("[data-cmclose2]")) { document.getElementById("czCmts").classList.remove("on"); return; }
      if (t.closest && t.closest("[data-cmgoacct]")) { close(); window.czSocial.goAccount(); return; }
      if (t.closest && t.closest("[data-cmrm]")) { DRAFT.imgs.splice(+t.getAttribute("data-cmrm"), 1); paintDraft(); return; }
      if (t.closest && t.closest("[data-cmlike]")) { like(t.closest("[data-cmlike]").getAttribute("data-cmlike")); return; }
      if (t.closest && t.closest("[data-cmcmt]")) { openComments(t.closest("[data-cmcmt]").getAttribute("data-cmcmt")); return; }
      if (t.closest && t.closest("[data-cmdel]")) { delPost(t.closest("[data-cmdel]").getAttribute("data-cmdel")); return; }
      if (t.closest && t.closest("[data-cmrepu]")) { report("author", t.closest("[data-cmrepu]").getAttribute("data-cmrepu")); return; }
      if (t.closest && t.closest("[data-cmblk]")) {
        const _b = t.closest("[data-cmblk]"), _u = _b.getAttribute("data-cmblk"), _n = _b.getAttribute("data-cmnm");
        if (!_u) return;
        if (window.czBlocked && window.czBlocked(_u)) { if (window.czUnblock) window.czUnblock(_u) }
        else if (window.czBlock) window.czBlock(_u, _n);
        try { renderFeed() } catch (e) {}
        return;
      }
    if (t.closest && t.closest("[data-cmrep]")) { report("post", t.closest("[data-cmrep]").getAttribute("data-cmrep")); return; }
      if (t.closest && t.closest("[data-cmcrep]")) { report("comment", t.closest("[data-cmcrep]").getAttribute("data-cmcrep")); return; }
      if (t.closest && t.closest("#czMore")) { loadFeed(false); return; }
      if (t.closest && t.closest("#czCommRetry")) { C.err = false; C.list = []; try { C.host.innerHTML = '<div class="czempty">بيتحمّل…</div>' } catch (e) {} loadFeed(true); return; }
      if (t.closest && t.closest("#czCmtSend")) { sendComment(); return; }
      if (t.id === "czCmtIn" && e.key === "Enter") { sendComment(); return; }
    }, true);
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot);
  else boot();

  window.czComm = { open, close, badWord, TERMS, BAN };
})();
