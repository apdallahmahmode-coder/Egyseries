#!/usr/bin/env python3
"""يبني preview/now.json لقسم «في السينما دلوقتي» من مصدرين حيّين.

المصادر (بتتقرأ كل مرة، مفيش قايمة ثابتة):
  - elcinema.com/now/        → أفلام «يعرض حاليًا في سينمات مصر»
  - felcinema.com/area/cairo → أفلام القاهرة النهاردة (JSON-LD ItemList)

الاستخدام:
  python3 tools/cinema_now.py            # يكتب preview/now.json
  python3 tools/cinema_now.py --dry      # يطبع اللي هيتكتب من غير كتابة
"""
import json, re, sys, html, urllib.request, datetime, os

UA = {'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/120 Safari/537.36'}
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PREV = os.path.join(ROOT, 'preview')


def get(url):
    return urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=45).read().decode('utf-8', 'ignore')


def elcinema_now():
    h = get('https://elcinema.com/now/')
    out = []
    for x in re.findall(r'<h3[^>]*>(.*?)</h3>', h, re.S):
        t = html.unescape(re.sub('<[^>]+>', '', x)).strip()
        if t and 1 < len(t) < 80 and t not in out:
            out.append(t)
    return out


def felcinema_cairo():
    h = get('https://felcinema.com/area/cairo')
    out = []
    for m in re.finditer(r'"@type":"ListItem","position":\d+,"url":"([^"]+)","name":"([^"]+)"', h):
        name = html.unescape(m.group(2)).strip()
        if name and name not in out:
            out.append(name)
    return out


def norm(s):
    s = str(s or '').lower()
    s = re.sub(r'[أإآ]', 'ا', s)
    s = re.sub(r'[ىي]', 'ي', s)
    s = re.sub(r'ة', 'ه', s)
    s = re.sub(r'[^0-9a-z\u0600-\u06ff]+', '', s)
    return s


def load_catalogue():
    eg = {}
    for f in ('films.json',):
        try:
            for x in json.load(open(os.path.join(PREV, f), encoding='utf-8')):
                k = norm(x.get('t'))
                if k and k not in eg:
                    eg[k] = x
        except Exception:
            pass
    fx = {}
    try:
        d = json.load(open('/tmp/cz-assets/foreign/index.json', encoding='utf-8'))
        for x in d.get('films', []):
            k = norm(x[1])
            if k and k not in fx:
                fx[k] = x
    except Exception:
        pass
    return eg, fx


CPOST = {}
try:
    CPOST = json.load(open(os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'tools', 'cinema_posters.json'), encoding='utf-8'))
except Exception:
    CPOST = {}


def poster_eg(x):
    p = x.get('u') or x.get('v') or ''
    if p.startswith('http'):
        return p
    if p:
        return 'https://apdallahmahmode-coder.github.io/cz-assets/' + p.lstrip('/')
    return None


def main():
    dry = '--dry' in sys.argv
    eg, fx = load_catalogue()
    src = []
    for t in felcinema_cairo():
        src.append(('felcinema', t))
    for t in elcinema_now():
        src.append(('elcinema', t))
    seen, items, report = set(), [], []
    for s, t in src:
        k = norm(t)
        if not k or k in seen:
            continue
        seen.add(k)
        if k in eg:
            x = eg[k]
            items.append({'t': x.get('t'), 'k': 'film', 'pl': 'السينما', 'd': None, 'dl': 'يعرض الآن', 'u': poster_eg(x), 'src': s, 'id': x.get('i')})
            report.append(('EG', t, x.get('i')))
        elif k in fx:
            x = fx[k]
            items.append({'t': x[1], 'k': 'film', 'pl': 'السينما', 'd': None, 'dl': 'يعرض الآن',
                          'u': 'https://apdallahmahmode-coder.github.io/cz-assets/foreign/posters/%s.webp' % x[0] if len(x) > 6 and x[6] else None,
                          'src': s, 'q': x[0], 'id': x[0]})
            report.append(('FX', t, x[0]))
        else:
            # بوستر حقيقي متولّد مسبقًا في cz-assets/cinema/ (من صور elcinema/felcinema)
            _m = CPOST.get(t)
            _u = ('https://apdallahmahmode-coder.github.io/cz-assets/cinema/' + _m) if _m else None
            items.append({'t': t, 'k': 'film', 'pl': 'السينما', 'd': None, 'dl': 'يعرض الآن', 'u': _u, 'src': s, 'id': None})
            report.append(('—', t, None))
    # بنحافظ على بنود المنصات (شاهد/نتفليكس/WATCH IT/يانجو) اللي مش سينما — مصدرها ملف تاني
    try:
        cur = json.load(open(os.path.join(PREV, 'now.json'), encoding='utf-8'))
        keep = [x for x in cur.get('items', []) if str(x.get('pl')) != 'السينما']
    except Exception:
        keep = []
    items = items + keep
    # أي فيلم لسه من غير بوستر (مطابقة كتالوج قديمة/بلا علامة) بياخد البوستر الجاهز لو موجود
    for _it in items:
        if not _it.get('u'):
            _m = CPOST.get(_it.get('t'))
            if _m:
                _it['u'] = 'https://apdallahmahmode-coder.github.io/cz-assets/cinema/' + _m
    # RULE (١٥ ديسمبر): كل بند لازم يكون معاه id — من غيره أي حاجة عايزة تربط
    # «يعرض الآن» بالكتالوج بالمعرّف مش قادرة. البنود اللي جاية من مصدر خارجي
    # (منصات/سينما بلا مطابقة) بتتحل بالعنوان المطبَّع من الكتالوج المصري.
    for _it in items:
        if not _it.get('id'):
            _w = eg.get(norm(_it.get('t') or ''))
            if _w:
                _it['id'] = _w.get('i')
    out = {'dv': datetime.date.today().isoformat(), 'items': items}
    print('sources: felcinema=%d elcinema=%d → merged=%d' % (len(felcinema_cairo()), len(elcinema_now()), len(items)))
    for r in report:
        print('  %-3s %-45s %s' % r)
    if dry:
        return
    json.dump(out, open(os.path.join(PREV, 'now.json'), 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
    print('wrote preview/now.json')


if __name__ == '__main__':
    main()
