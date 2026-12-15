/* b546 (محلي، غير منشور): طبقة البروفايل العام.
   قاعدة واحدة: المستند العام `profiles/{uid}` بيحتوي مفاتيح عرض بس، والمكتبة الخاصة
   (`users/{uid}.lib` و`users/{uid}/items`) مالهاش أي طريق للوصول من هنا.
   مفيش fallback للمستند المختلط: لو مفيش مستند عام، الصفحة تقول «لسه مش فاتح بروفايله». */

export const PUBLIC_KEYS = ["nick", "av", "photo", "favs", "watched", "share", "hidden", "u"];

/* تقليم دفاعي: أي مفتاح مش في القائمة يتشال، وأي قيمة مش نص/رقم/مصفوفة نصوص تتشال. */
export function sanitizePublic(doc) {
  const out = {};
  if (!doc || typeof doc !== "object") return out;
  for (const k of PUBLIC_KEYS) {
    const v = doc[k];
    if (v === undefined || v === null) continue;
    if (k === "favs" || k === "share") {
      if (typeof v !== "object" || Array.isArray(v)) continue;
      const o = {};
      for (const kk of Object.keys(v)) {
        const vv = v[kk];
        if (Array.isArray(vv)) o[kk] = vv.filter(x => typeof x === "string").slice(0, 40);
        else if (typeof vv === "boolean") o[kk] = vv;
        else if (typeof vv === "number") o[kk] = vv;
      }
      out[k] = o;
    } else if (k === "watched") {
      if (Array.isArray(v)) out[k] = v.filter(x => typeof x === "string").slice(0, 400);
    } else if (k === "hidden") {
      if (typeof v === "boolean") out[k] = v;
    } else if (k === "av" || k === "u") {
      if (typeof v === "number") out[k] = v;
    } else if (typeof v === "string") {
      out[k] = v.slice(0, 4000);
    }
  }
  return out;
}

/* المنطق اللي بيقرر إيه اللي يظهر لمين. دالة نقية، مفيش أي قراءة جواها. */
export function pubView(doc, viewerUid, ownerUid) {
  const d = sanitizePublic(doc);
  const exists = Object.keys(d).length > 0;
  const owner = !!(viewerUid && ownerUid && viewerUid === ownerUid);
  if (!exists) return { exists: false, owner, nick: "", avatar: "", sections: [] };
  if (d.hidden === true) return { exists: true, owner, nick: "", avatar: "", sections: [], hidden: true };
  const sh = d.share || {};
  const favs = d.favs || {};
  const sections = [];
  const hasFavs = ["film", "series", "song"].some(k => Array.isArray(favs[k]) && favs[k].length);
  if (owner || sh.favourites === true) {
    if (hasFavs) sections.push({ id: "favourites", items: favs });
  }
  if (owner || sh.watched === true) {
    const w = Array.isArray(d.watched) ? d.watched : [];
    if (w.length) sections.push({ id: "watched", items: w });
  }
  const nick = typeof d.nick === "string" ? d.nick.trim() : "";
  const av = typeof d.av === "number" ? d.av : 0;
  return { exists: true, owner, nick: nick || "مستخدم", avatar: d.photo || ("avatars/a" + ((av % 12) + 1) + ".svg"), sections };
}
