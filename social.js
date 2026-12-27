/* ==========================================================================
   Cinemazika social layer
   - accounts (email + password, and Google)
   - public reviews on the work page and the song sheet
   - a profile page per account: photo, three favourites lists, their reviews
   - profile photo and favourites stored in the account document
   Loaded as a module from preview/index.html. Adds its own CSS and DOM, and
   only appends to what the app already renders.
   ========================================================================== */

import { publicPayload, readPublicProfile, profileView, validateContract, writePublicProfile } from "./profile-public.js?v=2026-12-15-5";

/* محلي فقط: فلاج المحاكي — بيحوّل REST والـSDK على محاكي Firebase. */
const EMU = (typeof location !== "undefined") && /(^|[?&])emu=1(&|$)/.test(location.search);

const CFG = {
  apiKey: "AIzaSyAH-9A-j0xQQP6LeYy6ZA1gB17ButGbfa4",
  authDomain: "cinemazika.firebaseapp.com",
  projectId: "cinemazika",
  storageBucket: "cinemazika.firebasestorage.app",
  messagingSenderId: "393794597228",
  appId: "1:393794597228:web:3ff830961363e6d6578349"
};
/* محلي فقط: نفس مشروع CFG بالظبط — المحاكي بيفصل البيانات لكل project id،
   فأي اختلاف بين REST والـSDK يخلي الكتابة تروح مكان والقراءة من مكان تاني. */
const FSR_EMU = "http://127.0.0.1:8090/v1/projects/" + CFG.projectId + "/databases/(default)/documents";
const FBV = "https://www.gstatic.com/firebasejs/12.6.0/";

const FAVMAX = 100000; /* RULE: المفضلة من غير حد أقصى (رجوع لقرار المالك) */
const AVN = 6;
const FAVKINDS = ["film", "series", "song"];
const FAVTITLE = { film: "أفلامي المفضلة", series: "مسلسلاتي المفضلة", song: "أغانيّ المفضلة" };
const LSK = "cz_profile_v1";
const LSK_ON = "cz_acct_on";
/* ---------------------------------------------------------------- ملكية المكتبة المحلية
   RULE (١٥ ديسمبر b474، من مراجعة المالك): المكتبة المحلية كانت بتترفع على أي حساب يدخل،
   فكل حساب جديد على نفس الجهاز كان بيورث مكتبة اللي قبله (١٩ عمل، ١٤٥ عنصر، ٩ شاهدته).
   دلوقتي كل مكتبة على الجهاز ليها مالك: `cz_lib_owner` = uid أو "local" (اتعملت من غير حساب).
   والرفع ميتنفذش غير لما المالك يطابق الحساب الداخل. */
const LIBOWN = "cz_lib_owner";
function libOwner() { try { return localStorage.getItem(LIBOWN) || "" } catch (e) { return "" } }
function libSetOwner(v) { try { if (v) localStorage.setItem(LIBOWN, String(v)); else localStorage.removeItem(LIBOWN) } catch (e) {} }
function libHasData() {
  try {
    const o = JSON.parse(localStorage.getItem("cz_user_v1") || "{}");
    for (const k in o) { if (!Object.prototype.hasOwnProperty.call(o, k)) continue;
      const r = o[k] || {};
      if (r.r || r.l || r.w || r.h || r.ls || r.c) return true;
    }
    return false;
  } catch (e) { return false }
}
function libWipeLocal() {
  try { const U = window.UST; if (U) { for (const k in U) { if (Object.prototype.hasOwnProperty.call(U, k)) delete U[k] } } } catch (e) {}
  try { localStorage.removeItem("cz_user_v1") } catch (e) {}
  try { if (typeof window.paintAllQA === "function") window.paintAllQA() } catch (e) {}
  try { if (typeof window.libRender === "function") window.libRender() } catch (e) {}
  try { if (typeof czFavRender === "function") czFavRender() } catch (e) {}
}
/* RULE (١٨ ديسمبر، بلاغ خصوصية من المالك): مكتبة الزائر كانت بتفضل على الجهاز بعد تسجيل
   الخروج، وأول حساب جديد على نفس الجهاز كان يشوف مفضلة اللي قبله. أول خروج (أو أول دخول
   بحساب مختلف) بيمسح كل حاجة خاصة على الجهاز: المكتبة + البروفايل المحلي + القوايم +
   كاشات الحساب. بيانات الحساب نفسه على السيرفر ما بتتمسش. */
function deviceWipePrivate(prevUid) {
  /* المفاتيح بتتبني جوه الدالة: PROWN معرّف بعد المكان ده، والاستخدام في const على المستوى
     الأعلى كان بيرمي ReferenceError وقت التحميل. */
  const DEVPRIV = [LIBOWN, "cz_user_v1", "cz_profile_v1", PROWN, "cz_pub_v1", "cz_block_v1", "cz_signin_bar_v1"];
  try { libWipeLocal() } catch (e) {}
  try { libSetOwner("") } catch (e) {}
  try { if (typeof profReset === "function") profReset() } catch (e) {}
  for (const k of DEVPRIV) { try { localStorage.removeItem(k) } catch (e) {} }
  try {
    const del = [];
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (!k) continue;
      /* القوايم مش هنا: المالك قال إنها سليمة ومتلمسهاش — هي أصلًا بمفتاح فيه الـuid
         فمفيش حساب تاني بيشوفها، ومسحها ممكن يضيّع قوايم صاحبها. */
      if (k.indexOf("cz_udoc_") === 0 || k.indexOf("cz_rvc_") === 0 || k.indexOf("cz_lkc_") === 0) del.push(k);
    }
    del.forEach(k => { try { localStorage.removeItem(k) } catch (e) {} });
  } catch (e) {}
  /* RULE (٢٧ ديسمبر): كاش المكتبة القديمة (lib-cache.js) خاص بالحساب — بيتمسح مع الباقي */
  try { if (window.CZLibCache) window.CZLibCache.clear() } catch (e) {}
  try { const sb = document.getElementById("czSignBar"); if (sb) sb.remove() } catch (e) {}
  try { if (typeof window.paintAllQA === "function") window.paintAllQA() } catch (e) {}
  try { if (typeof window.libRender === "function") window.libRender() } catch (e) {}
  try { if (typeof czFavRender === "function") czFavRender() } catch (e) {}
  try { profRender() } catch (e) {}
  try { renderAcct() } catch (e) {}
}
window.czDeviceWipePrivate = deviceWipePrivate;
function libMayPush() { return !!(S.user && S.libLoaded && !S.libIncomplete && libOwner() === S.user.uid) }
function watchedGate() {
  /* RULE (b761): الانتظار مايفضلش للأبد — لو السحب ماكملش في ١٥ ثانية بنرجع الحالة
     الافتراضية (الأزرار تشتغل) بدل «…» الدائم. */
  if (S.user) {
    if (S.libIncomplete) return 'error';
    if (libMayPush()) return '';
    if (!S._gateAt) S._gateAt = Date.now();
    if (Date.now() - S._gateAt > 15000) return 'error';
    return 'loading';
  }
  if (acctFlag() || S.auth === 'pending' || S.busy) return S.auth === 'error' ? 'error' : 'loading';
  return '';
}
/* RULE (b477): البروفايل (الاسم/الصورة/المفضلة) كان ليه نفس عيب المكتبة — مفيش مالك، فمفضلة
   حساب تترفع على الحساب اللي بعده. بقى ليه مالك زي المكتبة، وبنفس المنع. */
const PROWN = "cz_prof_owner";
function profOwner() { try { return localStorage.getItem(PROWN) || "" } catch (e) { return "" } }
function profSetOwner(v) { try { if (v) localStorage.setItem(PROWN, String(v)); else localStorage.removeItem(PROWN) } catch (e) {} }
function profReset() {
  /* b480: الاسم المستعار كان بيفضل في الذاكرة (S.nick/PROF.nick) بعد تبديل الحساب،
     فأي مراجعة جديدة كانت تطلع باسم صاحب الحساب القديم. بيتشال هنا مع الباقي. */
  PROF.photo = null; PROF.av = 0; PROF.favs = { film: [], series: [], song: [] };
  try { PROF.nick = "" } catch (e) {}
  S.nick = "";
  try { localStorage.removeItem(LSK) } catch (e) {}
  profSetOwner("");
  try { profRender() } catch (e) {}
  try { czFavRender() } catch (e) {}
}
function profMayPush() { return !!(S.user && !S.libIncomplete && (profOwner() === "" || profOwner() === "local" || profOwner() === S.user.uid)) }
/* حالة قراءة الحساب: pending / in / out / error (شوف acctFlag فوق) */
const PHOTO_MAX = 40000;

const PROF = { photo: null, av: 0, favs: { film: [], series: [], song: [] } };
const S = { au: null, db: null, user: null, nick: "", pub: null, err: "", msg: "", busy: false, delAsk: false, gone: false, libLoaded: false, libServer: false };
window.S = S;
const WIPED = "cz_wiped";

let FB = null;
let fbP = null;
let saveT = null;
let revT = null;

/* ---------------------------------------------------------------- helpers */
const $ = (s, r) => (r || document).querySelector(s);
function ea(s) {
  return String(s == null ? "" : s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}
function has(arr, x) { return arr && arr.indexOf(x) >= 0; }
function toast(m) {
  let t = document.getElementById("favtoast");
  if (!t) { t = document.createElement("div"); t.id = "favtoast"; document.body.appendChild(t); }
  t.textContent = m;
  /* RULE (b648، ملاحظة المالك): التوست كان بيطلع فوق شريط «مكتبتك محفوظة على الجهاز بس»
     ويغطّي كلامه. بنرفعه فوق الشريط طول ما الشريط ظاهر، وبيرجع لمكانه لما الشريط يختفي. */
  try {
    const bar = document.getElementById("czSignBar");
    const bh = (bar && bar.getBoundingClientRect().height > 0) ? Math.round(bar.getBoundingClientRect().height) : 0;
    t.style.bottom = bh ? (78 + bh + 8) + "px" : "";
  } catch (e) {}
  t.style.display = "block";
  clearTimeout(t._t);
  t._t = setTimeout(() => { t.style.display = "none"; }, 2600);
}
function when(ts) {
  if (!ts) return "";
  const d = new Date(ts), n = new Date();
  const day = 864e5;
  const a = new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const b = new Date(n.getFullYear(), n.getMonth(), n.getDate()).getTime();
  if (a === b) return "النهاردة";
  if (b - a === day) return "امبارح";
  const diff = (b - a) / day;
  if (diff > 0 && diff < 7) return Math.round(diff) + " أيام";
  try { return d.toLocaleDateString("ar-EG", { day: "numeric", month: "long", year: "numeric" }); }
  catch (e) { return d.getFullYear() + "-" + (d.getMonth() + 1) + "-" + d.getDate(); }
}
function initials(n) {
  const s = String(n || "").trim();
  if (!s) return "؟";
  const parts = s.split(/\s+/);
  return (parts[0].charAt(0) + (parts[1] ? parts[1].charAt(0) : "")).slice(0, 2);
}
function hash36(s) {
  let h = 5381;
  for (let i = 0; i < s.length; i++) h = ((h * 33) ^ s.charCodeAt(i)) >>> 0;
  return h.toString(36);
}

/* ------------------------------------------------------------------- CSS */
const CSS = `
.view.user{display:none}
/* the song and work sheets now carry a reviews block, so let them scroll inside the viewport
   and keep the last line clear of the bottom bar */
.sheetin{max-height:92vh;overflow-y:auto;-webkit-overflow-scrolling:touch}
#czRevSong{padding-bottom:58px}
body[data-view="user"] .view.user{display:block;padding-bottom:104px}
body[data-view="user"] .wrap.home{display:none}

.prof{margin:6px 0 4px;text-align:center}
.pnm{font-family:Alm,serif;font-weight:800;font-size:15px;color:#f4efe4;margin:2px 0 8px}
.pav{width:112px;height:112px;border-radius:50%;margin:8px auto 10px;overflow:hidden;background:#232b3b;border:3px solid var(--ac);box-shadow:0 8px 24px rgba(0,0,0,.35)}
.pav img{width:100%;height:100%;object-fit:cover;display:block}
.pact{display:flex;gap:8px;justify-content:center;flex-wrap:wrap}
.pbtn{font-family:Alm,serif;font-size:12px;color:var(--tx);background:var(--card);border:1px solid var(--bd);padding:8px 13px;border-radius:11px;cursor:pointer}
.psheet{position:fixed;inset:0;z-index:9998;background:rgba(6,8,12,.66);display:flex;align-items:center;justify-content:center;padding:18px;opacity:0;transition:opacity .18s}
.psheet.on{opacity:1}
.psh{background:var(--card);border:1px solid var(--bd);border-radius:16px;padding:16px;width:100%;max-width:320px}
.psht{font-family:Alm,serif;font-weight:800;font-size:14px;color:var(--tx);margin-bottom:12px;text-align:center}
.psha{display:flex;flex-direction:column;gap:8px;align-items:stretch}
.pshav{width:92px;height:92px;border-radius:50%;overflow:hidden;margin:0 auto 6px;border:1px solid var(--bd);background:#232b3b}
.pshav img{width:100%;height:100%;object-fit:cover;display:block}
.pcrop{position:fixed;inset:0;z-index:9999;background:rgba(6,8,12,.88);display:flex;align-items:center;justify-content:center;padding:16px;opacity:0;transition:opacity .18s}
.pcrop.on{opacity:1}
.pcw{width:100%;max-width:360px;display:flex;flex-direction:column;gap:12px;align-items:center}
.pch{font-family:Alm,serif;font-size:12.5px;color:#cfc7b8;text-align:center}
.pcstage{position:relative;overflow:hidden;border-radius:14px;background:#0d1017;touch-action:none;cursor:grab}
.pcstage img{position:absolute;left:0;top:0;max-width:none;user-select:none;-webkit-user-drag:none;pointer-events:none}
.pcmask{position:absolute;inset:0;border-radius:50%;box-shadow:0 0 0 2000px rgba(6,8,12,.62);border:2px solid rgba(255,255,255,.55);pointer-events:none}
#pczoom{width:100%;accent-color:#c8a45e}
.pcb{display:flex;gap:10px}
.pbtn1{background:#c8a45e;border-color:#c8a45e;color:#101319;font-weight:800}
.pbtn2{background:transparent}
.pnote{font-size:10.5px;color:var(--mut);margin-top:8px;line-height:1.8}
.pavs{display:none;gap:10px;justify-content:center;margin-top:12px;flex-wrap:wrap}
.pavs.on{display:flex}
.pavs img{width:46px;height:46px;border-radius:50%;cursor:pointer;border:2px solid transparent;object-fit:cover}
.pavs img.cur{border-color:var(--ac)}

/* RULE (مراجعة): رفوف «حسابي» كانت ملزوقة على يمين الشاشة في عمود ٥٦٠px والفراغ كله شمالها.
   دلوقتي العمود متوسّط، وعلى الشاشات الكبيرة بياخد عرض أوسع. */
/* RULE (مراجعة): الصف بيتقلّص على عدد البطاقات — كان ٥ أعمدة ثابتة، فرف فيه بطاقة
   واحدة كان بيسيب ٣ أعمدة فاضية جواه ويبان مكسور. */
.fvs{margin:20px 0 0 auto;text-align:right;width:fit-content;max-width:100%}
.fvr{display:flex;gap:7px;flex-wrap:wrap;justify-content:flex-start}
.fvcol{flex:0 0 clamp(58px,calc((100vw - 60px)/5),150px);min-width:0}
.fvh{display:flex;align-items:baseline;justify-content:space-between;margin:0 2px 9px}
.fvt{font-family:AlmX,serif;font-weight:800;font-size:15px}
.fvc{font-size:11px;color:var(--mut)}

.fvs .fsl{position:relative;min-width:0;aspect-ratio:2/3;border-radius:9px;overflow:hidden;background:#232b3b;border:1px solid rgba(58,67,88,.9);cursor:pointer}
.fvs .fsl.sg{aspect-ratio:1/1;border-radius:50%}
.fvs .fsl img{width:100%;height:100%;object-fit:cover;display:block}
.fvs .fsl.em{background:none;border:1px dashed var(--bd);color:var(--mut);display:flex;align-items:center;justify-content:center;font-size:20px}
.fvs .fsl .fx{position:absolute;top:2px;left:2px;width:19px;height:19px;border-radius:50%;background:rgba(9,11,16,.78);color:#fff;font-size:13px;line-height:19px;text-align:center;z-index:2}
.fvs .fsl .np2{font-size:9px}
.fvn{font-size:10px;line-height:1.3;margin-top:5px;text-align:center;display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:2;overflow:hidden}
.fvcol{min-width:0}
.favb{font-family:Alm,serif;font-size:12.5px;font-weight:700;color:#9aa3b6;background:none;border:1px solid var(--bd);padding:7px 13px;border-radius:999px;cursor:pointer;margin:10px 0 0}
.favb.on{color:var(--ac);border-color:rgba(232,182,74,.6);background:rgba(232,182,74,.12)}
.favb.hb2{margin:0}
#favtoast{position:fixed;left:50%;bottom:84px;transform:translateX(-50%);background:#0d1018;color:#fff;border:1px solid var(--ac);border-radius:12px;padding:10px 16px;font:700 12.5px Alm,sans-serif;z-index:200;display:none;max-width:86vw;text-align:center}

.acct{border:1px solid var(--bd);background:var(--card);border-radius:14px;padding:13px 14px;margin:10px 0 4px}
.acct .ah{font-family:AlmX,serif;font-weight:800;font-size:14.5px;margin-bottom:8px}
.acct p.ln{font-size:11.5px;color:var(--mut);line-height:1.9;margin:0 0 10px}
.acct label{display:block;font-size:11.5px;color:var(--mut);margin:9px 0 5px}
.acct input{width:100%;background:#1b2230;border:1px solid var(--bd);border-radius:10px;color:#e8edf5;font:600 13px Alm,sans-serif;padding:10px 11px}
.acct .row{display:flex;gap:8px;flex-wrap:wrap;margin-top:11px}
.acct .btn2{font-family:Alm,serif;font-size:12.5px;color:var(--tx);background:#1b2230;border:1px solid var(--bd);padding:9px 14px;border-radius:11px;cursor:pointer}
.acct .btn2.on{color:var(--ac);border-color:rgba(232,182,74,.6)}
.acct .g{display:flex;align-items:center;justify-content:center;gap:8px;width:100%;margin-top:10px;background:#fff;color:#1b1f2a;border:0;border-radius:11px;padding:11px;font:700 13px Alm,sans-serif;cursor:pointer}
.acct .g svg{width:17px;height:17px}
.acct .err{color:#ff8a80;font-size:11.5px;margin-top:9px;line-height:1.8}
.acct .ok{color:var(--ac);font-size:11.5px;margin-top:9px;line-height:1.8}
.acct .who{font-size:12.5px;margin-bottom:4px}
.acct .who b{color:var(--ac)}

.czrev{margin-top:22px}
.czrev .rvh{display:flex;align-items:baseline;justify-content:space-between;margin-bottom:4px}
.czrev .rvh h2{margin:0}
.czrev .rvc2{font-size:11px;color:var(--mut)}
.czr{border-top:1px solid rgba(58,67,88,.65);padding:12px 0}
.czr:first-of-type{border-top:0}
.czr .rvtp{display:flex;align-items:center;gap:9px}
.czra{width:34px;height:34px;flex:0 0 34px;border-radius:50%;background:#2f394d;color:var(--ac);display:flex;align-items:center;justify-content:center;font:700 12px Alm,sans-serif;overflow:hidden}
.czra img{width:100%;height:100%;object-fit:cover}
.czrn{font-family:AlmX,serif;font-weight:800;font-size:13px;cursor:pointer;border:0;background:none;color:var(--tx);padding:0;text-align:right}
.czrn:hover{color:var(--ac)}
.czrm{font-size:10.5px;color:var(--mut)}
.czrs{color:var(--ac);font-size:11.5px;letter-spacing:1px}
.czrx{font-size:12.5px;line-height:1.85;color:#dfe4ee;margin-top:7px;white-space:pre-wrap;word-break:break-word}
.czrw{border-top:1px solid rgba(58,67,88,.65);padding-top:12px;margin-top:4px}
.czrw .lbl{font-size:11.5px;color:var(--mut);margin-bottom:7px}
.czrw textarea{width:100%;min-height:74px;resize:vertical;background:#1b2230;border:1px solid var(--bd);border-radius:10px;color:#e8edf5;font:600 12.5px Alm,sans-serif;padding:9px 11px}
.czst{display:flex;gap:4px;margin:9px 0 2px}
.czst button{border:0;background:none;color:#4a5468;font-size:20px;line-height:1;cursor:pointer;padding:0 2px}
.czst button.on{color:var(--ac)}
.czst button.half{color:transparent;background:linear-gradient(90deg,transparent 50%,var(--ac) 50%);-webkit-background-clip:text;background-clip:text}
.cznickhint{font:600 10.5px Alm,sans-serif;color:#8b93a7;margin:2px 0 6px;line-height:1.7}
.cznickhint button{background:none;border:0;padding:0;font:inherit;color:var(--ac);text-decoration:underline;cursor:pointer}
.czrw .pub{font-family:Alm,serif;font-size:12.5px;font-weight:700;color:#0d1018;background:var(--ac);border:0;border-radius:11px;padding:9px 18px;cursor:pointer;margin-top:10px}
.czrw .pub[disabled]{opacity:.5}
.czrq{font-size:12px;color:var(--mut);line-height:1.9;border-top:1px solid rgba(58,67,88,.65);padding-top:12px;margin-top:6px}
.czrq button{font-family:Alm,serif;font-size:12.5px;font-weight:700;color:var(--ac);background:none;border:1px solid rgba(232,182,74,.5);border-radius:999px;padding:7px 14px;cursor:pointer;margin-top:8px}
.czrft{display:flex;align-items:center;gap:6px;margin-top:9px}
.czrlk{display:inline-flex;align-items:center;gap:6px;font-family:Alm,serif;font-size:12px;font-weight:700;color:var(--mut);background:none;border:1px solid rgba(58,67,88,.85);border-radius:999px;padding:6px 12px;cursor:pointer;line-height:1}
.czrlk.on{color:var(--ac);border-color:rgba(232,182,74,.55)}
.czrlk b{font-weight:800;font-size:12px}
/* زرار البلاغ والحظر: صغير وهادي جنب زرار الإعجاب، ومش بيلفت النظر عن المراجعة */
.czrrep{font-family:Alm,serif;font-size:11px;font-weight:700;color:#8d97a8;background:none;border:1px solid rgba(58,67,88,.7);border-radius:999px;padding:5px 10px;min-height:44px;min-width:44px;cursor:pointer;line-height:1;margin-inline-start:6px}
.czrrep:active{color:var(--ac);border-color:rgba(232,182,74,.55)}

.uhd{display:flex;align-items:center;gap:13px;margin:12px 0 6px}
.uhd .uav{width:76px;height:76px;flex:0 0 76px;border-radius:50%;overflow:hidden;background:#232b3b;border:2px solid var(--ac)}
.uhd .uav img{width:100%;height:100%;object-fit:cover;display:block}
.uhd .un{font-family:AlmX,serif;font-weight:800;font-size:17px}
.uhd .uc{font-size:11.5px;color:var(--mut);margin-top:4px}
.urev{margin-top:22px}
.urev .uitem{display:flex;gap:10px;border-top:1px solid rgba(58,67,88,.65);padding:11px 0}
.urev .uitem:first-of-type{border-top:0}
.urev .uib{flex:1;min-width:0}
.urev .uwt{font-family:AlmX,serif;font-weight:800;font-size:12.5px;cursor:pointer}
.urev .uws{font-size:10.5px;color:var(--mut);margin-top:2px}
.urev .uwx{font-size:12px;line-height:1.8;color:#dfe4ee;margin-top:5px;white-space:pre-wrap;word-break:break-word}

.delz{margin-top:16px;border-top:1px solid rgba(58,67,88,.65);padding-top:13px}
.delz .dzh{font-family:AlmX,serif;font-weight:800;font-size:13.5px;color:#ff8a80;margin-bottom:6px}
.delz p.ln{font-size:11px;color:var(--mut);line-height:1.9;margin:0 0 10px}
.delz p.ln a{color:var(--ac);text-decoration:none;border-bottom:1px solid rgba(200,164,94,.35)}
/* b695: رسالة فشل كلمة السر جوه كارت المسح — كانت بتورّث لون النص العادي (أبيض) لأن
   قاعدة .acct .err مش بتنطبق هنا، فالغلط ماكانش باين كخطأ. */
.delz .err{color:#ff8a80;font-size:11.5px;font-weight:700;margin-top:8px;line-height:1.8;background:rgba(255,138,128,.08);border:1px solid rgba(255,138,128,.4);border-radius:10px;padding:7px 9px}
.acct p.czpp{font-size:11px;color:var(--mut);line-height:1.9;margin:0 0 10px}
.acct p.czpp a{color:var(--ac);text-decoration:none;border-bottom:1px solid rgba(200,164,94,.35)}
.delz .dbtn{font-family:Alm,serif;font-size:12.5px;font-weight:700;color:#ff8a80;background:rgba(255,138,128,.08);border:1px solid rgba(255,138,128,.45);border-radius:11px;padding:9px 14px;cursor:pointer}
.delz .dbtn.go{color:#0d1018;background:#ff8a80;border-color:#ff8a80}
.delz .dbtn.no{color:var(--tx);background:#1b2230;border-color:var(--bd)}
.delz .dbtn[disabled]{opacity:.5}
.delz .drow{display:flex;gap:8px;flex-wrap:wrap}
/* صور العمل */
.czgal{margin-top:22px}
.czgal .rvh{display:flex;align-items:baseline;justify-content:space-between;margin-bottom:4px}
.czgal .rvh h2{margin:0}
.galg{display:grid;grid-template-columns:repeat(3,1fr);gap:7px;margin-top:9px}
.galt{position:relative;aspect-ratio:1/1;border-radius:10px;overflow:hidden;background:#1b2230;border:1px solid rgba(58,67,88,.9);cursor:pointer}
.galt img{width:100%;height:100%;object-fit:cover;display:block}
.galt.mine{opacity:.8}
.galt .galw{position:absolute;right:0;left:0;bottom:0;background:rgba(9,11,16,.84);color:var(--ac);font:700 9.5px Alm,sans-serif;text-align:center;padding:3px 0}
.galt .galx{position:absolute;top:2px;left:2px;width:20px;height:20px;border-radius:50%;background:rgba(9,11,16,.8);color:#fff;font-size:14px;line-height:20px;text-align:center;z-index:2}
.galn{font-size:11.5px;color:var(--mut);line-height:1.9;margin-top:9px}
.galb{margin-top:10px;display:flex;gap:8px;flex-wrap:wrap}
.galadd{font-family:Alm,serif;font-size:12.5px;font-weight:700;color:var(--ac);background:none;border:1px solid rgba(232,182,74,.5);border-radius:999px;padding:8px 15px;cursor:pointer}
.galadd[disabled]{opacity:.5}
#czLight{position:fixed;inset:0;background:rgba(5,7,11,.94);z-index:300;display:none;align-items:center;justify-content:center;padding:14px}
#czLight.on{display:flex}
#czLight img{max-width:100%;max-height:100%;border-radius:10px;display:block}
#czLight .lx{position:absolute;top:12px;left:12px;width:34px;height:34px;border-radius:50%;background:rgba(255,255,255,.14);color:#fff;font-size:19px;line-height:34px;text-align:center;cursor:pointer}
.modz{border:1px solid var(--bd);background:var(--card);border-radius:14px;padding:13px 14px;margin:14px 0 4px}
.modz .mzh{font-family:AlmX,serif;font-weight:800;font-size:14px;margin-bottom:5px}
.modz .mzc{font-size:11px;color:var(--mut);line-height:1.8}
.modg{border-top:1px solid rgba(58,67,88,.65);padding:10px 0}
.modg .mgt{font-family:AlmX,serif;font-weight:800;font-size:12.5px;margin-bottom:2px}
.modg .mgs{font-size:10.5px;color:var(--mut);margin-bottom:7px}
.modr{display:flex;gap:9px;align-items:center;border-top:1px solid rgba(58,67,88,.5);padding:8px 0}
.modr:first-of-type{border-top:0}
.modr img{width:54px;height:54px;flex:0 0 54px;border-radius:9px;object-fit:cover;background:#1b2230;cursor:pointer}
.modr .mn{flex:1;min-width:0;font-size:11.5px;color:var(--tx);line-height:1.7;word-break:break-word}
.modr .mn small{display:block;color:var(--mut);font-size:10px}
.modr button{font-family:Alm,serif;font-size:11.5px;font-weight:700;border-radius:9px;padding:7px 11px;cursor:pointer;border:1px solid var(--bd);background:#1b2230;color:var(--tx)}
.modr button.ok{background:var(--ac);border-color:var(--ac);color:#0d1018}
.modr button.no{color:#ff8a80;border-color:rgba(255,138,128,.45)}
.czfavs{margin:16px 0 4px}
.fvn2{font-size:10px;color:var(--mut);margin-top:9px;line-height:1.8}
.fvn0{display:flex;align-items:center;justify-content:space-between;gap:10px;border:1px solid var(--bd);border-radius:12px;padding:11px 12px;margin-top:8px}
.fvn0 span{font:600 12px Alm,sans-serif;color:var(--mut)}
.fvnb{background:none;border:1px solid var(--bd);color:#f6e3b4;border-radius:9px;padding:7px 12px;font:800 12px Alm,sans-serif;cursor:pointer}
.fvp{position:fixed;inset:0;z-index:9997;background:rgba(6,8,12,.72);display:flex;align-items:flex-end;justify-content:center}
.fvpb{width:100%;max-width:560px;max-height:84vh;background:var(--card);border:1px solid var(--bd);border-radius:16px 16px 0 0;display:flex;flex-direction:column;padding:12px 12px 0;box-sizing:border-box}
.fvph{display:flex;align-items:center;justify-content:space-between;margin-bottom:9px}
.fvph b{font-family:AlmX,serif;font-size:14.5px}
.fvpx{width:30px;height:30px;border-radius:50%;background:#1b2230;border:1px solid var(--bd);color:var(--tx);font-size:17px;line-height:1;cursor:pointer}
.fvq{width:100%;box-sizing:border-box;background:#10141d;border:1px solid var(--bd);border-radius:11px;padding:10px 12px;color:var(--tx);font-family:Alm,serif;font-size:12.5px;margin-bottom:8px}
.fvpl{overflow-y:auto;flex:1;padding-bottom:14px;-webkit-overflow-scrolling:touch}
.fvrow{display:flex;align-items:center;gap:9px;border-top:1px solid rgba(58,67,88,.5);padding:8px 0}
.fvrow:first-child{border-top:0}
.fvrow img{width:44px;height:62px;flex:0 0 44px;border-radius:7px;object-fit:cover;background:#1b2230}
/* صف الاختيار: كارت الاسم المصمم (np2) لو ظهر مكان صورة فاشلة لازم يفضل بحجم المصغّرة،
   وإلا بياخد حجم الشاشة كلها ويغطّي الاختيار (ده اللي كان بيخلي الاختيار يبان مهنج). */
.fvrow .np2{width:44px;height:62px;flex:0 0 44px;border-radius:7px;overflow:hidden;padding:0;margin:0;display:flex;align-items:center;justify-content:center;background:#1b2230}
.fvrow .np2 b,.fvrow .np2 i,.fvrow .np2 em,.fvrow .np2 .npi2{display:none}
.fvph2{width:44px;height:62px;flex:0 0 44px;border-radius:7px;background:#1b2230}
.fvrow .fvn3{flex:1;min-width:0;font-size:12px;color:var(--tx);line-height:1.6}
.fvrow .fvn3 small{display:block;color:var(--mut);font-size:10px}
.fvrow button{font-family:Alm,serif;font-size:11.5px;font-weight:700;border-radius:9px;padding:7px 11px;cursor:pointer;border:1px solid var(--bd);background:#1b2230;color:var(--tx);flex:0 0 auto}
.fvrow button.on{background:var(--ac);border-color:var(--ac);color:#0d1018}
.fve{font-size:11.5px;color:var(--mut);padding:18px 0;text-align:center}
`;

function injectCSS() {
  if (document.getElementById("czsocial-css")) return;
  const st = document.createElement("style");
  st.id = "czsocial-css";
  st.textContent = CSS;
  document.head.appendChild(st);
}

/* --------------------------------------------------------- local profile */
function profLoadLocal() {
  try {
    const j = JSON.parse(localStorage.getItem(LSK) || "{}");
    if (!j || typeof j !== "object") return;
    if (typeof j.photo === "string" && j.photo.indexOf("data:image/") === 0) PROF.photo = j.photo;
    if (typeof j.av === "number" && j.av >= 0 && j.av < AVN) PROF.av = j.av | 0;
    if (typeof j.nick === "string" && j.nick) { PROF.nick = j.nick; if (!S.nick) S.nick = j.nick; }
    FAVKINDS.forEach(k => {
      const a = j.favs && j.favs[k], seen = {}, o = [];
      if (Array.isArray(a)) a.forEach(x => { if (typeof x === "string" && !seen[x] && o.length < FAVMAX) { seen[x] = 1; o.push(x); } });
      PROF.favs[k] = o;
    });
  } catch (e) {}
}
function profSaveLocal() {
  try { localStorage.setItem(LSK, JSON.stringify(PROF)); return true; } catch (e) { return false; }
}
function profilePayload() {
  const out = { av: PROF.av, favs: {}, u: Date.now() };
  if (PROF.nick) out.nick = PROF.nick;
  FAVKINDS.forEach(k => { out.favs[k] = PROF.favs[k].slice(0, FAVMAX); });
  if (PROF.photo) out.photo = PROF.photo;
  return out;
}
/* b546 (محلي): تزامن المستند العام `profiles/{uid}` — المرحلة الأولى.
   بياخد بس الحقول المنشورة أصلًا النهاردة (اسم/صورة/مفضلة) عن طريق `publicPayload`،
   فمفيش أي احتمال يتحط `lib` أو `watched` في مستند عام. مفيش ترحيل جماعي: المستند بيتعمل
   لما صاحب الحساب يحفظ بروفايله أو يفتح بروفايله بنفسه، والباقي بيفضل زي ما هو. */
async function pubProfileSync() {
  if (!S.user || !S.db || S.gone) return false;
  /* ممنوع نكتب قبل ما البروفايل يتحمّل: الكتابة بقيم فاضية بتعمل «عضو» فوق اسم المستخدم */
  if (!S.profReady && !S.profSaving) return false;
  /* b592: ممنوع نكتب مستند عام بلا اسم — ده اللي كان بيخلي الزوار يشوفوا «عضو».
     b699: الاسم ممكن يكون في S.nick (المستند الخاص) قبل ما يتحمّل PROF — بناخد أي واحد فيهم. */
  const pubNick = String(PROF.nick || S.nick || "").trim().slice(0, 30);
  if (!pubNick) return false;
  try {
    const sdk = await fb();
    const res = await writePublicProfile({
      setDoc: sdk.setDoc, doc: sdk.doc, db: S.db, serverTimestamp: sdk.serverTimestamp
    }, S.user.uid, { nick: pubNick, av: PROF.av, photo: PROF.photo, favs: PROF.favs });
    if (!res.ok) { try { console.warn("pubProfileSync rejected:", res.why) } catch (x) {} }
    return !!res.ok;
  } catch (e) { try { console.warn("pubProfileSync threw:", e && (e.code || e.message)) } catch (x) {} return false }
}
/* إنشاء كسول: لو مفيش مستند عام بنعمله من الحقول المنشورة أصلًا، ولو موجود مابنتلمسش.
   بتتنادى أول دخول (من غير ما المستخدم يعمل أي حاجة) وبعد حفظ البروفايل وبفتح البروفايل نفسه. */
async function pubProfileEnsure() {
  if (!S.user || !S.db || S.gone || !S.profReady) return false;
  const uid = S.user.uid;
  if (S.pubEnsuredUid === uid) return false;
  S.pubEnsuredUid = uid;
  let d = null;
  try {
    const j = await readPublicProfile(function (path) { return fsReq(path, { timeout: FS_T }) }, uid);
    d = (j && j.fields) ? (fsDecFields(j.fields) || {}) : null;
  } catch (e) { return false }
  if (!d) return pubProfileSync();
  /* المستند موجود: بنقارنه بالحقول المنشورة محليًا. لو مختلف (اسم قديم أو مفضلة قديمة)
     بنحدّثه؛ لو مطابق مابنلمسوش. المقارنة بعد تحميل البروفايل، مش قبله. */
  try {
    const want = publicPayload({ nick: String(PROF.nick || S.nick || "").trim(), av: PROF.av, photo: PROF.photo, favs: PROF.favs });
    const wf = want.favs || {}, df = (d.favs && typeof d.favs === "object") ? d.favs : {};
    const same = String(d.nick || "") === want.nick
      && ((typeof d.av === "number" ? d.av : 0) === want.av)
      && String(d.photo || "") === String(want.photo || "")
      && FAVKINDS.every(k => String(df[k] || "") === String(wf[k] || ""));
    if (same) return false;
  } catch (e) {}
  return pubProfileSync();
}
window.czPubProfileSync = pubProfileSync;
window.czPubProfileEnsure = pubProfileEnsure;

/* account write: debounced, merge so nothing else in the document is lost */
function saveProfile(extra) {
  if (S.libIncomplete) return;
  if (!profMayPush()) return;
  if (!profOwner() || profOwner() === "local") profSetOwner(S.user ? S.user.uid : "");
  profSaveLocal();
  if (!S.user || !S.db || S.gone) return;
  clearTimeout(saveT);
  const payload = Object.assign(profilePayload(), extra || {});
  saveT = setTimeout(async () => {
    try {
      await fsSave("users/" + encodeURIComponent(S.user.uid), payload);
      unwiped();
    } catch (e) {
      try {
        if (!S.db) throw e;
        const { doc, setDoc } = await fb();
        await setDoc(doc(S.db, "users", S.user.uid), payload, { merge: true });
        unwiped();
      } catch (e2) {
        toast("مقدرناش نحفظ في حسابك، حاول تاني");
      }
    }
  }, 700);
}

/* ------------------------------------------------------------- firebase */
function fb() {
  if (!fbP) {
    fbP = (async () => {
      const [app, au, fs] = await Promise.all([
        import(FBV + "firebase-app.js"),
        import(FBV + "firebase-auth.js"),
        import(FBV + "firebase-firestore.js")
      ]);
      const a = app.initializeApp(CFG);
      S.au = au.getAuth(a);
      /* RULE (مراجعة): WebChannel streaming بيعلّق في بعض الشبكات/البيئات — long polling بيفضل شغّال */
      try { S.db = fs.initializeFirestore(a, { experimentalForceLongPolling: true }); }
      catch (e) { S.db = fs.getFirestore(a); }
      FB = Object.assign({ app: a }, au, fs);

      /* محلي فقط: ?emu=1 يوصّل الـSDK بمحاكي Firebase (auth 9098 / firestore 8090). */
      try {
        if (/(^|[?&])emu=1(&|$)/.test(location.search)) {
          au.connectAuthEmulator(S.au, "http://127.0.0.1:9098", { disableWarnings: true });
          fs.connectFirestoreEmulator(S.db, "127.0.0.1", 8090);
        }
      } catch (e) {}
      au.onAuthStateChanged(S.au, onUser);
      return FB;
    })().catch(e => { fbP = null; throw e; });
  }
  return fbP;
}


/* ---------------------------------------------------------------------------
   Firestore REST — المسارات المشتركة (تقييمات/إعجابات/فحص الاتصال) مبتعديش
   عن الـSDK خالص: الـWebChannel بتاعه بيعلّق في شبكات كتير. كل حاجة fetch مباشر.
   --------------------------------------------------------------------------- */
const FSR = "https://firestore.googleapis.com/v1/projects/cinemazika/databases/(default)/documents";
const FS_T = 20000;

function fsEnc(v) {
  if (v === null || v === undefined) return { nullValue: null };
  if (typeof v === "number") return Number.isInteger(v) ? { integerValue: String(v) } : { doubleValue: v };
  if (typeof v === "boolean") return { booleanValue: v };
  if (Array.isArray(v)) return { arrayValue: { values: v.map(fsEnc) } };
  if (typeof v === "object") return { mapValue: { fields: fsFields(v) } };
  return { stringValue: String(v) };
}
function fsFields(o) { const f = {}; Object.keys(o).forEach(k => { if (o[k] !== undefined) f[k] = fsEnc(o[k]) }); return f }
function fsDec(v) {
  if (!v || typeof v !== "object") return null;
  if ("stringValue" in v) return v.stringValue;
  if ("integerValue" in v) return Number(v.integerValue);
  if ("doubleValue" in v) return Number(v.doubleValue);
  if ("booleanValue" in v) return !!v.booleanValue;
  if ("timestampValue" in v) return v.timestampValue;
  if ("nullValue" in v) return null;
  if ("arrayValue" in v) return ((v.arrayValue && v.arrayValue.values) || []).map(fsDec);
  if ("mapValue" in v) return fsDecFields((v.mapValue && v.mapValue.fields) || {});
  return null;
}
function fsDecFields(f) { const o = {}; Object.keys(f || {}).forEach(k => { o[k] = fsDec(f[k]) }); return o }

/* b556: مستند المستخدم بيتقرأ في كل تحميل صفحة، ومحتواه تقريبًا ثابت. كاش ١٠ دقايق:
   لو النسخة حديثة بنستخدمها من غير أي قراءة، ولو قديمة بنرسمها فورًا ونحدّثها في الخلفية.
   أي كتابة ناجحة على المستند بتمسح الكاش عشان مايبقاش فيه نسخة قديمة. */
const UDOC_TTL = 60000;   /* RULE (١٥ ديسمبر): كان ١٠ دقايق، فقيمة تقييم قديمة كانت تفضل تظهر بعد الحفظ. دقيقة كفاية للتوفير ومش بتخبّي الرد. */
function udocGet(uid) { try { const j = JSON.parse(localStorage.getItem("cz_udoc_" + uid) || "null"); return (j && j.d && j.t) ? j : null } catch (e) { return null } }
function udocPut(uid, d) { try { localStorage.setItem("cz_udoc_" + uid, JSON.stringify({ t: Date.now(), d: d })) } catch (e) {} }
function udocDrop(uid) { try { localStorage.removeItem("cz_udoc_" + uid) } catch (e) {} }
async function fsTok() {
  if (!S.user) return null;
  try { return await S.user.getIdToken(); } catch (e) { return null }
}
/* RULE (١٥ ديسمبر): لما فايربيز ترجّع 429/حد طلبات، كل محاولة بعدها بتزيد الاستهلاك وبتطوّل
   المشكلة. بنوقف أي طلب ٦٠ ثانية بعد أول 429 وبنرجّع خطأ فوري من غير شبكة. */
let FS_COOL = 0;
window.czFsCool = function () { return Math.max(0, Math.round((FS_COOL - Date.now()) / 1000)) };
/* RULE (٢٧ ديسمبر): بعد 429 الـSDK كمان مايحاولش — قبل كده الرجوع للـSDK كان بيتخطى فترة التهدئة */
function fsCooling() { return !!(FS_COOL && Date.now() < FS_COOL) }
async function fsReq(path, opt) {
  opt = opt || {};
  if (FS_COOL && Date.now() < FS_COOL) { const e = new Error("RESOURCE_EXHAUSTED"); e.status = 429; throw e }
  const ctl = typeof AbortController !== "undefined" ? new AbortController() : null;
  const timer = ctl ? setTimeout(() => ctl.abort(), opt.timeout || FS_T) : 0;
  const headers = { "Content-Type": "application/json" };
  if (opt.auth) {
    const t = await fsTok();
    if (!t) { if (timer) clearTimeout(timer); throw new Error("no-auth") }
    headers.Authorization = "Bearer " + t;
  }
  try {
    const r = await fetch((EMU ? FSR_EMU : FSR) + path, {
      method: opt.method || "GET",
      headers,
      body: opt.body ? JSON.stringify(opt.body) : undefined,
      cache: "no-store",
      signal: ctl ? ctl.signal : undefined
    });
    const j = await r.json().catch(() => null);
    if (!r.ok) {
      const st = (j && j.error && j.error.status) || "";
      /* b476: بعد 429 كنا بنستنى دقيقة واحدة بس ونرجع نضرب القاعدة تاني — كل محاولة بتزوّد المشكلة.
     بقى ١٠ دقايق، والتطبيق بيعرض المتخزن بدل ما يفضل يحاول. */
      if (r.status === 429 || /RESOURCE_EXHAUSTED/i.test(String(st))) FS_COOL = Date.now() + 600000;
      const e = new Error(st || ("http-" + r.status)); e.status = r.status; e.body = j; throw e
    }
    return j;
  } finally { if (timer) clearTimeout(timer) }
}

async function fsRunQuery(collectionId, field, value, lim) {
  const sq = {
    structuredQuery: {
      from: [{ collectionId: collectionId }],
      where: { fieldFilter: { field: { fieldPath: field }, op: "EQUAL", value: fsEnc(value) } },
      /* RULE: بنطلب الحقول اللي بنستخدمها بس — المستند الكامل بيقصّر الاستجابة على الموبايل */
      select: { fields: ["uid", "workId", "kind", "name", "s", "t", "ts"].map(f => ({ fieldPath: f })) },
      limit: lim || 50
    }
  };
  const res = await fsReq(":runQuery", { method: "POST", body: sq });
  const out = [];
  (res || []).forEach(row => {
    if (!row || !row.document) return;
    const id = String(row.document.name || "").split("/").pop();
    out.push(Object.assign({ _id: id }, fsDecFields(row.document.fields || {})));
  });
  return out;
}
/* RULE (المالك، 19 Dec): البحث لازم يلاقي حسابات المستخدمين بالاسم.
   استعلام مدى على حقل الاسم n في profiles — من غير فهرس مركّب (حقل واحد).
   لو القواعد رفضت، بيرجع فاضي بهدوء ومفيش أي رسالة خطأ للمستخدم. */
async function fsQueryNameRange(collectionId, field, q, lim) {
  /* فايرستور بيرجّع المستندات مرتّبة بالحقل مع حد أدنى واحد (>=)، وده كافي:
     المطابقات بالبادئة بتبقى متتالية، فبنقطع أول ما البادئة تختلف.
     (فلترين AND على نفس الحقل بيرفض من غير فهرس مركّب، فمابنستخدموش.) */
  const sq = { structuredQuery: {
    from: [{ collectionId: collectionId }],
    where: { fieldFilter: { field: { fieldPath: field }, op: "GREATER_THAN_OR_EQUAL", value: fsEnc(q) } },
    orderBy: [{ field: { fieldPath: field }, direction: "ASCENDING" }],
    select: { fields: ["nick", "av"].map(f => ({ fieldPath: f })) },
    limit: 40
  } };
  const res = await fsReq(":runQuery", { method: "POST", body: sq });
  const out = [];
  (res || []).forEach(row => {
    if (!row || !row.document) return;
    const f = fsDecFields(row.document.fields || {});
    const nm = String(f.nick || "");
    if (!nm || nm.indexOf(q) !== 0) return;
    const id = String(row.document.name || "").split("/").pop();
    out.push({ _id: id, nick: nm, av: f.av });
  });
  return out.slice(0, lim || 12);
}
async function searchProfiles(q) {
  q = String(q || "").trim();
  if (q.length < 2) return [];
  let out = [];
  try { out = await fsQueryNameRange("profiles", "nick", q, 12) } catch (e) { out = [] }
  if (out.length) return out;
  /* فايرستور مابيعملش بحث جوه النص، فالاسم اللي في النص (مش في الأول) كان مايتلاقاش.
     لو البادئة رجعت فاضي: نقرا صفحة من البروفايلات (٢٠٠) ونفلتر جوه النص. */
  try {
    /* RULE (٢٧ ديسمبر): الصفحة دي = ٢٠٠ قراءة. كانت بتتقري مع كل بحث؛ دلوقتي مرة كل ١٠ دقايق */
    let r = (S._profPage && (Date.now() - S._profPage.t) < 600000) ? S._profPage.r : null;
    if (!r) { r = await fsReq("/profiles?pageSize=200&mask.fieldPaths=nick&mask.fieldPaths=av", {}); S._profPage = { t: Date.now(), r: r }; }
    const rows = [];
    (r.documents || []).forEach(d => {
      const f = fsDecFields(d.fields || {});
      const nm = String(f.nick || "");
      if (!nm || nm.toLowerCase().indexOf(q.toLowerCase()) < 0) return;
      rows.push({ _id: String(d.name || "").split("/").pop(), nick: nm, av: f.av });
    });
    return rows.slice(0, 12);
  } catch (e) { return [] }
}

async function fsSave(path, obj) {
  const mask = Object.keys(obj).filter(k => obj[k] !== undefined).map(k => "updateMask.fieldPaths=" + encodeURIComponent(k)).join("&");
  return fsReq("/" + path + (mask ? "?" + mask : ""), { method: "PATCH", auth: true, body: { fields: fsFields(obj) } });
}
async function fsDel(path) { return fsReq("/" + path, { method: "DELETE", auth: true }) }

/* RULE (١٥ ديسمبر b473، من مراجعة المالك: «خفّف قراءات Firebase»): كل فتحة صفحة عمل كانت
   بتقرا المراجعات من القاعدة (حتى ١٢ مستند) كل مرة، والإعجابات كانت متخزنة ٦ ساعات بس
   المراجعات لأ. دلوقتي المراجعات متخزنة على الجهاز بنفس المدة، وبتتمسح فورًا لما المستخدم
   يكتب أو يمسح مراجعة، فالقراءة بتحصل مرة واحدة كل ٦ ساعات لكل عمل بدل كل فتحة. */
/* b476: المراجعات بتتغيّر ببطء — الكاش ١٢ ساعة بدل ٦، فالقراءات بتقل للنص على نفس الشاشة. */
const RV_TTL = 12 * 3600 * 1000;
function rvCacheGet(workId) {
  try { const o = JSON.parse(localStorage.getItem("cz_rvc_" + workId) || "null"); if (!o || !o.at || Date.now() - o.at > RV_TTL) return null; return o.v } catch (e) { return null }
}
function rvCacheSet(workId, v) { try { localStorage.setItem("cz_rvc_" + workId, JSON.stringify({ at: Date.now(), v: v })) } catch (e) {} }
function rvCacheDrop(workId) { try { if (workId) localStorage.removeItem("cz_rvc_" + workId) } catch (e) {} }

async function listReviews(workId, limit) {
  const c = rvCacheGet(workId);
  if (c) return c;
  /* RULE (١٥ ديسمبر): العرض الأول ٥ مراجعات بس (كان ١٢) — كل مستند راجع = قراءة مفوترة.
     الباقي بييجي بزرار «اعرض كل المراجعات» بـlimit أكبر. */
  try {
    const l = await fsRunQuery("reviews", "workId", workId, limit || 5);
    rvCacheSet(workId, l);
    return l;
  } catch (e) { if (e) S.lastErr = e.status || e.message; return null }
}
async function saveReview(rid, payload) {
  await fsSave("reviews/" + encodeURIComponent(rid), payload);
  try { rvCacheDrop(payload && payload.workId) } catch (e) {}
  return rid;
}
/* RULE (١٤ ديسمبر): حصة قراءات Firestore خلصت (429) لأن كل فتحة صفحة عمل كانت بتقرا
   المراجعات. بقى فيه كاش على الجهاز: نتيجة الفحص ٦ ساعات، وقايمة المراجعات لكل عمل ٦ ساعات. */
/* b476: فحص «المراجعات المشتركة شغالة؟» قراءة واحدة بس، ونتيجته الإيجابية بتفضل ٢٤ ساعة. */
const CZ_PUB_TTL = 24 * 3600 * 1000, CZ_PUB_FALSE_TTL = 30 * 60 * 1000;
function pubCacheGet() {
  try {
    const o = JSON.parse(localStorage.getItem("cz_pub_v1") || "null");
    if (!o || !o.at) return null;
    const ttl = o.v ? CZ_PUB_TTL : CZ_PUB_FALSE_TTL;
    if (Date.now() - o.at > ttl) return null;
    return !!o.v;
  } catch (e) { return null }
}
function pubCacheSet(v) { try { localStorage.setItem("cz_pub_v1", JSON.stringify({ v: !!v, at: Date.now() })) } catch (e) {} }
async function probePublicREST() {
  const c = pubCacheGet();
  if (c !== null) { S.pub = c; return c }
  if (S.pub !== null) return S.pub;
  try {
    await fsReq("/reviews?pageSize=1&mask.fieldPaths=workId", { timeout: FS_T });
    S.pub = true; pubCacheSet(true);
  } catch (e) {
    if (e && (e.status === 403 || e.status === 401)) { S.pub = false; pubCacheSet(false) }
    else { S.lastErr = e && (e.status || e.message); return false } /* timeout/429: مش بنخزّن */
  }
  return S.pub;
}
/* كاش مراجعات كل عمل — ٦ ساعات، وبيمنع قراءة جديدة مع كل فتحة صفحة */
const CZ_RV_TTL = 12 * 3600 * 1000;
window.czRvCache = {
  get: function (id) {
    try {
      const o = JSON.parse(localStorage.getItem("cz_rvc_" + id) || "null");
      if (!o || !o.at || !Array.isArray(o.rows)) return null;
      if (Date.now() - o.at > CZ_RV_TTL) return null;
      return o.rows;
    } catch (e) { return null }
  },
  set: function (id, rows) { try { localStorage.setItem("cz_rvc_" + id, JSON.stringify({ at: Date.now(), rows: rows || [] })) } catch (e) {} },
  clear: function (id) { try { localStorage.removeItem("cz_rvc_" + id) } catch (e) {} }
};

async function onUser(u, isRetry) {
  const prevUid = (S.user && S.user.uid) || "";
  /* عدّاد إعادة قراءة مستند المستخدم بيبدأ من الأول مع أي دخول جديد (مش مع الإعادة نفسها) */
  if (isRetry !== true) { try { S._udRetry = 0 } catch (e) {} }
  /* RULE (١٨ ديسمبر): حساب مختلف بيدخل على نفس الجهاز — بيانات اللي قبله بتتمسح قبل تحميل
     الجديد، عشان مفيش وراثة. (الزائر اللي مالوش حساب ما بيتمسحش.) */
  if (prevUid && u && u.uid !== prevUid) { try { deviceWipePrivate(prevUid) } catch (e) {} }
  /* RULE (b746): terms consent is per account - any user change or sign-out resets it */
  try { if (((u && u.uid) || "") !== ((S.user && S.user.uid) || "")) { S.termsAt = 0; S.termsVer = ""; S.termsUid = "" } } catch (e) {}
  if (S.user && u && S.user.uid !== u.uid) { S.pubEnsuredUid = ""; S.profReady = false; }
  if (!u) { S.pubEnsuredUid = ""; S.profReady = false; }
  S.user = u || null;
  S.libLoaded = false;
  S.libServer = false;
  S.libPullComplete = null;
  S._gateAt = 0;
  if (!u) {
    try { if (window.czListsIdentity) window.czListsIdentity(acctFlag()&&!S.signingOut&&!S.gone?null:"local") } catch (e) {}
    /* فشل استرجاع الجلسة مش زي تسجيل خروج: لو العلامة موجودة والمستخدم ماطلبش خروج،
       بنقول «تعذر تحميل حسابك» مع إعادة محاولة — عمرها ما تقول «سجّل دخولك». */
    if (acctFlag() && !S.signingOut && !S.gone && !(S.authTries > 0)) {
      S.auth = "error"; renderAcct(); profRender(); return;
    }
    /* RULE (١٥ ديسمبر): العلامة ما تتشالش هنا. قبل كده، بعد محاولة إعادة واحدة، أي رد فاضي
       من فايربيز كان بيمسح العلامة فصفحة «حسابي» ترجع تقول «سجّل دخولك» لمستخدم **داخل
       بالفعل** — وده بالظبط الشكوى. العلامة بتتشال بس لما المستخدم يدوس خروج بنفسه. */
    if (acctFlag() && !S.signingOut && !S.gone) { S.auth = "error"; renderAcct(); profRender(); return }
    S.auth = "out";
    S.nick = "";
    /* RULE (١٨ ديسمبر): الخروج الحقيقي بيمسح بيانات الجهاز (مش فشل استرجاع الجلسة). */
    if (prevUid && (S.signingOut || S.gone)) { try { deviceWipePrivate(prevUid) } catch (e) {} }
    try { localStorage.removeItem(LSK_ON); } catch (e) {}
    profLoadLocal();
    renderAcct();
    profRender();
    refreshReviews();
    return;
  }
  S.auth = "in"; S.authTries = 0;
  S.libIncomplete = false;
  try { if (window.czPaintWatched) window.czPaintWatched() } catch (e) {}
  try { localStorage.setItem(LSK_ON, "1"); } catch (e) {}
  /* RULE (مراجعة): شريط «مكتبتك على الجهاز بس» كان بيفضل ظاهر بعد تسجيل الدخول — بيتشال هنا */
  try { const _sb = document.getElementById("czSignBar"); if (_sb) _sb.remove(); } catch (e) {}
  S.gone = false; S.delAsk = false;
  try {
    if (wasWiped(u.uid)) { if (window.czListsIdentity) window.czListsIdentity(null); }
    else if (window.czListsPull) window.czListsPull(u.uid);
  } catch (e) {}
  /* RULE (١٥ ديسمبر b472، من قراءة الكونسول): `d` كان معرّف بـlet **جوه** الـtry، والسطور اللي
     بعد الـtry (applyLibMap و czApplyRemote) بتقراه — فكان بيرمي ReferenceError: d is not defined
     والـcatch بيلقطه، يعني مكتبة الحساب عمرها ما كانت بتتطبّق على الجهاز، وكل اللي بعد السطر ده
     في onUser (libLoaded + إعادة رسم «حسابي») كان بيتخطّى. التعريف بقى قبل الـtry. */
  let d = null, dOK = false;
  try {
    const _uc = udocGet(u.uid);
    let _fromCache = false;
    if (_uc && (Date.now() - _uc.t) < UDOC_TTL) { d = _uc.d; dOK = true; _fromCache = true }
    else if (_uc) {
      /* قديمة: بنرسمها فورًا من غير انتظار، والتحديث بيمشي في الخلفية للتحميل الجاي */
      d = _uc.d; dOK = true; _fromCache = true;
      (async () => {
        try {
          const j2 = await fsReq("/users/" + encodeURIComponent(u.uid), { auth: true });
          if (j2 && j2.fields) udocPut(u.uid, fsDecFields(j2.fields) || {});
        } catch (e2) {}
      })();
    }
    if (!_fromCache) {
      try {
        const j = await fsReq("/users/" + encodeURIComponent(u.uid), { auth: true });
        if (j && (j.fields || j.name)) { d = j.fields ? fsDecFields(j.fields) : {}; dOK = true }
      } catch (e0) { d = null; }
      if (!dOK && !fsCooling()) {
        try {
          const { doc, getDoc } = await fb();
          const snap = await getDoc(doc(S.db, "users", u.uid));
          d = snap.exists() ? snap.data() : {}; dOK = true;
        } catch (e1) { dOK = false }
      }
      if (dOK && d) udocPut(u.uid, d);
    }
    /* RULE (١٥ ديسمبر b477، من مراجعة المالك): قراءة فاشلة (429/شبكة) **مش** معناها إن
       الحساب فاضي. قبل كده كان التطبيق يكمل ببيانات فاضية فيمسح المحلي ويرسم صفر ويكتب
       فوق السيرفر — يعني المستخدم يفقد مكتبته من مجرد فتح التطبيق والكوتة مشدودة.
       دلوقتي: مفيش أي كتابة ولا مسح، والحالة بتتعلّم libIncomplete والشاشة تقول
       «مقدرناش نحمّل مكتبتك». */
    if (S.user !== u) return;
    if (!dOK) {
      /* RULE (١٧ ديسمبر b761، بلاغ QA: المكتبة مش بتتحمّل على deep link في جلسة جديدة):
         فشل قراءة مستند المستخدم كان بيسيب الأزرار على «…» للأبد. بقى فيه إعادتين
         تلقائيتين قصيرتين، والبوابة (watchedGate) بتفكّ الانتظار بعد ١٥ ثانية. */
      S.libIncomplete = true; S.libLoaded = false;
      renderAcct(); profRender();
      /* RULE (٢٧ ديسمبر): العدّاد كان بيتنقص قبل كل إعادة فعمره ما وصل ٢ — يعني إعادة كل ٢٫٥
         ثانية للأبد (ومعاها سحب القوايم كل مرة). دلوقتي إعادتين بالظبط: ٢٫٥ ثم ٥ ثواني وبس. */
      try {
        S._udRetry = (S._udRetry || 0) + 1;
        const _wait = (window.CZLibCache && window.CZLibCache.udocRetryDelay) ? window.CZLibCache.udocRetryDelay(S._udRetry) : (S._udRetry <= 2 ? 2500 * S._udRetry : -1);
        if (_wait > 0 && !fsCooling()) setTimeout(function () { try { if (S.user === u) onUser(u, true) } catch (e) {} }, _wait);
      } catch (e) {}
      return;
    }
    try { S._udRetry = 0 } catch (e) {}
    S.libIncomplete = false; S.libTooBig = false;
  try { profReset() } catch (e) {}
    /* بروفايل جهاز من حساب تاني مش بيتخلط ومش بيترفع */
    if (profOwner() && profOwner() !== u.uid && profOwner() !== "local") profReset();
    profSetOwner(u.uid);
    S.nick = String(d.nick || "").slice(0, 30);
    /* أول دخول: بعد ما البروفايل اتحمّل (مش بمؤقت) بنضمن المستند العام من غير أي تدخل
       من المستخدم. لو فشل، حفظ البروفايل أو فتح البروفايل نفسه بيعيد المحاولة. */
    const rem = d.favs || {};
    let missing = false;
    FAVKINDS.forEach(k => {
      const r = (Array.isArray(rem[k]) ? rem[k] : []).filter(x => typeof x === "string").slice(0, FAVMAX);
      if (r.length) PROF.favs[k] = r;
      else if (PROF.favs[k].length) missing = true;
    });
    if (d.photo) PROF.photo = d.photo;
    if (typeof d.av === "number" && d.av >= 0 && d.av < AVN) PROF.av = d.av;
    /* الحجب والموافقة على القواعد من الحساب — بيكتبوا محلي بدون ما يبعتوا للسيرفر تاني */
    try {
      const bl = Array.isArray(d.blocked) ? d.blocked.filter(x => typeof x === "string") : [];
      /* RULE (b760): القايمة المحلية للـuid الحالي بتتطابق مع مستند حسابه — مفيش وراثة من حساب تاني */
      const fresh = {};
      bl.forEach(u2 => { fresh[u2] = { n: "", t: Date.now() }; });
      try { localStorage.setItem(blkKey(), JSON.stringify(fresh)); } catch (e) {}
      if (d.termsAt) { S.termsAt = +d.termsAt || 0; S.termsUid = (S.user && S.user.uid) || ""; }
      if (d.termsVer) S.termsVer = String(d.termsVer);
    } catch (e) {}
    profSaveLocal();
    /* أول دخول: بعد ما الاسم والصورة والمفضلة اتحمّلوا كلهم بنضمن المستند العام من غير أي
       تدخل من المستخدم. التنفيذ قبل التحميل كان بيكتب «عضو» فوق الاسم المحفوظ. */
    S.profReady = true;
    try { pubProfileEnsure() } catch (e) {}
    if (missing && !wasWiped(u.uid)) saveProfile({});
  } catch (e) {}
  /* RULE (١٥ ديسمبر): المكتبة بقت جوه مستند المستخدم (`lib`) اللي بنقراه أصلًا للبروفايل —
     يعني **صفر قراءة إضافية**. السحب القديم (٣٠٠ مستند) بقى مرة واحدة بس لو `lib` مش موجود. */
  /* RULE (b474): الترتيب بالحرف — السيرفر عنده مكتبة؟ نزّلها وخلاص ومفيش رفع للمحلي.
     السيرفر فاضي والمحلي بتاع نفس الحساب أو "local"؟ ارفعه مرة واحدة.
     السيرفر فاضي والمحلي بتاع حساب تاني؟ مفيش رفع، والافتراضي إنه يبدأ فاضي. */
  const _own = libOwner(), _mine = (_own === S.user.uid), _srvLib = !!(d && d.lib && typeof d.lib === "object" && Object.keys(d.lib).length);
  S.libOther = false;
  /* b481: حساب اتمسح قبل كده ممنوع يستقبل نسخة محلية تانية — دي كانت بترجّع البيانات */
  if (wasWiped(u.uid) && !_srvLib) {
    libWipeLocal(); libSetOwner(u.uid); profReset();
  }
  if (_srvLib) {
    if (!_mine) libWipeLocal();
    libSetOwner(S.user.uid);
    try { applyLibMap(d.lib); S.libServer = true; S.libLoaded = true; try { if (typeof window.paintAllQA === "function") window.paintAllQA() } catch (e) {} try { if (typeof window.libRender === "function") window.libRender() } catch (e) {} try { czFavRender() } catch (e) {} } catch (e) {}
    /* RULE (مفضلات): المفضلات اللي على السيرفر من غير سجل في المكتبة بترجع للجهاز الأول،
       وبعدين المرآة بتتبني من الجهاز — كده مفضلة من جهاز تاني ماتتمسحش عند أول تغيير هنا. */
    restoreServerFavs(d.lib, d.favs);
    /* RULE (مفضلات): تغييرات الجهاز اللي اتعملت والمكتبة لسه مش محمّلة (أو اتفشلت) بتترفع دلوقتي */
    S.libRemote = d.lib;
    pushNewer(d.lib);
  } else if (libHasData() && _own && _own !== "local" && !_mine) {
    libWipeLocal(); libSetOwner(S.user.uid); S.libOther = true;
  } else {
    libSetOwner(S.user.uid);
  }
  if (window.czApplyRemote && !_srvLib && !S.libOther) {
    let map = null;
    /* RULE (٢٧ ديسمبر، القراءات): السحب القديم كان بيتكرر في كل فتحة (N قراءة لمكتبة فيها N
       عنصر). users/{uid}/items مابقاش بيتكتب فيه، فبنستخدم نسخة الجهاز (أسبوع) بعد قراءة
       واحدة تتأكد إن المجموعة لسه موجودة. أي فشل في الكاش = السحب الكامل زي الأول. */
    const LC = window.CZLibCache || null;
    let _lrec = null, _fromLC = false;
    try { if (LC) _lrec = LC.pickUsable(await LC.load(u.uid), u.uid, Date.now()); } catch (e) { _lrec = null }
    if (S.user !== u) return;
    if (_lrec) {
      let _ok = true;
      if (LC.needsProbe(_lrec)) {
        try {
          const jp = await fsReq("/users/" + encodeURIComponent(u.uid) + "/items?pageSize=1&mask.fieldPaths=u", { auth: true });
          if (!(jp && jp.documents && jp.documents.length)) _ok = false;   /* المجموعة اتمسحت: نسحب من جديد */
        } catch (e) { /* فشل شبكة/429: نسخة الجهاز أحسن من «مقدرناش نحمّل» */ }
      }
      if (S.user !== u) return;
      if (_ok) {
        map = Object.assign({}, _lrec.map);
        S.libPullComplete = _lrec.complete ? true : false;
        S.libTooBig = !!_lrec.tooBig;
        _fromLC = true;
      } else { _lrec = null; try { LC.clear() } catch (e) {} }
    }
    if (!_fromLC) {
    /* RULE (مراجعة): قراءة المكتبة من السيرفر بقت على REST كمان (الـSDK كان بيفشل في الصامت
       فالعدّادات كانت بتفضل صفر على أي جهاز تاني). لو REST فشل بنرجع للـSDK. */
    try {
      /* RULE (b491، من مراجعة المالك): القراءة كانت بتاخد **أول ٣٠٠ مستند بس** وبتتجاهل
         nextPageToken — فمستخدم عنده ٥٠٠ عنصر كان يشوف جزء مكتبته. بقت تكمّل على صفحات
         لحد ما تخلص (بحد أقصى ٢٠ صفحة = ٦٠٠٠ عنصر أمان)، والنتيجة بتحمل علامة «كاملة». */
      map = {};
      let token = null, pages = 0, complete = false;
      do {
        const j = await fsReq("/users/" + encodeURIComponent(u.uid) + "/items?pageSize=300" + (token ? ("&pageToken=" + encodeURIComponent(token)) : ""), { auth: true });
        ((j && j.documents) || []).forEach(d => {
          const id = String(d.name || "").split("/").pop();
          if (id) map[id] = fsDecFields(d.fields || {});
        });
        token = (j && j.nextPageToken) || null;
        pages++;
      } while (token && pages < 20);
      complete = !token;
      S.libPullComplete = complete;
      S.libTooBig = (pages >= 20 && !!token);
    } catch (e) { map = null; }
    if (!map && !fsCooling()) {
      try {
        const { collection, getDocs } = await fb();
        const its = await getDocs(collection(S.db, "users", u.uid, "items"));
        map = {};
        its.forEach(x => { map[x.id] = x.data() || {}; });
      } catch (e) { map = null; }
    }
    if (map && LC && S.user === u) {
      try { _lrec = LC.makeRecord(u.uid, map, S.libPullComplete !== false, S.libTooBig, Date.now()); LC.save(_lrec); } catch (e) { _lrec = null }
    }
    }
    /* b477/b491: لو السحب لسه مقطوع (توكن متبقي) ممنوع نكتبه على السيرفر أو نعتبره المكتبة
       الكاملة. لو اكتمل (nextPageToken خلص) يبقى مكتبة كاملة عادي. */
    if (S.user !== u) return;
    if (!map) {
      S.libIncomplete = true; S.libLoaded = false;
      renderAcct(); profRender();
      return;
    }
    if (S.libPullComplete === false) {
      S.libIncomplete = true;
      try { window.czApplyRemote(map) } catch (e) {}
      S.libServer = true;
      S.libLoaded = true;
      try { if (typeof window.paintAllQA === "function") window.paintAllQA() } catch (e) {}
      renderAcct(); profRender();
      return;
    }
    if (map) {
      try { window.czApplyRemote(map); } catch (e) {}
      S.libServer = true;
      S.libLoaded = true;
      /* هجرة لمرة واحدة: بعد السحب القديم بنكتب المكتبة كلها في المستند، فالفتحات الجاية
         بتقرا مستند واحد بس. */
      /* RULE (٢٧ ديسمبر): لو الهجرة فشلت قبل كده بخطأ دايم (مكتبة أكبر من حد المستند) مانعيدش
         كل فتحة؛ وغير كده مرة كل ٦ ساعات بالكتير. النتيجة بتتسجل في كاش الجهاز. */
      if (!LC || !_fromLC || LC.shouldRetryMigration(_lrec, Date.now())) try {
        const all = {};
        for (const id in map) { const it = map[id] || {}; const ts = (typeof it.ts === "number") ? it.ts : (it.u || 0); all[id] = Object.assign({}, itemPayload(id), { ts: ts, u: (typeof it.u === "number") ? it.u : ts }) }
        if (Object.keys(all).length) {
          try { if (_lrec) _lrec.migAt = Date.now(); } catch (e) {}
          try {
            await fsSave("users/" + encodeURIComponent(u.uid), { lib: all });
            if (_lrec) _lrec.migFail = 0;
          } catch (e) { if (_lrec) _lrec.migFail = +(e && e.status) || 1; }
          try { if (LC && _lrec && S.user === u) LC.save(_lrec); } catch (e) {}
        }
      } catch (e) {}
      restoreServerFavs(map, d && d.favs);
      S.libRemote = map;
      try { await pushNewer(map); } catch (e) {}
      /* RULE (مراجعة): زرار «★ قيّم» والعدّادات ورف المفضلة لازم يعيدوا الرسم بعد ما
         المكتبة توصل من السيرفر — الرف كان بيرسم وهو فاضي وبيفضل فاضي والعدّاد بيعدّ. */
      try { if (typeof window.paintAllQA === "function") window.paintAllQA(); } catch (e) {}
      try { if (typeof window.libRender === "function") window.libRender(); } catch (e) {}
      try { czFavRender(); } catch (e) {}
    }
  }
  /* RULE (١٥ ديسمبر، من جولة المالك): بعد مسح الكاش، المستخدم المسجّل كان يشوف «سجّل دخولك»
     وعدّادات صفر وهو داخل بالفعل. الحالة بقت صريحة: لحد ما مكتبته تتحل، الشاشة بتقول
     «بنجيب بياناتك» مش صفر — والقراءة لو فشلت بتتحول لحالة خطأ مع إعادة محاولة. */
  S.libLoaded = true;
  try { if (typeof window.libRender === "function") window.libRender(); } catch (e) {}
  renderAcct();
  profRender();
  refreshReviews();
  modRender();
}

async function probePublic() { return probePublicREST() }

/* ---------------------------------------------------------------- account */
function acctErrText(e) {
  const c = (e && e.code) || "";
  const m = {
    "auth/invalid-email": "البريد الإلكتروني غير صحيح.",
    "auth/missing-password": "اكتب كلمة السر.",
    "auth/weak-password": "كلمة السر ضعيفة، استخدم 6 أحرف على الأقل.",
    "auth/email-already-in-use": "البريد ده مسجل بالفعل، جرّب تسجيل الدخول.",
    "auth/invalid-credential": "البريد أو كلمة السر مش صح. لو كنت مسحت حسابك قبل كده، اعمل حساب جديد.",
    "auth/wrong-password": "البريد أو كلمة السر مش صح. لو كنت مسحت حسابك قبل كده، اعمل حساب جديد.",
    "auth/user-not-found": "البريد أو كلمة السر مش صح. لو كنت مسحت حسابك قبل كده، اعمل حساب جديد.",
    "auth/too-many-requests": "محاولات كتير، استنى شوية وجرّب تاني.",
    "auth/network-request-failed": "مفيش اتصال بالإنترنت.",
    "auth/popup-closed-by-user": "اتقفلت نافذة جوجل قبل ما تخلص.",
    "auth/cancelled-popup-request": "اتقفلت نافذة جوجل قبل ما تخلص.",
    "auth/operation-not-allowed": "الدخول بجوجل مش متفعّل في المشروع.",
    "auth/unauthorized-domain": "الدومين ده مش مسموح في إعدادات الحساب.",
    "auth/admin-restricted-operation": "الدخول ده مقفول في إعدادات المشروع."
  };
  return m[c] || "حصلت مشكلة، جرّب تاني.";
}


/* زر مسح البيانات: آخر حاجة في صفحة حسابي، وبتأكيد قبل التنفيذ */
function renderDel() {
  const host = $("#czDel");
  if (!host) return;
  if (!S.user) { host.innerHTML = ""; return; }
  let h = '<div class="delz"><div class="dzh">امسح بياناتي</div><p class="ln">هيمسح نهائيًا: مراجعاتك، والصور اللي رفعتها، وبلاغاتك، وإعجاباتك، واسمك وصورتك ومفضلتك من السيرفر، وحسابك نفسه (البريد). مفيش رجوع بعد التأكيد.</p>';
  if (S.delAsk) {
    /* b479: نقول للمستخدم قبل ما يدوس إن الحساب نفسه (البريد) ممكن يحتاج دورة تانية */
    h += '<div class="ln" style="margin-top:6px">هنسألك كلمة السر عشان نمسح الحساب نهائيًا (مش بنقدر نمسح حساب من غير ما نتأكد إنه بتاعك).</div>';
    h += '<label for="czDelPass">كلمة السر</label><input id="czDelPass" type="password" dir="ltr" autocomplete="current-password" placeholder="كلمة سر حسابك">';
    /* b691: رسالة فشل كلمة السر بتترسم تحت الفيلد نفسه. قبل كده كانت بتروح لكارت الحساب
       فوق خالص (برّه الشاشة) والفيلد بيترسم من جديد فاضي، فالمستخدم ماكانش يعرف حصل إيه. */
    if (S.delErr) h += '<div class="err" id="czDelErr" role="alert">' + ea(S.delErr) + '</div>';
    h += '<div class="drow"><button class="dbtn go" id="czDelGo">أيوة، امسح كل حاجة</button><button class="dbtn no" id="czDelNo">لا، خلاص</button></div>';
  } else {
    h += '<button class="dbtn" id="czDelAsk">امسح بياناتي</button>';
  }
  h += '<p class="ln">الخطوات بالتفصيل، وإيه اللي بيتمسح وإيه اللي بيفضل، وطريقة الطلب لو مش قادر تدخل حسابك: <a href="delete-account.html" target="_blank" rel="noopener">صفحة حذف الحساب</a>.</p>';
  h += '</div>';
  host.innerHTML = h;
  /* b484: الهاندلر كان على الحاوية #czDel (ونفس الـid كان على الزرار جواها)، فأي كليك جوه
     الكارت كان بيعيد الرسم وبيبلع الكليك على «أيوة». بقى على الزرار نفسه. */
  const ask = $("#czDelAsk");
  if (ask) ask.onclick = () => { S.delAsk = true; S.err = ""; S.msg = ""; S.delErr = ""; renderDel(); renderAcct(); };
  const delNo = $("#czDelNo");
  if (delNo) delNo.onclick = () => { S.delAsk = false; S.delErr = ""; renderDel(); };
  const delGo = $("#czDelGo");
  if (delGo) delGo.onclick = () => deleteMyData();
}

/* ---- library sync: every change is written to users/{uid}/items/{workId} ---- */
let SYNCSTATE = "idle";
let ITEMD = {};
function syncLabel() {
  if (!S.user) return "مكتبتك على الجهاز بس";
  if (S.libIncomplete) return "تعذّر تحميل المكتبة";
  if (!S.libLoaded) return "بنحمّل مكتبتك…";
  if (S.syncHeld && SYNCSTATE !== "pending") return "محفوظة على الجهاز بس، هترفع لما الاتصال يرجع";
  if (SYNCSTATE === "error") return "تعذّرت المزامنة، محفوظة على الجهاز";
  if (SYNCSTATE === "pending") return "بيزامن…";
  /* RULE (مراجعة): داخل بحساب؟ مفيش «على الجهاز بس» — ده كان بيظهر جنب «محفوظة في حسابك» */
  return "متزامن مع حسابك";
}
function syncState(s) {
  SYNCSTATE = s;
  try { const e = document.getElementById("czSync"); if (e) e.textContent = syncLabel(); } catch (x) {}
}
function itemPayload(id) {
  const U = window.UST || {};
  const r = U[id] || {};
  const s = (typeof r.r === "number" && r.r > 0) ? r.r : 0;
  const t = (typeof r.rv === "string" && r.rv) ? r.rv : ((typeof r.t === "string") ? r.t : "");
  const stamp = (typeof r.ts === "number") ? r.ts : Date.now();
  /* RULE (١٥ ديسمبر): التقييم ليه ختمه هو (rts) — الدمج مع السيرفر بيقارن بيه، عشان قيمة قديمة
     من السيرفر ماتقلبش ★٥ لـ٠ على الجهاز. */
  const rts = (typeof r.rts === "number") ? r.rts : 0;
  const rr = (s || t || rts) ? { s: s, t: t, d: (rts || stamp) } : null;
  const w = r.w ? stamp : null;
  /* كل مفاتيح سجل العمل بتتزامن: التقييم، شاهدته، القوائم، المخفي، موضع التشغيل، عدد السماع */
  return {
    r: rr, w: w, l: !!r.l, h: !!r.h,
    p: (typeof r.p === "number") ? r.p : 0,
    ls: (typeof r.ls === "number") ? r.ls : 0,
    c: (typeof r.c === "number") ? r.c : 0,
    ts: stamp, u: Date.now()
  };
}
/* RULE (١٥ ديسمبر): المكتبة بقت في **مستند واحد** (`users/{uid}.lib`) بدل مستند لكل عمل.
   السبب: سحب المكتبة كان `items?pageSize=300` = حتى ٣٠١ قراءة في كل فتحة تطبيق، وده لوحده
   كان بيوصل بنا لحد فايربيز اليومي. الكتابة بتحدّث مفتاح واحد بس (`lib.<id>`) بـupdateMask
   فمش بنكتب المستند كله كل مرة. */
/* RULE (١٥ ديسمبر): «مجتمع» و«الإشعارات» كانوا بيقروا نفس الفيد مرتين في الجلسة. كاش ٦٠ ثانية. */
/* b476: فيد «مجتمع»/«الإشعارات» كان بيُقرا كل دقيقة (٢٠ مستند لكل مرة). بقى ١٠ دقايق. */
const POSTS_TTL = 10 * 60 * 1000;
let POSTS_C = { at: 0, n: 0, j: null };
window.czPosts = async function (n, opt) {
  const want = Math.max(n || 20, 20);
  if (POSTS_C.j && Date.now() - POSTS_C.at < POSTS_TTL && POSTS_C.n >= want) return POSTS_C.j;
  const j = await fsReq("/posts?pageSize=" + want, opt || { auth: false });
  POSTS_C = { at: Date.now(), n: want, j: j };
  return j;
};

window.czCloudPushNow = async function (id) {
  if (!S.user) { syncState("local"); return false; }
  /* b474: مفيش رفع على حساب مش مالك المكتبة المحلية */
  if (!libMayPush()) { syncState("local"); return false; }
  const payload = itemPayload(id);
  try {
    await fsPatchLib(String(id), payload);
    return true;
  } catch (e) {
    if (!S.db) throw e;
    const { doc, setDoc } = await fb();
    await setDoc(doc(S.db, "users", S.user.uid), { lib: { [String(id)]: payload } }, { merge: true });
    return true;
  }
};
async function fsPatchLib(id, payload) {
  const body = { fields: fsFields({ lib: { [id]: payload } }) };
  const mask = "?updateMask.fieldPaths=" + encodeURIComponent("lib." + id);
  return fsReq("/users/" + encodeURIComponent(S.user.uid) + mask, { method: "PATCH", auth: true, body });
}
/* دمج مكتبة السيرفر في المكتبة المحلية — الأحدث يكسب لكل عمل */
function applyLibMap(map) {
  const U = window.UST || {};
  let n = 0;
  for (const id in map) {
    if (!Object.prototype.hasOwnProperty.call(map, id)) continue;
    const it = map[id] || {};
    const u = (typeof it.u === "number") ? it.u : 0;
    const c = U[id] || {};
    const cts = (typeof c.ts === "number") ? c.ts : 0;
    if (cts > u) continue;
    const rr = it.r || null;
    const rd = (rr && typeof rr.d === "number") ? rr.d : u;
    const cr = (typeof c.r === "number") ? c.r : 0, crts = (typeof c.rts === "number") ? c.rts : 0;
    let nr = cr, nrts = crts;
    if (rr && typeof rr.s === "number" && rd > crts) { nr = rr.s; nrts = rd }
    const nx = { r: nr, l: !!(it.l || c.l), w: !!(it.w || c.w), h: !!(it.h || c.h), ts: Math.max(cts, u) };
    if (nrts) nx.rts = nrts;
    if (rr && rr.t) { nx.rv = rr.t; nx.t = rr.t }
    if (typeof it.p === "number" && it.p) nx.p = it.p;
    if (typeof it.ls === "number" && it.ls) nx.ls = it.ls;
    if (typeof it.c === "number" && it.c) nx.c = it.c;
    if (!nx.r && !nx.l && !nx.w && !nx.h && !nx.ls && !nx.c) continue;
    U[id] = nx; n++;
  }
  try { if (n) localStorage.setItem("cz_user_v1", JSON.stringify(U)) } catch (e) {}
  return n;
}
window.czApplyLibMap = applyLibMap;
window.czCloudPush = function (id) {
  if (!S.user || !S.db) { syncState("local"); return; }
  /* RULE (مفضلات): المكتبة لسه مش محمّلة؟ التغيير بيتعلّم «محفوظ على الجهاز» ويترفع أول ما تتحمّل
     (pushNewer بيقارن كل العناصر المحلية بالسيرفر). قبل كده كان بيتسكت وضاع. */
  if (!libMayPush()) { S.syncHeld = true; syncState("local"); return; }
  const uid = S.user.uid;
  syncState("pending");
  clearTimeout(ITEMD[id]);
  ITEMD[id] = setTimeout(async function () {
    delete ITEMD[id];
    if (!S.user || S.user.uid !== uid) return;
    try { if (await window.czCloudPushNow(id)) syncState("synced"); }
    catch (e) { syncState("error"); libRetrySchedule(); }
  }, 1200);
};
/* إعادة محاولة الرفع: تأخير بيتضاعف (4 ث، 8، 16…) ومحدود بـ٥ محاولات، ومن غير حلقة لا نهائية */
let LIB_RETRY_T = null;
function libRetrySchedule() {
  if (!S.user) return;
  S.libRetry = (S.libRetry || 0) + 1;
  if (S.libRetry > 5) return;
  const delay = (window.CZFavSync && window.CZFavSync.retryDelayMs)
    ? window.CZFavSync.retryDelayMs(S.libRetry - 1, 4000, 120000)
    : 4000 * S.libRetry;
  clearTimeout(LIB_RETRY_T);
  LIB_RETRY_T = setTimeout(function () {
    LIB_RETRY_T = null;
    if (S.user && S.libRemote && libMayPush()) pushNewer(S.libRemote);
  }, delay);
}
/* مفضلات السيرفر اللي ملهاش سجل في المكتبة ترجع للجهاز (من غير ما تتعمل مسح لأي حاجة تانية) */
function restoreServerFavs(lib, favs) {
  try {
    if (!window.CZFavSync || !favs) return;
    const r = window.CZFavSync.planServerRestore(favStoreGet(), lib || {}, favs, Date.now());
    if (r.restored.length) { favStoreSet(r.store); if (typeof czFavRender === "function") czFavRender(); }
    favsMirrorFromStore();
  } catch (e) {}
}
async function pushNewer(map) {
  if (!libMayPush()) return;
  const uid = S.user.uid;
  /* rem: نسخة من خريطة السيرفر بتتحدّث مع كل عنصر اترفع، عشان الدفعات الجاية والمحاولات
     مايعيدوش رفع اللي اتعمل خلاص */
  const rem = Object.assign({}, map || {});
  S.libRemote = rem;
  try {
    const U = window.UST || {};
    let picked;
    if (window.CZFavSync && window.CZFavSync.selectNewer) picked = window.CZFavSync.selectNewer(U, rem, 200);
    else {
      const ids = Object.keys(U).filter(function (id) { const lts = (typeof (U[id] || {}).ts === "number") ? U[id].ts : 0; const ru = (typeof ((rem[id] || {}).u) === "number") ? rem[id].u : 0; return lts > ru; });
      picked = { ids: ids.slice(0, 200), more: Math.max(0, ids.length - 200) };
    }
    let n = 0, failed = 0;
    for (const id of picked.ids) {
      if (!S.user || S.user.uid !== uid) return;
      const lts = (typeof (U[id] || {}).ts === "number") ? U[id].ts : 0;
      /* RULE (مراجعة): فشل عنصر واحد مايوقفش رفع الباقي */
      try { await window.czCloudPushNow(id); rem[id] = Object.assign({}, rem[id] || {}, { u: lts }); n++; }
      catch (e) { failed++; }
    }
    if (failed) { syncState("error"); libRetrySchedule(); }
    else {
      S.libRetry = 0; S.syncHeld = false;
      if (n) syncState("synced");
      if (picked.more > 0 && S.user && S.user.uid === uid) pushNewer(rem);
    }
  } catch (e) {}
}
window.czPushNewer = pushNewer;
window.czItemPayload = itemPayload;

/* بلاغات الغلط: أي حد يقدر يبعت بلاغ، والقراءة مقفولة على العميل */
window.czReport = async function (p) {
  const { collection, addDoc, serverTimestamp } = await fb();
  await addDoc(collection(S.db, "reports"), {
    type: p.type || "تاني",
    workId: String(p.workId || ""),
    title: String(p.title || ""),
    year: String(p.year || ""),
    text: String(p.text || "").slice(0, 600),
    targetUid: String(p.targetUid || ""),
    reviewId: String(p.reviewId || ""),
    uid: (S.user && S.user.uid) || null,
    timestamp: serverTimestamp(),
    status: "new"
  });
  return true;
};
/* هل فيه مستخدم داخل؟ فورم البلاغ في index.html بيسأل قبل ما يفتح */
window.czSignedIn = function () { return !!(S.user && S.user.uid); };
window.czSyncState = syncState;

/* RULE (١٥ ديسمبر): الصفحة مالهاش حالة تحميل ولا حالة خطأ — أي فشل في قراءة الحساب
   (زي 429 من فايرستور) كان بينزل على شكل «مش مسجل دخول» والمستخدم يفتكر إن مكتبته ضاعت.
   الحالة بقت صريحة: pending (بيتحمّل) / in / out / error، والعلامة cz_acct_on هي اللي بتحكم. */
function acctFlag() { try { return localStorage.getItem(LSK_ON) === "1" } catch (e) { return false } }
/* خروج صريح من حالة الخطأ: بيمسح العلامة وبيرجّع فورم الدخول — الطريق الوحيد المسموح
   إنه يشيل العلامة من غير ما المستخدم يدوس «تسجيل الخروج» في الحالة العادية. */
function acctSignOut() {
  S.signingOut = true;
  var _outUid = (S.user && S.user.uid) || "";
  try { localStorage.removeItem(LSK_ON); } catch (e) {}
  /* b474: المكتبة المحلية تتشال عند الخروج (محفوظة على السيرفر تحت صاحبها) والملك يرجع فاضي،
     فاللي يدخل بعد كده مايشوفهاش. */
  try { libWipeLocal(); libSetOwner(""); S.libOther = false } catch (e) {}
  try { if (window.czListsIdentity) window.czListsIdentity("local") } catch (e) {}
  S.libIncomplete = false;
  S.user = null; S.nick = ""; S.pubEnsuredUid = ""; S.profReady = false; S.auth = "out"; S.authTries = 0;
  S.termsAt = 0; S.termsVer = ""; S.termsUid = "";
  try { localStorage.removeItem(BLKKEY + ":" + (_outUid || "guest")); } catch (e) {}
  try { if (S.au) fb().then(function (au) { return au.signOut(S.au) }).catch(function () {}) } catch (e) {}
  setTimeout(function () { S.signingOut = false }, 1200);
  renderAcct(); profRender();
}
function acctRetry() {
  /* b558: الزرار كان بينادي fb() وهي متخزنة من أول تحميل، فمفيش أي إعادة محاولة حقيقية —
     الحالة كانت تفضل error لحد ما المستخدم يعمل تحديث كامل بنفسه. دلوقتي: بنصفّر الكولداون
     والـpromise، بنعيد تهيئة Firebase، وبنعيد تشغيل onUser على المستخدم الحالي؛ ولو لسه
     مفيش مستخدم بعد ٦ ثواني بنعمل تحديث للصفحة (نفس اللي كان بيصلّحها يدويًا). */
  S.auth = "pending"; S.authTries = (S.authTries || 0) + 1; renderAcct(); profRender();
  try { FS_COOL = 0 } catch (e) {}
  /* الاتصال الميت مش بيترجع بإعادة استخدام نفس نسخة Firebase (initializeApp بترجّع نفس
     الـapp، وgetAuth نفس الاتصال الواقع). الحل اللي أثبت نفسه هو تحميل الصفحة من جديد —
     نفس اللي المستخدم كان بيعمله بإيده — فالزرار بيعمله هو بدل ما يخليه يكتشفه. */
  try { location.reload() } catch (e) { S.auth = "error"; renderAcct(); profRender() }
}

function renderAcct() {
  try { if (window.czPaintWatched) window.czPaintWatched() } catch (e) {}
  try { renderDel(); } catch (e) {}
  try { czFavMount(); } catch (e) {}
  const host = $("#czAcct");
  if (!host) return;
  const u = S.user;
  let h = '<div class="acct">';
  /* العلامة موجودة والقراءة لسه ماخلصتش أو فشلت → مفيش فورم تسجيل دخول */
  if (!u && acctFlag() && S.auth !== "out") {
    h += '<div class="ah">حسابك</div>';
    if (S.auth === "pending") {
      h += '<div class="syn">جاري تحميل حسابك…</div>';
    } else {
      /* b558: في حالة الخطأ مفيش «تسجيل الخروج» عادي — الرسالة بتقول إن الحساب مش متاح،
         والزرار التاني بيخرج فعليًا ويرجّع فورم الدخول عشان المستخدم يقدر يدخل تاني. */
      h += '<div class="syn">مقدرناش نجيب بيانات حسابك دلوقتي. الحساب نفسه زي ما هو — دي مشكلة اتصال.</div>'
         + '<div class="row"><button class="btn2 on" id="czAcctRetry">إعادة المحاولة</button>'
         + '<button class="btn2" id="czAcctOutErr">تسجيل الخروج وإعادة الدخول</button></div>';
      if (S.msg) h += '<div class="ok" role="status">' + ea(S.msg) + '</div>';
      if (S.err) h += '<div class="err" role="alert">' + ea(S.err) + '</div>';
    }
    h += '</div>';
    host.innerHTML = h;
    const rb = $("#czAcctRetry");
    if (rb) rb.onclick = function () { acctRetry() };
    const ob = $("#czAcctOutErr");
    if (ob) ob.onclick = function () { acctSignOut() };
    return;
  }
  if (!u) {
    h += '<div class="ah">الحساب</div>';
    /* RULE (١٥ ديسمبر b471، من مراجعة المالك): رسالة الخطأ كانت بتترسم آخر الكارت — قياس
       حقيقي: top=1433 والشاشة 720، يعني تحت الشاشة بـ٧١٣px، والمستخدم يقول «مفيش أي رسالة».
       بقت أول حاجة تحت العنوان، ومعاها id عشان تتسحب لوسط الشاشة. */
    if (S.err) h += '<div class="err" id="czErr" role="alert">' + ea(S.err) + '</div>';
    if (S.msg) h += '<div class="ok" id="czOk" role="status">' + ea(S.msg) + '</div>';
    h += '<p class="ln">الحساب اختياري. من غير حساب كل حاجة بتفضل على جهازك. بحساب، المفضلة وصورة البروفايل بيفضلوا معاك على أي جهاز، ومراجعاتك تظهر للناس باسمك.</p>';
    h += '<div class="syn" id="czSync">مكتبتك على الجهاز بس</div>';
    h += '<label for="czEmail">البريد الإلكتروني</label><input id="czEmail" type="email" dir="ltr" autocomplete="email">';
    h += '<label for="czPass">كلمة السر</label><input id="czPass" type="password" dir="ltr" autocomplete="current-password">';
    h += '<p class="czpp">بإنشاء حساب أنت موافق على <a href="privacy.html" target="_blank" rel="noopener">سياسة الخصوصية</a> و<a href="rules.html" target="_blank" rel="noopener">شروط الاستخدام</a>. وتقدر تمسح حسابك وكل بياناتك في أي وقت من <a href="delete-account.html" target="_blank" rel="noopener">هنا</a>.</p>';
    h += '<div class="row"><button class="btn2" id="czIn">تسجيل الدخول</button><button class="btn2" id="czUp">إنشاء حساب</button><button class="btn2" id="czRp">نسيت كلمة السر</button></div>';
    h += '<button class="g" id="czGoogle"><svg viewBox="0 0 48 48" aria-hidden="true"><path fill="#EA4335" d="M24 9.5c3.5 0 6.6 1.2 9 3.6l6.7-6.7C35.6 2.5 30.2 0 24 0 14.6 0 6.5 5.4 2.6 13.2l7.8 6.1C12.3 13.2 17.6 9.5 24 9.5z"/><path fill="#4285F4" d="M46.1 24.6c0-1.6-.1-2.8-.4-4.1H24v8.4h12.5c-.3 2.1-1.6 5.2-4.6 7.3l7.6 5.9c4.5-4.2 6.6-10.3 6.6-17.5z"/><path fill="#FBBC05" d="M10.4 28.7c-.5-1.5-.8-3-.8-4.7s.3-3.2.8-4.7l-7.8-6.1C.9 16.3 0 20 0 24s.9 7.7 2.6 10.8l7.8-6.1z"/><path fill="#34A853" d="M24 48c6.5 0 11.9-2.1 15.8-5.9l-7.6-5.9c-2.1 1.4-4.8 2.4-8.2 2.4-6.4 0-11.7-3.7-13.6-8.9l-7.8 6.1C6.5 42.6 14.6 48 24 48z"/></svg>الدخول بحساب جوجل</button>';
    if (S.pub === false) h += '<div class="err">المراجعات المشتركة لسه متفعّلتش على السيرفر، فمش هتظهر لحد تاني دلوقتي.</div>';
    h += '</div>';
    host.innerHTML = h;
    $("#czIn").onclick = () => authGo("in");
    $("#czUp").onclick = () => authGo("up");
    $("#czRp").onclick = () => authReset();
    $("#czGoogle").onclick = () => authGoogle();
    return;
  }
  h += '<div class="ah">حسابك</div>';
  /* b479: الرسالة كانت متحطة بالغلط في فرع الخطأ مش هنا، فماكانتش تظهر للمستخدم الداخل */
  if (S.libIncomplete) h += '<div class="err" id="czErr" role="alert">'
    + (S.libTooBig
        ? 'مكتبتك كبيرة جدًا، ومقدرناش نحمّلها كاملة — مفيش حاجة اتكتبت ولا اتمسحت. جرّب تفتح من جهاز تاني.'
        : 'مقدرناش نحمّل مكتبتك من حسابك — مفيش أي حاجة اتكتبت على حسابك ولا اتمسحت من جهازك. جرّب تاني.')
    + '</div>';
  /* b487: رسائل الخطأ/النجاح في كارت الحساب وهي داخل — مكانتش بتتعرض خالص */
  if (S.err) h += '<div class="err" id="czErr" role="alert">' + ea(S.err) + '</div>';
  if (S.msg) h += '<div class="ok" id="czOk" role="status">' + ea(S.msg) + '</div>';
  h += '<div class="who">مسجّل الدخول: <b dir="ltr">' + ea(S.nick || u.email || "") + '</b></div>';
  /* RULE (١٥ ديسمبر، طلب المالك): مفيش أي حاجة في «حسابي» كانت بتوصل لصفحة البروفايل.
     زرار «بروفايلي» بيفتح #/u/{uid}، وجانبه زرار بينسخ نفس اللينك للشير. */
  h += '<div class="row"><button class="btn2 on" id="czMyProf">بروفايلي</button><button class="btn2" id="czCopyProf">انسخ لينك البروفايل</button></div>';
  h += '<div class="syn" id="czSync">' + syncLabel() + '</div>';
  h += '<label>الاسم اللي هيظهر مع مراجعاتك</label>';
  h += '<input id="czNick" maxlength="30" value="' + ea(S.nick) + '" placeholder="اسم مستعار، ما تكتبش اسمك الحقيقي">';
  h += '<div class="row">'
    + (S.libIncomplete ? '<button class="btn2" id="czLibRetry">إعادة المحاولة</button>' : '')
    + '<button class="btn2 on" id="czNickSave">حفظ الاسم</button><button class="btn2" id="czOut">تسجيل الخروج</button></div>';
  /* RULE (٢٢ ديسمبر، شرط جوجل بلاي): شروط الاستخدام لازم تكون متاحة من جوه التطبيق —
     رابط ثابت في «حسابي» مش بس في الفوتر. */
  h += '<div class="czpp" style="margin-top:10px"><a href="rules.html" target="_blank" rel="noopener">شروط الاستخدام وقواعد المجتمع</a> · <a href="privacy.html" target="_blank" rel="noopener">الخصوصية والحقوق</a> · <a href="delete-account.html" target="_blank" rel="noopener">حذف الحساب</a></div>';
  h += '</div>';
  /* b489: الرسالة كانت بتترسم مرتين (جوه الكارت وتحته) — اتشال التكرار */
  h += '</div>';
  host.innerHTML = h;
  const _lrb = $("#czLibRetry");
  if (_lrb) _lrb.onclick = function () { try { location.reload() } catch (e) {} };
  const _mp = $("#czMyProf");
  if (_mp) _mp.onclick = function () { try { location.hash = '#/u/' + encodeURIComponent(u.uid) } catch (e) {} };
  const _cp = $("#czCopyProf");
  if (_cp) _cp.onclick = async function () {
    const link = location.origin + location.pathname + '#/u/' + encodeURIComponent(u.uid);
    try { await navigator.clipboard.writeText(link); S.msg = 'اتنسخ لينك البروفايل.'; }
    catch (e) { S.msg = 'لينك البروفايل: ' + link; }
    renderAcct();
  };
  $("#czNickSave").onclick = async () => {
    const v = ($("#czNick").value || "").trim().slice(0, 30);
    /* RULE (مراجعة): مفيش رفض صامت ولا إجباري — الاسم اختياري، ومسحه بيتحفظ فعلاً
       (والمراجعات بتتنشر باسم «مستخدم» لحد ما يكتب اسم). */
    S.nick = v; PROF.nick = v;
    /* الاسم بيتحفظ على الجهاز الأول (profSaveLocal جوه saveProfileNow) فالريفريش مايضيّعوش
       حتى لو كتابة السحابة فشلت. */
    try { profSaveLocal() } catch (e) {}
    S.profSaving = true;
    try { await saveProfileNow({ nick: v }); }
    catch (e) { S.err = "الاسم اتحفظ على جهازك، بس مقدرناش نزامنه مع حسابك دلوقتي."; S.msg = ""; renderAcct(); return; }
    S.profSaving = false;
    S.msg = v ? "تم حفظ الاسم." : "اتمسح الاسم — هتظهر باسم «مستخدم» لحد ما تكتب واحد.";
    S.err = "";
    renderAcct();
    try { if (typeof window.czNickChanged === 'function') window.czNickChanged(v) } catch (e) {}
  };
  $("#czOut").onclick = async () => {
    S.signingOut = true;
    const outUid = (S.user && S.user.uid) || "";
    try { const au = await fb(); await au.signOut(S.au); } catch (e) {}
    /* RULE (١٨ ديسمبر): حتى لو النداء فشل، الجهاز بيتنضف — البيانات على السيرفر مش بتتأثر */
    try { if (outUid) deviceWipePrivate(outUid) } catch (e) {}
    S.signingOut = false;
  };
  const ask2 = $("#czDelAsk");
  if (ask2) ask2.onclick = () => { S.delAsk = true; S.err = ""; S.msg = ""; S.delErr = ""; renderAcct(); };
  const delNo = $("#czDelNo");
  if (delNo) delNo.onclick = () => { S.delAsk = false; S.delErr = ""; renderAcct(); };
  const delGo = $("#czDelGo");
  if (delGo) delGo.onclick = () => deleteMyData();
}

/* حذف بيانات صاحب الحساب: المراجعات، ثم ملفه العام، ثم الحساب نفسه */
async function deleteMyData() {
  const uid = S.user && S.user.uid;
  if (!uid || S.busy) return;
  /* RULE (b486): فايربيز بيرفض حذف الحساب لو الجلسة مش «حديثة». بنطلب كلمة السر وبنعمل
     reauthenticate قبل أي مسح، فلو الباسورد غلط مفيش أي حاجة بتتمسح. */
  const passEl = $("#czDelPass");
  const pass = passEl ? String(passEl.value || "") : "";
  S.err = ""; S.msg = ""; S.delErr = "";
  /* b691: الفشل بيتكتب تحت الفيلد نفسه + توست، من غير إعادة رسم للكارت.
     إعادة الرسم كانت بتمسح كلمة السر المكتوبة وتسيب المستخدم مش عارف إيه اللي حصل. */
  const delErrShow = (m) => {
    S.delErr = m;
    let e = document.getElementById("czDelErr");
    if (!e && passEl && passEl.parentNode) {
      e = document.createElement("div"); e.className = "err"; e.id = "czDelErr"; e.setAttribute("role", "alert");
      passEl.parentNode.insertBefore(e, passEl.nextSibling);
    }
    if (e) { e.textContent = m; try { e.scrollIntoView({ block: "center" }) } catch (x) {} }
    try { toast(m) } catch (x) {}
  };
  /* RULE (18 Dec, Google Play review): sign-in is not only email+password — Google too.
     A Google account has no password with us, so we re-auth through Google's own popup. */
  const cur0 = S.au && S.au.currentUser;
  let isGoogle = false;
  try { isGoogle = !!(cur0 && cur0.providerData && cur0.providerData.some(p => p && p.providerId === "google.com")) } catch (e) {}
  if (!pass && !isGoogle) { delErrShow("اكتب كلمة السر الأول عشان نمسح الحساب نهائيًا."); try { if (passEl) passEl.focus() } catch (x) {} return }
  S.busy = true;
  let reauth = "skip";
  try {
    const au = await fb();
    const cur = S.au && S.au.currentUser;
    if (cur && isGoogle && au.GoogleAuthProvider && au.reauthenticateWithPopup) {
      await au.reauthenticateWithPopup(cur, new au.GoogleAuthProvider());
      reauth = "ok";
    } else if (cur && cur.email && au.EmailAuthProvider && au.reauthenticateWithCredential) {
      const cred = au.EmailAuthProvider.credential(cur.email, pass);
      await au.reauthenticateWithCredential(cur, cred);
      reauth = "ok";
    }
  } catch (e) {
    S.busy = false;
    const c = String((e && e.code) || "");
    delErrShow(/wrong-password|invalid-credential|invalid-login/i.test(c)
      ? "كلمة السر غلط — مكتبناش حاجة ولا مسحنا حاجة. اكتبها صح وجرّب تاني."
      : "مقدرناش نتأكد من كلمة السر دلوقتي — جرّب تاني.");
    try { if (passEl) passEl.focus() } catch (x) {}
    return;
  }
  S.busy = true;
  const btn = $("#czDelGo");
  if (btn) { btn.disabled = true; btn.textContent = "بنمسح…"; }
  /* RULE (١٥ ديسمبر b481، من مراجعة المالك: «امسح بياناتي مش بيمسح والبيانات بترجع»):
     المسح بقى على مراحل، وكل مرحلة فشلها مايوقفش الباقي (كان أي 429 في المراجعات بيوقف
     كل حاجة من غير رسالة). ومهما حصل: بنمسح نسخة الجهاز وبنعمل خروج، عشان مفيش دورة
     دخول تانية ترجّع البيانات. */
  let softFail = false;
  const failed = [];
  const step = async (fn, name) => { try { await fn() } catch (e) { softFail = true; if (name) failed.push(name) } };
  try {
    const { collection, query, where, limit, getDocs, deleteDoc, doc } = await fb();
    /* 1) المراجعات المنشورة — دفعة واحدة كفاية */
    await step(async () => {
      const snap = await getDocs(query(collection(S.db, "reviews"), where("uid", "==", uid), limit(50)));
      const refs = []; snap.forEach(d => refs.push(d.ref));
      for (const r of refs) await deleteDoc(r);
    }, "المراجعات");
    /* 2) التقييمات وقائمة المشاهدة الخاصة */
    await step(async () => {
      const its = await getDocs(collection(S.db, "users", uid, "items"));
      const refs = []; its.forEach(d => refs.push(d.ref));
      for (const r of refs) await deleteDoc(r);
    }, "التقييمات والمكتبة");
    /* 3) الصور والبلاغات والإعجابات */
    const delWhere = async (q) => {
      const snap = await getDocs(q);
      const refs = []; snap.forEach(d => refs.push(d.ref));
      for (const r of refs) await deleteDoc(r);
    };
    const { query: q2, where: w2, limit: l2 } = await fb();
    await step(async () => { await delWhere(q2(collection(S.db, "queue"), w2("uid", "==", uid), l2(50))) }, "الصور");
    await step(async () => { await delWhere(q2(collection(S.db, "reports"), w2("uid", "==", uid), l2(50))) }, "البلاغات");
    await step(async () => { await delWhere(q2(collection(S.db, "rlikes"), w2("uid", "==", uid), l2(50))) }, "الإعجابات");
    /* 4) ملفه العام — ده المستند اللي فيه المكتبة والاسم والمفضلة */
    await step(async () => { await deleteDoc(doc(S.db, "users", uid)) }, "الملف الشخصي");
    /* 4ب) RULE (١٨ ديسمبر، مراجعة جوجل بلاي): الحذف لازم يغطي كل حاجة مربوطة بالـuid —
       البروفايل العام، بوستات المجتمع وتعليقاته، اللايكات، وقوايم السيرفر. قبل كده
       كان بيسيبهم، وده اللي بيخلي «احذف بياناتي» ناقص. */
    await step(async () => { await deleteDoc(doc(S.db, "profiles", uid)) }, "البروفايل العام");
    await step(async () => { await delWhere(q2(collection(S.db, "users", uid, "lists"), l2(200))) }, "قوايم السيرفر");
    await step(async () => { await delWhere(q2(collection(S.db, "users", uid, "library"), l2(200))) }, "مكتبة السيرفر");
    await step(async () => { await delWhere(q2(collection(S.db, "postLikes"), w2("uid", "==", uid), l2(200))) }, "لايكات المجتمع");
    /* بوستات المجتمع: بنمسح تعليقاته على بوستات الناس التانية الأول، وبعدها بوستاته هو
       وتعليقاتها. collectionGroup محتاج فهرس، ولو مش موجود بنكمّل من غير ما نوقف المسح. */
    await step(async () => {
      try {
        const { collectionGroup } = await fb();
        const snap = await getDocs(query(collectionGroup(S.db, "comments"), where("uid", "==", uid), limit(300)));
        const refs = []; snap.forEach(d => refs.push(d.ref));
        for (const r of refs) await deleteDoc(r);
      } catch (e) { /* فهرس ناقص: التعليقات هتتشال مع البوست بتاعه أو تفضل — بنسجّلها */ failed.push("تعليقات المجتمع"); softFail = true; }
    }, "تعليقات المجتمع");
    await step(async () => {
      const snap = await getDocs(query(collection(S.db, "posts"), where("uid", "==", uid), limit(100)));
      const refs = []; snap.forEach(d => refs.push(d.ref));
      for (const r of refs) {
        try {
          const cs = await getDocs(collection(r, "comments"));
          const cr = []; cs.forEach(d => cr.push(d.ref));
          for (const c of cr) await deleteDoc(c);
        } catch (e) {}
        await deleteDoc(r);
      }
    }, "بوستات المجتمع");
  } catch (e) { softFail = true }

  /* 5) نسخة الجهاز — تتشال مهما كانت نتيجة السيرفر */
  try { libWipeLocal() } catch (e) {}
  try { libSetOwner("") } catch (e) {}
  try { profReset() } catch (e) {}
  try { if (window.czListsForget) window.czListsForget(uid) } catch (e) {}
  try { localStorage.removeItem("cz_user_v1") } catch (e) {}
  try { localStorage.setItem(WIPED, uid) } catch (e) {}
  S.gone = true;
  clearTimeout(saveT); clearTimeout(revT);

  /* 6) الحساب نفسه + خروج إجباري */
  /* RULE (b485): النداءات كانت غلط — `au` هو موديول فايربيز، و`au.currentUser` عليه
     undefined و`au.signOut(au)` بياخد الموديول بدل نسخة الـauth. النتيجة: الحساب مكانش
     بيتمسح والجلسة مكانتش بتتقفل (وبعد reload المستخدم كان بيرجع داخل تاني). الصح
     `S.au` هو النسخة. */
  let loginGone = false;
  for (let _try = 0; _try < 2 && !loginGone; _try++) {
    try {
      const au = await fb();
      const cur = S.au && S.au.currentUser;
      if (!cur) break;
      if (_try) { try { await cur.getIdToken(true) } catch (e) {} }
      await au.deleteUser(cur);
      loginGone = true;
    } catch (e) { loginGone = false }
  }
  try { const au = await fb(); if (S.au) await au.signOut(S.au) } catch (e) {}
  S.user = null; S.auth = "out"; S.nick = "";
  S.busy = false; S.delAsk = false;
  S.msg = loginGone
    ? "اتمسح حسابك وكل بياناتك: من السيرفر ومن الجهاز. مفيش حاجة هترجع لو دخلت تاني."
    : "اتمسحت بياناتك من السيرفر ومن الجهاز، ومفيش حاجة هترجع لو دخلت تاني. البريد نفسه لسه مسجّل، ولو عايز تمسحه كمان: ابعته من صفحة «حذف الحساب».";
  /* b697: المسح الجزئي ليه رسالته الخاصة — «اتمسح حاجة وفضل حاجة» أخطر من «ماحصلش حاجة»،
     فلازم المستخدم يعرف بالظبط إيه اللي فشل. */
  if (softFail) {
    const names = failed.length ? failed.join(" · ") : "بعض العناصر";
    S.err = "المسح حصل بشكل جزئي: اللي فشل على السيرفر — " + names
      + ". اللي اتمسح خلاص مبيرجعش، واللي فشل لسه موجود. جرّب «امسح بياناتي» تاني بعد شوية عشان يتمسح الباقي.";
    try { toast("مسح جزئي: " + (failed.length ? failed.join(" · ") : "بعض العناصر") + " لسه على السيرفر.") } catch (x) {}
  }
  S.delErr = "";
  renderAcct(); profRender();
  try { if (typeof window.libRender === "function") window.libRender() } catch (e) {}
  try { czFavRender() } catch (e) {}
}

function wasWiped(uid) {
  try { return localStorage.getItem(WIPED) === uid; } catch (e) { return false; }
}
function unwiped() {
  try { localStorage.removeItem(WIPED); } catch (e) {}
}

async function saveProfileNow(extra) {
  if (S.libIncomplete) return;
  if (!profMayPush()) return;
  if (!profOwner() || profOwner() === "local") profSetOwner(S.user ? S.user.uid : "");
  profSaveLocal();
  if (!S.user || S.gone) return;
  const payload = Object.assign(profilePayload(), extra || {});
  /* RULE (مراجعة): الملف الشخصي على REST كمان — الـSDK بياخد ~٢٨ ثانية وبيطبع
     «Could not reach Cloud Firestore backend» فالحفظ كان بيتأخر أو يضيع. */
  try {
    await fsSave("users/" + encodeURIComponent(S.user.uid), payload);
    udocDrop(S.user.uid);
    unwiped();
  } catch (e) {
    try {
      if (!S.db) throw e;
      const { doc, setDoc } = await fb();
      await setDoc(doc(S.db, "users", S.user.uid), payload, { merge: true });
      udocDrop(S.user.uid);
      unwiped();
    } catch (e2) { toast("مقدرناش نحفظ في حسابك"); }
  }  /* المرحلة الأولى: نفس الحقول المنشورة أصلًا تتزامن للمستند العام (اسم/صورة/مفضلة). */
  try { await pubProfileSync() } catch (e) {}
}

async function authGo(kind) {
  const e = ($("#czEmail") || {}).value || "";
  const p = ($("#czPass") || {}).value || "";
  S.err = ""; S.msg = "";
  if (!e.trim() || !p) { S.err = "اكتب البريد وكلمة السر."; renderAcct(); return; }
  S.busy = true;
  /* RULE (١٥ ديسمبر b471، من مراجعة المالك): «مفيش أي رسالة خطأ ظاهرة» — السبب كان إن
     الرسالة بتترسم آخر الكارت تحت الشاشة، والفورم بيتفضّى فالمستخدم يشوف «مفيش حاجة حصلت».
     دلوقتي: الزرار بيقول إن الطلب شغال، وبعد الفشل البريد والباسورد بيفضلوا، والخطأ بيتسحب
     لوسط الشاشة. */
  const btns = ["#czIn", "#czUp", "#czRp", "#czGoogle"].map(s => $(s)).filter(Boolean);
  const hit = $(kind === "up" ? "#czUp" : "#czIn");
  const oldLbl = hit ? hit.textContent : "";
  if (hit) hit.textContent = kind === "up" ? "بنعمل الحساب…" : "بندخل…";
  btns.forEach(b => { b.disabled = true; b.setAttribute("aria-disabled", "true"); });
  try {
    const au = await fb();
    if (kind === "up") await au.createUserWithEmailAndPassword(S.au, e.trim(), p);
    else await au.signInWithEmailAndPassword(S.au, e.trim(), p);
  } catch (x) { S.err = acctErrText(x); }
  S.busy = false;
  btns.forEach(b => { b.disabled = false; b.removeAttribute("aria-disabled"); });
  if (hit) hit.textContent = oldLbl;
  renderAcct();
  if (S.err) {
    const e2 = $("#czEmail"), p2 = $("#czPass");
    if (e2) e2.value = e;
    if (p2) p2.value = p;
    const er = $("#czErr");
    if (er) { try { er.scrollIntoView({ block: "center" }) } catch (x) {} }
  }
}

async function authReset() {
  const e = ($("#czEmail") || {}).value || "";
  S.err = ""; S.msg = "";
  if (!e.trim()) { S.err = "اكتب بريدك الأول."; renderAcct(); return; }
  try {
    const au = await fb();
    await au.sendPasswordResetEmail(S.au, e.trim());
    S.msg = "بعتنالك رابط إعادة تعيين كلمة السر على بريدك.";
  } catch (x) { S.err = acctErrText(x); }
  renderAcct();
}

async function authGoogle() {
  S.err = ""; S.msg = "";
  try {
    const au = await fb();
    const p = new au.GoogleAuthProvider();
    p.setCustomParameters({ prompt: "select_account" });
    try {
      await au.signInWithPopup(S.au, p);
    } catch (x) {
      const c = (x && x.code) || "";
      if (c === "auth/popup-blocked" || c === "auth/operation-not-supported-in-this-environment" || c === "auth/popup-closed-by-user") {
        await au.signInWithRedirect(S.au, p);
        return;
      }
      throw x;
    }
  } catch (x) { S.err = acctErrText(x); renderAcct(); }
}

/* ------------------------------------------------------------- favourites */
function favHas(k, id) { return has(czFavArr(k), id); }
/* favourites: add/remove one id, no cap. The library record (cz_user_v1) is the source
   of truth so hearts elsewhere and the shelves here always agree. */
function toggleFav(k, id) {
  if (!id) return { ok: false };
  const on = !favHas(k, id);
  const st = favStoreGet();
  const r0 = st[id] || {};
  if (on) {
    r0.l = true;
    /* الاسم بيتخزّن مع المفضلة عشان الرف يرسمه من غير ما يحتاج الكتالوج */
    try {
      if (!r0.nm) {
        const r = window.libResolve ? window.libResolve(id) : null;
        const v = (k === "song")
          ? (songTitle(id, r && r.t) || (window.__SN[id] ? window.__SN[id][0] : "") || "")
          : ((r && ((r.x && r.x.t) || r.t)) || "");
        if (v && !/^cz_/.test(String(v))) r0.nm = v;
      }
    } catch (e) {}
  } else delete r0.l;
  r0.ts = Date.now();
  st[id] = r0;
  favStoreSet(st);
  try { if (window.czCloudPush) window.czCloudPush(id); } catch (e) {}
  /* RULE (مراجعة): الكتابة في المخزنين مع بعض — المكتبة المحلية (فوق) وfavs في المستند (هنا)،
     والمرآة بتتبني من المكتبة عشان ماتفضلش فيها مفضلات اتشالت. */
  try { favsMirrorFromStore(); } catch (e) {}
  return { ok: true, on: on };
}
function favBtn(k, id, extra) {
  return '<button class="favb' + (extra || "") + (favHas(k, id) ? " on" : "") + '" data-fav="' + k + '" data-favid="' + ea(id) + '">★ مفضل</button>';
}
function avSrc() { return PROF.photo || ("avatars/a" + (PROF.av + 1) + ".svg"); }
window.__czAVFB = window.__czAVFB || "data:image/svg+xml;utf8," + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 256 256"><rect width="256" height="256" fill="#e8b64a"/><circle cx="128" cy="100" r="44" fill="#283042"/><path d="M40 256c6-60 40-92 88-92s82 32 88 92z" fill="#283042"/></svg>');

/* song titles: Arabic first, Latin only when there is no Arabic title */
let ARM = null;
function songMeta(id) {
  /* RULE (مراجعة): الفهرس ده كان بيتعمل كاش وهو فاضي لو الكتالوج لسه ماجاش، فيفضل فاضي
     للأبد والاسم يقع على الـid الخام. بنبنيه بس لما الكتالوج موجود. */
  if (!ARM && window.SD && SD.singers && SD.singers.length) {
    ARM = {};
    try {
      (window.SD && SD.singers ? SD.singers : []).forEach(sg => {
        /* RULE (مراجعة): r[3] هو مدة الأغنية بالميلي ثانية مش عنوانها العربي —
           كان الكارت بيطلع رقم زي «٤٢٠٠٠٠» بدل اسم الأغنية. العربي هو r[2] ولما يبقى null
           بنرجع للاتيني r[1]. */
        (sg.s || []).forEach(r => { if (!r || !r[0]) return;
          const nm = (typeof window.songNames === "function") ? window.songNames(r) : { t: r[1] || "", ar: "" };
          ARM[r[0]] = { t: nm.t || "", ar: nm.ar || "", sg: sg }; });
      });
    } catch (e) {}
  }
  return ARM[id] || null;
}
function songTitle(id, fallback) {
  const m = songMeta(id);
  let t = (m && (m.ar || m.t)) || fallback || "";
  /* RULE (مراجعة): الاسم مايقعش على الـid الخام — لو مش لاقيينه نسيب الفراغ بدل cz_song_… */
  if (!t || String(t) === String(id) || /^cz_song_/.test(String(t))) t = "";
  return t;
}
function singerPic(id) {
  const m = songMeta(id);
  if (!m || !m.sg) return null;
  const sid = m.sg.id || m.sg.i || "";
  if (!sid) return null;
  const p = window.__PICS || {};
  /* مفاتيح __PICS شكلها cz_singer_xxx، و id المطرب في SD.singers أصلاً بنفس الشكل،
     فالتحقق بيكفي على الشكلين عشان الصورة متبقاش فاضية في خانة الأغاني. */
  const v = p[sid] || p["cz_singer_" + sid];
  if (!v) return null;
  return (typeof v === "string" && v) ? v : "sg/" + sid + ".webp";
}

/* RULE (مراجعة): رف «أغانيّ المفضلة» لازم يحلّ id الأغنية لاسمها ومطربها من غير ما يحمّل
   songs.json كامل (٧٤ ألف أغنية / ٨.٨ ميجا). فهرس مخفّف في preview/sn/<bucket>.json،
   والـbucket = int(hex-suffix, 16) % 64 — نفس حساب tools/song_names.py. */
window.__SN = window.__SN || {};
const SNB = {}, SNDONE = {};
let SNFALL = 0;
function snBucket(id) {
  const s = String(id || "").split("_").pop();
  const n = parseInt(s, 16);
  return isNaN(n) ? -1 : n % 64;
}
function snNeed(ids, cb) {
  const want = {};
  (ids || []).forEach(id => {
    if (window.__SN[id]) return;
    const b = snBucket(id);
    if (b >= 0 && !SNDONE[b] && !SNB[b]) want[b] = 1;
  });
  const bs = Object.keys(want);
  if (!bs.length) return false;
  bs.forEach(b => {
    SNB[b] = [cb];
    fetch("sn/" + b + ".json?v=" + (window.BUILD || "")).then(r => r.ok ? r.json() : {}).then(j => {
      if (j && typeof j === "object") Object.keys(j).forEach(k => { window.__SN[k] = j[k] });
    }).catch(() => {}).then(() => {
      SNDONE[b] = 1; const q = SNB[b] || []; delete SNB[b];
      q.forEach(f => { try { f && f() } catch (e) {} });
    });
  });
  return true;
}
/* اسم بديل للكارت اللي الكتالوج مايعرفوش: الاسم المخزّن، وإلا اسم الفهرس المخفّف،
   وإلا «بدون عنوان» — الكود الخام cz_… مايتعرضش للمستخدم أبدًا. */
function favFallbackName(id) {
  const rec = favStoreGet()[id] || {};
  let v = rec.nm || "";
  if (!v && window.__SN && window.__SN[id]) v = window.__SN[id][0] || "";
  if (!v && !/^cz_/.test(String(id)) && !/^Q\d+$/.test(String(id))) v = String(id);
  return v || "بدون عنوان";
}
function favSlot(k, id, ro) {
  const LR = window.libResolve;
  const res = LR ? LR(id) : null;
  /* أغنية قبل ما الكتالوج يتحمّل: بنحلّها من فهرس الأسماء المخفّف بدل ما الكارت يقع على الكود */
  /* فهرس الأسماء المخفّف بيتشاور عليه دايمًا للأغاني — مش بس لما الكتالوج يغيب،
     لأن الكتالوج بيرجّع سجل أغنية عنوانه فاضي في بعض الحالات. */
  const sn = (k === "song") ? (window.__SN[id] || null) : null;
  if (!res && !sn) return null;
  let im = "", nm = "", cls = "fsl", open = "";
  if (k === "song") {
    if (res && res.k !== "song") return null;
    cls += " sg";
    const sgnm = (res && res.sg && res.sg.name) || (sn ? sn[1] : "") || "";
    const sgid = (res && res.sg && (res.sg.id || res.sg.i)) || (sn ? sn[2] : "") || "";
    nm = songTitle(id, (res && res.t) || (sn ? sn[0] : "")) || (sn ? sn[0] : "") || sgnm || "بدون عنوان";
    const pic = singerPic(id);
    im = pic ? '<img src="' + ea(pic) + '" alt="" onerror="this.remove()">'
      : '<div class="np2"><b>' + ea(sgnm) + "</b></div>";
    open = ro ? "" : 'data-fopen="song" data-fsg="' + ea(sgid) + '" data-fsid="' + ea(id) + '"';
  } else {
    const wf = window.wfind ? window.wfind(id) : null;
    const w = wf && wf.w, x = res.x || {};
    nm = x.t || (w && w.t) || "";
    /* RULE (١٥ ديسمبر): كانت `const` — فتعديل المسار للعمل الأجنبي كان بيرمي TypeError
       بيتاكل في catch، فالكارت يفضل بلاطة حرف. لازم `let`. */
    let u = (w && (w.u || w.v)) || res.img || null;
    /* RULE (١٥ ديسمبر): البلاطة الاحتياطية كانت بترسم العنوان كامل جوه البلاطة وتحته كمان.
       بنخلي جواها أول حرف بس، والاسم الكامل مرة واحدة تحت. */
    /* RULE (١٥ ديسمبر): كارت المفضلة كان بيرسم حرف بدل بوستر العمل الأجنبي — نفس منطق
       القوايم: foreign/posters/<Qid>.webp. */
    if (!u && res && res.k === "foreign") {
      try {
        var _fp = "foreign/posters/" + id + ".webp";
        u = (typeof window.AZ === "function") ? window.AZ(_fp) : ("https://apdallahmahmode-coder.github.io/cz-assets/" + _fp);
      } catch (e) {}
    }
    im = u ? '<img src="' + ea(u) + '" alt="" onerror="this.remove()">' : (window.ph ? window.ph(String(nm || "?").trim().charAt(0), "", "") : "");
    open = ro ? "" : 'data-fopen="work" data-fid="' + ea(id) + '"';
  }
  return '<div class="fvcol"><div class="' + cls + '" ' + open + '>' +
    (ro ? "" : '<div class="fx" data-favrm="' + k + '" data-favid="' + ea(id) + '">×</div>') +
    im + '</div><div class="fvn">' + ea(nm) + "</div></div>";
}

function profRender() {
  const host = $("#profhead");
  if (!host) return;
  const signed = !!S.user;
  let h = '<div class="prof"><div class="pav"><img id="pavimg" src="' + ea(avSrc()) + '" alt="" onerror="this.onerror=null;this.src=window.__czAVFB"></div>';
  if (signed && S.nick) h += '<div class="pnm">' + ea(S.nick) + '</div>';
  h += '<div class="pact"><button class="pbtn" data-pphoto="pick">اختار صورة من جهازك</button>';
  h += '<button class="pbtn" data-pphoto="defs">صور جاهزة</button>';
  if (PROF.photo) h += '<button class="pbtn" data-pphoto="edit">تعديل الصورة</button>';
  h += '</div><input type="file" id="pfile" accept="image/*" style="display:none"><div class="pavs" id="pavs">';
  for (let a = 0; a < AVN; a++) h += '<img src="avatars/a' + (a + 1) + '.svg" alt="" data-pav="' + a + '" class="' + (!PROF.photo && PROF.av === a ? "cur" : "") + '">';
  h += '</div><div class="pnote">' + (signed
    ? "الصورة والمفضلة محفوظة في حسابك."
    : (acctFlag() && S.auth !== "out"
      ? (S.auth === "error" ? "" : "بنجيب بياناتك من حسابك…")
      : "الصورة والمفضلة محفوظة على الجهاز ده بس. سجّل دخولك عشان تفضل معاك على أي جهاز.")) + '</div></div>';
  /* البلوكات التلاتة (أفلامي / مسلسلاتي / أغانيّ المفضلة) اتشالت من صفحة «حسابي»
     بطلب المستخدم: كانت بتظهر كلها أصفار وتكرر نفس المعلومة. منطق المفضلة نفسه زي ما هو. */
  host.innerHTML = h;
  const pf = $("#pfile");
  if (pf) pf.onchange = function () { if (this.files && this.files[0]) profPhoto(this.files[0]); this.value = ""; };
}

function profPhoto(file) {
  if (!file || !/^image\//.test(file.type || "")) { toast("اختار ملف صورة"); return; }
  const fr = new FileReader();
  fr.onerror = function () { toast("مقدرناش نقرا الصورة"); };
  fr.onload = function () {
    const img = new Image();
    img.onerror = function () { toast("الصورة دي مش مدعومة، جرّب غيرها"); };
    img.onload = function () {
      pcropShow(img);
    };
    img.src = fr.result;
  };
  fr.readAsDataURL(file);
}
function shrink(img, size, q) {
  const cv = document.createElement("canvas");
  cv.width = size; cv.height = size;
  const s = Math.min(img.naturalWidth, img.naturalHeight);
  const sx = (img.naturalWidth - s) / 2, sy = (img.naturalHeight - s) / 2;
  cv.getContext("2d").drawImage(img, sx, sy, s, s, 0, 0, size, size);
  const d = cv.toDataURL("image/jpeg", q);
  return d.length <= PHOTO_MAX ? d : null;
}

/* ---------------------------------------------------- avatar edit + crop */
/* The account page used to drop a photo straight into a 200px centre crop and
   had a «شيل الصورة» button. Now the button reads «تعديل الصورة» and opens a
   small sheet that can still remove the photo, and picking a file goes through
   a crop step: drag to place, pinch or slider to zoom, circle guide because the
   avatar renders round. Nothing is written until «استخدم الصورة»; cancel leaves
   the stored avatar exactly as it was. */
var PCROP = null;
function peditOpen() {
  peditClose();
  var d = document.createElement("div");
  d.id = "pedit"; d.className = "psheet";
  d.innerHTML = '<div class="psh"><div class="psht">تعديل الصورة</div>' +
    '<div class="psha"><div class="pshav"><img src="' + ea(avSrc()) + '" alt=""></div>' +
    '<button class="pbtn pbtn1" data-pedit="new">غيّر الصورة</button>' +
    '<button class="pbtn" data-pedit="rm">شيل الصورة</button>' +
    '<button class="pbtn pbtn2" data-pedit="x">إلغاء</button></div></div>';
  document.body.appendChild(d);
  requestAnimationFrame(function () { d.classList.add("on"); });
  d.addEventListener("click", function (ev) {
    if (ev.target === d) { peditClose(); return; }
    var b = ev.target.closest ? ev.target.closest("[data-pedit]") : null;
    if (!b) return;
    var a = b.getAttribute("data-pedit");
    if (a === "new") { peditClose(); var pf = $("#pfile"); if (pf) pf.click(); }
    else if (a === "rm") { PROF.photo = null; saveProfile(); profRender(); peditClose(); toast("الصورة اتشالت"); }
    else peditClose();
  });
}
function peditClose() {
  var d = document.getElementById("pedit"); if (!d) return;
  d.classList.remove("on"); setTimeout(function () { d.remove(); }, 180);
}
function pcropOpen(file) {
  if (!file || !/^image\//.test(file.type || "")) { toast("اختار ملف صورة"); return; }
  var fr = new FileReader();
  fr.onerror = function () { toast("مقدرناش نقرا الصورة"); };
  fr.onload = function () {
    var img = new Image();
    img.onerror = function () { toast("الصورة دي مش مدعومة، جرّب غيرها"); };
    img.onload = function () { pcropShow(img); };
    img.src = fr.result;
  };
  fr.readAsDataURL(file);
}
function pcropClose() {
  PCROP = null;
  var d = document.getElementById("pcrop"); if (!d) return;
  d.classList.remove("on"); setTimeout(function () { d.remove(); }, 180);
}
function pcropOut(st) {
  /* RULE (١٥ ديسمبر): لو المساحة على الجهاز ضيقة، بننزل لحد ١٦٠px بدل ما الحفظ يفشل
     والصورة تضيع بعد الريفريش. الصورة الصغيرة أحسن من صورة مش محفوظة. */
  var tries = [[320, 0.82], [320, 0.6], [240, 0.55], [200, 0.5], [180, 0.45], [160, 0.4]];
  for (var i = 0; i < tries.length; i++) {
    var px = tries[i][0], q = tries[i][1];
    var cv = document.createElement("canvas"); cv.width = px; cv.height = px;
    var sx = (0 - st.x) / st.s, sy = (0 - st.y) / st.s, sw = st.S / st.s;
    cv.getContext("2d").drawImage(st.img, sx, sy, sw, sw, 0, 0, px, px);
    var d = cv.toDataURL("image/jpeg", q);
    if (d.length <= PHOTO_MAX) return d;
  }
  return null;
}
function pcropShow(img) {
  pcropClose();
  var S = Math.min(Math.max(window.innerWidth - 56, 200), 320);
  var d = document.createElement("div");
  d.id = "pcrop"; d.className = "pcrop";
  d.innerHTML = '<div class="pcw"><div class="pch">حرّك الصورة وحدد الجزء اللي عايزه</div>' +
    '<div class="pcstage" id="pcstage" style="width:' + S + 'px;height:' + S + 'px">' +
    '<img id="pcimg" src="' + img.src + '" alt=""><div class="pcmask"></div></div>' +
    '<input type="range" id="pczoom" min="100" max="320" value="100" step="1">' +
    '<div class="pcb"><button class="pbtn pbtn2" data-pc="x">إلغاء</button>' +
    '<button class="pbtn pbtn1" data-pc="ok">استخدم الصورة</button></div></div>';
  document.body.appendChild(d);
  requestAnimationFrame(function () { d.classList.add("on"); });
  var st = d.querySelector("#pcstage"), im = d.querySelector("#pcimg"), z = d.querySelector("#pczoom");
  var min = Math.max(S / img.naturalWidth, S / img.naturalHeight);
  var stt = { S: S, min: min, s: min, x: 0, y: 0, img: img };
  stt.x = (S - img.naturalWidth * min) / 2;
  stt.y = (S - img.naturalHeight * min) / 2;
  PCROP = stt;
  function paint() {
    im.style.width = (img.naturalWidth * stt.s) + "px";
    im.style.height = (img.naturalHeight * stt.s) + "px";
    im.style.left = stt.x + "px"; im.style.top = stt.y + "px";
  }
  function clamp() {
    var w = img.naturalWidth * stt.s, h = img.naturalHeight * stt.s;
    stt.x = Math.min(0, Math.max(S - w, stt.x));
    stt.y = Math.min(0, Math.max(S - h, stt.y));
  }
  function zoomTo(ns, cx, cy) {
    ns = Math.max(stt.min, Math.min(stt.min * 3.2, ns));
    if (cx == null) { cx = S / 2; cy = S / 2; }
    var k = ns / stt.s;
    stt.x = cx - (cx - stt.x) * k;
    stt.y = cy - (cy - stt.y) * k;
    stt.s = ns; clamp(); paint();
  }
  var pts = {}, last = null, pinch = null;
  function count() { var n = 0; for (var k in pts) n++; return n; }
  function two() { var a = []; for (var k in pts) a.push(pts[k]); return a; }
  st.addEventListener("pointerdown", function (e) {
    try { st.setPointerCapture(e.pointerId); } catch (x) {}
    pts[e.pointerId] = { x: e.clientX, y: e.clientY };
    if (count() === 1) last = { x: e.clientX, y: e.clientY };
    else if (count() === 2) { var a = two(); pinch = { d: Math.hypot(a[0].x - a[1].x, a[0].y - a[1].y), s: stt.s }; }
  });
  st.addEventListener("pointermove", function (e) {
    if (!pts[e.pointerId]) return;
    pts[e.pointerId] = { x: e.clientX, y: e.clientY };
    if (count() === 1 && last) {
      stt.x += e.clientX - last.x; stt.y += e.clientY - last.y;
      last = { x: e.clientX, y: e.clientY }; clamp(); paint();
    } else if (count() === 2 && pinch) {
      var a = two(), dist = Math.hypot(a[0].x - a[1].x, a[0].y - a[1].y);
      var r = st.getBoundingClientRect();
      zoomTo(pinch.s * (dist / pinch.d), (a[0].x + a[1].x) / 2 - r.left, (a[0].y + a[1].y) / 2 - r.top);
      z.value = Math.round(stt.s / stt.min * 100);
    }
  });
  function up(e) {
    delete pts[e.pointerId];
    if (count() < 2) pinch = null;
    if (count() === 1) { var a = two()[0]; last = { x: a.x, y: a.y }; } else if (!count()) last = null;
  }
  st.addEventListener("pointerup", up);
  st.addEventListener("pointercancel", up);
  st.addEventListener("wheel", function (e) {
    e.preventDefault();
    var r = st.getBoundingClientRect();
    zoomTo(stt.s * (e.deltaY < 0 ? 1.08 : 0.93), e.clientX - r.left, e.clientY - r.top);
    z.value = Math.round(stt.s / stt.min * 100);
  }, { passive: false });
  z.addEventListener("input", function () { zoomTo(stt.min * (+z.value) / 100); });
  d.addEventListener("click", function (ev) {
    var b = ev.target.closest ? ev.target.closest("[data-pc]") : null;
    if (!b) { if (ev.target === d) pcropClose(); return; }
    if (b.getAttribute("data-pc") === "x") { pcropClose(); return; }
    var out = pcropOut(stt);
    if (!out) { toast("الصورة كبيرة أوي، جرّب صورة تانية"); return; }
    PROF.photo = out;
    var _local = profSaveLocal();
    /* RULE (١٥ ديسمبر): الرسالة كانت بتوعد بالحفظ في الحساب حتى لما الكتابة السحابية فاشلة
       (كوتا/شبكة)، فالمستخدم يفتح بعد كده مفيش صورة. دلوقتي بنقول الحقيقة حسب اللي اتأكد. */
    if (!_local) { toast("مساحة التخزين على الجهاز ممتلئة — الصورة ظاهرة دلوقتي بس مش مضمونة بعد الريفريش"); }
    else if (!S.user) { toast("الصورة اتحفظت على الجهاز. سجّل دخولك عشان تفضل معاك على أي جهاز"); }
    else { toast("الصورة اتحفظت"); }
    saveProfile({ photo: out });
    profRender(); pcropClose();
  });
  d.tabIndex = -1;
  d.addEventListener("keydown", function (e) { if (e.key === "Escape") pcropClose(); });
  paint();
}

/* ---------------------------------------------------------------- reviews */
function revHostWork() { return document.getElementById("czRevWork"); }
function revHostSong() { return document.getElementById("czRevSong"); }

/* ---------------------------------------------------------------- اعجبني للمراجعات
   Likes live in their own collection, one document per (review, user): the user writes only
   their own document and never touches the review itself. If the Firestore rules for rlikes are
   not in place yet, every call fails quietly: the button keeps working locally on the device,
   the count shows what was read, and the user never sees an error. */
const LKKEY = "cz_likes_v1";
function lkLocal() { try { return JSON.parse(localStorage.getItem(LKKEY) || "{}") } catch (e) { return {} } }
function lkSave(o) { try { localStorage.setItem(LKKEY, JSON.stringify(o)) } catch (e) {} }

/* RULE (١٥ ديسمبر): حالة الإعجابات كانت بتتقرا (حتى ١٠٠ مستند) مع كل عرض لمراجعات عمل.
   بقت متخزنة مع قايمة المراجعات ٦ ساعات في نفس الكاش. */
const LK_TTL = 6 * 3600 * 1000;
function lkCacheGet(key) {
  try { const o = JSON.parse(localStorage.getItem("cz_lkc_" + key) || "null"); if (!o || !o.at || Date.now() - o.at > LK_TTL) return null; return o.v } catch (e) { return null }
}
function lkCacheSet(key, v) { try { localStorage.setItem("cz_lkc_" + key, JSON.stringify({ at: Date.now(), v: v })) } catch (e) {} }
async function likeState(ids) {
  const out = {}, local = lkLocal();
  (ids || []).forEach(id => { if (id) out[id] = { n: 0, on: !!local[id] } });
  const list = (ids || []).filter(Boolean);
  if (!list.length) return out;
  const _key = list.slice(0, 8).join(",").replace(/[^A-Za-z0-9_,-]/g, "").slice(0, 140);
  const _c = lkCacheGet(_key);
  if (_c) { for (const k in _c) { if (out[k]) { out[k].n = _c[k].n; out[k].on = _c[k].on || out[k].on } } return out }
  try {
    /* RULE: عدّ الإعجابات بـREST — مفيش SDK على مسار مشترك */
    for (let i = 0; i < list.length; i += 10) {
      const chunk = list.slice(i, i + 10);
      const sq = { structuredQuery: { from: [{ collectionId: "rlikes" }], where: { fieldFilter: { field: { fieldPath: "rid" }, op: "IN", value: { arrayValue: { values: chunk.map(v => ({ stringValue: v })) } } } }, limit: 100 } };
      const res = await fsReq(":runQuery", { method: "POST", body: sq });
      (res || []).forEach(row => {
        if (!row || !row.document) return;
        const v = fsDecFields(row.document.fields || {});
        const rid = v.rid;
        if (!rid || !out[rid]) return;
        out[rid].n++;
        if (S.user && v.uid === S.user.uid) out[rid].on = true;
      });
    }
  } catch (e) { /* مفيش أخطاء بتتعرض: العدّ يفضل ٠ والإعجاب يفضل محلي */ }
  try { lkCacheSet(_key, out) } catch (e) {}
  return out;
}

/* رسالة واحدة لكل فشل كتابة على السيرفر — بتفرّق بين «الخدمة مشغولة» (كوتا/429) وبين فشل عادي */
function fsErrMsg(e, fallback) {
  const m = String((e && (e.message || e.status)) || "");
  if (/RESOURCE_EXHAUSTED|429/i.test(m)) return "الخدمة مشغولة دلوقتي (حد الطلبات) — جرّب بعد شوية";
  if (/PERMISSION_DENIED|403/i.test(m)) return "مش مسموح بالحفظ دلوقتي";
  if (/timeout|ETIMEDOUT|network/i.test(m)) return "الشبكة مش مساعدة، جرّب تاني";
  return fallback || "مقدرناش نحفظ، جرّب تاني";
}
window.czFsErrMsg = fsErrMsg;

async function likeToggle(btn) {
  if (!S.user) { toast("سجّل دخولك الأول"); return; }
  const rid = btn.getAttribute("data-rid") || "";
  if (!rid) return;
  const wasOn = btn.getAttribute("data-on") === "1";
  const nEl = btn.querySelector(".lkn");
  const n = parseInt(String((nEl && nEl.textContent) || "0").replace(/[\u0660-\u0669]/g, c => String(c.charCodeAt(0) - 1632)), 10) || 0;
  btn.classList.toggle("on", !wasOn);
  btn.setAttribute("data-on", wasOn ? "0" : "1");
  if (nEl) nEl.textContent = String(Math.max(0, n + (wasOn ? -1 : 1)));
  const local = lkLocal();
  if (wasOn) delete local[rid]; else local[rid] = 1;
  lkSave(local);
  try { Object.keys(localStorage).forEach(function (k) { if (k.indexOf("cz_lkc_") === 0) localStorage.removeItem(k) }) } catch (e) {}
  const docId = (rid + "_" + S.user.uid).replace(/[^A-Za-z0-9_-]/g, "-").slice(0, 300);
  try {
    /* RULE: الإعجاب بـREST */
    if (wasOn) await fsDel("rlikes/" + encodeURIComponent(docId));
    else await fsSave("rlikes/" + encodeURIComponent(docId), { rid: rid, uid: S.user.uid, ts: Date.now() });
  } catch (e) {
    /* RULE (١٥ ديسمبر): كان الفشل بيتبلّع والزرار يفضل «معجب» لحد الريفريش، فيضيع الإعجاب
       والعدّاد يبقى غلط. دلوقتي بنرجّع الحالة زي ما كانت وبنقول السبب. */
    btn.classList.toggle("on", wasOn);
    btn.setAttribute("data-on", wasOn ? "1" : "0");
    if (nEl) nEl.textContent = String(Math.max(0, n));
    const l2 = lkLocal();
    if (wasOn) l2[rid] = 1; else delete l2[rid];
    lkSave(l2);
    toast(fsErrMsg(e, "مقدرناش نسجّل الإعجاب، جرّب تاني"));
  }
}

/* ---------- حجب المستخدمين + بلاغ عن المراجعات (متطلب جوجل بلاي للـUGC) ----------
   الحجب بيتخزن على الجهاز فورًا (بيشتغل من غير نت ومن غير تسجيل دخول)، وبيتزامن مع
   مستند المستخدم لو كان مسجّل. أي محتوى لصاحب uid محجوب بيتشال من العرض. */
/* RULE (١٧ ديسمبر b760، بلاغ QA: الحظر كان مفتاح واحد لكل الحسابات على الجهاز، فحساب J
   كان بيورث محظورين حساب H. القايمة بقت لكل حساب بمفتاح فيه الـuid، وبتتحمّل من مستند
   الحساب عند الدخول وبتتشال عند الخروج — نفس نمط cz_terms_v1. */
const BLKKEY = "cz_block_v1";
/* RULE (b761): المفتاح القديم العام (قبل فصل الحسابات) بيتشال مرة واحدة عند الإقلاع. */
try { localStorage.removeItem("cz_block_v1"); } catch (e) {}
function blkKey() { return BLKKEY + ":" + ((S.user && S.user.uid) || "guest") }
function blkGet() { try { return JSON.parse(localStorage.getItem(blkKey()) || "{}") || {}; } catch (e) { return {}; } }
function blkSave(o) {
  try { localStorage.setItem(blkKey(), JSON.stringify(o)); } catch (e) {}
  /* الحجب بيتخزن في مستند الحساب كمان عشان يمشي مع المستخدم على أي جهاز */
  try { if (S.user) saveProfile({ blocked: Object.keys(o).slice(0, 500) }); } catch (e) {}
  try { if (window.czComm && window.czComm.refresh) window.czComm.refresh(); } catch (e) {}
}
function blkHas(uid) { return !!(uid && blkGet()[uid]); }
window.czBlocked = blkHas;
window.czBlockList = blkGet;
window.czBlock = function (uid, nm) {
  if (!uid) return false;
  if (S.user && uid === S.user.uid) { toast("مش ممكن تحجب نفسك"); return false }
  const o = blkGet(); o[uid] = { n: String(nm || ""), t: Date.now() }; blkSave(o);
  toast("اتحجب — مش هتشوف محتواه تاني");
  return true;
};
window.czUnblock = function (uid) { const o = blkGet(); delete o[uid]; blkSave(o); toast("اتفكّ الحجب") };

async function reportReview(rid, targetUid, workId) {
  if (!S.user) { toast("سجّل دخولك الأول"); return }
  if (!rid) { toast("مش قادر أبعت دلوقتي، جرّب تاني بعد شوية."); return }
  try {
    await window.czReport({ type: "مراجعة", workId: String(workId || ""), reviewId: rid, targetUid: targetUid || "", title: "بلاغ عن مراجعة", text: "بلاغ عن مراجعة " + rid });
    toast("تم الإرسال، شكرًا. البلاغ بيتراجع.");
  } catch (e) { toast("مش قادر يبعت دلوقتي، جرّب تاني بعد شوية."); }
}

function reviewCard(r, lk) {
  const nm = r.name || "مستخدم";
  let h = '<div class="czr"><div class="rvtp"><div class="czra">' + ea(initials(nm)) + "</div><div>";
  h += '<button class="czrn" data-uid="' + ea(r.uid || "") + '">' + ea(nm) + "</button>";
  h += '<div class="czrm">' + (r.s ? '<span class="czrs">' + "★★★★★".slice(0, Math.round(r.s)) + "</span> " : "") + ea(when(r.ts)) + "</div>";
  h += "</div></div>";
  if (r.t) h += '<div class="czrx">' + ea(r.t) + "</div>";
  const mine = !!(S.user && r.uid === S.user.uid);
  const n = (lk && lk.n) || 0, on = !!(lk && lk.on);
  const cnt = '<b class="lkn">' + n + "</b>";
  h += '<div class="czrft">' + (mine
    ? '<span class="czrlk" style="cursor:default">♥ ' + cnt + "</span>"
    : '<button class="czrlk' + (on ? " on" : "") + '" data-rid="' + ea(r._id || "") + '" data-on="' + (on ? 1 : 0) + '">♥ ' + cnt + "</button>"
      + '<button class="czrrep" data-rrep="' + ea(r._id || "") + '" data-ruid="' + ea(r.uid || "") + '">بلاغ</button>'
      + '<button class="czrrep" data-rblk="' + ea(r.uid || "") + '" data-rnm="' + ea(nm) + '">حظر</button>') + "</div>";
  h += "</div>";
  return h;
}

function revBlock(workId, kind, list, lk) {
  const mine = list.filter(r => S.user && r.uid === S.user.uid)[0] || null;
  /* الهيدر وقايمة المراجعات انتقلوا للبانل في index.html — هنا الفورم بس
     (الكتابة والتعديل)، عشان مفيش تكرار على الصفحة. */
  let h = '<div class="czrev">';
  if (S.user) {
    h += '<div class="czrw"><div class="lbl">' + (mine ? "عدّل مراجعتك" : "اكتب مراجعتك") + "</div>";
    h += '<textarea id="czRevTxt" maxlength="600" placeholder="رأيك في العمل...">' + ea(mine ? mine.t : "") + "</textarea>";
    h += '<div class="czst" data-stars="' + (mine ? mine.s || 0 : 0) + '">';
    for (let i = 1; i <= 5; i++) h += '<button data-star="' + i + '" class="' + (mine && mine.s >= i ? "on" : "") + '">★</button>';
    h += "</div>";
    /* RULE (مراجعة): مفيش رفض صامت — النشر بيشتغل باسم «مستخدم» وبنقول للمستخدم يظبط الاسم */
    if (!S.nick) h += '<div class="cznickhint">هتنشر باسم «مستخدم» — تقدر تحط اسمك من <button type="button" data-goacct="1">حسابي</button></div>';
    h += '<button class="pub" id="czRevPub">' + (mine ? "حدّث المراجعة" : "انشر المراجعة") + "</button>";
    h += "</div>";
  } else {
    h += '<div class="czrq">عايز تكتب مراجعة؟ سجّل دخولك الأول.<button data-goacct="1">تسجيل الدخول</button></div>';
  }
  h += "</div>";
  return h;
}

async function paintReviews(host, workId, kind) {
  if (!host || !workId) return;
  /* RULE (b473): لو فيه قايمة متخزنة بنرسمها على طول من غير أي قراءة ومن غير فحص،
     وكمان لو الفحص فشل (كوتة/شبكة) الشريط بيعرض المتخزن بدل ما يفضى تمامًا. */
  const _cached = rvCacheGet(workId);
  if (!_cached) {
    const ok = await probePublic();
    if (!ok) { host.innerHTML = ""; return; }
  }
  try {
    /* RULE: قراءة المراجعات بـREST مباشرة — مفيش SDK على مسار مشترك */
    const list = ((await listReviews(workId)) || []).filter(r => !blkHas(r.uid));
    list.sort((a, b) => (b.ts || 0) - (a.ts || 0));
    const lk = await likeState(list.slice(0, 8).map(r => r._id));
    host.innerHTML = revBlock(workId, kind, list, lk);
    host.querySelectorAll(".czrlk[data-rid]").forEach(b => { b.onclick = () => likeToggle(b); });
    host.querySelectorAll("[data-rrep]").forEach(b => { b.onclick = () => reportReview(b.getAttribute("data-rrep"), b.getAttribute("data-ruid")); });
    host.querySelectorAll("[data-rblk]").forEach(b => { b.onclick = () => {
      if (window.czBlock(b.getAttribute("data-rblk"), b.getAttribute("data-rnm"))) { try { paintReviews(host, workId, kind) } catch (e) {} }
    } });
    const pub = $("#czRevPub", host);
    if (pub) pub.onclick = () => publishReview(host, workId, kind);
    /* RULE (مراجعة): نفس قاعدة النجوم في كل التطبيق — نص نجمة، RTL: النص اليمين = N−٠.٥
       والنص الشمال = N، ومفيش إطفاء بالضغط على نفس النجمة. */
    host.querySelectorAll("[data-stars]").forEach(box => {
      const bs = [...box.querySelectorAll("[data-star]")];
      const paintRow = v => {
        box.setAttribute("data-stars", String(v));
        bs.forEach(x => {
          const i = +x.getAttribute("data-star");
          x.classList.toggle("on", v >= i);
          x.classList.remove("half");
        });
      };
      /* b489: نفس قاعدة التقييم — كل نجمة = رقمها، مفيش أنصاف نجوم ومفيش حساب بالبكسل */
      bs.forEach(b2 => { b2.onclick = () => paintRow(+b2.getAttribute("data-star")) });
      bs.forEach(b => { b.onclick = ev => { paintRow(valAt(ev.clientX)) } });
      paintRow(+box.getAttribute("data-stars") || 0);
    });
  } catch (e) {
    host.innerHTML = "";
  }
}

/* ---------- موافقة مسجّلة على قواعد المجتمع قبل أول محتوى (متطلب جوجل بلاي) ----------
   جوجل بتطلب موافقة تتاخد وتتسجل قبل ما المستخدم ينشر UGC، مش لينك في الفوتر.
   بنسجّلها محليًا وفي مستند الحساب (termsAt + termsVer) عشان متتطلبش تاني على أي جهاز. */
const RULESVER = "2026-12-14";
/* RULE (١٧ ديسمبر b746, QA: terms consent leaked between accounts on the same device).
   Consent is now per account: the storage key carries the uid, and S.termsAt/S.termsVer reset on any user change or sign-out. */
function termsKey(uid) { return "cz_terms_v1" + (uid ? ":" + uid : "") }
function termsLocal(uid) { try { const o = JSON.parse(localStorage.getItem(termsKey(uid || ((S.user && S.user.uid) || ""))) || "{}"); return !!(o && o.ver === RULESVER && o.at); } catch (e) { return false; } }
function termsSave() {
  const at = Date.now();
  const uid = (S.user && S.user.uid) || "";
  try { localStorage.setItem(termsKey(uid), JSON.stringify({ ver: RULESVER, at: at })); } catch (e) {}
  S.termsAt = at; S.termsVer = RULESVER; S.termsUid = uid;
  try { saveProfile({ termsAt: at, termsVer: RULESVER }); } catch (e) {}
}
window.czTermsOk = function () {
  const uid = (S.user && S.user.uid) || "";
  if (!uid) return false;
  if (termsLocal(uid)) return true;
  return !!(S.termsVer === RULESVER && S.termsAt && S.termsUid === uid);
};
window.czAskTerms = function (cb) {
  if (window.czTermsOk()) { cb && cb(); return; }
  try { const old = document.getElementById("czTerms"); if (old) old.remove(); } catch (e) {}
  const ov = document.createElement("div");
  ov.id = "czTerms";
  /* RULE (١٧ ديسمبر b738، من بلاغ المالك: «انشر المراجعة» مش بيحفظ ومفيش رسالة):
   ديالوج قواعد المجتمع كان z-index 400 وورقة التقييم #czQSheet فوقه بـ420، فزرار
   «موافق، كمّل» كان مستخبي ورا الورقة — مفيش موافقة، فالكولباك ما بيشتغلش والنشر
   بيقف في صمت. الديالوج بقى 450: فوق الورقة (420) وفوق طبقات 430/440، وتحت التوست. */
  ov.style.cssText = "position:fixed;inset:0;z-index:450;background:rgba(8,10,16,.86);display:flex;align-items:center;justify-content:center;padding:18px";
  ov.innerHTML = '<div style="background:#161b26;border:1px solid #2b3346;border-radius:16px;max-width:420px;width:100%;padding:18px 16px;color:#e9eef7;font-family:Alm,serif;line-height:1.85">'
    + '<div style="font:800 16px AlmX,serif;margin-bottom:8px">قبل ما تنشر — قواعد المجتمع</div>'
    + '<div style="font-size:13px;color:#c9cfdb">ممنوع: الإساءة أو التنمّر أو التحريض، المحتوى الجنسي، انتحال الشخصية، نشر بيانات حد من غير إذنه، والسبام. المحتوى المخالف بيتشال، والحساب اللي بيكرر ممكن يتوقف.</div>'
    + '<div style="font-size:13px;color:#c9cfdb;margin-top:8px">فيه زرار «بلاغ» على كل مراجعة وبوست، وتقدر تحجب أي مستخدم فمش هتشوف محتواه.</div>'
    + '<a href="community-rules.html" target="_blank" rel="noopener" style="display:inline-block;margin-top:10px;font-size:12.5px;color:#e8b64a">اقرا القواعد كاملة ‹</a>'
    + '<div style="display:flex;gap:8px;margin-top:14px"><button id="czTermsOk" style="flex:1;background:#e8b64a;color:#1b1f2a;border:0;border-radius:10px;padding:11px;min-height:44px;font:800 13px Alm,serif;cursor:pointer">موافق، كمّل</button>'
    + '<button id="czTermsNo" style="background:none;border:1px solid #3a4358;color:#c9cfdb;border-radius:10px;padding:11px 14px;font:700 13px Alm,serif;cursor:pointer">إلغاء</button></div>'
    + '</div>';
  document.body.appendChild(ov);
  ov.querySelector("#czTermsOk").onclick = function () { termsSave(); ov.remove(); cb && cb(); };
  ov.querySelector("#czTermsNo").onclick = function () { ov.remove(); };
};

async function publishReview(host, workId, kind, pend) {
  if (!S.user) { toast("سجّل دخولك الأول"); return; }
  let t, stars;
  if (pend) { t = pend.t; stars = pend.stars; }
  else {
    const txt = ($("#czRevTxt", host) || {}).value || "";
    const stEl = $(".czst", host);
    stars = stEl ? (+stEl.getAttribute("data-stars") || 0) : 0;
    t = txt.trim().slice(0, 600);
    if (!t && !stars) { toast("اكتب مراجعة أو حط نجوم"); return; }
    /* RULE (١٥ ديسمبر): نص المراجعة والنجوم بيتقروا **قبل** ديالوج قواعد المجتمع — الديالوج
       كان بيقفل الشيت فالنص يضيع والمراجعة ماتتنشرش من غير أي رسالة. */
    if (!window.czTermsOk()) {
      window.czAskTerms(function () { try { publishReview(host, workId, kind, { t: t, stars: stars }) } catch (e) {} });
      return;
    }
  }
  const btn = $("#czRevPub", host);
  if (btn) btn.disabled = true;
  try {
    const _cid = (function(){ try { const h = window.wfind ? window.wfind(workId) : null; const w = h && (h.w || h); return (w && w.i) ? String(w.i) : String(workId) } catch (e) { return String(workId) } })();
    const rid = (S.user.uid + "_" + _cid).replace(/[^A-Za-z0-9_-]/g, "-").slice(0, 160) + "-" + hash36(_cid);
    /* RULE: الكتابة بـREST (PATCH) — الـSDK مش مستخدم في المسار المشترك */
    const nm = S.nick || "مستخدم";
    await saveReview(rid, { uid: S.user.uid, workId: workId, kind: kind, name: nm, s: stars, t: t, ts: Date.now() });

    /* RULE (مراجعة): مصدر واحد للتقييم — النجمة اللي بتتنشر بتتكتب في المكتبة المحلية كمان */
    mirrorRating(workId, stars);
    toast(S.nick ? "نشرت مراجعتك" : "نشرت مراجعتك باسم «مستخدم» — تحب تحط اسمك من حسابي؟");
    await paintReviews(host, workId, kind);
    refreshReviews();
    try { if (typeof window.czRatPaint === "function") window.czRatPaint(workId); } catch (e) {}
  } catch (e) {
    const _em = String((e && (e.message || e.status)) || "");
    toast(/RESOURCE_EXHAUSTED|429/i.test(_em) ? "الخدمة مشغولة دلوقتي (حد الطلبات) — جرّب بعد شوية" : "مقدرناش ننشر المراجعة، جرّب تاني");
    if (btn) btn.disabled = false;
  }
}

/* refresh whatever review block is on screen (after sign-in/out) */
function refreshReviews() {
  const w = revHostWork();
  if (w && w.getAttribute("data-wid")) paintReviews(w, w.getAttribute("data-wid"), w.getAttribute("data-kind"));
  const s = revHostSong();
  if (s && s.getAttribute("data-wid")) paintReviews(s, s.getAttribute("data-wid"), "song");
}

/* ------------------------------------------------------------------ صور */
const ADMIN = "mJXpoeeRRBeNkTW6Q3DX4Npfl833";
/* قسم «صور» مقفول مؤقتًا: قواعد Firestore لسه مش منشورة، فالقسم كان بيطلع فاضي وكل رفع بيفشل.
   بيتفتح لما القواعد تتنشر (GAL_ON = true) — مفيش أي حاجة تانية محتاجة تغيير. */
const GAL_ON = true;
const GALCAP = 96000;      /* أقصى طول لصورة بعد التصغير، بالحروف (حوالي ٧٠ كيلوبايت) */
const GALKEY = "cz_myph_v1";
const GALMAX = 6;
const GALMAP = {};
/* RULE (قراءات فيرستور): كل فتح لقسم الصور كان بيقرا المستندات من جديد (المستند بيتحسب قراءة).
   دلوقتي النتيجة بتتحفظ 5 دقايق لكل عمل، وبتتمسح بعد الرفع أو الحذف عشان تبان فورًا. */
const GALCACHE = {};
const GAL_TTL = 5 * 60 * 1000;

function galIsAdmin() { return !!(S.user && S.user.uid === ADMIN); }
function galDoc(k, w) { return k + "_" + String(w).replace(/[^A-Za-z0-9_-]/g, "-").slice(0, 120); }
function galKind(k) { return k === "song" ? "أغنية" : (k === "series" ? "مسلسل" : "فيلم"); }

/* اللي رفعته ولسه مستني: محفوظ على الجهاز عشان يفضل ظاهر لصاحبه */
function galMine() {
  try { const a = JSON.parse(localStorage.getItem(GALKEY) || "[]"); return Array.isArray(a) ? a : []; }
  catch (e) { return []; }
}
function galMineSave(a) { try { localStorage.setItem(GALKEY, JSON.stringify(a.slice(0, GALMAX))); } catch (e) {} }
function galMineAdd(it) { galMineSave([it].concat(galMine().filter(x => x.id !== it.id))); }
function galMineDrop(id) { galMineSave(galMine().filter(x => x.id !== id)); }
function galMineFor(k, w) { return galMine().filter(x => x.k === k && String(x.w) === String(w)); }

/* تصغير الصورة على الجهاز قبل ما تتحفظ: أطول ضلع ٨٠٠ بيكسل، وأقل جودة تسمح بالحجم */
function galShrink(img) {
  const sizes = [800, 640, 520], qs = [0.72, 0.6, 0.5, 0.42, 0.34, 0.28];
  const nw = img.naturalWidth || img.width, nh = img.naturalHeight || img.height;
  if (!nw || !nh) return null;
  for (let i = 0; i < sizes.length; i++) {
    const s = Math.min(1, sizes[i] / Math.max(nw, nh));
    const w = Math.max(1, Math.round(nw * s)), h = Math.max(1, Math.round(nh * s));
    const cv = document.createElement("canvas");
    cv.width = w; cv.height = h;
    const cx = cv.getContext("2d");
    cx.fillStyle = "#fff";
    cx.fillRect(0, 0, w, h);
    cx.drawImage(img, 0, 0, w, h);
    for (let j = 0; j < qs.length; j++) {
      const d = cv.toDataURL("image/jpeg", qs[j]);
      if (d.length <= GALCAP) return d;
    }
  }
  return null;
}

function galBlock(k, w) {
  if (!GAL_ON) return "";
  let h = '<div class="czgal" data-galk="' + ea(k) + '" data-galw="' + ea(String(w)) + '">';
  h += '<div class="rvh"><h2>صور</h2><div class="rvc2" data-galn dir="ltr" style="display:none">0</div></div>';
  h += '<div class="galg" data-galg></div>';
  h += '<div class="galn" data-galnote></div>';
  if (S.user) {
    h += '<div class="galb"><button class="galadd" data-galadd="1">ضيف صورة</button></div>';
    h += '<input type="file" accept="image/*" data-galfile style="display:none">';
  } else {
    h += '<div class="czrq">عايز تضيف صورة للعمل ده؟ سجّل دخولك الأول.<button data-goacct="1">تسجيل الدخول</button></div>';
  }
  h += '</div>';
  return h;
}

/* RULE (١٥ ديسمبر): صور العمل كانت بتتقرا (حتى ٨٠ مستند) مع **كل** فتح صفحة عمل، حتى لو
   المستخدم عمره ما فتح قسم الصور. دلوقتي القراءة بتحصل لما القسم يقرّب من الشاشة بس. */
function galLazy(host, k, w) {
  try {
    if (!host) return;
    if (!("IntersectionObserver" in window)) { galPaint(host, k, w); return }
    var io = new IntersectionObserver(function (es) {
      for (var i = 0; i < es.length; i++) if (es[i].isIntersecting) { io.disconnect(); try { galPaint(host, k, w) } catch (e) {} ; return }
    }, { rootMargin: "200px" });
    io.observe(host);
  } catch (e) { try { galPaint(host, k, w) } catch (e2) {} }
}
async function galPaint(host, k, w, force) {
  if (!GAL_ON) return;
  if (!host) return;
  const grid = $("[data-galg]", host), note = $("[data-galnote]", host), cnt = $("[data-galn]", host);
  let list = [];
  const gkey = galDoc(k, w);
  const hit = GALCACHE[gkey];
  if (!force && hit && Date.now() - hit.t < GAL_TTL) {
    list = hit.list.map(x => Object.assign({}, x));
    list.forEach(x => { GALMAP[x.id] = x.img; });
  } else {
    let ok = false;
    try {
      const { collection, query, where, limit, getDocs } = await fb();
      const snap = await getDocs(query(collection(S.db, "works", gkey, "photos"), where("st", "==", "ok"), limit(80)));
      snap.forEach(d => {
        const x = d.data();
        GALMAP[d.id] = x.img;
        list.push({ id: d.id, img: x.img, ts: x.ts });
      });
      ok = true;
    } catch (e) {}
    if (ok) GALCACHE[gkey] = { t: Date.now(), list: list.map(x => Object.assign({}, x)) };
  }
  list.sort((a, b) => (b.ts || 0) - (a.ts || 0));
  const ids = {};
  list.forEach(x => { ids[x.id] = 1; });
  const mine = galMineFor(k, w).filter(x => !ids[x.id]);
  const still = galMine().filter(x => !ids[x.id]);
  if (still.length !== galMine().length) galMineSave(still);
  if (cnt) { cnt.textContent = String(list.length); cnt.style.display = list.length ? "" : "none"; }
  let h = "";
  const adm = galIsAdmin();
  list.forEach(x => { h += '<div class="galt" data-galopen="' + ea(x.id) + '"><img src="' + ea(x.img) + '" alt="" loading="lazy">'
    + (adm ? '<div class="galx" data-galrmok="' + ea(x.id) + '">×</div>' : '') + '</div>'; });
  mine.forEach(x => {
    GALMAP[x.id] = x.img;
    h += '<div class="galt mine" data-galopen="' + ea(x.id) + '"><img src="' + ea(x.img) + '" alt="" loading="lazy"><div class="galw">قيد المراجعة</div><div class="galx" data-galrm="' + ea(x.id) + '">×</div></div>';
  });
  if (grid) {
    grid.innerHTML = h;
    /* RULE: أزرار الصورة بتتربط مباشرة بعد الرسم، مش بالتفويض على document:
       التفويض كان سايب زرار × من غير أي استجابة على صفحة العمل. */
    grid.querySelectorAll("[data-galrm]").forEach(el => {
      el.onclick = ev => {
        ev.preventDefault(); ev.stopPropagation();
        galDel(host, k, w, el.getAttribute("data-galrm"));
      };
    });
    grid.querySelectorAll("[data-galrmok]").forEach(el => {
      el.onclick = ev => {
        ev.preventDefault(); ev.stopPropagation();
        galDelOk(host, k, w, el.getAttribute("data-galrmok"));
      };
    });
    grid.querySelectorAll("[data-galopen]").forEach(el => {
      el.onclick = ev => {
        const src = GALMAP[el.getAttribute("data-galopen")];
        if (src) { ev.preventDefault(); galLight(src); }
      };
    });
  }
  if (note && !note.getAttribute("data-keep")) {
    note.textContent = (list.length || mine.length) ? "" : "لسه مفيش صور للعمل ده. كن أول واحد يضيف صورة.";
  }
}

function galLight(src) {
  let b = document.getElementById("czLight");
  if (!b) {
    b = document.createElement("div");
    b.id = "czLight";
    b.innerHTML = '<div class="lx">×</div><img alt="">';
    document.body.appendChild(b);
    b.addEventListener("click", e => {
      if (e.target === b || e.target.className === "lx") b.classList.remove("on");
    });
  }
  b.querySelector("img").src = src;
  b.classList.add("on");
}

async function galUpload(host, k, w, file) {
  const note = $("[data-galnote]", host);
  const say = m => { if (note) { note.setAttribute("data-keep", "1"); note.textContent = m; } };
  if (!S.user) { toast("سجّل دخولك الأول"); goAccount(); return; }
  if (!file || !/^image\//.test(file.type || "")) { toast("اختار ملف صورة"); return; }
  say("بنجهّز الصورة…");
  const img = await new Promise(res => {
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
  if (!img) { say(""); toast("الصورة دي مش مدعومة، جرّب غيرها"); return; }
  const data = galShrink(img);
  if (!data) { say(""); toast("الصورة كبيرة أوي، جرّب صورة أصغر"); return; }
  say("بنرفع الصورة…");
  try {
    const { collection, addDoc } = await fb();
    /* RULE: الرفع بيروح لطابور queue، مش لصفحة العمل. الصورة بتتنقل لـworks لما المالك يوافق،
       فمفيش أي صورة غير معتمدة ممكن حد يقراها. */
    const up = addDoc(collection(S.db, "queue"), {
      uid: S.user.uid,
      st: "wait",
      img: data,
      nm: S.nick || "مستخدم",
      w: String(w),
      k: k,
      wid: galDoc(k, w),
      ts: Date.now()
    });
    /* لو الشبكة أو القواعد رفضت، الـSDK ممكن يفضل معلّق: مؤقت ٣٠ ثانية يطلّع رسالة فشل واضحة */
    const ref = await Promise.race([
      up,
      new Promise((_, rej) => setTimeout(() => rej(new Error("timeout")), 30000))
    ]);
    galMineAdd({ id: ref.id, k: k, w: String(w), img: data, ts: Date.now() });
    say("اترفعت. هتظهر للناس أول ما تتعتمد.");
    await galPaint(host, k, w, true);
  } catch (e) {
    const m = fsErrMsg(e, "مقدرناش نرفع الصورة، جرّب تاني");
    say(m);
    toast(m);
  }
}

async function galDel(host, k, w, id) {
  galMineDrop(id);
  try {
    const { doc, deleteDoc } = await fb();
    await deleteDoc(doc(S.db, "queue", id));
  } catch (e) {}
  await galPaint(host, k, w, true);
}

/* المالك بس: حذف صورة معتمدة من صفحة العمل */
async function galDelOk(host, k, w, id) {
  if (!galIsAdmin()) return;
  try {
    const { doc, deleteDoc } = await fb();
    await deleteDoc(doc(S.db, "works", galDoc(k, w), "photos", id));
  } catch (e) { toast("ماحصلش، جرّب تاني"); return; }
  await galPaint(host, k, w, true);
}

/* ------------------------------------------------------- قائمة الاعتماد */
function modHost() {
  let h = document.getElementById("czMod");
  if (!h) {
    const a = document.getElementById("czAcct");
    if (!a || !a.parentNode) return null;
    h = document.createElement("div");
    h.id = "czMod";
    a.parentNode.insertBefore(h, a.nextSibling);
  }
  return h;
}

function modCard(items) {
  if (!items.length) return '<div class="modz"><div class="mzh">صور مستنية موافقتك</div><div class="mzc">مفيش صور مستنية دلوقتي.</div></div>';
  const groups = {}, order = [];
  items.forEach(x => {
    const g = String(x.k) + "|" + String(x.w);
    if (!groups[g]) { groups[g] = { k: x.k, w: x.w, list: [] }; order.push(g); }
    groups[g].list.push(x);
  });
  let h = '<div class="modz"><div class="mzh">صور مستنية موافقتك</div>';
  order.forEach(g => {
    const gr = groups[g];
    const ttl = workTitle(gr.w, gr.k) || "عمل";
    h += '<div class="modg"><div class="mgt">' + ea(ttl) + '</div><div class="mgs">' + galKind(gr.k) + ' · ' + gr.list.length + ' صورة</div>';
    gr.list.forEach(x => {
      h += '<div class="modr" data-modrow="' + ea(x._path) + '">';
      h += '<img src="' + ea(x.img) + '" alt="" data-galopen="' + ea(x._id) + '">';
      h += '<div class="mn">' + ea(x.nm || "مستخدم") + '<small>' + ea(when(x.ts)) + '</small></div>';
      h += '<button class="ok" data-modok="' + ea(x._path) + '">موافق</button>';
      h += '<button class="no" data-modno="' + ea(x._path) + '">مرفوض</button>';
      h += '</div>';
      GALMAP[x._id] = x.img;
    });
    h += '</div>';
  });
  return h + '</div>';
}

async function modRender() {
  if (!GAL_ON) { const h0 = document.getElementById("czMod"); if (h0) h0.innerHTML = ""; return; }
  const host = modHost();
  if (!host) return;
  if (!galIsAdmin()) { host.innerHTML = ""; return; }
  host.innerHTML = '<div class="modz"><div class="mzh">صور مستنية موافقتك</div><div class="mzc">بنجيب القائمة…</div></div>';
  let items = [];
  try {
    const { collection, query, where, getDocs } = await fb();
    const snap = await getDocs(query(collection(S.db, "queue"), where("st", "==", "wait")));
    snap.forEach(d => items.push(Object.assign({ _id: d.id, _path: d.ref.path }, d.data())));
  } catch (e) {
    host.innerHTML = '<div class="modz"><div class="mzh">صور مستنية موافقتك</div><div class="mzc">مقدرناش نجيب القائمة دلوقتي.</div></div>';
    return;
  }
  items.sort((a, b) => (a.ts || 0) - (b.ts || 0));
  host.innerHTML = modCard(items);
}

async function modAct(path, ok) {
  if (!galIsAdmin()) return;
  const row = document.querySelector('[data-modrow="' + path.replace(/"/g, '\\"') + '"]');
  if (row) {
    const bs = row.querySelectorAll("button");
    for (let i = 0; i < bs.length; i++) bs[i].disabled = true;
  }
  try {
    const { doc, getDoc, setDoc, deleteDoc } = await fb();
    const src = await getDoc(doc(S.db, path));
    if (!src.exists()) throw new Error("gone");
    const q = src.data() || {};
    if (ok) {
      /* الموافقة = نسخة معتمدة في مسار العمل + مسح الطابور */
      const wid = q.wid || galDoc(q.k, q.w);
      await setDoc(doc(S.db, "works", wid, "photos", src.id), {
        uid: q.uid || "", st: "ok", img: q.img || "", nm: q.nm || "",
        w: String(q.w || ""), k: q.k || "", ts: q.ts || Date.now(), at: Date.now()
      });
    }
    await deleteDoc(doc(S.db, path));
    if (row && row.parentNode) {
      const gr = row.parentNode;
      gr.removeChild(row);
      if (gr.className === "modg" && !gr.querySelector("[data-modrow]") && gr.parentNode) gr.parentNode.removeChild(gr);
    }
  } catch (e) {
    toast("ماحصلش، جرّب تاني");
    if (row) {
      const bs = row.querySelectorAll("button");
      for (let i = 0; i < bs.length; i++) bs[i].disabled = false;
    }
  }
}

/* --------------------------------------------------------- profile pages */
function openUser(uid) {
  if (!uid) return;
  const host = $("#userView");
  if (!host) return;
  const v = document.body.getAttribute("data-view");
  if (v && v !== "user") S.prevView = v;
  window.go("user");
  window.scrollTo(0, 0);
  try { const ns = (history.state || {}); history.pushState({ u: uid, d: (ns.d || 0) + 1 }, "", "#/u/" + encodeURIComponent(uid)); } catch (e) {}
  paintUser(uid);
}

async function paintUser(uid) {
  const host = $("#userView");
  if (!host) return;
  /* RULE (١٥ ديسمبر): هيدر البروفايل كان مكتوب فيه «الحساب» دايمًا، فبروفايل حد تاني كان
     بيتقرأ كأن الزائر فاتح حسابه. العنوان بقى اسم صاحب البروفايل، و«بروفايل» لو مفيش اسم،
     و«الحساب» بس لما تكون بتشوف حسابك انت. */
  const isMev = !!(S.user && S.user.uid && S.user.uid === uid);
  host.innerHTML = '<div class="archhd"><div class="backb" data-uback><svg viewBox="0 0 24 24"><path d="M9 5l7 7-7 7"/></svg></div><h1>' + (isMev ? 'الحساب' : 'بروفايل') + '</h1></div><div class="wnote">جارٍ التحميل…</div>';
  let d = {}, revs = [], j0 = null, readErr = false;
  const readOnce = async function () {
    return await readPublicProfile(function (path) { return fsReq(path, { timeout: FS_T }) }, uid);
  };
  try {
    /* b546 (محلي): البروفايل العام بيقرا `profiles/{uid}` بس. مفيش fallback لمستند
       users/{uid} المختلط، فالمكتبة الخاصة ماتتنزّلش لمتصفح أي زائر. */
    let j = null;
    try { j = await readOnce(); }
    catch (e1) { await new Promise(function (r) { setTimeout(r, 700) }); j = await readOnce(); }
    j0 = j;
    d = (j && j.fields) ? (fsDecFields(j.fields) || {}) : {};
    const { collection, query, where, limit, getDocs } = await fb();
    const q = query(collection(S.db, "reviews"), where("uid", "==", uid), limit(50));
    const rs = await getDocs(q);
    rs.forEach(x => revs.push(Object.assign({ _id: x.id }, x.data())));
    revs.sort((a, b) => (b.ts || 0) - (a.ts || 0));
  } catch (e) { readErr = true }
  const v = profileView(j0, d);
  const isMe = !!(S.user && S.user.uid && S.user.uid === uid);
  /* b699: لو المستند العام مالوش اسم (حساب قديم اتزامن قبل ما الاسم يتكتب، أو مستند لسه
     ما اتعملش) بنقرا الاسم من users/<uid> للعرض بس — الاسم مش سري، والمكتبة الخاصة
     ماتتنزّلش وماتتعرضش. قبل كده الزائر كان بيشوف «عضو» حتى لو صاحب الحساب مختار اسم. */
  let vNick = String(v.nick || "").trim();
  if (!isMe && (!v.exists || !vNick || vNick === "عضو")) {
    try {
      const pu = await fsReq("/users/" + encodeURIComponent(uid), { timeout: FS_T });
      const ud = (pu && pu.fields) ? (fsDecFields(pu.fields) || {}) : {};
      const nn = String(ud.nick || "").trim().slice(0, 30);
      if (nn) vNick = nn;
    } catch (e) {}
  }
  const headTitle = isMe ? "الحساب" : (vNick || "بروفايل");
  const head = '<div class="archhd"><div class="backb" data-uback><svg viewBox="0 0 24 24"><path d="M9 5l7 7-7 7"/></svg></div><h1>' + ea(headTitle) + '</h1></div>';
  if (!v.exists) {
    /* مفيش مستند عام: بنقولها بصراحة، ومفيش أي قراءة للمستند الخاص كبديل. */
    if (isMe) { try { pubProfileSync() } catch (e) {} }
    /* قراءة فشلت ≠ بروفايل مش موجود: بنقول الحقيقة بدل ما ندّعي إنه مش فاتح بروفيله. */
    /* RULE (١٥ ديسمبر، من مراجعة المالك): فشل القراءة كان بيظهر لصاحب الحساب كأنه «بنجهّز
       بروفايلك العام» — ادعاء إن مفيش بروفايل وهو موجود ومش مقروء. الرسالتين بقوا منفصلين. */
    if (readErr) {
      host.innerHTML = head + '<div class="czrq">' + (isMe
        ? "مقدرناش نقرا بروفايلك دلوقتي — دي مشكلة قراءة، مش إنك من غير بروفايل. جرّب تحديث الصفحة بعد شوية."
        : "مقدرناش نحمّل البروفايل دلوقتي. حدّث الصفحة وجرّب تاني.") + '</div>';
      return
    }
    /* RULE (١٧ ديسمبر b744، بلاغ المالك: حساب جديد مالوش اسم بيفضل «بنجهّز بروفايلك العام» للأبد):
       لو صاحب الحساب نفسه ومفيش اسم، بنقول السبب صريح ونحط زرار يوديه على تحديد الاسم،
       بدل رسالة انتظار مالهاش نهاية. */
    if (isMe && !String(S.nick || "").trim()) {
      host.innerHTML = head + '<div class="czrq">محتاج تحدد «الاسم اللي هيظهر مع مراجعاتك» الأول — من غيره مفيش بروفايل عام يتعرض.<br><button type="button" id="czPubName" class="qshgo" style="margin-top:10px">حدّد اسمك</button></div>';
      try { var _pn = document.getElementById("czPubName"); if (_pn) _pn.onclick = function () { try { goAccount() } catch (e) { try { location.hash = "#/account" } catch (e2) {} } }; } catch (e) {}
      return;
    }
    host.innerHTML = head + '<div class="czrq">' + (isMe ? "بنجهّز بروفايلك العام… افتح الصفحة تاني بعد لحظة." : (vNick ? ea(vNick) + " — لسه مفيش بروفايل عام بيتعرض." : "عضو. لسه مش فاتح بروفايله.")) + "</div>";
    return;
  }
  const nm = vNick || v.nick;
  const av = v.avatar;
  let h = head;
  h += '<div class="uhd"><div class="uav"><img id="czUav" src="' + ea(av) + '" alt="" onerror="this.onerror=null;this.src=window.__czAVFB"></div>';
  h += "<div><div class=\"un\">" + ea(nm) + "</div><div class=\"uc\">" + (revs.length ? revs.length + " مراجعة" : "لسه مفيش مراجعات") + "</div></div></div>";
  const favs = v.favourites || {};
  FAVKINDS.forEach(k => {
    const arr = (Array.isArray(favs[k]) ? favs[k] : []).filter(x => typeof x === "string").slice(0, FAVMAX);
    const cells = [];
    for (let i = 0; i < arr.length; i++) { const c = favSlot(k, arr[i], true); if (c) cells.push(c); }
    if (!cells.length) return;
    while (cells.length < Math.min(FAVMAX, 5)) cells.push('<div class="fvcol"><div class="fsl em' + (k === "song" ? " sg" : "") + '"></div></div>');
    h += '<div class="fvs"><div class="fvh"><div class="fvt">' + FAVTITLE[k] + '</div><div class="fvc">' + favLabel(arr.length) + "</div></div>";
    h += '<div class="fvr">' + cells.join("") + "</div></div>";
  });
  h += '<div class="urev"><div class="fvh"><div class="fvt">مراجعاته</div><div class="fvc" dir="ltr">' + revs.length + "</div></div>";
  if (!revs.length) h += '<div class="czrq">لسه مفيش مراجعات مكتوبة.</div>';
  else revs.forEach(r => {
    const ttl = workTitle(r.workId, r.kind);
    h += '<div class="uitem"><div class="uib"><div class="uwt" data-wopen="' + ea(r.workId) + '" data-wkind="' + ea(r.kind) + '">' + ea(ttl || "عمل") + "</div>";
    h += '<div class="uws">' + (r.s ? '<span class="czrs">' + "★★★★★".slice(0, Math.round(r.s)) + "</span> " : "") + ea(when(r.ts)) + "</div>";
    if (r.t) h += '<div class="uwx">' + ea(r.t) + "</div>";
    h += "</div></div>";
  });
  h += "</div>";
  host.innerHTML = h;
}

function workTitle(id, kind) {
  try {
    if (kind === "song") return songTitle(id, "");
    const wf = window.wfind ? window.wfind(id) : null;
    return wf && wf.w ? wf.w.t : "";
  } catch (e) { return ""; }
}
function goAccount() {
  const v = document.body.getAttribute("data-view");
  if (v && v !== "account") S.prevView = v;
  window.go("account");
  window.scrollTo(0, 0);
}

/* ---------------- مفضلة «حسابي»: ٣ خانات × ٥ مقاعد + منتقي من الكتالوج ---------------- */
/* ---------- المفضلة: مصدر واحد ----------
   الرفوف هنا كانت بتقرا من بروفايل السوشيال (PROF.favs) بس، والقلوب في صفحات الأعمال
   والأغاني بتكتب في سجل المكتبة (cz_user_v1). فالنتيجة إن اللي يتضاف بالقلب مايظهرش
   في الرف، والـ+ في الرف مايضيفش. دلوقتي الاتنين على نفس السجل. */
/* RULE (مراجعة): التقييم بيتكتب في مكانين مع بعض دايماً — cz_user_v1 (المحلي) وreviews (السيرفر).
   أي مسار بيحفظ تقييم لازم يعدّي من هنا، عشان الهيدر والمكتبة والمنتقي مايختلفوش. */
function mirrorRating(id, stars) {
  if (!id) return;
  try {
    const st = favStoreGet();
    const r = st[id] || {};
    /* RULE (١٥ ديسمبر): ماينفعش نكتب صفر فوق تقييم موجود — ده اللي كان بيخلّي ★٥ يبقى ٠ بعد
       أي مسار بيمر من هنا من غير نجوم. */
    if (!(+stars > 0)) return;
    r.r = +stars;
    r.ts = Date.now();
    r.rts = r.ts;   /* ختم التقييم — بيحكم الدمج مع السيرفر */
    st[id] = r;
    favStoreSet(st);
  } catch (e) {}
  try { if (window.czCloudPush) window.czCloudPush(id); } catch (e) {}
  try { if (typeof window.paintAllQA === "function") window.paintAllQA(); } catch (e) {}
  try { if (typeof window.libRender === "function") window.libRender(); } catch (e) {}
}
function favStoreGet() { try { return JSON.parse(localStorage.getItem("cz_user_v1") || "{}") || {}; } catch (e) { return {}; } }
function favStoreSet(o) {
  try { localStorage.setItem("cz_user_v1", JSON.stringify(o)); } catch (e) {}
  try { if (window.UST) { for (const k in o) UST[k] = o[k]; } } catch (e) {}
}
function favKindOf(id) {
  try { if (window.wfind) { const f = wfind(id); const w = f && (f.w || f); if (w) return (w.k === "film") ? "film" : "series"; } } catch (e) {}
  if (/^cz_song_/.test(String(id))) return "song";
  try { if (typeof songMeta === "function" && songMeta(id)) return "song"; } catch (e) {}
  /* RULE (مراجعة): الأعمال الأجنبية (Q-ids) كانت بتتعدّ في عدّاد المفضلة وماتتعرضش على الرف
     لأن نوعها مش معروف. بنعتبرها «فيلم» عشان الرف والعدّاد يتفقوا.
     RULE (١٥ ديسمبر): بقت تاخد نوعها الحقيقي (wk) من فهرس الأجنبي — مسلسل أجنبي مكانه
     «مسلسلاتي» مش «أفلامي». */
  try {
    const r = window.libResolve ? window.libResolve(id) : null;
    if (r) {
      if (r.k === "song") return "song";
      if (r.wk === "series" || r.k === "series") return "series";
      if (r.k === "foreign") return "film";
      return "film";
    }
  } catch (e) {}
  /* RULE (١٥ ديسمبر): عمل أجنبي قبل ما فهرس الأجنبي يوصل: بنعرضه على الرف كفيلم مؤقتًا
     (بدل ما يختفي خالص من الرفوف) وبنجيب الفهرس ونعيد الرسم، فيروح لمسلسلاتي لو مسلسل. */
  if (/^Q\d+$/.test(String(id))) {
    try { if (!window.__fxShelf) { window.__fxShelf = 1; if (window.fxload) window.fxload(function () { try { czFavMount() } catch (e) {} }) } } catch (e) {}
    return "film";
  }
  return null;
}
function favStoreIds(k) {
  const o = favStoreGet(), out = [];
  for (const id in o) { const r = o[id] || {}; if (r.l && favKindOf(id) === k) out.push(id); }
  return out;
}
/* هوية العمل نفسه: عنوان + سنة. بتستخدم عشان نفس العمل مايظهرش مرتين (بمعرّفين مختلفين)
   ولا يتحسب مرتين في العدّاد. */
function favIdent(id) {
  try {
    const w = window.wfind ? window.wfind(id) : null;
    const x = w && (w.w || w);
    if (x && x.t) return String(x.t).trim() + "|" + String(x.y || "");
    const r = window.libResolve ? window.libResolve(id) : null;
    if (r && r.x && r.x.t) return String(r.x.t).trim() + "|" + String(r.x.y || "");
    if (r && r.t) return String(r.t).trim() + "|" + String((r.x && r.x.y) || "");
    const m = songMeta(id);
    if (m) return "song|" + String(m.ar || m.t || "").trim();
  } catch (e) {}
  return "";
}
function czFavArr(k) {
  /* RULE (مراجعة): مصدر واحد للمفضلة — cz_user_v1. قايمة favs في المستند بقت مرآة بتتحدّث
     عند كل تغيير (favsMirrorFromStore) مش مخزن مستقل بيتقرأ منه الرف. */
  const st = favStoreGet(), a = favStoreIds(k);
  a.sort((x, y) => ((st[y] || {}).ts || 0) - ((st[x] || {}).ts || 0));
  /* نفس العمل بمعرّفين (n…/s…/f…) كان بيظهر في رفّين وبيتعدّ مرتين — بنشيل التكرار */
  const seen = {};
  return a.filter(id => {
    const key = favIdent(id);
    if (!key) return true;
    if (seen[key]) return false;
    seen[key] = 1;
    return true;
  });
}
/* المرآة: بتتبني من المكتبة المحلية بالكامل وبتتحفظ في مستند المستخدم، فالمزامنة بين
   الأجهزة تفضل شغالة والقوايم ماتتقادمش (كانت بتفضل فيها مفضلات قديمة اتشالت). */
function favsMirrorFromStore() {
  const st = favStoreGet(), on = Object.keys(st).filter(id => st[id] && st[id].l);
  const out = { film: [], series: [], song: [] };
  on.sort((a, b) => ((st[b] || {}).ts || 0) - ((st[a] || {}).ts || 0));
  on.forEach(id => {
    let k = "film";
    try { const r = window.libResolve ? window.libResolve(id) : null; if (r && r.k === "song") k = "song"; else if (r && r.k === "series") k = "series"; } catch (e) {}
    FAVKINDS.forEach(kk => { if ((PROF.favs[kk] || []).indexOf(id) >= 0) k = kk; });
    if (out[k].indexOf(id) < 0) out[k].push(id);
  });
  PROF.favs = out;
  try { if (typeof saveProfile === "function") saveProfile(); } catch (e) {}
}
window.czFavMirror = favsMirrorFromStore;
/* RULE (مراجعة): أي كارت بوستره مش موجود أو لسه بيتحمّل بيعرض اسم العمل والسنة جوه المربع
   بدل مربع فاضي. الصورة لما توصل بتغطي النص لأنها فوقه، فمفيش ازدواج ولا وميض. */
window.czPosterGuard = function () {
  var hosts = document.querySelectorAll('#cnow .ncw,#clsrail .pc,#schrail .ccard,#rdrail .ccard');
  for (var i = 0; i < hosts.length; i++) {
    var h = hosts[i];
    var box = h.querySelector('.nc') || h.querySelector('.cb') || h;
    if (!box || box.querySelector('.pf')) continue;
    var img = box.querySelector('img');
    if (!img) continue;
    var tn = h.querySelector('.nct,.ct,.t'), yn = h.querySelector('.cy,.y');
    var t = tn ? tn.textContent.trim() : '';
    if (!t) continue;
    var y = yn ? yn.textContent.trim() : '';
    if (img.complete && img.naturalWidth > 0) continue;
    var d = document.createElement('span'); d.className = 'pf';
    d.appendChild(document.createTextNode(t));
    if (y) { var em = document.createElement('i'); em.textContent = y.slice(0, 26); d.appendChild(em) }
    box.insertBefore(d, box.firstChild);
    /* الاسم جوه المربع بديل عن السطر اللي تحته، فبنخفيه لحد ما الصورة توصل */
    var below = (tn && !box.contains(tn)) ? tn : null;
    if (below) below.style.visibility = 'hidden';
    (function (dd, im, bl) {
      var drop = function () {
        if (dd && dd.parentNode) dd.parentNode.removeChild(dd);
        if (bl) bl.style.visibility = '';
      };
      im.addEventListener('load', drop);
      setTimeout(function () { if (im.complete && im.naturalWidth > 0) drop() }, 1500);
    })(d, img, below);
  }
};
(function () {
  var run = function () { try { window.czPosterGuard() } catch (e) {} };
  [600, 1500, 3000, 5000, 8000, 12000].forEach(function (ms) { setTimeout(run, ms) });
  document.addEventListener('error', function (ev) {
    var t = ev && ev.target;
    if (t && t.tagName === 'IMG') setTimeout(run, 60);
  }, true);
})();
function czFavShelves() {
  /* قبل الرسم: أي أغنية مفضلة لسه مش محلولة نجيب اسمها من الفهرس المخفّف ونعيد الرسم مرة */
  try {
    const need = czFavArr("song").filter(id => {
      if (window.__SN && window.__SN[id]) return false;
      const r = window.libResolve ? window.libResolve(id) : null;
      if (!r) return true;
      const t = String((r && r.t) || "");
      return !t || /^cz_/.test(t);
    });
    if (need.length) {
      const started = snNeed(need, function () { try { czFavMount() } catch (e) {} });
      /* لو الفهرس المخفّف خلص ومازال فيه أسماء ناقصة (فشل شبكة مثلًا)، الكتالوج الكامل
         هو الملاذ الأخير — نفس المصدر اللي صفحة الأغنية بتقرا منه. */
      if (!started && !SNFALL && window.sdLoad) { SNFALL = 1; try { sdLoad(function () { try { czFavMount() } catch (e) {} }) } catch (e) {} }
    }
  } catch (e) {}
  let h = '<div class="czfavs" id="czFavs">';
  FAVKINDS.forEach(k => {
    const arr = czFavArr(k).slice(0, FAVMAX), cells = [];
    for (let i = 0; i < arr.length; i++) {
      const c = favSlot(k, arr[i], false);
      /* RULE (مراجعة): لو السجل مش موجود في الكتالوج، الرف مابيعلقش — بيعرض كارت نص
         بالاسم اللي عندنا وزر الحذف، بدل «بيتحمّل…» للأبد. */
      const fb = favFallbackName(arr[i]);
      /* RULE (١٥ ديسمبر): الكارت الاحتياطي كان بيكتب الاسم مرتين (جوه البلاطة وتحتها)،
         ولما الاسم مش معروف كان بيطلع «بدون عنوان» كعنوان كارت. دلوقتي البلاطة بتاخد
         حرف/رمز، والاسم بيتكتب مرة واحدة تحت، ولو مش معروف بنقولها صريحة. */
      const _glyph = fb === "بدون عنوان" ? (k === "song" ? "♪" : "؟") : String(fb).trim().charAt(0);
      const _lab = fb === "بدون عنوان" ? (k === "song" ? "أغنية مش في الكتالوج" : "مش في الكتالوج") : fb;
      cells.push(c || ('<div class="fvcol"><div class="fsl np2" data-favrm="' + k + '" data-favid="' + ea(arr[i]) + '"><b>' +
        ea(_glyph) + '</b></div><div class="fvn">' + ea(_lab) + '</div></div>'));
    }
    const filled = cells.length;
    /* RULE (مراجعة): الرف الفاضي مايتعرضش كشبكة خانات — سطر واحد قصير وزرار واحد.
       شبكة الـ«+» كانت بتتقري كأن فيها محتوى ناقص، والرفوف الفاضية كانت بتاخد نص الشاشة. */
    if (!filled) {
      /* RULE (مراجعة): «فاضي» مش زي «بيتحمّل». لو فيه مفضلات في المكتبة بس الكتالوج
         لسه ماجاش، بنقول بيتحمّل مش «لسه مفيش أعمال» — وبعد ١٢ ثانية بنقول إننا مش قادرين. */
      /* RULE (١٩ ديسمبر، بلاغ QA على بيلد ٠٣٥٠): «لسه مفيش أعمال هنا» كانت بتطلع وفي المكتبة
         مفضلة فعلًا، والرف مايعيدش المحاولة أبدًا — لأن شرط الانتظار كان بيتحسب من القايمة
         بعد الفلترة بالنوع (اللي بتكون فاضية لحد ما الكتالوج يوصل)، مش من المخزن نفسه.
         بقى الشرط على المخزن: أي سجل عنده l يخلي الرف «بيتحمّل» ويعيد المحاولة لحد ما
         الكتالوج يوصّل نوعه، ولو ماجاش بيقول الحقيقة بدل ما يقول «مفيش أعمال». */
      /* «مش محلول» = سجل مفضلة لسه نوعه مش معروف (الكتالوج ماجاش). السجل اللي نوعه معروف
         ومش من القسم ده مش بيخلي الرف يستنى — عشان قسم فاضي فعلًا مايفضلش يقول «بيتحمّل». */
      const unresolved = (function () {
        const _st = favStoreGet(); let _n = 0;
        for (const _id in _st) {
          if (!_st[_id] || !_st[_id].l) continue;
          let _k = null; try { _k = favKindOf(_id) } catch (e) { _k = null }
          if (!_k) _n++;
        }
        return _n;
      })();
      const pending = arr.length > 0 || unresolved > 0;
      const stuck = pending && czFavRender._n >= 10;
      h += '<div class="fvs"><div class="fvh"><div class="fvt">' + FAVTITLE[k] + '</div><div class="fvc"></div></div>'
         + (pending
            ? '<div class="fvn0"><span>' + (stuck ? 'مش قادرين نحمّل الرف دلوقتي.' : 'بيتحمّل…') + '</span>'
              + (stuck ? '<button type="button" class="fvnb" data-favreload="1">جرّب تاني</button>' : '')
              + '</div>'
            : '<div class="fvn0"><span>لسه مفيش ' + (k === "song" ? "أغاني" : "أعمال") + ' هنا.</span>'
              + '<button type="button" class="fvnb" data-favadd="' + k + '">اختار من الكتالوج</button></div>')
         + '</div>';
      return;
    }
    const padTo = Math.min(FAVMAX, filled + 1);
    for (let i = filled; i < padTo; i++) cells.push('<div class="fvcol"><div class="fsl em" data-favadd="' + k + '">+</div></div>');
    h += '<div class="fvs"><div class="fvh"><div class="fvt">' + FAVTITLE[k] + '</div><div class="fvc">' + favLabel(filled) + '</div></div><div class="fvr">' + cells.join("") + '</div></div>';
  });
  h += '<div class="fvn2">دوس + تختار من الكتالوج، و× تشيل. المفضلة بتتحفظ في حسابك.</div></div>';
  return h;
}
/* RULE (مراجعة): الرفوف كلها على عرض واحد = أوسع رف، والكتلة مثبّتة على اليمين،
   فحروف العناوين على عمود واحد. الصف نفسه بيفضل متقلّص على عدد بطاقاته. */
function czFavAlign() {
  const host = $("#czFavHost"); if (!host) return;
  const shelves = [...host.querySelectorAll(".fvs")];
  if (!shelves.length) return;
  shelves.forEach(s => { s.style.width = "" });
  let mx = 0;
  shelves.forEach(s => {
    const r = s.querySelector(".fvr") || s.querySelector(".fvn0");
    if (r) mx = Math.max(mx, r.getBoundingClientRect().width);
  });
  if (mx > 0) shelves.forEach(s => { s.style.width = Math.ceil(mx) + "px" });
}
function czFavMount() {
  const el = $("#czFavHost"); if (!el) return;
  /* b558: لو الدخول واقع في الخطأ، الرفوف اللي على الجهاز مش بيانات الحساب — منعرضهاش
     كأنها حقيقية. بنقول الحقيقة وبنرجّع طريق إعادة المحاولة. */
  /* RULE (١٧ ديسمبر، مراجعة المالك: «وقت التحميل مفيش أي كلام عن مش قادرين نتحقق»):
     التحذير بيتقرر من حالة الحساب المحسومة (czAcctState)، مش من S.auth الخام — عشان
     ما يطلعش وقت ما الجلسة لسه بترجع. pending = تحميل، مفيش تحذير. */
  try {
    let _st = "none"; try { if (typeof window.czAcctState === "function") _st = window.czAcctState() } catch (e) {}
    if (_st === "error" && !S.user && !S.signingOut && !S.gone) {
      el.innerHTML = '<div class="czrq">مفضلة الجهاز مش ظاهرة دلوقتي لأننا مش قادرين نتحقق من حسابك. جرّب «إعادة المحاولة» فوق.</div>';
      return;
    }
  } catch (e) {}
  el.innerHTML = czFavShelves(); try { czFavAlign() } catch (e) {}
}
/* RULE (١٩ ديسمبر، بلاغ QA على بيلد ٠٤٥٠): القلب ♡ في صفحة العمل بيتنفّذ من inline_10.js
   (data-qact="love")، وملف social.js موديول فمفيش دالة منه عالمية. من غير الباب ده،
   الإضافة من صفحة العمل كانت بتحدّث العدّاد (libRender) وتسيب رفوف «حسابي» قديمة،
   والإزالة بـ× كانت شغالة لأنها جوه الموديول. */
window.czFavRender = czFavRender;
function czFavRender() {
  const el = $("#czFavHost");
  if (!el) return;
  el.innerHTML = czFavShelves();
  try { czFavAlign() } catch (e) {}
  /* RULE (مراجعة): الرف بيرسم قبل ما كتالوج الأعمال يخلص تحميل، فمابيلاقيش العمل
     ويفضل فاضي والعدّاد بيعدّه. بنعيد المحاولة لحد ما الكتالوج يوصل. */
  try {
    /* RULE (مراجعة): العدّ كان على الرف كله — فبمجرد ما رف الأفلام يرسم، رف الأغاني
       اللي لسه «بيتحمّل…» مايتعادش رسمه أبدًا. بقى العدّ لكل قسم لوحده. */
    const pendingSecs = [].filter.call(el.querySelectorAll(".fvs"), s => /بيتحمّل…/.test(s.textContent)).length;
    if (pendingSecs > 0) {
      czFavRender._n = (czFavRender._n || 0) + 1;
      if (czFavRender._n === 4 && !czFavRender._sd) { czFavRender._sd = 1; try { if (window.sdLoad) sdLoad(function () { czFavRender() }) } catch (e) {} }
      if (czFavRender._n < 10) setTimeout(czFavRender, 1200);
      else if (czFavRender._n === 10) { czFavRender._n = 11; czFavRender(); }
    } else { czFavRender._n = 0 }
  } catch (e) {}
}
let FVPK = null;
function czFavClose() { const o = $("#czFvp"); if (o) o.remove(); FVPK = null; }
function favLabel(n) { return n > FAVMAX ? ("أحدث " + FAVMAX + " من " + n) : String(n); }
function czFavPicker(k) {
  // pagination on scroll inside the picker list
  setTimeout(function(){ var b=document.getElementById('czFvl'); if(b&&!b._czScr){ b._czScr=1; b.addEventListener('scroll',function(){ if(this.scrollTop+this.clientHeight>=this.scrollHeight-120) czFavMore(); },{passive:true}); } },50);
  czFavClose();
  const ttl = { film: "اختار أفلام", series: "اختار مسلسلات", song: "اختار أغاني" }[k] || "اختار";
  const ov = document.createElement("div");
  ov.className = "fvp"; ov.id = "czFvp";
  ov.innerHTML = '<div class="fvpb"><div class="fvph"><b>' + ttl + '</b><button class="fvpx" data-fvpx>×</button></div>' +
    '<input id="czFvq" class="fvq" placeholder="' + (k === "song" ? "اسم الأغنية أو المطرب…" : "اسم العمل…") + '">' +
    '<div class="fvpl" id="czFvl"></div></div>';
  document.body.appendChild(ov);
  FVPK = k;
  const q = ov.querySelector("#czFvq");
  if (q) q.addEventListener("input", czFavList);
  ov.addEventListener("click", ev => { if (ev.target === ov) czFavClose(); });
  czFavList();
  try { if (q) q.focus(); } catch (e) {}
}
/* تطبيع عربي للبحث: تشيل التشكيل والتطويل وتوحّد الألف والهمزات والتاء المربوطة والياء */
function favNorm(s) {
  /* بحث واحد لكل التطبيق: نفس التطبيع العربي بتاع norm في index.html */
  if (typeof norm === "function") { try { return norm(s) } catch (e) {} }
  return String(s == null ? "" : s)
    .replace(/[\u064B-\u0652\u0670\u0640]/g, "")
    .replace(/[\u0623\u0625\u0622\u0671]/g, "\u0627")
    .replace(/\u0629/g, "\u0647")
    .replace(/[\u0649\u0626]/g, "\u064A")
    .replace(/\u0624/g, "\u0648")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
}
/* كل النتايج المطابقة (نصوص بس، من غير أي DOM)، والرسم بعد كده على دفعات */
function czFavRows(k, query) {
  const q = favNorm(query), out = [];
  if (k === "song") {
    const sg = (window.SD && SD.singers) ? SD.singers : [];
    for (let i = 0; i < sg.length; i++) {
      const s = sg[i] || {}, rows = s.s || [], sn = s.a || s.e || s.name || s.en || "", snn = favNorm(sn);
      for (let j = 0; j < rows.length; j++) {
        const r = rows[j]; if (!r || !r[0]) continue;
        const nm = (typeof window.songNames === "function") ? window.songNames(r) : { t: r[1] || "", ar: "" };
        const t = nm.ar || nm.t || "";
        if (q && favNorm(t).indexOf(q) < 0 && favNorm(nm.t).indexOf(q) < 0 && snn.indexOf(q) < 0) continue;
        out.push({ id: r[0], t: t, sub: sn });
      }
    }
  } else {
    const list = (window.FD && (FD[k === "film" ? "film" : "series"])) || [];
    for (let i = 0; i < list.length; i++) {
      const it = list[i]; if (!it || !it.i) continue;
      const t = it.t || "", y = it.y ? String(it.y) : "";
      if (q && favNorm(t).indexOf(q) < 0 && favNorm(y).indexOf(q) < 0) continue;
      out.push({ id: it.i, t: t, sub: y });
    }
  }
  return out;
}
var FVPAGE = 40, FVROWS = [], FVOFF = 0;
function czFavRowHTML(k, r, cur) {
  const on = cur.indexOf(r.id) >= 0;
  let im = "";
  if (k === "song") { const p = singerPic(r.id); if (p) im = '<img loading="lazy" decoding="async" src="' + ea(p) + '" alt="" onerror="this.remove()">'; }
  else {
    const wf = window.wfind ? window.wfind(r.id) : null;
    const u = wf && wf.w && (wf.w.u || wf.w.v);
    if (u) im = '<img loading="lazy" decoding="async" src="' + ea(u) + '" alt="" onerror="this.remove()">';
  }
  return '<div class="fvrow">' + (im || '<div class="fvph2"></div>') + '<div class="fvn3">' + ea(r.t) + (r.sub ? '<small>' + ea(r.sub) + '</small>' : '') + '</div>' +
    '<button class="' + (on ? "on" : "") + '" data-fvadd="' + k + '" data-fvid="' + ea(r.id) + '">' + (on ? "✓ مضاف" : "إضافة") + '</button></div>';
}
function czFavMore() {
  const box = $("#czFvl"); if (!box || !FVROWS.length) return;
  if (FVOFF >= FVROWS.length) return;
  const k = FVPK, cur = czFavArr(k), part = FVROWS.slice(FVOFF, FVOFF + FVPAGE);
  let h = "";
  for (let i = 0; i < part.length; i++) h += czFavRowHTML(k, part[i], cur);
  FVOFF += part.length;
  if (FVOFF === part.length) box.innerHTML = h; else box.insertAdjacentHTML("beforeend", h);
  const more = FVOFF < FVROWS.length;
  let tail = document.getElementById("czFvmore");
  if (more) {
    if (!tail) { tail = document.createElement("div"); tail.id = "czFvmore"; tail.className = "fve"; tail.textContent = "كمّل تحت عشان تشوف أكثر"; box.appendChild(tail); }
  } else if (tail) tail.remove();
}
function czFavList() {
  const box = $("#czFvl"); if (!box || !FVPK) return;
  const k = FVPK, q = (($("#czFvq") || {}).value || "");
  FVROWS = czFavRows(k, q); FVOFF = 0;
  if (!FVROWS.length) { box.innerHTML = '<div class="fve">مفيش نتايج.</div>'; return; }
  czFavMore();
}

/* ------------------------------------------------------------------ hooks */
function injectWorkFav() {
  try {
    const host = document.getElementById("workView");
    const ph0 = host && host.querySelector(".wph");
    if (!ph0 || !window.WCUR) return;
    const hit = window.wfind(window.WCUR);
    if (!hit || !hit.w) return;
    const k = hit.w.k === "film" ? "film" : "series";
    if (!host.querySelector(".czworkfav")) {
      const d = document.createElement("div");
      d.className = "czworkfav";
      d.style.textAlign = "right";
      d.innerHTML = favBtn(k, hit.w.i);
      ph0.insertAdjacentElement("afterend", d);
    }
    let gal = document.getElementById("czGalWork");
    if (!gal) {
      gal = document.createElement("div");
      gal.id = "czGalWork";
      host.appendChild(gal);
    }
    let rev = document.getElementById("czRevWork");
    if (!rev) {
      rev = document.createElement("div");
      rev.id = "czRevWork";
      host.appendChild(rev);
    }
    if (gal.parentNode === host) host.insertBefore(gal, rev);
    gal.innerHTML = galBlock(k, hit.w.i);
    galLazy(gal, k, hit.w.i);
    rev.setAttribute("data-wid", hit.w.i);
    rev.setAttribute("data-kind", k);
    paintReviews(rev, hit.w.i, k);
  } catch (e) {}
}

function injectSongFav(id) {
  try {
    const sheet = document.querySelector("#sheetin .songsheet");
    if (!sheet || !id) return;
    let f = sheet.querySelector(".czsongfav");
    if (!f) {
      f = document.createElement("div");
      f.className = "czsongfav";
      f.style.marginTop = "8px";
      f.innerHTML = favBtn("song", id, " hb2");
      const ctl = sheet.querySelector(".sctl");
      if (ctl) ctl.insertAdjacentElement("afterend", f); else sheet.appendChild(f);
    }
    let gal = document.getElementById("czGalSong");
    if (!gal) {
      gal = document.createElement("div");
      gal.id = "czGalSong";
      sheet.appendChild(gal);
    }
    let rev = document.getElementById("czRevSong");
    if (!rev) {
      rev = document.createElement("div");
      rev.id = "czRevSong";
      sheet.appendChild(rev);
    }
    if (gal.parentNode === sheet) sheet.insertBefore(gal, rev);
    gal.innerHTML = galBlock("song", id);
    galLazy(gal, "song", id);
    rev.setAttribute("data-wid", id);
    paintReviews(rev, id, "song");
  } catch (e) {}
}

function hook() {
  if (window.wdraw && !window.wdraw._cz) {
    const orig = window.wdraw;
    const wrapped = function () {
      const r = orig.apply(this, arguments);
      try { injectWorkFav(); } catch (e) {}
      return r;
    };
    wrapped._cz = 1;
    window.wdraw = wrapped;
  }
  if (window.songSheet && !window.songSheet._cz) {
    const orig = window.songSheet;
    const wrapped = function (id) {
      const r = orig.apply(this, arguments);
      try { injectSongFav(id); } catch (e) {}
      return r;
    };
    wrapped._cz = 1;
    window.songSheet = wrapped;
  }
  if (window.libRender && !window.libRender._cz) {
    const orig = window.libRender;
    const wrapped = function () {
      const r = orig.apply(this, arguments);
      try { profRender(); } catch (e) {}
      return r;
    };
    wrapped._cz = 1;
    window.libRender = wrapped;
  }
}

/* ----------------------------------------------------------------- events */
document.addEventListener("click", function (e) {
  const t = e.target;
  if (!t || !t.closest) return;
  let c;
  if ((c = t.closest("[data-fav]"))) {
    const k = c.getAttribute("data-fav"), id = c.getAttribute("data-favid"), r = toggleFav(k, id);
    if (r.full) { toast("الحد ٥ — شيل واحد الأول"); return; }
    if (!r.ok) { toast("ماتحفظش، جرّب تاني"); return; }
    document.querySelectorAll('[data-fav="' + k + '"]').forEach(b => {
      if (b.getAttribute("data-favid") === id) b.classList.toggle("on", r.on);
    });
    czFavRender();
    /* RULE (١٩ ديسمبر، بلاغ QA على بيلد ٠٣٥٠): القلب من صفحة العمل كان بيحدّث الرفوف بس،
       وأرقام «حسابي» (تایل المفضلة) تفضل قديمة لحد ما الصفحة تتعاد. بنعيد رسم المكتبة
       والأرقام هنا كمان، بنفس ترتيب مسار الإزالة بـ× تحت. */
    try { if (typeof window.libRender === "function") window.libRender(); } catch (e) {}
    try { if (typeof window.paintAllQA === "function") window.paintAllQA(); } catch (e) {}
    return;
  }
  if ((c = t.closest("[data-favrm]"))) {
    e.stopPropagation();
    toggleFav(c.getAttribute("data-favrm"), c.getAttribute("data-favid"));
    profRender();
    czFavRender();
    /* RULE (مراجعة): الإزالة بـ× لازم تحدّث عدّادات حسابي فورًا، مش بعد reload */
    try { if (typeof window.libRender === "function") window.libRender(); } catch (e) {}
    try { if (typeof window.paintAllQA === "function") window.paintAllQA(); } catch (e) {}
    return;
  }
  if ((c = t.closest("[data-favreload]"))) { czFavRender._n = 0; czFavRender(); return; }
  if ((c = t.closest("[data-favadd]"))) { czFavPicker(c.getAttribute("data-favadd")); return; }
  if ((c = t.closest("[data-fvpx]"))) { czFavClose(); return; }
  if ((c = t.closest("[data-fvadd]"))) {
    const k = c.getAttribute("data-fvadd"), id = c.getAttribute("data-fvid"), r = toggleFav(k, id);
    if (!r.ok) { toast("ماتحفظش، جرّب تاني"); return; }
    czFavList();
    try { if (typeof libRender === "function") libRender(); } catch (e) {}
    /* RULE (مراجعة): الرف لازم يرسم بعد libRender — قبله كان بيترسم وبعدين libRender
       بيمسحه ويعيد رسم نسخة قديمة، فالعدّاد بيزيد والرف مايتحركش. */
    try { czFavRender(); } catch (e) {}
    return;
  }
  if ((c = t.closest("[data-fempty]"))) {
    const k = c.getAttribute("data-fempty");
    toast(k === "song" ? "افتح أغنية ودوس «مفضل»" : "افتح العمل ودوس «مفضل»");
    return;
  }
  if ((c = t.closest("[data-fopen]"))) {
    if (c.getAttribute("data-fopen") === "song") {
      if (window.libOpenSong) window.libOpenSong(c.getAttribute("data-fsg"), c.getAttribute("data-fsid"));
    } else if (window.wopen) {
      window.wopen(c.getAttribute("data-fid"), true);
    }
    return;
  }
  if ((c = t.closest("[data-pphoto]"))) {
    const a = c.getAttribute("data-pphoto");
    if (a === "pick") { const pf = $("#pfile"); if (pf) pf.click(); }
    else if (a === "edit") { peditOpen(); }
    else if (a === "defs") { const pv = $("#pavs"); if (pv) pv.classList.toggle("on"); }
    else if (a === "rm") { PROF.photo = null; saveProfile(); profRender(); }
    return;
  }
  if ((c = t.closest("[data-pav]"))) {
    PROF.av = +c.getAttribute("data-pav");
    PROF.photo = null;
    saveProfile();
    profRender();
    const pv = $("#pavs");
    if (pv) pv.classList.add("on");
    return;
  }
  if ((c = t.closest("[data-galadd]"))) {
    const box = c.closest(".czgal"), f = box && box.querySelector("[data-galfile]");
    if (f) f.click();
    return;
  }
  if ((c = t.closest("[data-galrm]"))) {
    e.stopPropagation();
    const box = c.closest(".czgal");
    if (box) galDel(box, box.getAttribute("data-galk"), box.getAttribute("data-galw"), c.getAttribute("data-galrm"));
    return;
  }
  if ((c = t.closest("[data-galrmok]"))) {
    e.stopPropagation();
    const box = c.closest(".czgal");
    if (box) galDelOk(box, box.getAttribute("data-galk"), box.getAttribute("data-galw"), c.getAttribute("data-galrmok"));
    return;
  }
  if ((c = t.closest("[data-galopen]"))) {
    const src = GALMAP[c.getAttribute("data-galopen")];
    if (src) galLight(src);
    return;
  }
  if ((c = t.closest("[data-modok]"))) { modAct(c.getAttribute("data-modok"), true); return; }
  if ((c = t.closest("[data-modno]"))) { modAct(c.getAttribute("data-modno"), false); return; }
  if ((c = t.closest("[data-uid]"))) { openUser(c.getAttribute("data-uid")); return; }
  if ((c = t.closest("[data-goacct]"))) { goAccount(); return; }
  if ((c = t.closest("[data-uback]"))) {
    if (history.state && history.state.u) history.back();
    else window.go(S.prevView || "account");
    return;
  }
  if ((c = t.closest("[data-wopen]"))) {
    const id = c.getAttribute("data-wopen"), kind = c.getAttribute("data-wkind");
    if (kind === "song") { if (window.libOpenSong) window.libOpenSong("", id); }
    else if (window.wopen) window.wopen(id, true);
    return;
  }
}, true);

document.addEventListener("change", function (e) {
  const f = e.target;
  if (!f || !f.hasAttribute || !f.hasAttribute("data-galfile")) return;
  const box = f.closest(".czgal");
  if (box && f.files && f.files[0]) galUpload(box, box.getAttribute("data-galk"), box.getAttribute("data-galw"), f.files[0]);
  f.value = "";
}, true);

/* الرجوع كله بقى في راوتر واحد في index.html (czPop) — مفيش مستمع popstate هنا */

/* ------------------------------------------------------------------- boot */
function boot() {
  injectCSS();
  profLoadLocal();
  hook();
  renderAcct();
  profRender();
  /* account view opens: make sure the panel is rendered and the SDK is loaded */
  document.addEventListener("click", function (e) {
    const n = e.target.closest && e.target.closest('.nv[data-tab="account"]');
    if (n) { setTimeout(() => { renderAcct(); profRender(); modRender(); }, 60); }
  }, true);
  let on = false;
  try { on = localStorage.getItem(LSK_ON) === "1"; } catch (e) {}
  /* لو العلامة موجودة، الصفحة بتبدأ «بيتحمّل» بدل «مش مسجل» لحد ما فايربيز يرد */
  S.auth = on ? "pending" : "out";
  renderAcct();
  if (on) {
    fb().catch(() => { S.auth = "error"; renderAcct() });
    setTimeout(() => { if (S.auth === "pending") { S.auth = "error"; renderAcct() } }, 10000);
  }
  /* RULE: نسخّن SDK فايربيز بعد ما الصفحة تهدى، عشان أول رفع صورة ما يستناش
     تحميل الموديولات ويضرب في المؤقت. الفشل هنا مش مؤثر: fb() هيتنادى تاني عند الحاجة. */
  setTimeout(() => { try { fb().catch(() => {}); } catch (e) {} }, 1800);
  /* RULE (١٥ ديسمبر): نفس عيب الراوتر — اللينك المباشر لازم يفتح شاشة البروفايل كمان،
     مش بس يملا محتواها. إعادة التحميل على #/u/{uid} كانت بتفضل على الرئيسية. */
  const m = location.hash.match(/^#\/u\/(.+)$/);
  if (m) { try { window.go("user") } catch (e) {} paintUser(decodeURIComponent(m[1])) }
}

/* RULE (١٥ ديسمبر): بانل الإشعارات وبانل المجتمع (وموافقة القواعد) كانوا بيفضلوا مفتوحين فوق
   الصفحة الجديدة لما الـhash يتغيّر — القسم الجديد بيرندر تحتهم والبوتوم-ناف مغطّى.
   أي تنقّل بيقفلهم. */
window.addEventListener('hashchange', function () {
  try { const n = document.getElementById('czNotif'); if (n) n.classList.remove('on') } catch (e) {}
  try { const t = document.getElementById('czTerms'); if (t) t.remove() } catch (e) {}
  try { const f = document.getElementById('czFvp'); if (f) f.remove() } catch (e) {}
  try { document.dispatchEvent(new CustomEvent('czNav')) } catch (e) {}
});

if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot);
else boot();

/* ------------------------------------------------------------------ bridge
   The work-page rating panel lives in index.html (a classic script) and needs
   the same Firestore reviews the module already reads and writes. Expose just
   those entry points; nothing else changes. */
window.czSocial = {
  fb, probePublic, likeState, likeToggle, paintReviews, hash36, toast, goAccount, paintUser, openUser, udocDrop,
  listReviews, saveReview, fsReq, fsRunQuery, fsSave, fsDel, acctRetry, searchProfiles,
  reportReview, czBlock: window.czBlock, czBlocked: window.czBlocked, czUnblock: window.czUnblock,
  czPosts: window.czPosts, czApplyLibMap: window.czApplyLibMap,
  state: S,
  renderAcct: () => renderAcct(),
  renderDel: () => renderDel(),
  user: () => S.user,
  nick: () => S.nick,
  acctFlag: acctFlag,
  signOut: acctSignOut,
  rvCacheDrop: rvCacheDrop,
  fsDecFields: fsDecFields, fsFields: fsFields, fsReq: fsReq,
  libOwner: libOwner, libSetOwner: libSetOwner, libHasData: libHasData, libWipeLocal: libWipeLocal,
  profOwner: profOwner, profSetOwner: profSetOwner, profMayPush: profMayPush,
  watchedGate,
  /* RULE (١٩ ديسمبر، بلاغ «١١ ثم ١٣»): الأرقام ما تظهرش من الكاش — لازم مكتبة السيرفر تكون
     وصلت في الجلسة دي. libLoaded لوحده كان بيتحقق من مستند المستخدم قبل السحب فالكاش بيعدّي. */
  libReady: () => !!(S.libLoaded && S.libServer),
  authState: () => S.auth
};
/* RULE (b655، قرار المالك ١٧ ديسمبر): تسريع التعافي — كان الـSDK بيتحمّل عند الطلب (٢٫١٧ ثانية)
   وفحص المراجعات العامة بيبدأ بعد كده. الاتنين بقوا يبدأوا مع تحميل التطبيق. مفيش تغيير في
   منطق المزامنة ولا في الطابور ولا في الحالة — بس بداية أبكر. */
try { fb().catch(function () {}) } catch (e) {}
try { setTimeout(function () { probePublicREST().catch(function () {}) }, 0) } catch (e) {}
