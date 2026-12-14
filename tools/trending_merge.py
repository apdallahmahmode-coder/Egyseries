#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""trending_merge.py — يحوّل أغاني الشارت الجديدة (new:1 في preview/trending_now.json)
لأغاني حقيقية في preview/songs.json: id جديد، ومطرب جديد لو مش موجود.

    python3 tools/trending_merge.py            # ينفّذ
    python3 tools/trending_merge.py --dry      # يقول هيعمل إيه من غير كتابة

آمن على التكرار: لو الأغنية موجودة أصلًا (نفس العنوان بعد التطبيع عند نفس المطرب) بيربطها بالـid
الموجود وما يضيفش نسخة تانية. بيعمل نسخة احتياطية preview/songs.json.bak قبل الكتابة.
مش بيلمس أي أغنية موجودة ومش بيغيّر أي id قديم.
"""
import argparse, hashlib, json, os, re, shutil, sys, unicodedata

# أسماء المطربين الجداد: العربي زي ما هو معروف، والإنجليزي زي ما هو على الشارت.
NEW_SINGERS = {
    "abulhawa": {"a": "abulhawa", "e": "abulhawa"},
    "zaid khaled & ahmed diaa": {"a": "Zaid Khaled & Ahmed Diaa", "e": "Zaid Khaled & Ahmed Diaa"},
    "ayed": {"a": "عايض", "e": "Ayed"},
    "bdr & dee production": {"a": "BDR & DEE PRODUCTION", "e": "BDR & DEE PRODUCTION"},
}


# مطربين موجودين بالفعل في الكتالوج باسم إنجليزي مختلف عن اللي في الشارت
EXISTING_SINGERS = {
    "hamo el morshedy": "cz_singer_27c793358481",
    "wegz": "cz_singer_6ef07a474875",
    "lege-cy": "cz_singer_4ab5297659b4",
    "lege cy": "cz_singer_4ab5297659b4",
    "tul8te": "cz_singer_d332cd461ba8",
    "saint levant": "cz_singer_9ea501d1c3dd",
    "al shami": "cz_singer_7a4c672b47ec",
    "elyanna": "cz_c23427de0dbb",
    "amr diab": "cz_singer_00bcb4199918",
    "ramy sabry": "cz_singer_da903b5fd6eb",
    "tamer ashour": "cz_singer_8f39226930f7",
    "marwan pablo": "cz_singer_5bcf9e1da077",
}


def norm(s):
    s = unicodedata.normalize("NFKD", str(s or ""))
    s = re.sub(r"[\u064b-\u0652\u0670\u0640]", "", s)
    for a, b in (("أ", "ا"), ("إ", "ا"), ("آ", "ا"), ("ى", "ي"), ("ة", "ه"), ("ؤ", "و"), ("ئ", "ي")):
        s = s.replace(a, b)
    s = re.sub(r"[^\w\u0600-\u06FF ]", " ", s.lower())
    return re.sub(r"\s+", " ", s).strip()


def hid(prefix, seed):
    return prefix + hashlib.sha1(seed.encode("utf-8")).hexdigest()[:12]


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--dry", action="store_true")
    args = ap.parse_args()

    tp = os.path.join("preview", "trending_now.json")
    sp = os.path.join("preview", "songs.json")
    tr = json.load(open(tp, encoding="utf-8"))
    sd = json.load(open(sp, encoding="utf-8"))
    singers = sd.get("singers", [])

    by_name, songs_of = {}, {}
    for sg in singers:
        for k in (norm(sg.get("a")), norm(sg.get("e"))):
            if k:
                by_name.setdefault(k, sg)
        songs_of[sg["i"]] = {norm(r[1]): r for r in sg.get("s", [])}

    added_songs, added_singers, linked = [], [], []
    for it in tr.get("items", []):
        if not it.get("new"):
            continue
        akey = norm(it["a"])
        sg = None
        if it.get("sg"):
            sg = next((x for x in singers if x["i"] == it["sg"]), None)
        if sg is None and EXISTING_SINGERS.get(akey):
            sg = next((x for x in singers if x["i"] == EXISTING_SINGERS[akey]), None)
        if sg is None:
            sg = by_name.get(akey)
        if sg is None:
            meta = NEW_SINGERS.get(akey, {"a": it["a"], "e": it["a"]})
            sg = {"i": hid("cz_singer_", "trending|" + akey), "a": meta["a"], "e": meta["e"],
                  "y": "", "s": [], "nr": 1}
            singers.append(sg)
            songs_of[sg["i"]] = {}
            by_name[akey] = sg
            by_name[norm(meta["a"])] = sg
            added_singers.append(sg)
        have = songs_of[sg["i"]]
        tkey = norm(it["t"])
        if tkey in have:
            row = have[tkey]
            it["sid"], it["sg"], it["new"] = row[0], sg["i"], 0
            linked.append((it["t"], row[0]))
            continue
        sid = hid("cz_song_", "trending|" + tkey + "|" + akey)
        row = [sid, it["t"], None, 0, ["single"], 0]
        sg.setdefault("s", []).append(row)
        have[tkey] = row
        it["sid"], it["sg"], it["new"] = sid, sg["i"], 0
        added_songs.append((it["t"], it["a"], sid, sg["i"]))

    # RULE (مراجعة): اسم المطرب بيتعرض بالعربي من كتالوجنا (اسم الإصدار الرسمي على آبل مصر لسه لاتيني،
    # فالعنوان بيفضل زي ما هو من المصدر، لكن المطرب عربي).
    # طبقة العنوان العربي: ملف منفصل، ومش بنلمس العنوان الأصلي في songs.json
    arp = os.path.join("preview", "trending_titles_ar.json")
    artitles = {}
    try:
        artitles = (json.load(open(arp, encoding="utf-8")) or {}).get("titles", {}) or {}
    except Exception:
        artitles = {}
    by_id = {sg["i"]: sg for sg in singers}
    for it in tr.get("items", []):
        sg = by_id.get(it.get("sg") or "")
        if it.get("sid") in artitles and artitles[it["sid"]].get("t"):
            it["ta"] = artitles[it["sid"]]["t"]
            it["tas"] = artitles[it["sid"]].get("src", "")
        if sg and sg.get("a"):
            it["aa"] = sg["a"]
            it.setdefault("a0", it.get("a"))

    print("songs added: %d | singers added: %d | linked to existing: %d" %
          (len(added_songs), len(added_singers), len(linked)), file=sys.stderr)
    for t, a, sid, sgi in added_songs:
        print("  + %s — %s (%s)" % (t, a, sid), file=sys.stderr)
    for sg in added_singers:
        print("  new singer: %s (%s)" % (sg["a"], sg["i"]), file=sys.stderr)

    if args.dry:
        return 0

    if added_songs or added_singers:
        shutil.copy(sp, sp + ".bak")
        sd["singers"] = singers
        sd["n"] = len(singers)
        sd["dv"] = tr.get("dv") or sd.get("dv")
        with open(sp, "w", encoding="utf-8") as f:
            json.dump(sd, f, ensure_ascii=False, separators=(",", ":"))
    with open(tp, "w", encoding="utf-8") as f:
        f.write('{"dv":"%s","snapshot":"%s","src":"%s","n":%d,"items":[\n' %
                (tr["dv"], tr["snapshot"], tr["src"], len(tr["items"])))
        f.write(",\n".join(json.dumps(it, ensure_ascii=False, separators=(",", ":")) for it in tr["items"]))
        f.write("\n]}\n")
    print("wrote songs.json + trending_now.json", file=sys.stderr)
    return 0


if __name__ == "__main__":
    sys.exit(main())
