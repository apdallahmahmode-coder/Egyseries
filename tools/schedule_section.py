#!/usr/bin/env python3
"""يبني schedule_section.json لقسم «على القنوات».

الملف بقى **قايمة معتمدة** (v3: works[]) — الستة اللي المستخدم حدّدهم بالترتيب اللي في
مرجعه (لقطة ١٨ ديسمبر ٢٠٢٦)، والساعة بس على الكارت من غير أي تاريخ.

القايمة تحت هي المصدر: المولّد مابيضيفش ولا بيشيل ولا بيعيد الترتيب، واللي بيتغيّر كل
تشغيل هو حقل updated بس. السبب: الجدول الحيّ لـ elcinema بيرجّع برامج تانية (رابعة تعود،
الليل والقمر، الثعلب) ومواعيد مختلفة لنفس المسلسل، والتحديث اليومي كان بيرجّع الغلط.

التحويل من نيويورك للقاهرة لسه شغال (parse_day + offset_minutes + rows_for) وبيستخدمه
`--verify`: بيقرا جدول القناتين الحيّ، بيحوّل ساعاته من نيويورك للقاهرة، وبيطبعها جنب
المواعيد المعتمدة — لو المصدر اتغيّر يبان في اللوج من غير ما الملف يتغيّر.

الاستخدام:
  python3 tools/schedule_section.py            # يكتب schedule_section.json
  python3 tools/schedule_section.py --dry      # يطبع من غير كتابة
  python3 tools/schedule_section.py --verify   # يقارن بالجدول الحيّ (بيطبع بس)
"""
import json, re, sys, html, urllib.request, datetime, os
from zoneinfo import ZoneInfo

UA = {'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/120 Safari/537.36'}
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PREV = ROOT
OUT = os.path.join(PREV, 'schedule_section.json')
CHANNELS = [(1156, 'نايل دراما'), (1336, 'ماسبيرو زمان')]
SRC_TZ = ZoneInfo('America/New_York')   # التوقيت اللي elcinema بتنشر بيه
TZ = ZoneInfo('Africa/Cairo')            # التوقيت اللي بنعرض بيه
BASE = 'https://apdallahmahmode-coder.github.io/cz-assets/p/'
FORMAT = 3                               # 3 = قايمة معتمدة (works[]) بساعة من غير تاريخ

MONTHS = {'يناير': 1, 'فبراير': 2, 'مارس': 3, 'أبريل': 4, 'ابريل': 4, 'مايو': 5,
          'يونيو': 6, 'يوليو': 7, 'أغسطس': 8, 'اغسطس': 8, 'سبتمبر': 9,
          'أكتوبر': 10, 'اكتوبر': 10, 'نوفمبر': 11, 'ديسمبر': 12}

# ---------------------------------------------------------------------------
# الستة المعتمدة: (مفتاح العمل، الاسم، القناة، المواعيد بتوقيت القاهرة تصاعديًا)
# الترتيب هنا = ترتيب العرض: أول عمل في الشبكة يقع أقصى اليمين، والتاني جنبه، وهكذا.
# ---------------------------------------------------------------------------
APPROVED = [
    ('n145',     'وجه القمر',   'نايل دراما',   ['00:00', '07:00', '15:00']),
    ('n129',     'الحفار',      'نايل دراما',   ['00:00', '09:00', '18:00']),
    ('s1654800', 'الرجل الآخر', 'نايل دراما',   ['00:00', '03:30', '19:30']),
    ('s1235226', 'أولاد آدم',   'ماسبيرو زمان', ['09:00', '15:00']),
    ('n16',      'خيال الظل',   'ماسبيرو زمان', ['03:30', '18:30']),
    ('n163',     'علي الزيبق',  'نايل دراما',   ['12:00', '17:00']),
]
KEEP_IDS = [a[0] for a in APPROVED]


def get(url):
    return urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=45).read().decode('utf-8', 'ignore')


def norm(s):
    s = str(s or '').lower()
    s = re.sub(r'[أإآ]', 'ا', s)
    s = re.sub(r'[ىي]', 'ي', s)
    s = re.sub(r'ة', 'ه', s)
    s = re.sub(r'[^0-9a-z\u0600-\u9fff]+', '', s)
    return s


def parse_day(label, now):
    """«الجمعة 18 ديسمبر» → date. لو الشهر بعيد عن شهر النهاردة بسنة، نعدّل السنة."""
    m = re.search(r'(\d{1,2})\s+(\S+)', label or '')
    if not m or m.group(2) not in MONTHS:
        return None
    day, mon = int(m.group(1)), MONTHS[m.group(2)]
    year = now.year
    if mon == 12 and now.month == 1:
        year -= 1
    elif mon == 1 and now.month == 12:
        year += 1
    try:
        return datetime.date(year, mon, day)
    except ValueError:
        return None


def offset_minutes(day):
    """فرق القاهرة عن نيويورك في اليوم ده (بيتحسب مش ثابت)."""
    noon = datetime.time(12, 0)
    a = datetime.datetime.combine(day, noon, tzinfo=TZ).utcoffset()
    b = datetime.datetime.combine(day, noon, tzinfo=SRC_TZ).utcoffset()
    return int((a - b).total_seconds() // 60)


def rows_for(ch_id, now):
    """سطور القناة من الجدول الحيّ: (تاريخ البلوك، الساعة كما هي مكتوبة بنيويورك، العنوان، المدة)."""
    h = get('https://elcinema.com/tvguide/%d/' % ch_id)
    parts = re.split(r'<div class=" dates">\s*([^<]+?)\s*</div>', h)
    out = []
    for i in range(1, len(parts) - 1, 2):
        day = parse_day(parts[i], now)
        if not day:
            continue
        for b in re.split(r'(?=<li>\d{1,2}:\d{2})', parts[i + 1]):
            m = re.search(r'<li>(\d{1,2}:\d{2})\s*(صباحًا|مساءً|صباحا|مساءا)?</li>', b)
            if not m:
                continue
            w = re.search(r'<a href="/work/(\d+)/">([^<]+)</a>', b)
            if not w:
                continue
            hh, mm = [int(x) for x in m.group(1).split(':')]
            ap = m.group(2) or ''
            if 'مساء' in ap and hh != 12:
                hh += 12
            if 'صباح' in ap and hh == 12:
                hh = 0
            mins = (hh * 60 + mm + offset_minutes(day)) % (24 * 60)
            out.append({'day': day, 'hm': '%02d:%02d' % (mins // 60, mins % 60),
                        'title': html.unescape(w.group(2)).strip(), 'wid': w.group(1)})
    return out


def build():
    """RULE (عبدالله، ٢٠ ديسمبر): القسم يعرض المواعيد الحيّة من المصدر، مش القايمة المعتمدة.
    القايمة بقت مجرد «مين يدخل القسم»؛ المواعيد من الجدول الحيّ، وأي عمل مش معروض
    النهاردة في المصدر بيتشال من القسم."""
    now = datetime.datetime.now(TZ)
    today = now.date()
    cands = [(a[0], a[1]) for a in APPROVED] + [('s1011388', 'رابعة تعود')]
    by_title = {norm(t): k for k, t in cands}
    live = {}
    for ch_id, ch_name in CHANNELS:
        try:
            rows = rows_for(ch_id, now)
        except Exception:
            rows = []
        for r in rows:
            if r['day'] != today:
                continue
            key = by_title.get(norm(r['title']))
            if not key:
                continue
            e = live.setdefault(key, {'times': set(), 'ch': []})
            e['times'].add(r['hm'])
            if ch_name not in e['ch']:
                e['ch'].append(ch_name)
    works = []
    for key, title in cands:
        e = live.get(key)
        if not e or not e['times']:
            continue
        works.append({'work_key': key, 'title': title,
                      'channel': ' · '.join(e['ch']),
                      'poster': BASE + key + '.webp',
                      'times': sorted(e['times'])})
    works = merge_manual(works)
    return {'v': FORMAT, 'updated': now.replace(microsecond=0).isoformat(),
            'src': 'live-elcinema',
            'note': 'المواعيد من جدول elcinema الحيّ بتوقيت القاهرة؛ الأعمال اللي مش معروضة النهاردة مش موجودة.',
            'works': works}


def merge_manual(works):
    """RULE (٢١ ديسمبر، طلب عبدالله): المواعيد اللي بيبعتها بتتحفظ في schedule_manual.json
    وبتتدمج مع المولّد كل تشغيل — المولّد بيبني فوقها مش بدلها، ومفيش تكرار: نفس العمل
    بنفس القناة بتتضاف ساعاته الناقصة بس، والجديد بيتضاف في آخر القايمة."""
    path = os.path.join(PREV, 'schedule_manual.json')
    try:
        man = json.load(open(path, encoding='utf-8'))
    except Exception:
        return works
    ex = set(man.get('exclude') or [])
    out = [dict(w, times=list(w.get('times') or [])) for w in works if w.get('work_key') not in ex]
    ix = {(w['work_key'], w.get('channel')): i for i, w in enumerate(out)}
    for w in (man.get('works') or []):
        key = w.get('work_key')
        if not key:
            continue
        ch = w.get('channel') or ''
        at = ix.get((key, ch))
        if at is None:
            out.append({'work_key': key, 'title': w.get('title') or key, 'channel': ch,
                        'poster': w.get('poster') or (BASE + key + '.webp'),
                        'times': sorted(w.get('times') or [])})
            ix[(key, ch)] = len(out) - 1
        else:
            t = set(out[at].get('times') or [])
            t.update(w.get('times') or [])
            out[at]['times'] = sorted(t)
            if not out[at].get('poster') and w.get('poster'):
                out[at]['poster'] = w['poster']
    return out


def verify(now):
    """يقارن المعتمد بالجدول الحيّ بعد التحويل — بيطبع بس، مابيغيّرش حاجة."""
    by_title = {norm(a[1]): a[0] for a in APPROVED}
    live = {}
    for ch_id, ch_name in CHANNELS:
        try:
            rows = rows_for(ch_id, now)
        except Exception as e:
            print('!! %s: %s' % (ch_name, e))
            continue
        for r in rows:
            key = by_title.get(norm(r['title']))
            if key:
                live.setdefault(key, set()).add(r['hm'])
    for wid, title, ch, times in APPROVED:
        src = sorted(live.get(wid) or [])
        mark = '=' if src == sorted(times) else '≠'
        print('%s %-9s %-12s معتمد %-22s حيّ %s' % (mark, wid, title, ','.join(times), ','.join(src) or '—'))


def main():
    now = datetime.datetime.now(TZ)
    data = build()
    if '--verify' in sys.argv:
        verify(now)
        return
    for w in data['works']:
        print('%-10s %-12s %-13s %s' % (w['work_key'], w['title'], w['channel'], ','.join(w['times'])))
    print('updated', data['updated'])
    if '--dry' in sys.argv:
        return
    json.dump(data, open(OUT, 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
    print('wrote schedule_section.json')


if __name__ == '__main__':
    main()
