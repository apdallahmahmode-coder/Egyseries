#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""trending_rail.py — يبني preview/trending.json لرف «الترند» في الرئيسية.

القاعدة (معلنة وثابتة):
  - المصادر: شارتات منشورة بس — Apple Music Egypt (Top 100) و Shazam Egypt (Top 200)
    من صفحات kworb.net. مفيش تقديرات ومفيش أرقام من عندنا.
  - الترتيب: أفضل مركز في أي شارت، والتعادل بمجموع المراكز، والتعادل التاني بعدد الشارتات.
  - العنصر اللي مالوش صورة مطابقة في الكتالوج (sg/<id>.webp في preview/sg) بيتشال
    من الرف خالص — مش بيتحط في آخره. كده أول عناصر الملف كلها عندها صورة حقيقية.

التشغيل (من جذر الريبو):
    python3 tools/trending_rail.py --dry     # يطبع النتيجة من غير ما يكتب
    python3 tools/trending_rail.py           # يكتب preview/trending.json

بيقرا:  preview/songs.json, preview/albums_v10.json, tools/trending_artists.json,
        tools/trending_aliases.json, preview/sg/*.webp
بيكتب:  preview/trending.json
"""
import argparse, json, os, re, sys, unicodedata, urllib.request

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__))))
import trending_now as TN  # norm / artist_keys / load_catalogue / match / load_aliases / slug

CHARTS = [
    ("apple", "https://kworb.net/charts/apple_s/eg.html"),
    ("shazam", "https://kworb.net/charts/shazam/eg.html"),
]
UA = {"User-Agent": "Mozilla/5.0 (compatible; cinemazika-trending-rail/1.0)"}


def fetch(url, timeout=45):
    req = urllib.request.Request(url, headers=UA)
    with urllib.request.urlopen(req, timeout=timeout) as r:
        return r.read().decode("utf-8", "replace")


def cells(row):
    out = []
    for c in re.findall(r"<td[^>]*>(.*?)</td>", row, re.S):
        t = re.sub(r"<[^>]+>", "", c)
        t = (t.replace("\u200e", "").replace("\u2068", "").replace("\u2069", "")
              .replace("&amp;", "&").replace("&quot;", '"').replace("&#39;", "'"))
        out.append(re.sub(r"\s+", " ", t).strip())
    return out


def parse(html, limit):
    rows = []
    for row in re.findall(r"<tr[^>]*>(.*?)</tr>", html, re.S):
        cs = cells(row)
        if not cs:
            continue
        pos = None
        for c in cs[:2]:
            if re.fullmatch(r"\d+", c or ""):
                pos = int(c)
                break
        if pos is None or pos > limit:
            continue
        label = max(cs, key=len) if cs else ""
        if len(label) < 3:
            continue
        if " - " in label:
            artist, title = label.split(" - ", 1)
        else:
            artist, title = "", label
        rows.append({"pos": pos, "artist": artist.strip(), "title": title.strip()})
    return rows


def find_photo(cat_singer, singer_names, chart_artist):
    """مسار صورة موجود فعلًا في preview/sg، أو '' لو مفيش."""
    cands = []
    if cat_singer:
        cands.append("sg/%s.webp" % cat_singer)
    for name in list(singer_names) + [chart_artist]:
        for part in [name] + re.split(r"\s*(?:,|&|\bfeat\.?|featuring|\bwith\b|\bx\b)\s*", str(name or "")):
            s = TN.slug(part)
            if s:
                cands.append("sg/%s.webp" % s)
    for c in cands:
        if os.path.exists(os.path.join("preview", c)):
            return c
    return ""


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--date", default=None)
    ap.add_argument("--dry", action="store_true")
    args = ap.parse_args()

    aliases = TN.load_aliases()
    idx = TN.load_catalogue()
    songs = json.load(open(os.path.join("preview", "songs.json"), encoding="utf-8"))
    sname = {sg["i"]: sg.get("a") or sg.get("e") or "" for sg in songs.get("singers", [])}
    sname_lat = {sg["i"]: sg.get("e") or sg.get("a") or "" for sg in songs.get("singers", [])}

    pool = {}
    for chart, url in CHARTS:
        rows = parse(fetch(url), 200)
        print("chart %s: %d rows" % (chart, len(rows)), file=sys.stderr)
        for r in rows:
            k = TN.norm(r["title"]) + "|" + TN.norm(r["artist"])
            d = pool.setdefault(k, {"title": r["title"], "artist": r["artist"], "p": {}})
            if chart not in d["p"] or r["pos"] < d["p"][chart]:
                d["p"][chart] = r["pos"]
            if len(r["title"]) > len(d["title"]):
                d["title"] = r["title"]
                d["artist"] = r["artist"]

    out, no_img = [], 0
    for k, d in pool.items():
        al = aliases.get(TN.norm(d["title"]) + "|" + TN.norm(d["artist"]))
        m = (al["sid"], al["sg"], []) if al else TN.match(idx, d["title"], d["artist"])
        sid = m[0] if m else None
        sg = m[1] if m else None
        names = [sname.get(sg, ""), sname_lat.get(sg, "")]
        img = find_photo(sg, [n for n in names if n], d["artist"])
        if not img:
            no_img += 1
            continue
        out.append({
            "t": re.sub(r"^\u200e+", "", d["title"]).strip(),
            "a": d["artist"],
            "s": [{"s": c, "p": d["p"][c]} for c in ("apple", "shazam") if c in d["p"]],
            "sid": sid, "sg": sg,
            "sn": (sname.get(sg) or None) if sg else None,
            "u": img,
            "_best": min(d["p"].values()), "_sum": sum(d["p"].values()), "_n": len(d["p"]),
        })

    out.sort(key=lambda x: (x["_best"], x["_sum"], -x["_n"], x["t"]))
    items = []
    for i, x in enumerate(out, 1):
        items.append({"t": x["t"], "a": x["a"], "s": x["s"], "score": None,
                      "sid": x["sid"], "sg": x["sg"], "sn": x["sn"], "u": x["u"], "rank": i})

    doc = {"dv": args.date or __import__("datetime").date.today().isoformat(),
           "src": ["Apple Music Egypt (Top 100)", "Shazam Egypt (Top 200)"],
           "n": len(items), "items": items}

    first15 = items[:15]
    print("pool %d | بصور %d | من غير صورة (اتشالوا) %d" % (len(pool), len(items), no_img), file=sys.stderr)
    print("أول 15 كلهم صورهم: %s" % all(x["u"] for x in first15), file=sys.stderr)
    for x in items[:15]:
        print("  %2d. %-40s | %s" % (x["rank"], x["t"][:40], x["a"][:32]), file=sys.stderr)

    if args.dry:
        print(json.dumps(doc, ensure_ascii=False, indent=1))
        return 0
    p = os.path.join("preview", "trending.json")
    with open(p, "w", encoding="utf-8") as f:
        f.write('{"dv":"%s","src":%s,"n":%d,"items":[\n' %
                (doc["dv"], json.dumps(doc["src"], ensure_ascii=False), doc["n"]))
        f.write(",\n".join(json.dumps(it, ensure_ascii=False, separators=(",", ":")) for it in items))
        f.write("\n]}\n")
    print("wrote %s — %d items" % (p, len(items)), file=sys.stderr)
    return 0


if __name__ == "__main__":
    sys.exit(main())
