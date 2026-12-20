#!/usr/bin/env python3
"""تقسيم كتالوج films.json / series.json لفهرس خفيف + شاردات تفاصيل.

الفهرس (films.json / series.json) هو اللي التطبيق بيحمّله لما يفتح «الأعمال» أو يبحث:
فيه كل حاجة القوايم والبحث والفلاتر محتاجاها، من غير الحقول التقيلة.
الشاردات (det/NN.json) فيها الحقول اللي صفحة العمل بس بتحتاجها (الوصف، الكاست
الإضافي، المنصات، معرّف ويكي-داتا)، وبتتحمّل لما المستخدم يفتح العمل.

الاستخدام:
    python3 tools/split_catalogue.py            # يقسّم (idempotent)
    python3 tools/split_catalogue.py --check    # يقول الحالة من غير ما يكتب
    python3 tools/split_catalogue.py --merge    # يرجّع الملفين كاملين من الشاردات

لو films.json اتكتب تاني كامل (بالوصف والكاست) — السكربت بيقسّمه من جديد.
ولو كان مقسّم أصلاً — بيلمّ الشاردات الأول ويرجع يقسّم، فالنتيجة واحدة.

مهم لأي حد بيحدّث الكتالوج: بعد أي كتابة في films.json أو series.json شغّل السكربت
ده، وإلا التطبيق هيفضل على الفهرس القديم أو هيحمّل ملف كامل تاني.
"""
import json
import os
import re
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SHARDS = 64

# الحقول اللي بتتنقل لشاردات التفاصيل: صفحة العمل بس هي اللي بتقراها.
MOVE = ('d', 'cast', 'plats', 'wid')

# ترتيب مفاتيح الفهرس — ثابت عشان الملف مايتغيّرش من غير سبب.
ORDER = ('i', 't', 'y', 'k', 'ty', 'c', 'e', 'yt', 'u', 'v', 'co', 'rd', 'o',
         'src', 'source', 'is_bw', 'runtime', 'rating', 'rating_count', 'foreign',
         'parts', 'dd')


def shard_of(wid):
    """نفس دالة shard_of في التطبيق (js/inline_06.js) — لازم يفضلوا متطابقين."""
    h = 0
    for ch in str(wid):
        h = (h * 31 + ord(ch)) & 0xFFFFFFFF
    return h % SHARDS


def epl(d):
    """عدد الحلقات من نص الوصف — نفس epl() اللي في التطبيق."""
    if not d:
        return 0
    m = re.search(r'(\d{1,4})\s*حلق', str(d))
    return int(m.group(1)) if m else 0


def load(p):
    with open(p, encoding='utf-8') as f:
        return json.load(f)


def dump(p, o):
    d = os.path.dirname(p)
    if d:
        os.makedirs(d, exist_ok=True)
    tmp = p + '.tmp'
    with open(tmp, 'w', encoding='utf-8') as f:
        json.dump(o, f, ensure_ascii=False, separators=(',', ':'))
    os.replace(tmp, p)


def read_shards(detdir):
    out = {}
    for n in range(SHARDS):
        p = os.path.join(detdir, '%02d.json' % n)
        if os.path.exists(p):
            out.update(load(p))
    return out


def merge_back(recs, det):
    hit = 0
    for r in recs:
        w = det.get(r.get('i'))
        if w:
            for k, v in w.items():
                if k not in r:
                    r[k] = v
            hit += 1
        for pt in (r.get('parts') or []):
            if isinstance(pt, dict):
                pw = det.get(pt.get('i'))
                if pw:
                    for k, v in pw.items():
                        if k not in pt:
                            pt[k] = v
    return hit


def is_lean(recs):
    return bool(recs) and not any('d' in r for r in recs)


def split(recs, det, moved):
    """يرجّع (فهرس, شاردات محدّثة) — بيضيف لقاموس الشاردات المشترك."""
    idx = []
    for r in recs:
        o = {}
        for k in ORDER:
            if k in MOVE or k == 'dd':
                continue
            if k in r:
                o[k] = r[k]
        # v بيتساب زي ما هو بالحرف: مفيش إضافة ولا مسح. أي تغيير فيه بيغيّر
        # مئات السجلات من غير سبب ويكسر أي كاش مبني عليه.
        # عدد الحلقات بيتحسب هنا مرة واحدة بدل ما يتقرا من الوصف في المتصفح
        if not o.get('e'):
            n = epl(r.get('d'))
            if n:
                o['e'] = n
        d = {}
        for k in MOVE:
            if r.get(k):
                d[k] = r[k]
                moved[k] = moved.get(k, 0) + 1
        for pt in (r.get('parts') or []):
            if not isinstance(pt, dict):
                continue
            pid = pt.get('i')
            pd = {}
            for k in MOVE:
                if pt.get(k):
                    pd[k] = pt.pop(k)
                    moved['parts.' + k] = moved.get('parts.' + k, 0) + 1
            if pd and pid:
                det[pid] = pd
        o['dd'] = 1
        if d:
            det[r['i']] = d
        idx.append(o)
    return idx


def main():
    check = '--check' in sys.argv
    merge = '--merge' in sys.argv
    detdir = os.path.join(ROOT, 'det')
    det = {}
    moved = {}
    out = []
    for tag in ('films', 'series'):
        p = os.path.join(ROOT, tag + '.json')
        recs = load(p)
        p2 = os.path.join(ROOT, tag + '_2.json')
        if os.path.exists(p2):
            extra = load(p2)
            have = set(r.get('i') for r in recs)
            recs = recs + [r for r in extra if r.get('i') not in have]
        # بنلمّ الشاردات دايمًا قبل التقسيم: لو الملف اتكتب ناقص (أداة كتبت d لعمل واحد
        # بس) الشاردات بترجّع الباقي، فمفيش وصف بيضيع في أي حالة.
        n = merge_back(recs, read_shards(detdir))
        state = 'merged (+%d rows)' % n
        if merge:
            if not check:
                dump(p, recs)
                if os.path.exists(p2):
                    os.remove(p2)
            print('%s: %d works — merged back' % (tag, len(recs)))
            continue
        idx = split(recs, det, moved)
        # الفهرس على مرحلتين: اللي ليه بوستر الأول (التطبيق يرسم بيه فورًا)،
        # والباقي في tag_2.json بيتحمّل في الخلفية ويكمّل القايمة والبحث.
        withp = [r for r in idx if r.get('u')]
        nop = [r for r in idx if not r.get('u')]
        # دفعة الصفر: أول ٦٠ عمل ببوستر بالأحدث سنا والأعلى تقييمًا — دي اللي بترسم
        # الشبكة فورًا على الشبكة الضعيفة (حوالي ٥ كيلو مضغوط).
        def rank(r):
            try:
                y = int(r.get('y') or 0)
            except Exception:
                y = 0
            if y < 1900 or y > 2026:
                y = 0  # اللي لسه ماتنزلش أو سنة غلط مايسبقش الأعمال الحقيقية
            try:
                rt = float(r.get('rating') or 0)
            except Exception:
                rt = 0.0
            return (-y, -rt, str(r.get('i') or ''))
        seed = sorted(withp, key=rank)[:60]
        full = len(json.dumps(recs, ensure_ascii=False))
        a = len(json.dumps(withp, ensure_ascii=False))
        b = len(json.dumps(nop, ensure_ascii=False))
        out.append((tag, p, withp, p2, nop, seed))
        print('%s: %d works (%s) raw %.1fMB -> %.1f + %.1fMB (%d with poster, %d without), %s'
              % (tag, len(recs), state, full / 1048576, a / 1048576, b / 1048576,
                 len(withp), len(nop), 'check only' if check else 'written'))
    if merge:
        return
    print('detail rows:', len(det), {k: v for k, v in sorted(moved.items()) if v})
    if check:
        return
    for tag, p, withp, p2, nop, seed in out:
        dump(p, withp)
        dump(p2, nop)
        dump(os.path.join(ROOT, tag + '_0.json'), seed)
    for n in range(SHARDS):
        part = {k: v for k, v in det.items() if shard_of(k) == n}
        dump(os.path.join(detdir, '%02d.json' % n), part)


if __name__ == '__main__':
    main()
