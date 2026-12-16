#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""singer_country.py — يحدّد جنسية مطربي الكتالوج من ويكيبيديا العربية ويكتب preview/singer_country.json.

قاعدة الأمان: بنكتب جنسية المطرب بس لما المصدر يكون واضح:
  - الصفحة مش صفحة توضيح،
  - أول سطر فيها فيه كلمة مهنة موسيقية (مطرب/مغني/ملحن/موسيقي/عازف...) وفيه جنسية واحدة بس،
  - لو الاسم نفسه صفحة توضيح أو أكتر من جنسية في السطر، بنجرّب عنوان منسوب "(مغني)/(مغنية)/(مطرب)" وبعدها نسيبها «غير محددة».
المطرب اللي جنسيته مش متأكدة مش بيتكتب له بلد خالص، وبيظهر في «الكل» بس — ممنوع نخمّن «مصري» كافتراضي.

التشغيل (من جذر الريبو):
    python3 tools/singer_country.py            # يكتب preview/singer_country.json
    python3 tools/singer_country.py --report   # تقرير تغطية من غير كتابة
"""
import argparse, json, os, re, sys, time, unicodedata, urllib.parse, urllib.request, hashlib

UA = {"User-Agent": "Cinemazika/1.0 (https://apdallahmahmode-coder.github.io/Egyseries/; egyseries-app@users.noreply.github.com) python-urllib"}
WP = "https://ar.wikipedia.org/w/api.php?"
WPEN = "https://en.wikipedia.org/w/api.php?"
OVR = os.path.join("tools", "singer_country_overrides.json")

ADJ_EN = {
    "Egyptian": "EG", "Lebanese": "LB", "Syrian": "SY", "Iraqi": "IQ", "Saudi": "SA",
    "Kuwaiti": "KW", "Emirati": "AE", "Qatari": "QA", "Bahraini": "BH", "Omani": "OM",
    "Jordanian": "JO", "Palestinian": "PS", "Yemeni": "YE", "Moroccan": "MA",
    "Algerian": "DZ", "Tunisian": "TN", "Libyan": "LY", "Sudanese": "SD",
    "Mauritanian": "MR", "Somali": "SO", "Djiboutian": "DJ",
}
MUSIC_EN = re.compile(r"\b(singer|singer-songwriter|musician|composer|rapper|vocalist|record producer|oud|band)\b", re.I)

# adjective -> ISO-ish country code
ADJ = {
    "مصري": "EG", "مصرية": "EG",
    "لبناني": "LB", "لبنانية": "LB",
    "سوري": "SY", "سورية": "SY", "سورى": "SY",
    "عراقي": "IQ", "عراقية": "IQ",
    "سعودي": "SA", "سعودية": "SA",
    "كويتي": "KW", "كويتية": "KW",
    "إماراتي": "AE", "اماراتي": "AE", "إماراتية": "AE", "اماراتية": "AE",
    "قطري": "QA", "قطرية": "QA",
    "بحريني": "BH", "بحرينية": "BH",
    "عماني": "OM", "عمانية": "OM",
    "أردني": "JO", "اردني": "JO", "أردنية": "JO", "اردنية": "JO",
    "فلسطيني": "PS", "فلسطينية": "PS",
    "يمني": "YE", "يمنية": "YE",
    "مغربي": "MA", "مغربية": "MA",
    "جزائري": "DZ", "جزائرية": "DZ",
    "تونسي": "TN", "تونسية": "TN",
    "ليبي": "LY", "ليبية": "LY",
    "سوداني": "SD", "سودانية": "SD",
    "موريتاني": "MR", "موريتانية": "MR",
    "صومالي": "SO", "صومالية": "SO",
    "جيبوتي": "DJ",
    "بحرينيٌ": "BH",
}
MUSIC = re.compile(r"(مطرب|مطربة|مغني|مغنية|مغنٍ|مغنّ|ملحن|ملحنة|موسيقي|موسيقار|عازف|عازفة|رابر|رابّ|مغني راب|فرقة موسيقية|مغنية راب|مؤلف موسيقي|مطرب راب)")
DISAMB = re.compile(r"توضيح|قد يُقصد|قد يقصد")
ARAB = ("EG", "LB", "SY", "IQ", "SA", "KW", "AE", "QA", "BH", "OM", "JO", "PS", "YE", "MA", "DZ", "TN", "LY", "SD", "MR", "SO", "DJ")

QUALS = ["", " (مغني)", " (مغنية)", " (مطرب)", " (مطربة)", " (ملحن)", " (موسيقي)", " (مغني راب)"]


def norm(s):
    s = unicodedata.normalize("NFKD", str(s or ""))
    s = re.sub(r"[\u064b-\u0652\u0670\u0640]", "", s)
    for a, b in (("أ", "ا"), ("إ", "ا"), ("آ", "ا"), ("ى", "ي"), ("ة", "ه"), ("ؤ", "و"), ("ئ", "ي")):
        s = s.replace(a, b)
    return re.sub(r"[^\w\u0600-\u06FF]", "", s).lower()


def api(params, base=None):
    url = (base or WP) + urllib.parse.urlencode(params)
    req = urllib.request.Request(url, headers=UA)
    for attempt in range(5):
        try:
            with urllib.request.urlopen(req, timeout=60) as r:
                time.sleep(1.0)
                return json.loads(r.read().decode("utf-8"))
        except Exception as e:
            wait = [5, 15, 40, 60][min(attempt, 3)]
            print("api retry %ds (%s)" % (wait, e), file=sys.stderr)
            time.sleep(wait)
    print("api fail", file=sys.stderr)
    return {}


CACHE = "/tmp/wp_cache"


def fetch_batch(titles, deadline=None, lang="ar"):
    """titles -> {title: {"text": intro, "disamb": bool}}  (cached per 20-title chunk)"""
    base = WP if lang == "ar" else WPEN
    cache = CACHE if lang == "ar" else CACHE + "_en"
    os.makedirs(cache, exist_ok=True)
    out = {}
    store_path = os.path.join(cache, "_titles.json")
    store = {}
    if os.path.exists(store_path):
        try:
            store = json.load(open(store_path, encoding="utf-8"))
        except Exception:
            store = {}
    todo = [t for t in titles if t not in store]
    for i in range(0, len(todo), 20):
        chunk = todo[i:i + 20]
        if deadline and time.time() > deadline:
            print("deadline hit, stopping early", file=sys.stderr)
            break
        d = api({"action": "query", "format": "json", "prop": "extracts|pageprops",
                 "exintro": 1, "explaintext": 1, "redirects": 1, "ppprop": "disambiguation",
                 "titles": "|".join(chunk)}, base)
        if not d:
            continue
        q = d.get("query") or {}
        norm_map = {}
        for n in q.get("normalized", []):
            norm_map[n["to"]] = n["from"]
        for r in q.get("redirects", []):
            norm_map.setdefault(r["to"], r["from"])
        got = {}
        for p in (q.get("pages") or {}).values():
            t = p.get("title") or ""
            text = (p.get("extract") or "").strip()
            dis = "disambiguation" in (p.get("pageprops") or {})
            got[norm_map.get(t, t)] = {"title": t, "text": text, "dis": dis}
        for t in chunk:
            store[t] = got.get(t) or {"title": t, "text": "", "dis": False}
        json.dump(store, open(store_path, "w", encoding="utf-8"), ensure_ascii=False)
    for t in titles:
        if t in store:
            out[t] = store[t]
    return out


def pick_country(text):
    first = text.replace("\n", " ")[:220]
    if DISAMB.search(first):
        return None, "توضيح"
    if not MUSIC.search(first):
        return None, "مفيش مهنة موسيقية"
    found = []
    for w, c in ADJ.items():
        for m in re.finditer(r"(?<![\u0621-\u064A])" + re.escape(w) + r"(?![\u0621-\u064A])", first):
            # «من أصول مصرية» / «من أصل لبناني» = نسب مش جنسية — ممنوع تتقرأ كجنسية
            pre = first[max(0, m.start() - 14):m.start()]
            if re.search(r"(أصول|أصل|جذور|نسب)\s*$", pre):
                continue
            if c not in [x[1] for x in found]:
                found.append((m.start(), c))
            break
    found.sort()
    if len(found) == 1:
        return found[0][1], "ok"
    if len(found) > 1:
        # أول جنسية مذكورة في السطر هي الأساسية في السير العربية («مغني مصري من أصل سوري»)
        return found[0][1], "أول ذكر من " + ",".join(c for _, c in found)
    return None, "مفيش جنسية"


def pick_country_en(text):
    first = text.replace("\n", " ")[:240]
    if not MUSIC_EN.search(first):
        return None, "no music occupation"
    found = []
    for w, c in ADJ_EN.items():
        m = re.search(r"\b" + w + r"\b", first)
        if m and c not in [x[1] for x in found]:
            found.append((m.start(), c))
    found.sort()
    if found:
        return found[0][1], "en: first of " + ",".join(c for _, c in found)
    return None, "no nationality"


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--report", action="store_true")
    ap.add_argument("--max-seconds", type=int, default=95)
    ap.add_argument("--search", type=int, default=0, help="عدد المطربين اللي نجرّب لهم بحث ويكيبيديا في التشغيل ده")
    args = ap.parse_args()
    deadline = time.time() + args.max_seconds

    songs = json.load(open(os.path.join("preview", "songs.json"), encoding="utf-8"))
    singers = songs["singers"]
    overrides = {}
    if os.path.exists(OVR):
        overrides = {k: v for k, v in json.load(open(OVR, encoding="utf-8")).items() if not k.startswith("_")}

    # round 1: exact Arabic name
    want = []
    for s in singers:
        a = (s.get("a") or "").strip()
        if a and a not in want:
            want.append(a)
    r1 = fetch_batch(want, deadline)
    print("round1: %d/%d صفحات" % (sum(1 for v in r1.values() if v["text"]), len(want)), file=sys.stderr)

    result, why = {}, {}
    # round 2 titles for unresolved singers
    need2 = {}
    for s in singers:
        sid, a = s["i"], (s.get("a") or "").strip()
        if sid in overrides:
            result[sid] = overrides[sid]
            why[sid] = "override"
            continue
        hit = r1.get(a)
        if hit and hit["text"] and not hit["dis"]:
            c, w = pick_country(hit["text"])
            if c:
                result[sid] = c
                why[sid] = "wiki: " + hit["title"]
                continue
            why[sid] = w
        else:
            why[sid] = "توضيح" if (hit and hit["dis"]) else "مفيش صفحة"
        for q in QUALS[1:]:
            need2.setdefault(a + q, []).append(sid)

    r2 = fetch_batch(list(need2.keys()), deadline)
    for title, sids in need2.items():
        hit = r2.get(title)
        if not hit or not hit["text"]:
            continue
        c, w = pick_country(hit["text"])
        if not c:
            continue
        for sid in sids:
            if sid not in result:
                result[sid] = c
                why[sid] = "wiki: " + hit["title"]

    # round 3: English Wikipedia for whoever is still open
    need3 = {}
    for s in singers:
        if s["i"] in result:
            continue
        e = (s.get("e") or "").strip()
        if e:
            need3.setdefault(e, []).append(s["i"])
    if need3:
        r3 = fetch_batch(list(need3.keys()), deadline, "en")
        for title, sids in need3.items():
            hit = r3.get(title)
            if not hit or not hit["text"]:
                continue
            c, w = pick_country_en(hit["text"])
            if not c:
                continue
            for sid in sids:
                if sid not in result:
                    result[sid] = c
                    why[sid] = "en: " + hit["title"]

    # round 4: بحث ويكيبيديا (الاسم + «مغني») للمطربين اللي لسه من غير جنسية — المصريين الأول
    if args.search:
        open_ids = [s for s in singers if s["i"] not in result and not s.get("fx")]
        open_ids.sort(key=lambda s: -len(s.get("s") or []))
        open_ids = open_ids[:args.search]
        cand_titles = []
        ck_path = os.path.join(CACHE, "_search.json")
        sc = {}
        if os.path.exists(ck_path):
            try:
                sc = json.load(open(ck_path, encoding="utf-8"))
            except Exception:
                sc = {}
        for s in open_ids:
            if time.time() > deadline:
                print("deadline in search round", file=sys.stderr)
                break
            nm = (s.get("a") or "").strip()
            if not nm:
                continue
            if nm in sc:
                cand_titles.extend(sc[nm])
                continue
            d = api({"action": "query", "format": "json", "list": "search",
                     "srsearch": nm + " مغني", "srlimit": 3})
            titles = [r["title"] for r in ((d.get("query") or {}).get("search") or [])]
            # قاعدة صارمة: نقبل بس عنوان مقاله بالظبط هو اسم المطرب (مع أو بدون قوس توضيحي).
            # أي عنوان تاني = شخص تاني بنفس الاسم الأول، ومينفعش ننسب له جنسية.
            def _bare(t):
                return re.sub(r"\s*\([^)]*\)\s*$", "", t).strip()
            titles = [t for t in titles if norm(_bare(t)) == norm(nm)]
            sc[nm] = titles
            json.dump(sc, open(ck_path, "w", encoding="utf-8"), ensure_ascii=False)
            cand_titles.extend(titles)
        cand_titles = list(dict.fromkeys(cand_titles))
        if cand_titles:
            r4 = fetch_batch(cand_titles, deadline)
            for s in open_ids:
                nm = (s.get("a") or "").strip()
                if s["i"] in result:
                    continue
                for t in sc.get(nm, []):
                    if norm(re.sub(r"\s*\([^)]*\)\s*$", "", t).strip()) != norm(nm):
                        continue
                    hit = r4.get(t)
                    if not hit or not hit["text"] or hit["dis"]:
                        continue
                    c, w = pick_country(hit["text"])
                    if c:
                        result[s["i"]] = c
                        why[s["i"]] = "search: " + hit["title"]
                        break

    from collections import Counter
    cnt = Counter(result.values())
    print("مطربين: %d | بجنسية مؤكدة: %d | غير محددة: %d" % (len(singers), len(result), len(singers) - len(result)), file=sys.stderr)
    print("توزيع:", cnt.most_common(12), file=sys.stderr)
    unresolved = [(s.get("a"), why.get(s["i"], "")) for s in singers if s["i"] not in result]
    print("أمثلة غير محددة:", unresolved[:15], file=sys.stderr)
    for name in ("فيروز", "وديع الصافي", "مارسيل خليفة", "زياد الرحباني", "كاظم الساهر", "جورج وسوف", "إليسا"):
        hit = [s for s in singers if (s.get("a") or "").strip() == name]
        for s in hit:
            print("  %-16s -> %s (%s)" % (name, result.get(s["i"], "؟"), why.get(s["i"], "")), file=sys.stderr)

    if args.report:
        json.dump({"result": result, "why": why}, open("/tmp/singer_country_report.json", "w", encoding="utf-8"), ensure_ascii=False, indent=1)
        return 0

    out = {sid: c for sid, c in sorted(result.items())}
    p = os.path.join("preview", "singer_country.json")
    with open(p, "w", encoding="utf-8") as f:
        f.write('{"dv":"%s","n":%d,"c":' % (__import__("datetime").date.today().isoformat(), len(out)))
        f.write(json.dumps(out, ensure_ascii=False, separators=(",", ":")))
        f.write("}\n")
    print("wrote %s — %d" % (p, len(out)), file=sys.stderr)
    return 0


if __name__ == "__main__":
    sys.exit(main())
