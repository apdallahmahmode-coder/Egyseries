#!/usr/bin/env python3
"""حارس البوسترات — «كارت = ممنوع يدخل أي قسم بيرشّح أعمال».

القاعدة (عبدالله): «اختيار الليلة» والختم وأي ريل ما يعرضوش غير عمل له بوستر
حقيقي. أي عمل صورته كارت قالب = مستثنى تمامًا. القاعدة دي مش تتصلّح بالإيد كل
مرة: الأداة دي هي اللي بتقرر، وأي دفعة بوسترات لازم تعدي عليها قبل الـpush.

    python3 tools/poster_guard.py check n163 n145        # فحص أعمال بالـid
    python3 tools/poster_guard.py scan --limit 500       # فحص مجلد البوسترات
    python3 tools/poster_guard.py scan --write           # يكتب tools/poster_cards.json
    python3 tools/poster_guard.py realp --write          # يشيل الكروت من REALP

الحكم تلاتة:
  CARD    كارت قالب (تشابه عالي مع قوالب الكروت) — مستثنى، خروج بكود 1
  REVIEW  بين الاتنين — يحتاج نظرة عين قبل ما يتحسب حقيقي
  REAL    بوستر حقيقي

القوالب في tools/card_templates/ (card_v1 = كارت الاختيار القديم، card_v2 =
كارت دفعة «cards v2»). المقارنة على 100×150 بمتوسط الفرق المطلق.
"""
import json, os, sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
CZ = os.environ.get('CZ_ASSETS', '/tmp/cz-assets')
TPL_DIR = os.path.join(ROOT, 'tools', 'card_templates')
CARD_MAX = 18.0    # أقل من كده = كارت قالب مؤكد
REVIEW_MAX = 26.0  # من 18 لـ26 = راجعها بالعين

try:
    from PIL import Image
    import numpy as np
except Exception:
    print('poster_guard: محتاج Pillow وnumpy', file=sys.stderr)
    raise


def _arr(path):
    return np.asarray(Image.open(path).convert('RGB').resize((100, 150)), dtype=np.float32)


def templates():
    out = []
    for n in ('card_v1.webp', 'card_v2.webp'):
        p = os.path.join(TPL_DIR, n)
        if os.path.exists(p):
            out.append(_arr(p))
    if not out:
        raise SystemExit('poster_guard: مفيش قوالب في tools/card_templates/')
    return out


def score(path, tpls):
    """أقل مسافة بين الصورة وأي قالب كارت."""
    a = _arr(path)
    return round(min(float(np.abs(t - a).mean()) for t in tpls), 2)


def verdict(path, tpls):
    s = score(path, tpls)
    if s < CARD_MAX:
        return 'CARD', s
    if s < REVIEW_MAX:
        return 'REVIEW', s
    return 'REAL', s


def poster_path(i):
    for cand in (os.path.join(CZ, 'p', i + '.webp'), os.path.join(ROOT, 'p', i + '.webp')):
        if os.path.exists(cand):
            return cand
    return None


def realp_ids():
    p = os.path.join(ROOT, 'js', 'inline_06.js')
    s = open(p, encoding='utf-8').read()
    a = s.index("var REALP='")
    b = s.index("'", a + len("var REALP='"))
    return [x for x in s[a + len("var REALP='"):b].split('|') if x]


def write_realp(keep):
    p = os.path.join(ROOT, 'js', 'inline_06.js')
    s = open(p, encoding='utf-8').read()
    a = s.index("var REALP='") + len("var REALP='")
    b = s.index("'", a)
    s = s[:a] + '|' + '|'.join(sorted(set(keep))) + '|' + s[b:]
    open(p, 'w', encoding='utf-8').write(s)


def main(argv):
    tpls = templates()
    if not argv:
        print(__doc__)
        return 0
    cmd, rest = argv[0], argv[1:]
    if cmd == 'check':
        bad = 0
        for i in rest:
            p = poster_path(i)
            if not p:
                print('%-14s MISSING' % i)
                bad += 1
                continue
            v, s = verdict(p, tpls)
            print('%-14s %-6s %.2f' % (i, v, s))
            if v == 'CARD':
                bad += 1
        return 1 if bad else 0
    if cmd == 'scan':
        write = '--write' in rest
        limit = 0
        if '--limit' in rest:
            limit = int(rest[rest.index('--limit') + 1])
        d = os.path.join(CZ, 'p')
        files = sorted(f for f in os.listdir(d) if f.endswith('.webp'))
        if limit:
            files = files[:limit]
        cards, review = [], []
        for n, f in enumerate(files):
            v, s = verdict(os.path.join(d, f), tpls)
            if v == 'CARD':
                cards.append(f[:-5])
            elif v == 'REVIEW':
                review.append([f[:-5], s])
            if n and n % 2000 == 0:
                print('  ... %d/%d' % (n, len(files)), file=sys.stderr)
        print('scanned %d | CARD %d | REVIEW %d | REAL %d'
              % (len(files), len(cards), len(review), len(files) - len(cards) - len(review)))
        if write:
            json.dump(sorted(cards), open(os.path.join(ROOT, 'tools', 'poster_cards.json'), 'w'),
                      ensure_ascii=False, indent=0)
            json.dump(review, open(os.path.join(ROOT, 'tools', 'poster_review.json'), 'w'),
                      ensure_ascii=False, indent=0)
            print('wrote tools/poster_cards.json + tools/poster_review.json')
        return 0
    if cmd == 'realp':
        ids = realp_ids()
        keep, drop = [], []
        for i in ids:
            p = poster_path(i)
            if not p:
                drop.append(i)
                continue
            v, _ = verdict(p, tpls)
            (drop if v == 'CARD' else keep).append(i)
        print('REALP %d -> %d (شال %d كارت)' % (len(ids), len(keep), len(drop)))
        if drop:
            print('dropped:', ' '.join(drop[:20]) + (' ...' if len(drop) > 20 else ''))
        if '--write' in rest:
            write_realp(keep)
            print('كتب REALP في js/inline_06.js')
        return 0
    print('أمر غير معروف: %s' % cmd, file=sys.stderr)
    return 2


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
