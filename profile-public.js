/* b546 (محلي، غير منشور): المرحلة الأولى من فصل البروفايل العام — عقد stage1b/cutover2.
   المستند العام `profiles/{uid}` مفاتيحه بالظبط: n (اسم ١..٤٠)، a (أفاتار ٠..٥)،
   p (صورة اختيارية ≤ ٤٠٠٠٠ حرف)، f (film/series/song، كل واحدة نص IDs مفصولة بفاصلة)،
   t (server timestamp). مفيش أي مفتاح تاني، ومفيش watched/share/hidden في المرحلة دي.
   الباني بيبني كائن جديد من قايمة مقفولة، فمستحيل `lib` يوصل للمستند العام من هنا. */

export const FAV_KINDS = ["film", "series", "song"];
export const ID_RE = /^[A-Za-z0-9_]{1,32}$/;
export const MAX_PER_KIND = 500;
export const NAME_MAX = 30;   /* حد stage1c النهائي، زي خانة «حسابي» */
export const PHOTO_MAX = 40000;
export const AVATAR_MAX = 5;

/* تحويل المفضلة من شكل التطبيق (مصفوفات IDs) لشكل العقد (نص مفصول بفواصل).
   بيرجّع كمان تقرير باللي اتشال، عشان مايكونش في حذف صامت. */
export function favsToContract(favs) {
  const out = { film: "", series: "", song: "" };
  const report = { dropped: {}, truncated: {}, seen: {} };
  if (!favs || typeof favs !== "object") return { f: out, report };
  for (const k of FAV_KINDS) {
    const v = Array.isArray(favs[k]) ? favs[k] : [];
    const seen = [];
    for (const x of v) {
      if (typeof x !== "string" || !ID_RE.test(x)) { report.dropped[k] = (report.dropped[k] || 0) + 1; continue }
      if (seen.indexOf(x) >= 0) continue;
      seen.push(x);
    }
    report.seen[k] = seen.length;
    if (seen.length > MAX_PER_KIND) report.truncated[k] = seen.length - MAX_PER_KIND;
    out[k] = seen.slice(0, MAX_PER_KIND).join(",");
  }
  return { f: out, report };
}

export function favsFromContract(f) {
  const out = {};
  if (!f || typeof f !== "object") return out;
  for (const k of FAV_KINDS) {
    const s = typeof f[k] === "string" ? f[k] : "";
    const arr = s ? s.split(",").filter(x => ID_RE.test(x)) : [];
    if (arr.length) out[k] = arr;
  }
  return out;
}

/* الباني اللي بيتكتب فعليًا. `t` بيتحدد من السيرفر وقت الحفظ. */
export function publicPayload(prof) {
  const out = {};
  const nick = (typeof prof.nick === "string" ? prof.nick : "").trim();
  /* RULE (١٥ ديسمبر، من مراجعة عبدالله): «عضو» كانت بتتكتب في المستند العام نفسه لما الاسم
     لسه ماوصلش، فالزائر يفتح البروفايل ويلاقي «عضو» بدل الاسم الحقيقي المخزَّن. الاسم الناقص
     مايتكتبش خالص — القاعدة بترفض اسم فاضي، فالكتابة بترجع false وبنجرّب تاني بعد ما الاسم يوصل.
     «عضو» فضلت بديل عرض فقط (profileView)، مش بيانات بتتخزّن. */
  out.nick = nick.slice(0, NAME_MAX);
  const av = (typeof prof.av === "number" && isFinite(prof.av)) ? Math.trunc(prof.av) : 0;
  out.av = Math.min(AVATAR_MAX, Math.max(0, av));
  if (typeof prof.photo === "string" && prof.photo && prof.photo.length <= PHOTO_MAX) out.photo = prof.photo;
  out.favs = favsToContract(prof.favs).f;
  return out;
}

/* قراءة المستند العام: 404/403 معناها «مفيش بروفايل عام» مش خطأ يوقف الصفحة. */
export async function readPublicProfile(req, uid) {
  if (!uid || typeof req !== "function") return null;
  try {
    const j = await req("/profiles/" + encodeURIComponent(uid));
    return (j && j.fields) ? j : null;
  } catch (e) {
    /* ٤٠٤ معناها «مفيش مستند عام». أي فشل تاني (شبكة، 429، رد مش مفهوم) مش دليل على
       إن الشخص ملوش بروفايل — بنرميه للنداء عشان الواجهة تقول «مقدرناش نحمّل» بدل ما تدّعي. */
    if (e && (e.status === 404 || /not-found|NOT_FOUND/i.test(String(e.message || "")))) return null;
    throw e;
  }
}

/* عرض المرحلة الأولى: اسم، أفاتار، مفضلة. المراجعات من مسارها العام المستقل. */
export function profileView(doc, decoded) {
  if (!doc) return { exists: false, nick: "عضو", avatar: "avatars/a1.svg", favourites: {} };
  const d = decoded || {};
  const nick = (typeof d.nick === "string" ? d.nick.trim() : "");
  const av = (typeof d.av === "number") ? d.av : 0;
  const p = (typeof d.photo === "string") ? d.photo : "";
  return {
    exists: true,
    nick: nick || "عضو",
    avatar: p || ("avatars/a" + ((av % 6) + 1) + ".svg"),
    favourites: favsFromContract(d.favs)
  };
}

/* تحقق محلي من العقد قبل الكتابة (نسخة من قواعد stage1b/cutover2 للمحاكاة والاختبار). */
export function validateContract(payload) {
  const errs = [];
  const keys = Object.keys(payload || {});
  if (!keys.every(k => ["nick", "photo", "av", "favs", "t"].indexOf(k) >= 0)) errs.push("keys");
  const n = payload && payload.nick;
  if (typeof n !== "string" || !n.length || n.length > NAME_MAX) errs.push("n");
  const a = payload && payload.av;
  if (!Number.isInteger(a) || a < 0 || a > AVATAR_MAX) errs.push("av");
  if (payload && "photo" in payload && (typeof payload.photo !== "string" || payload.photo.length > PHOTO_MAX)) errs.push("photo");
  const f = payload && payload.favs;
  if (!f || typeof f !== "object" || Object.keys(f).sort().join(",") !== "film,series,song") errs.push("f-keys");
  else for (const k of FAV_KINDS) {
    const s = f[k];
    if (typeof s !== "string") { errs.push("f-" + k); continue }
    if (s !== "") {
      const parts = s.split(",");
      if (parts.length > MAX_PER_KIND) errs.push("f-" + k + "-count");
      if (!parts.every(x => ID_RE.test(x))) errs.push("f-" + k + "-id");
    }
  }
  if (!payload || !("t" in payload)) errs.push("t");
  return errs;
}

/* الكتابة الفعلية للمستند العام: نفس الدالة اللي التطبيق بيستخدمها.
   بتاخد أدوات الـSDK كوسائط عشان تتختبر على محاكي بقواعد حقيقية. */
export async function writePublicProfile(sdk, uid, prof) {
  if (!uid) return { ok: false, why: "no-uid" };
  const body = publicPayload(prof);
  const bad = validateContract(Object.assign({ t: true }, body));
  if (bad.length) return { ok: false, why: "contract:" + bad.join(",") };
  try {
    await sdk.setDoc(sdk.doc(sdk.db, "profiles", uid), Object.assign({}, body, { t: sdk.serverTimestamp() }));
    return { ok: true, body };
  } catch (e) { return { ok: false, why: e && (e.code || e.message) } }
}
