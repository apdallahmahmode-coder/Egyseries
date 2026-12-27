#!/usr/bin/env python3
"""يبني now.json لقسم «في السينما دلوقتي» من مصدرين حيّين.

المصادر (بتتقرأ كل مرة، مفيش قايمة ثابتة):
  - elcinema.com/now/        → أفلام «يعرض حاليًا في سينمات مصر»
  - felcinema.com/area/cairo → أفلام القاهرة النهاردة (JSON-LD ItemList)

الاستخدام:
  python3 tools/cinema_now.py            # يكتب now.json
  python3 tools/cinema_now.py --dry      # يطبع اللي هيتكتب من غير كتابة
"""
import json, re, sys, html, urllib.request, datetime, os

UA = {'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/120 Safari/537.36'}
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PREV = ROOT


def get(url):
    return urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=45).read().decode('utf-8', 'ignore')


CZ = os.environ.get('CZ_ASSETS', '/tmp/cz-assets')
CZ_URL = 'https://apdallahmahmode-coder.github.io/cz-assets/'

ELC_PAGES = ['https://elcinema.com/now/',
             'https://elcinema.com/now/?page=2',
             'https://elcinema.com/now/?page=3']


def elcinema_now():
    """«يعرض حاليًا» عند elcinema على ٣ صفحات — الصفحة الأولى لوحدها ناقصة ١٠ أعمال."""
    out = []
    for u in ELC_PAGES:
        try:
            h = get(u)
        except Exception:
            continue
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
        d = json.load(open(os.path.join(CZ, 'foreign', 'index.json'), encoding='utf-8'))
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


def cinema_url(title, slug=None):
    """رابط بوستر السينما من cz-assets.

    الترتيب: السلاگ الجاهز من cinema_posters.json، وبعده اسم العنوان المطبَّع
    (نفس norm اللي بيتبني بيه الملفات في cinema/fx). fx الأول لأنه النسخة الحقيقية.
    """
    names = [n for n in (slug, norm(title) + '.webp') if n]
    if not os.path.isdir(CZ):
        return CZ_URL + 'cinema/fx/' + names[-1] + '?v=3'
    for name in names:
        for sub, ver in (('cinema/fx/', '?v=3'), ('cinema/', '')):
            if os.path.exists(os.path.join(CZ, sub, name)):
                return CZ_URL + sub + name + ver
    return None


AR_MONTHS = {'يناير': 1, 'فبراير': 2, 'مارس': 3, 'أبريل': 4, 'ابريل': 4, 'مايو': 5, 'يونيو': 6,
             'يوليو': 7, 'أغسطس': 8, 'اغسطس': 8, 'سبتمبر': 9, 'أكتوبر': 10, 'اكتوبر': 10,
             'نوفمبر': 11, 'ديسمبر': 12}
AR_DIGITS = str.maketrans('٠١٢٣٤٥٦٧٨٩', '0123456789')


def ended(item, today):
    """True لو البند فيه تاريخ نهاية صريح في النص («النهاية ١٧ ديسمبر») وعدّى.

    بنقرأ النص بس، من غير ما نخمّن تاريخ. السنة من حقل d لو موجود، غير كده السنة الحالية.
    """
    txt = str(item.get('dl') or '').translate(AR_DIGITS)
    m = re.search(r'النهاية\s+(\d{1,2})\s+(\S+)', txt)
    if not m:
        return False
    month = AR_MONTHS.get(m.group(2))
    if not month:
        return False
    year = int(str(item.get('d') or '')[:4] or today.year)
    try:
        end = datetime.date(year, month, int(m.group(1)))
    except ValueError:
        return False
    return end < today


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
            _u = cinema_url(t, CPOST.get(t))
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
            _c = cinema_url(_it.get('t') or '', CPOST.get(_it.get('t')))
            if _c:
                _it['u'] = _c
    # RULE (١٥ ديسمبر): كل بند لازم يكون معاه id — من غيره أي حاجة عايزة تربط
    # «يعرض الآن» بالكتالوج بالمعرّف مش قادرة. البنود اللي جاية من مصدر خارجي
    # (منصات/سينما بلا مطابقة) بتتحل بالعنوان المطبَّع من الكتالوج المصري.
    for _it in items:
        if not _it.get('id'):
            _w = eg.get(norm(_it.get('t') or ''))
            if _w:
                _it['id'] = _w.get('i')
    # ---- قاعدة اليومين: العمل مايتشالش أول يوم يغيب فيه من المصادر ----
    today = datetime.date.today().isoformat()
    st_path = os.path.join(ROOT, 'tools', 'cinema_now_state.json')
    try:
        st = json.load(open(st_path, encoding='utf-8'))
    except Exception:
        st = {}
    try:
        prev = json.load(open(os.path.join(PREV, 'now.json'), encoding='utf-8')).get('items', [])
    except Exception:
        prev = []
    present = {norm(i.get('t')): i for i in items if str(i.get('pl')) == 'السينما'}
    # تاريخ العرض اللي اتسجّل قبل كده مايتشالش لما المصدر يبطّل يبعته
    _prev_by = {norm(i.get('t')): i for i in prev if str(i.get('pl')) == 'السينما'}
    for _i in items:
        if str(_i.get('pl')) != 'السينما' or _i.get('d'):
            continue
        _p = _prev_by.get(norm(_i.get('t')))
        if not _p:
            continue
        if _p.get('d'):
            _i['d'] = _p['d']
            _i['dl'] = _p.get('dl') or _i.get('dl')
        # بوستر اتأكد قبل كده ومالوش بديل دلوقتي: نفضل على القديم بدل ما يبقى فاضي
        if not _i.get('u') and _p.get('u'):
            _i['u'] = _p['u']
    carried, dropped = [], []
    for i in prev:
        if str(i.get('pl')) != 'السينما':
            continue
        k = norm(i.get('t'))
        if k in present:
            continue
        rec = st.get(k) or {'miss': 0}
        rec['miss'] = int(rec.get('miss') or 0) + 1
        rec['item'] = i
        st[k] = rec
        if rec['miss'] < 2:
            carried.append(i)          # غاب يوم واحد: بيفضل معروض
        else:
            dropped.append(i.get('t'))
    for k in list(st.keys()):
        if k in present:
            st[k]['miss'] = 0
            st[k]['last_seen'] = today
    for k, i in present.items():
        st.setdefault(k, {})['last_seen'] = today
        st[k]['miss'] = 0
    items = items + carried
    # بنود المنصات بتتحفظ من الملف القديم كل يوم، فمكانش فيه حاجة بتشيل «النهاية» اللي عدّت.
    # دلوقتي أي بند تاريخ نهايته اتعدّى بيتشال (زي «عنبر الموت» نهايتها ١٧ ديسمبر).
    _today = datetime.date.today()
    expired = [i.get('t') for i in items if ended(i, _today)]
    items = [i for i in items if not ended(i, _today)]
    if expired:
        print('expired (النهاية عدّت): %s' % expired)
    # ---- وقائع المصادر: مين قال إن العمل بيعرض + إمتى (إثبات مش للعرض في الشاشة) ----
    prov_path = os.path.join(ROOT, 'tools', 'cinema_now_sources.json')
    prov = {'checked_at': datetime.datetime.now().isoformat(timespec='seconds'),
            'sources': ['https://felcinema.com/area/cairo'] + ELC_PAGES, 'works': {}}
    for i in items:
        if str(i.get('pl')) != 'السينما':
            continue
        prov['works'][i.get('t')] = {'id': i.get('id'), 'q': i.get('q'), 'source': i.get('src'),
                                     'seen': today, 'carried': i in carried}
    # ---- اللي في المصادر ومش في الكتالوج: ملف لوحده كل يوم ----
    un_path = os.path.join(ROOT, 'tools', 'cinema_now_unmatched.json')
    try:
        un = json.load(open(un_path, encoding='utf-8'))
    except Exception:
        un = {}
    un[today] = [i.get('t') for i in items if str(i.get('pl')) == 'السينما' and not i.get('id')]
    for _k in sorted(un.keys())[:-30]:
        un.pop(_k, None)
    if not dry:
        json.dump(st, open(st_path, 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
        json.dump(prov, open(prov_path, 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
        json.dump(un, open(un_path, 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
    print('carried (غاب يوم واحد): %d | dropped (غاب يومين): %s' % (len(carried), dropped))
    out = {'dv': today, 'items': items}
    print('sources: felcinema=%d elcinema=%d → merged=%d' % (len(felcinema_cairo()), len(elcinema_now()), len(items)))
    for r in report:
        print('  %-3s %-45s %s' % r)
    if dry:
        return
    json.dump(out, open(os.path.join(PREV, 'now.json'), 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
    print('wrote now.json')


if __name__ == '__main__':
    main()
