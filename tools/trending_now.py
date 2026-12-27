#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""trending_now.py — يبني trending_now.json لقسم «الأكثر رواجاً الآن» في سينمازيكا.

المصدر: شارتات Apple Music (Top 100) لمصر والسعودية والإمارات ولبنان والأردن والكويت وقطر،
من صفحة kworb.net/charts/apple_s/<كود البلد>.html. مفيش تقديرات ومفيش أرقام من عندنا.

التشغيل (من جذر الريبو):
    python3 tools/trending_now.py
    python3 tools/trending_now.py --dry      # يطبع النتيجة من غير ما يكتب الملف
    python3 tools/trending_now.py --date 2026-12-13

بيقرا:  songs.json, albums_v10.json, tools/trending_artists.json, trending_now.json (لو موجود)
بيكتب:  trending_now.json  +  trn/<slug>.jpg (أغلفة الأغاني الجديدة)
"""
import argparse, json, os, re, sys, unicodedata, urllib.parse, urllib.request

MARKETS = [("eg", "مصر"), ("sa", "السعودية"), ("ae", "الإمارات"), ("lb", "لبنان"),
           ("jo", "الأردن"), ("kw", "الكويت"), ("qa", "قطر")]
WEIGHT = {"eg": 1.0, "sa": 0.55, "ae": 0.30, "lb": 0.50, "jo": 0.40, "kw": 0.35, "qa": 0.25}
LEVANT = ("lb", "jo")
GULF = ("sa", "ae", "kw", "qa")
QUOTA = {"eg": 10, "levant": 3, "gulf": 2}
MAX_PER_ARTIST = 2
UA = {"User-Agent": "Mozilla/5.0 (compatible; cinemazika-trending/1.0)"}


def norm(s):
    s = unicodedata.normalize("NFKD", str(s or ""))
    s = re.sub(r"[\u064b-\u0652\u0670\u0640]", "", s)
    for a, b in (("أ", "ا"), ("إ", "ا"), ("آ", "ا"), ("ى", "ي"), ("ة", "ه"), ("ؤ", "و"), ("ئ", "ي")):
        s = s.replace(a, b)
    s = re.sub(r"[^\w\u0600-\u06FF ]", " ", s.lower())
    return re.sub(r"\s+", " ", s).strip()


def artist_keys(a):
    a = re.sub(r"\(.*?\)", " ", str(a or ""))
    parts = re.split(r"\s*(?:,|&|\bfeat\.?|featuring|\bwith\b|\bx\b)\s*", a)
    return [norm(p) for p in parts if norm(p)]


def fetch(url, timeout=45):
    req = urllib.request.Request(url, headers=UA)
    with urllib.request.urlopen(req, timeout=timeout) as r:
        return r.read().decode("utf-8", "replace")


def parse_chart(code):
    html = fetch("https://kworb.net/charts/apple_s/%s.html" % code)
    rows = re.findall(r"<tr[^>]*>\s*<td[^>]*>(\d+)</td>\s*<td[^>]*>([^<]*)</td>\s*<td[^>]*>(.*?)</td>", html, re.S)
    out = []
    for pos, _delta, rest in rows:
        txt = re.sub(r"<[^>]+>", "", rest)
        txt = (txt.replace("\u200e", "").replace("\u2068", "").replace("\u2069", "").replace("&amp;", "&").strip())
        if " - " in txt:
            artist, title = txt.split(" - ", 1)
        else:
            artist, title = "", txt
        out.append({"pos": int(pos), "artist": artist.strip(), "title": title.strip()})
    return out


def load_allow():
    p = os.path.join("tools", "trending_artists.json")
    if not os.path.exists(p):
        return set()
    return set(norm(x) for x in json.load(open(p, encoding="utf-8")).get("artists", []))


def load_catalogue():
    """title index: norm(title) -> [(song_id, singer_id, [singer name keys])]"""
    idx = {}
    songs = json.load(open("songs.json", encoding="utf-8"))
    for sg in songs.get("singers", []):
        keys = [norm(sg.get("a")), norm(sg.get("e"))]
        keys = [k for k in keys if k]
        for row in sg.get("s", []):
            for t in (row[1], row[2]):
                nt = norm(t)
                if nt:
                    idx.setdefault(nt, []).append((row[0], sg.get("i"), keys))
    albums = json.load(open("albums_v10.json", encoding="utf-8"))
    for s in albums.get("songs", []):
        nt = norm(s.get("title_ar") or s.get("title_lat") or s.get("title"))
        if nt:
            idx.setdefault(nt, []).append((None, None, [norm(s.get("artist"))]))
    return idx


def load_aliases():
    p = os.path.join("tools", "trending_aliases.json")
    if not os.path.exists(p):
        return {}
    raw = json.load(open(p, encoding="utf-8"))
    out = {}
    for k, v in raw.items():
        if k.startswith("_") or not isinstance(v, dict):
            continue
        # المفتاح مكتوب خام (فيه شرطات ونقط)، والبحث بيستعمل الاسم بعد التطبيع: لازم نطبّع المفتاح زيهم،
        # وإلا الاستثناء ما بيتطابقش أبدًا (زي «Garee2a Awy - A COLORS SHOW»).
        if "|" in k:
            t, a = k.rsplit("|", 1)
            k = norm(t) + "|" + norm(a)
        out[k] = v
    return out


def load_arabic_layer():
    """الطبقة العربية: العنوان العربي بالـid من trending_titles_ar.json، واسم المطرب العربي من الكتالوج.
    من غير الطبقة دي كل تشغيل بيمسح الأسماء العربية من الشارت (اللي فاتت كانت بتتضاف بـtrending_merge بس)."""
    titles = {}
    if os.path.exists("trending_titles_ar.json"):
        try:
            titles = (json.load(open("trending_titles_ar.json", encoding="utf-8")) or {}).get("titles", {}) or {}
        except Exception:
            titles = {}
    names = {}
    for sg in json.load(open("songs.json", encoding="utf-8")).get("singers", []):
        if sg.get("i") and sg.get("a"):
            names[sg["i"]] = sg["a"]
    return titles, names


def match(idx, title, artist):
    keys = set(artist_keys(artist))
    for cand in (norm(title), norm(re.split(r"\s+-\s+", title)[0])):
        hits = idx.get(cand) or []
        good = [h for h in hits if keys & set(k for k in h[2] if k)]
        if good:
            good.sort(key=lambda h: 0 if h[0] else 1)
            return good[0]
        if len(hits) == 1:
            return hits[0]
    return None


def itunes_cover(artist, title):
    for country in ("sa", "eg"):
        q = urllib.parse.urlencode({"term": "%s %s" % (artist, title), "entity": "song",
                                    "limit": 6, "country": country})
        try:
            j = json.loads(fetch("https://itunes.apple.com/search?" + q, timeout=25))
        except Exception:
            continue
        nt = norm(title)
        keys = set(artist_keys(artist))
        for x in j.get("results", []):
            tn = norm(x.get("trackName"))
            if not tn or not (tn == nt or tn.startswith(nt) or nt.startswith(tn)):
                continue
            if keys and not (keys & set(artist_keys(x.get("artistName")))):
                continue
            art = x.get("artworkUrl100") or ""
            if art:
                return art.replace("100x100bb", "400x400bb")
    return ""


def slug(s):
    s = re.sub(r"[^a-zA-Z0-9]+", "_", unicodedata.normalize("NFKD", str(s or "")))
    return re.sub(r"_+", "_", s).strip("_").lower()[:40]


def download(url, path):
    req = urllib.request.Request(url, headers=UA)
    with urllib.request.urlopen(req, timeout=45) as r:
        data = r.read()
    if len(data) < 2000:
        return False
    with open(path, "wb") as f:
        f.write(data)
    return True


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--date", default=None)
    ap.add_argument("--dry", action="store_true")
    args = ap.parse_args()

    allow = load_allow()
    aliases = load_aliases()
    idx = load_catalogue()

    charts = {}
    for code, _name in MARKETS:
        charts[code] = parse_chart(code)
        print("chart %s: %d rows" % (code, len(charts[code])), file=sys.stderr)

    pool = {}
    for code, rows in charts.items():
        for r in rows:
            if r["pos"] > 100:
                continue
            k = norm(r["title"])
            if not k:
                continue
            d = pool.setdefault(k, {"title": r["title"], "artist": r["artist"], "p": {}})
            if code not in d["p"] or r["pos"] < d["p"][code]:
                d["p"][code] = r["pos"]
            if len(r["title"]) > len(d["title"]):
                d["title"] = r["title"]

    unknown = []
    for k, d in pool.items():
        d["score"] = round(sum(max(0, 101 - pos) * WEIGHT[m] for m, pos in d["p"].items()), 1)
        al = aliases.get(norm(d["title"]) + "|" + norm(d["artist"]))
        m = (al["sid"], al["sg"], []) if al else match(idx, d["title"], d["artist"])
        d["hit"] = m
        keys = set(artist_keys(d["artist"]))
        d["arab"] = bool(keys & allow) or bool(re.search(r"[\u0600-\u06FF]", d["artist"]))
        if not d["arab"] and d["p"].get("eg", 999) <= 30:
            unknown.append((d["p"]["eg"], d["artist"], d["title"]))

    cands = [d for d in pool.values() if d["arab"]]
    cands.sort(key=lambda d: (d["p"].get("eg", 999), -d["score"]))

    def take(group, limit, used, per):
        out = []
        for d in group:
            if len(out) >= limit:
                break
            akeys = artist_keys(d["artist"]) or [norm(d["artist"])]
            if any(used.get(k, 0) >= MAX_PER_ARTIST for k in akeys):
                continue
            if any(norm(d["title"]) == norm(x["title"]) for x in out):
                continue
            out.append(d)
            for k in akeys:
                used[k] = used.get(k, 0) + 1
        return out

    used, picks = {}, []
    eg = [d for d in cands if "eg" in d["p"]]
    lev = [d for d in cands if "eg" not in d["p"] and any(m in d["p"] for m in LEVANT)]
    gul = [d for d in cands if not any(m in d["p"] for m in ("eg",) + LEVANT)]
    # مصر الأول بالترتيب في شارت مصر (السوق الأساسي)، وبعدين الشام والخليج بالمحصّلة
    lev.sort(key=lambda d: -d["score"])
    gul.sort(key=lambda d: -d["score"])

    picks += take(eg, QUOTA["eg"], used, used)
    picks += take(lev, QUOTA["levant"], used, used)
    picks += take(gul, QUOTA["gulf"], used, used)
    if len(picks) < 15:
        rest = [d for d in cands if d not in picks]
        picks += take(rest, 15 - len(picks), used, used)
    picks = picks[:15]
    picks.sort(key=lambda d: (d["p"].get("eg", 200 + min(list(d["p"].values()))), -d["score"]))

    prev = {}
    outfile = "trending_now.json"
    if os.path.exists(outfile):
        try:
            for it in json.load(open(outfile, encoding="utf-8")).get("items", []):
                prev[norm(it.get("t")) + "|" + norm(it.get("a"))] = it
        except Exception:
            pass

    os.makedirs("trn", exist_ok=True)
    items, added, existed, kept = [], 0, 0, []
    for i, d in enumerate(picks, 1):
        hit = d["hit"]
        sid = hit[0] if hit else None
        sg = hit[1] if hit else None
        pkey = norm(d["title"]) + "|" + norm(d["artist"])
        old = prev.get(pkey) or {}
        cv = old.get("cv") or ""
        if cv and not os.path.exists(cv):
            cv = ""
        if not cv:
            art = itunes_cover(d["artist"], d["title"])
            if art:
                name = "trn/%s.jpg" % (slug(d["title"]) or slug(d["artist"]) or "track")
                dest = name
                if os.path.exists(dest):
                    # never overwrite a cover already on the site: keep it, report it
                    cv = name
                    kept.append(name)
                elif not args.dry and download(art, dest):
                    cv = name
                elif args.dry:
                    cv = name
        if sid or sg:
            existed += 1
        else:
            added += 1
        disp = re.sub(r"\s*\((?:[Ff]rom|[Mm]usic from)[^)]*\)\s*$", "", d["title"]).strip() or d["title"]
        items.append({"r": i, "t": disp, "a": d["artist"], "cv": cv,
                      "sid": sid, "sg": sg, "new": 0 if (sid or sg) else 1,
                      "p": dict(sorted(d["p"].items()))})

    # الأسماء العربية بتتضاف بعد التجميع. مفيش روابط أغاني (يوتيوب/سبوتيفاي) في الملف: ممنوعة بقواعد الموقع.
    titles, names = load_arabic_layer()
    for it in items:
        if it["sid"] in titles and (titles[it["sid"]] or {}).get("t"):
            it["ta"] = titles[it["sid"]]["t"]
        if it["sg"] in names:
            it["aa"] = names[it["sg"]]
            it["a0"] = it["a"]

    if kept:
        print("تحذير: أغلفة موجودة على الموقع وما اتبدلتش (%d): %s" % (len(kept), ", ".join(kept)))

    doc = {"dv": args.date or __import__("datetime").date.today().isoformat(),
           "snapshot": "kworb.net Apple Music charts (Top 100), 7 Arab markets",
           "src": "Apple Music Top 100: Egypt, Saudi Arabia, UAE, Lebanon, Jordan, Kuwait, Qatar",
           "n": len(items), "items": items}

    if args.dry:
        print(json.dumps(doc, ensure_ascii=False, indent=1))
    else:
        with open(outfile, "w", encoding="utf-8") as f:
            f.write('{"dv":"%s","snapshot":"%s","src":"%s","n":%d,"items":[\n' %
                    (doc["dv"], doc["snapshot"], doc["src"], doc["n"]))
            f.write(",\n".join(json.dumps(it, ensure_ascii=False, separators=(",", ":")) for it in items))
            f.write("\n]}\n")
        print("wrote %s — %d items (%d in catalogue, %d new)" % (outfile, len(items), existed, added), file=sys.stderr)

    if unknown:
        print("NOTE: مطربين مش في القائمة ومش في الكتالوج وظهروا في أول 30 في مصر:", file=sys.stderr)
        for pos, a, t in sorted(unknown)[:20]:
            print("   eg%-3d %s — %s" % (pos, a, t), file=sys.stderr)
    return 0


if __name__ == "__main__":
    sys.exit(main())
