/* ==========================================================================
   Cinemazika social layer
   - accounts (email + password, and Google)
   - public reviews on the work page and the song sheet
   - a profile page per account: photo, three favourites lists, their reviews
   - profile photo and favourites stored in the account document
   Loaded as a module from preview/index.html. Adds its own CSS and DOM, and
   only appends to what the app already renders.
   ========================================================================== */

const CFG = {
  apiKey: "AIzaSyAH-9A-j0xQQP6LeYy6ZA1gB17ButGbfa4",
  authDomain: "cinemazika.firebaseapp.com",
  projectId: "cinemazika",
  storageBucket: "cinemazika.firebasestorage.app",
  messagingSenderId: "393794597228",
  appId: "1:393794597228:web:3ff830961363e6d6578349"
};
const FBV = "https://www.gstatic.com/firebasejs/12.6.0/";

const FAVMAX = 5;
const AVN = 6;
const FAVKINDS = ["film", "series", "song"];
const FAVTITLE = { film: "أفلامي المفضلة", series: "مسلسلاتي المفضلة", song: "أغانيّ المفضلة" };
const LSK = "cz_profile_v1";
const LSK_ON = "cz_acct_on";
const PHOTO_MAX = 40000;

const PROF = { photo: null, av: 0, favs: { film: [], series: [], song: [] } };
const S = { au: null, db: null, user: null, nick: "", pub: null, err: "", msg: "", busy: false, delAsk: false, gone: false };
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
.pav{width:112px;height:112px;border-radius:50%;margin:8px auto 10px;overflow:hidden;background:#232b3b;border:3px solid var(--ac);box-shadow:0 8px 24px rgba(0,0,0,.35)}
.pav img{width:100%;height:100%;object-fit:cover;display:block}
.pact{display:flex;gap:8px;justify-content:center;flex-wrap:wrap}
.pbtn{font-family:Alm,serif;font-size:12px;color:var(--tx);background:var(--card);border:1px solid var(--bd);padding:8px 13px;border-radius:11px;cursor:pointer}
.pnote{font-size:10.5px;color:var(--mut);margin-top:8px;line-height:1.8}
.pavs{display:none;gap:10px;justify-content:center;margin-top:12px;flex-wrap:wrap}
.pavs.on{display:flex}
.pavs img{width:46px;height:46px;border-radius:50%;cursor:pointer;border:2px solid transparent;object-fit:cover}
.pavs img.cur{border-color:var(--ac)}

.fvs{margin-top:20px;text-align:right;max-width:560px}
.fvh{display:flex;align-items:baseline;justify-content:space-between;margin:0 2px 9px}
.fvt{font-family:AlmX,serif;font-weight:800;font-size:15px}
.fvc{font-size:11px;color:var(--mut)}
.fvr{display:grid;grid-template-columns:repeat(5,1fr);gap:7px}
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
.czrw .pub{font-family:Alm,serif;font-size:12.5px;font-weight:700;color:#0d1018;background:var(--ac);border:0;border-radius:11px;padding:9px 18px;cursor:pointer;margin-top:10px}
.czrw .pub[disabled]{opacity:.5}
.czrq{font-size:12px;color:var(--mut);line-height:1.9;border-top:1px solid rgba(58,67,88,.65);padding-top:12px;margin-top:6px}
.czrq button{font-family:Alm,serif;font-size:12.5px;font-weight:700;color:var(--ac);background:none;border:1px solid rgba(232,182,74,.5);border-radius:999px;padding:7px 14px;cursor:pointer;margin-top:8px}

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
  FAVKINDS.forEach(k => { out.favs[k] = PROF.favs[k].slice(0, FAVMAX); });
  if (PROF.photo) out.photo = PROF.photo;
  return out;
}
/* account write: debounced, merge so nothing else in the document is lost */
function saveProfile(extra) {
  profSaveLocal();
  if (!S.user || !S.db || S.gone) return;
  clearTimeout(saveT);
  const payload = Object.assign(profilePayload(), extra || {});
  saveT = setTimeout(async () => {
    try {
      const { doc, setDoc } = await fb();
      await setDoc(doc(S.db, "users", S.user.uid), payload, { merge: true });
      unwiped();
    } catch (e) {
      toast("مقدرناش نحفظ في حسابك، حاول تاني");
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
      S.db = fs.getFirestore(a);
      FB = Object.assign({ app: a }, au, fs);
      au.onAuthStateChanged(S.au, onUser);
      return FB;
    })().catch(e => { fbP = null; throw e; });
  }
  return fbP;
}

async function onUser(u) {
  S.user = u || null;
  if (!u) {
    S.nick = "";
    try { localStorage.removeItem(LSK_ON); } catch (e) {}
    profLoadLocal();
    renderAcct();
    profRender();
    refreshReviews();
    return;
  }
  try { localStorage.setItem(LSK_ON, "1"); } catch (e) {}
  S.gone = false; S.delAsk = false;
  try {
    const { doc, getDoc } = await fb();
    const snap = await getDoc(doc(S.db, "users", u.uid));
    const d = snap.exists() ? snap.data() : {};
    S.nick = String(d.nick || "").slice(0, 30);
    const rem = d.favs || {};
    let missing = false;
    FAVKINDS.forEach(k => {
      const r = (Array.isArray(rem[k]) ? rem[k] : []).filter(x => typeof x === "string").slice(0, FAVMAX);
      if (r.length) PROF.favs[k] = r;
      else if (PROF.favs[k].length) missing = true;
    });
    if (d.photo) PROF.photo = d.photo;
    if (typeof d.av === "number" && d.av >= 0 && d.av < AVN) PROF.av = d.av;
    profSaveLocal();
    if (missing && !wasWiped(u.uid)) saveProfile({});
  } catch (e) {}
  renderAcct();
  profRender();
  refreshReviews();
  modRender();
}

async function probePublic() {
  if (S.pub !== null) return S.pub;
  try {
    const { collection, query, limit, getDocs } = await fb();
    await getDocs(query(collection(S.db, "reviews"), limit(1)));
    S.pub = true;
  } catch (e) {
    S.pub = false;
  }
  return S.pub;
}

/* ---------------------------------------------------------------- account */
function acctErrText(e) {
  const c = (e && e.code) || "";
  const m = {
    "auth/invalid-email": "البريد الإلكتروني غير صحيح.",
    "auth/missing-password": "اكتب كلمة السر.",
    "auth/weak-password": "كلمة السر ضعيفة، استخدم 6 أحرف على الأقل.",
    "auth/email-already-in-use": "البريد ده مسجل بالفعل، جرّب تسجيل الدخول.",
    "auth/invalid-credential": "البريد أو كلمة السر مش صح.",
    "auth/wrong-password": "البريد أو كلمة السر مش صح.",
    "auth/user-not-found": "البريد أو كلمة السر مش صح.",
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

function renderAcct() {
  const host = $("#czAcct");
  if (!host) return;
  const u = S.user;
  let h = '<div class="acct">';
  if (!u) {
    h += '<div class="ah">الحساب</div>';
    h += '<p class="ln">الحساب اختياري. من غير حساب كل حاجة بتفضل على جهازك. بحساب، المفضلة وصورة البروفايل بيفضلوا معاك على أي جهاز، ومراجعاتك تظهر للناس باسمك.</p>';
    h += '<label>البريد الإلكتروني</label><input id="czEmail" type="email" dir="ltr" autocomplete="email">';
    h += '<label>كلمة السر</label><input id="czPass" type="password" dir="ltr" autocomplete="current-password">';
    h += '<div class="row"><button class="btn2" id="czIn">تسجيل الدخول</button><button class="btn2" id="czUp">إنشاء حساب</button><button class="btn2" id="czRp">نسيت كلمة السر</button></div>';
    h += '<button class="g" id="czGoogle"><svg viewBox="0 0 48 48" aria-hidden="true"><path fill="#EA4335" d="M24 9.5c3.5 0 6.6 1.2 9 3.6l6.7-6.7C35.6 2.5 30.2 0 24 0 14.6 0 6.5 5.4 2.6 13.2l7.8 6.1C12.3 13.2 17.6 9.5 24 9.5z"/><path fill="#4285F4" d="M46.1 24.6c0-1.6-.1-2.8-.4-4.1H24v8.4h12.5c-.3 2.1-1.6 5.2-4.6 7.3l7.6 5.9c4.5-4.2 6.6-10.3 6.6-17.5z"/><path fill="#FBBC05" d="M10.4 28.7c-.5-1.5-.8-3-.8-4.7s.3-3.2.8-4.7l-7.8-6.1C.9 16.3 0 20 0 24s.9 7.7 2.6 10.8l7.8-6.1z"/><path fill="#34A853" d="M24 48c6.5 0 11.9-2.1 15.8-5.9l-7.6-5.9c-2.1 1.4-4.8 2.4-8.2 2.4-6.4 0-11.7-3.7-13.6-8.9l-7.8 6.1C6.5 42.6 14.6 48 24 48z"/></svg>الدخول بحساب جوجل</button>';
    if (S.err) h += '<div class="err">' + ea(S.err) + '</div>';
    if (S.msg) h += '<div class="ok">' + ea(S.msg) + '</div>';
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
  h += '<div class="who">مسجّل الدخول: <b dir="ltr">' + ea(S.nick || u.email || "") + '</b></div>';
  h += '<label>الاسم اللي هيظهر مع مراجعاتك</label>';
  h += '<input id="czNick" maxlength="30" value="' + ea(S.nick) + '" placeholder="اسم مستعار، ما تكتبش اسمك الحقيقي">';
  h += '<div class="row"><button class="btn2 on" id="czNickSave">حفظ الاسم</button><button class="btn2" id="czOut">تسجيل الخروج</button></div>';
  h += '<div class="delz"><div class="dzh">امسح بياناتي</div><p class="ln">هيمسح نهائيًا: مراجعاتك كلها، واسمك وصورتك ومفضلتك من السيرفر، وحسابك نفسه (البريد). مش هينفع نرجّعهم. المفضلة اللي على الجهاز ده بس هي اللي هتفضل.</p>';
  if (S.delAsk) {
    h += '<div class="drow"><button class="dbtn go" id="czDelGo">أيوة، امسح كل حاجة</button><button class="dbtn no" id="czDelNo">لا، خلاص</button></div>';
  } else {
    h += '<button class="dbtn" id="czDel">امسح بياناتي</button>';
  }
  h += '</div>';
  if (S.err) h += '<div class="err">' + ea(S.err) + '</div>';
  if (S.msg) h += '<div class="ok">' + ea(S.msg) + '</div>';
  h += '</div>';
  host.innerHTML = h;
  $("#czNickSave").onclick = async () => {
    const v = ($("#czNick").value || "").trim().slice(0, 30);
    if (!v) { S.err = "اكتب اسم الأول."; S.msg = ""; renderAcct(); return; }
    S.nick = v;
    await saveProfileNow({ nick: v });
    S.msg = "تم حفظ الاسم."; S.err = "";
    renderAcct();
  };
  $("#czOut").onclick = async () => {
    try { const au = await fb(); await au.signOut(S.au); } catch (e) {}
  };
  const del = $("#czDel");
  if (del) del.onclick = () => { S.delAsk = true; S.err = ""; S.msg = ""; renderAcct(); };
  const delNo = $("#czDelNo");
  if (delNo) delNo.onclick = () => { S.delAsk = false; renderAcct(); };
  const delGo = $("#czDelGo");
  if (delGo) delGo.onclick = () => deleteMyData();
}

/* حذف بيانات صاحب الحساب: المراجعات، ثم ملفه العام، ثم الحساب نفسه */
async function deleteMyData() {
  const uid = S.user && S.user.uid;
  if (!uid || S.busy) return;
  S.busy = true; S.err = ""; S.msg = "";
  const btn = $("#czDelGo");
  if (btn) { btn.disabled = true; btn.textContent = "بنمسح…"; }
  try {
    const { collection, query, where, limit, getDocs, deleteDoc, doc } = await fb();
    /* 1) المراجعات المنشورة، على دفعات */
    for (let i = 0; i < 40; i++) {
      const snap = await getDocs(query(collection(S.db, "reviews"), where("uid", "==", uid), limit(50)));
      if (!snap.size) break;
      const refs = [];
      snap.forEach(d => refs.push(d.ref));
      for (const r of refs) await deleteDoc(r);
      if (snap.size < 50) break;
    }
    /* 2) التقييمات وقائمة المشاهدة الخاصة */
    try {
      const its = await getDocs(collection(S.db, "users", uid, "items"));
      const refs = [];
      its.forEach(d => refs.push(d.ref));
      for (const r of refs) await deleteDoc(r);
    } catch (e) {}
    /* 3) الملف العام: الاسم والصورة والمفضلة */
    await deleteDoc(doc(S.db, "users", uid));
  } catch (e) {
    S.busy = false; S.delAsk = false;
    S.err = "مقدرناش نمسح كل حاجة، جرّب تاني بعد شوية.";
    renderAcct();
    return;
  }
  /* نمنع أي حفظ مؤجل أو إصلاح تلقائي إنه يرجّع الملف بعد المسح */
  S.gone = true;
  clearTimeout(saveT); clearTimeout(revT);
  try { localStorage.setItem(WIPED, uid); } catch (e) {}
  let loginGone = false;
  try {
    const au = await fb();
    if (S.au && S.au.currentUser) { await au.deleteUser(S.au.currentUser); loginGone = true; }
  } catch (e) {}
  if (!loginGone) { try { const au = await fb(); await au.signOut(S.au); } catch (e) {} }
  S.busy = false; S.delAsk = false;
  S.err = "";
  S.msg = loginGone
    ? "اتمسح حسابك وكل بياناتك. لو عايز ترجع، اعمل حساب جديد."
    : "اتمسحت مراجعاتك واسمك وصورتك ومفضلتك من السيرفر. الحساب نفسه (البريد) لسه موجود: سجّل دخول تاني واضغط «امسح بياناتي» تاني عشان يتمسح.";
  renderAcct();
}

function wasWiped(uid) {
  try { return localStorage.getItem(WIPED) === uid; } catch (e) { return false; }
}
function unwiped() {
  try { localStorage.removeItem(WIPED); } catch (e) {}
}

async function saveProfileNow(extra) {
  profSaveLocal();
  if (!S.user || !S.db || S.gone) return;
  try {
    const { doc, setDoc } = await fb();
    await setDoc(doc(S.db, "users", S.user.uid), Object.assign(profilePayload(), extra || {}), { merge: true });
    unwiped();
  } catch (e) { toast("مقدرناش نحفظ في حسابك"); }
}

async function authGo(kind) {
  const e = ($("#czEmail") || {}).value || "";
  const p = ($("#czPass") || {}).value || "";
  S.err = ""; S.msg = "";
  if (!e.trim() || !p) { S.err = "اكتب البريد وكلمة السر."; renderAcct(); return; }
  S.busy = true;
  try {
    const au = await fb();
    if (kind === "up") await au.createUserWithEmailAndPassword(S.au, e.trim(), p);
    else await au.signInWithEmailAndPassword(S.au, e.trim(), p);
  } catch (x) { S.err = acctErrText(x); }
  S.busy = false;
  renderAcct();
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
function favHas(k, id) { return has(PROF.favs[k], id); }
/* the single place the 5-item cap is enforced */
function toggleFav(k, id) {
  const a = PROF.favs[k];
  if (!a || !id) return { ok: false };
  const i = a.indexOf(id);
  if (i >= 0) {
    a.splice(i, 1);
    saveProfile();
    return { ok: true, on: false };
  }
  if (a.length >= FAVMAX) return { ok: false, full: true };
  a.push(id);
  saveProfile();
  return { ok: true, on: true };
}
function favBtn(k, id, extra) {
  return '<button class="favb' + (extra || "") + (favHas(k, id) ? " on" : "") + '" data-fav="' + k + '" data-favid="' + ea(id) + '">★ مفضل</button>';
}
function avSrc() { return PROF.photo || ("avatars/a" + (PROF.av + 1) + ".svg"); }
window.__czAVFB = window.__czAVFB || "data:image/svg+xml;utf8," + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 256 256"><rect width="256" height="256" fill="#e8b64a"/><circle cx="128" cy="100" r="44" fill="#283042"/><path d="M40 256c6-60 40-92 88-92s82 32 88 92z" fill="#283042"/></svg>');

/* song titles: Arabic first, Latin only when there is no Arabic title */
let ARM = null;
function songMeta(id) {
  if (!ARM) {
    ARM = {};
    try {
      (window.SD && SD.singers ? SD.singers : []).forEach(sg => {
        (sg.s || []).forEach(r => { if (r && r[0]) ARM[r[0]] = { t: r[1] || "", ar: r[3] || "", sg: sg }; });
      });
    } catch (e) {}
  }
  return ARM[id] || null;
}
function songTitle(id, fallback) {
  const m = songMeta(id);
  if (m) return m.ar || m.t || fallback || "";
  return fallback || "";
}
function singerPic(id) {
  const m = songMeta(id);
  if (!m || !m.sg) return null;
  const p = window.__PICS || {};
  return p["cz_singer_" + m.sg.id] ? "sg/" + m.sg.id + ".jpg" : null;
}

function favSlot(k, id, ro) {
  const LR = window.libResolve;
  const res = LR ? LR(id) : null;
  if (!res) return null;
  let im = "", nm = "", cls = "fsl", open = "";
  if (k === "song") {
    if (res.k !== "song") return null;
    cls += " sg";
    nm = songTitle(id, res.t);
    const pic = singerPic(id);
    im = pic ? '<img src="' + ea(pic) + '" alt="" onerror="this.remove()">'
      : '<div class="np2"><b>' + ea(res.sg ? res.sg.name : "") + "</b></div>";
    open = ro ? "" : 'data-fopen="song" data-fsg="' + ea(res.sg ? res.sg.id : "") + '" data-fsid="' + ea(id) + '"';
  } else {
    const wf = window.wfind ? window.wfind(id) : null;
    const w = wf && wf.w, x = res.x || {};
    nm = x.t || (w && w.t) || "";
    const u = (w && (w.u || w.v)) || res.img || null;
    im = u ? '<img src="' + ea(u) + '" alt="" onerror="this.remove()">' : (window.ph ? window.ph(nm) : "");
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
  h += '<div class="pact"><button class="pbtn" data-pphoto="pick">اختار صورة من جهازك</button>';
  h += '<button class="pbtn" data-pphoto="defs">صور جاهزة</button>';
  if (PROF.photo) h += '<button class="pbtn" data-pphoto="rm">شيل الصورة</button>';
  h += '</div><input type="file" id="pfile" accept="image/*" style="display:none"><div class="pavs" id="pavs">';
  for (let a = 0; a < AVN; a++) h += '<img src="avatars/a' + (a + 1) + '.svg" alt="" data-pav="' + a + '" class="' + (!PROF.photo && PROF.av === a ? "cur" : "") + '">';
  h += '</div><div class="pnote">' + (signed
    ? "الصورة والمفضلة محفوظة في حسابك، وبتظهر لأي حد يفتح صفحتك."
    : "الصورة والمفضلة محفوظة على الجهاز ده بس. سجّل دخولك عشان تفضل معاك على أي جهاز وتظهر في صفحتك.") + '</div></div>';
  FAVKINDS.forEach(k => {
    const arr = PROF.favs[k], cells = [];
    for (let i = 0; i < arr.length; i++) { const c = favSlot(k, arr[i]); if (c) cells.push(c); }
    while (cells.length < FAVMAX) cells.push('<div class="fvcol"><div class="fsl em' + (k === "song" ? " sg" : "") + '" data-fempty="' + k + '">+</div></div>');
    h += '<div class="fvs"><div class="fvh"><div class="fvt">' + FAVTITLE[k] + '</div><div class="fvc" dir="ltr">' + arr.length + " / " + FAVMAX + "</div></div>";
    h += '<div class="fvr">' + cells.join("") + "</div></div>";
  });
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
      try {
        const out = shrink(img, 200, 0.72) || shrink(img, 200, 0.55) || shrink(img, 160, 0.5);
        if (!out) { toast("الصورة كبيرة أوي، جرّب صورة تانية"); return; }
        PROF.photo = out;
        if (!profSaveLocal()) { toast("مساحة التخزين على الجهاز ممتلئة، بس هتتحفظ في حسابك"); }
        saveProfile({ photo: out });
        profRender();
      } catch (e) { toast("مقدرناش نجهّز الصورة"); }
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

/* ---------------------------------------------------------------- reviews */
function revHostWork() { return document.getElementById("czRevWork"); }
function revHostSong() { return document.getElementById("czRevSong"); }

function reviewCard(r) {
  const nm = r.name || "مستخدم";
  let h = '<div class="czr"><div class="rvtp"><div class="czra">' + ea(initials(nm)) + "</div><div>";
  h += '<button class="czrn" data-uid="' + ea(r.uid || "") + '">' + ea(nm) + "</button>";
  h += '<div class="czrm">' + (r.s ? '<span class="czrs">' + "★★★★★".slice(0, Math.round(r.s)) + "</span> " : "") + ea(when(r.ts)) + "</div>";
  h += "</div></div>";
  if (r.t) h += '<div class="czrx">' + ea(r.t) + "</div>";
  h += "</div>";
  return h;
}

function revBlock(workId, kind, list) {
  const mine = list.filter(r => S.user && r.uid === S.user.uid)[0] || null;
  let h = '<div class="czrev"><div class="rvh"><h2>مراجعات</h2><div class="rvc2" dir="ltr">' + list.length + "</div></div>";
  if (list.length) h += list.slice(0, 8).map(r => reviewCard(r)).join("");
  else h += '<div class="czrq">لسه محدش كتب مراجعة هنا. أول واحد يكتب تبقى مراجعته أول حاجة الناس تشوفها.</div>';
  if (S.user) {
    h += '<div class="czrw"><div class="lbl">' + (mine ? "عدّل مراجعتك" : "اكتب مراجعتك") + "</div>";
    h += '<textarea id="czRevTxt" maxlength="600" placeholder="رأيك في العمل...">' + ea(mine ? mine.t : "") + "</textarea>";
    h += '<div class="czst" data-stars="' + (mine ? mine.s || 0 : 0) + '">';
    for (let i = 1; i <= 5; i++) h += '<button data-star="' + i + '" class="' + (mine && mine.s >= i ? "on" : "") + '">★</button>';
    h += "</div>";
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
  const ok = await probePublic();
  if (!ok) { host.innerHTML = ""; return; }
  try {
    const { collection, query, where, limit, getDocs } = await fb();
    const q = query(collection(S.db, "reviews"), where("workId", "==", workId), limit(50));
    const snap = await getDocs(q);
    const list = [];
    snap.forEach(d => list.push(Object.assign({ _id: d.id }, d.data())));
    list.sort((a, b) => (b.ts || 0) - (a.ts || 0));
    host.innerHTML = revBlock(workId, kind, list);
    const pub = $("#czRevPub", host);
    if (pub) pub.onclick = () => publishReview(host, workId, kind);
    host.querySelectorAll("[data-star]").forEach(b => {
      b.onclick = () => {
        const box = b.parentNode, v = +b.getAttribute("data-star");
        const cur = +box.getAttribute("data-stars");
        const nv = cur === v ? 0 : v;
        box.setAttribute("data-stars", nv);
        box.querySelectorAll("[data-star]").forEach(x => x.classList.toggle("on", +x.getAttribute("data-star") <= nv));
      };
    });
  } catch (e) {
    host.innerHTML = "";
  }
}

async function publishReview(host, workId, kind) {
  if (!S.user) { toast("سجّل دخولك الأول"); return; }
  if (!S.nick) { toast("اكتب اسمك في صفحة حسابي الأول"); goAccount(); return; }
  const txt = ($("#czRevTxt", host) || {}).value || "";
  const stEl = $(".czst", host);
  const stars = stEl ? (+stEl.getAttribute("data-stars") || 0) : 0;
  const t = txt.trim().slice(0, 600);
  if (!t && !stars) { toast("اكتب مراجعة أو حط نجوم"); return; }
  const btn = $("#czRevPub", host);
  if (btn) btn.disabled = true;
  try {
    const { doc, setDoc } = await fb();
    const rid = (S.user.uid + "_" + workId).replace(/[^A-Za-z0-9_-]/g, "-").slice(0, 160) + "-" + hash36(workId);
    await setDoc(doc(S.db, "reviews", rid), {
      uid: S.user.uid,
      workId: workId,
      kind: kind,
      name: S.nick,
      s: stars,
      t: t,
      ts: Date.now()
    }, { merge: true });
    toast("نشرت مراجعتك");
    await paintReviews(host, workId, kind);
    refreshReviews();
  } catch (e) {
    toast("مقدرناش ننشر المراجعة، جرّب تاني");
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
const ADMIN = "JB340C9sQ2XMJk3Hte4keuJuCLc2";
const GALCAP = 96000;      /* أقصى طول لصورة بعد التصغير، بالحروف (حوالي ٧٠ كيلوبايت) */
const GALKEY = "cz_myph_v1";
const GALMAX = 6;
const GALMAP = {};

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
  let h = '<div class="czgal" data-galk="' + ea(k) + '" data-galw="' + ea(String(w)) + '">';
  h += '<div class="rvh"><h2>صور</h2><div class="rvc2" data-galn dir="ltr">0</div></div>';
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

async function galPaint(host, k, w) {
  if (!host) return;
  const grid = $("[data-galg]", host), note = $("[data-galnote]", host), cnt = $("[data-galn]", host);
  let list = [];
  try {
    const { collection, query, where, limit, getDocs } = await fb();
    const snap = await getDocs(query(collection(S.db, "works", galDoc(k, w), "photos"), where("st", "==", "ok"), limit(80)));
    snap.forEach(d => {
      const x = d.data();
      GALMAP[d.id] = x.img;
      list.push({ id: d.id, img: x.img, ts: x.ts });
    });
  } catch (e) {}
  list.sort((a, b) => (b.ts || 0) - (a.ts || 0));
  const ids = {};
  list.forEach(x => { ids[x.id] = 1; });
  const mine = galMineFor(k, w).filter(x => !ids[x.id]);
  const still = galMine().filter(x => !ids[x.id]);
  if (still.length !== galMine().length) galMineSave(still);
  if (cnt) cnt.textContent = String(list.length);
  let h = "";
  list.forEach(x => { h += '<div class="galt" data-galopen="' + ea(x.id) + '"><img src="' + ea(x.img) + '" alt="" loading="lazy"></div>'; });
  mine.forEach(x => {
    GALMAP[x.id] = x.img;
    h += '<div class="galt mine" data-galopen="' + ea(x.id) + '"><img src="' + ea(x.img) + '" alt="" loading="lazy"><div class="galw">قيد المراجعة</div><div class="galx" data-galrm="' + ea(x.id) + '">×</div></div>';
  });
  if (grid) grid.innerHTML = h;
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
  if (!S.nick) { toast("اكتب اسمك في صفحة حسابي الأول"); goAccount(); return; }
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
    const ref = await addDoc(collection(S.db, "works", galDoc(k, w), "photos"), {
      uid: S.user.uid,
      st: "wait",
      img: data,
      nm: S.nick,
      w: String(w),
      k: k,
      ts: Date.now()
    });
    galMineAdd({ id: ref.id, k: k, w: String(w), img: data, ts: Date.now() });
    say("اترفعت. هتظهر للناس أول ما تتعتمد.");
    await galPaint(host, k, w);
  } catch (e) {
    say("");
    toast("مقدرناش نرفع الصورة، جرّب تاني");
  }
}

async function galDel(host, k, w, id) {
  galMineDrop(id);
  try {
    const { doc, deleteDoc } = await fb();
    await deleteDoc(doc(S.db, "works", galDoc(k, w), "photos", id));
  } catch (e) {}
  await galPaint(host, k, w);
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
  const host = modHost();
  if (!host) return;
  if (!galIsAdmin()) { host.innerHTML = ""; return; }
  host.innerHTML = '<div class="modz"><div class="mzh">صور مستنية موافقتك</div><div class="mzc">بنجيب القائمة…</div></div>';
  let items = [];
  try {
    const { collectionGroup, query, where, getDocs } = await fb();
    const snap = await getDocs(query(collectionGroup(S.db, "photos"), where("st", "==", "wait")));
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
    const { doc, updateDoc } = await fb();
    await updateDoc(doc(S.db, path), { st: ok ? "ok" : "no", at: Date.now() });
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
  try { history.pushState({ u: uid }, "", "#/u/" + encodeURIComponent(uid)); } catch (e) {}
  paintUser(uid);
}

async function paintUser(uid) {
  const host = $("#userView");
  if (!host) return;
  host.innerHTML = '<div class="archhd"><div class="backb" data-uback><svg viewBox="0 0 24 24"><path d="M9 5l7 7-7 7"/></svg></div><h1>الحساب</h1></div><div class="wnote">جارٍ التحميل…</div>';
  let d = {}, revs = [];
  try {
    const { doc, getDoc, collection, query, where, limit, getDocs } = await fb();
    const snap = await getDoc(doc(S.db, "users", uid));
    d = snap.exists() ? snap.data() : {};
    const q = query(collection(S.db, "reviews"), where("uid", "==", uid), limit(50));
    const rs = await getDocs(q);
    rs.forEach(x => revs.push(Object.assign({ _id: x.id }, x.data())));
    revs.sort((a, b) => (b.ts || 0) - (a.ts || 0));
  } catch (e) {}
  const nm = String(d.nick || "").trim() || "مستخدم";
  const av = d.photo || ("avatars/a" + (((typeof d.av === "number" ? d.av : 0) % AVN) + 1) + ".svg");
  let h = '<div class="archhd"><div class="backb" data-uback><svg viewBox="0 0 24 24"><path d="M9 5l7 7-7 7"/></svg></div><h1>الحساب</h1></div>';
  h += '<div class="uhd"><div class="uav"><img id="czUav" src="' + ea(av) + '" alt="" onerror="this.onerror=null;this.src=window.__czAVFB"></div>';
  h += "<div><div class=\"un\">" + ea(nm) + "</div><div class=\"uc\">" + (revs.length ? revs.length + " مراجعة" : "لسه مفيش مراجعات") + "</div></div></div>";
  const favs = d.favs || {};
  FAVKINDS.forEach(k => {
    const arr = (Array.isArray(favs[k]) ? favs[k] : []).filter(x => typeof x === "string").slice(0, FAVMAX);
    const cells = [];
    for (let i = 0; i < arr.length; i++) { const c = favSlot(k, arr[i], true); if (c) cells.push(c); }
    if (!cells.length) return;
    while (cells.length < FAVMAX) cells.push('<div class="fvcol"><div class="fsl em' + (k === "song" ? " sg" : "") + '"></div></div>');
    h += '<div class="fvs"><div class="fvh"><div class="fvt">' + FAVTITLE[k] + '</div><div class="fvc" dir="ltr">' + arr.length + " / " + FAVMAX + "</div></div>";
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
    galPaint(gal, k, hit.w.i);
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
    galPaint(gal, "song", id);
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
    return;
  }
  if ((c = t.closest("[data-favrm]"))) {
    e.stopPropagation();
    toggleFav(c.getAttribute("data-favrm"), c.getAttribute("data-favid"));
    profRender();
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

window.addEventListener("popstate", function () {
  const m = location.hash.match(/^#\/u\/(.+)$/);
  if (m) { paintUser(decodeURIComponent(m[1])); return; }
});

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
  if (on) fb().catch(() => {});
  const m = location.hash.match(/^#\/u\/(.+)$/);
  if (m) paintUser(decodeURIComponent(m[1]));
}

if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot);
else boot();
