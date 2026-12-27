/* كارت ترحيب خفيف للزائر الجديد اللي مش مسجّل دخول.
   RULE: بيظهر مرة واحدة بس على الجهاز (cz_welcome_v1 في localStorage)، ومبيظهرش أبداً:
   - لمستخدم مسجّل دخول، أو والتسجيل لسه بيتحمّل (لازم حالة الحساب تكون «out» صريحة من Firebase)
   - في صفحة الحساب نفسها، أو وفيه شيت مفتوح، أو وشريط «سجّل دخولك» القديم ظاهر
   مفيش أي قراءة أو كتابة على Firestore ولا تتبّع: بيقرا الحالة اللي social.js عارفها أصلاً.
   الجزء الصرف (shouldShowWelcome) متغطّي بتيست في tests/welcome.test.js. */
(function (root) {
  "use strict";

  var KEY = "cz_welcome_v1";
  var ACCOUNT_VIEWS = { account: 1, "delete-account": 1, deleteaccount: 1, signin: 1, login: 1 };

  /* القرار نفسه: true بس لو كل الشروط متحققة */
  function shouldShowWelcome(s) {
    s = s || {};
    if (s.seen) return false;
    if (s.authState !== "out") return false; /* undefined / pending / in / error = استنى أو متظهرش */
    if (s.hasUser) return false;
    if (s.acctOn) return false;
    if (s.view && ACCOUNT_VIEWS[String(s.view).toLowerCase()]) return false;
    if (s.busy) return false;
    return true;
  }

  var API = { KEY: KEY, shouldShowWelcome: shouldShowWelcome };
  if (typeof module !== "undefined" && module.exports) module.exports = API;
  if (root) root.CZWelcome = API;

  if (typeof document === "undefined" || !root || !root.document) return;

  /* ---------- جزء الصفحة ---------- */
  function ls(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function mark() { try { localStorage.setItem(KEY, "1"); } catch (e) {} }
  function el(id) { return document.getElementById(id); }
  function T(s) { try { return typeof root.czT === "function" ? root.czT(s) : s; } catch (e) { return s; } }

  function social() { return root.czSocial || null; }
  function authState() {
    var so = social();
    if (!so) return undefined;
    try { if (typeof so.authState === "function") return so.authState(); } catch (e) {}
    try { return so.state && so.state.auth; } catch (e) { return undefined; }
  }
  function hasUser() { var so = social(); try { return !!(so && so.user && so.user()); } catch (e) { return false; } }
  function view() {
    try { var bv = document.body && document.body.getAttribute("data-view"); if (bv) return bv; } catch (e) {}
    var h = String(location.hash || "").replace(/^#\/?/, "");
    return h.split(/[?/&]/)[0];
  }
  function busy() {
    var sh = el("sheet");
    return !!((sh && sh.classList.contains("on")) || el("czSignBar"));
  }
  function state() {
    return {
      seen: ls(KEY) === "1",
      authState: authState(),
      hasUser: hasUser(),
      acctOn: ls("cz_acct_on") === "1",
      view: view(),
      busy: busy()
    };
  }

  var watch = null;
  function close() {
    var c = el("czWelcome");
    if (c) c.remove();
    document.removeEventListener("keydown", onKey);
    if (watch) { clearInterval(watch); watch = null; }
  }
  function onKey(e) { if (e.key === "Escape" || e.key === "Esc") { mark(); close(); } }

  function build() {
    if (el("czWelcome")) return;
    var c = document.createElement("div");
    c.id = "czWelcome";
    c.setAttribute("role", "dialog");
    c.setAttribute("aria-labelledby", "czWelcomeH");
    c.setAttribute("aria-modal", "false");

    var h = document.createElement("div");
    h.id = "czWelcomeH"; h.className = "czw-h";
    h.textContent = T("أهلاً بيك في سينمازيكا");
    c.appendChild(h);

    var ul = document.createElement("ul");
    ["احفظ أفلامك ومسلسلاتك المفضلة",
     "مكتبتك معاك على أي جهاز: «شاهدته» و«أضف لقائمتي»",
     "قيّم الأعمال واكتب رأيك"].forEach(function (t) {
      var li = document.createElement("li"); li.textContent = T(t); ul.appendChild(li);
    });
    c.appendChild(ul);

    var row = document.createElement("div"); row.className = "czw-b";
    var go = document.createElement("button"); go.type = "button"; go.id = "czWelcomeGo";
    go.textContent = T("سجّل دخولك");
    var later = document.createElement("button"); later.type = "button"; later.id = "czWelcomeX";
    later.textContent = T("لاحقاً");
    row.appendChild(go); row.appendChild(later);
    c.appendChild(row);

    go.addEventListener("click", function () {
      mark(); close();
      var so = social();
      try { if (so && typeof so.goAccount === "function") { so.goAccount(); return; } } catch (e) {}
      try { if (typeof root.go === "function") { root.go("account"); return; } } catch (e) {}
      try { location.hash = "#/account"; } catch (e) {}
    });
    later.addEventListener("click", function () { mark(); close(); });
    document.addEventListener("keydown", onKey);

    document.body.appendChild(c);
    /* طول ما الكارت ظاهر: لو سجّل دخول أو راح صفحة الحساب يختفي */
    watch = setInterval(function () {
      var v = view();
      if (hasUser() || authState() === "in" || ACCOUNT_VIEWS[v]) close();
    }, 1500);
    mark(); /* اتعرض مرة = خلاص، حتى لو قفل الصفحة من غير ما يدوس */
  }

  function tick(n) {
    var s = state();
    /* مستخدم مسجّل على الجهاز ده: منعرضوش تاني أبداً */
    if (s.hasUser || s.acctOn || s.authState === "in") { mark(); close(); return; }
    if (s.seen) return;
    if (shouldShowWelcome(s)) { build(); return; }
    if (n < 12) setTimeout(function () { tick(n + 1); }, 1500);
  }


  function start() { setTimeout(function () { tick(0); }, 2500); }
  if (document.readyState !== "loading") start();
  else document.addEventListener("DOMContentLoaded", start);
})(typeof window !== "undefined" ? window : (typeof globalThis !== "undefined" ? globalThis : this));
