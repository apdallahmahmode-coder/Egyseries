#!/usr/bin/env python3
"""يبني preview/schedule_section.json لقسم «على القنوات» من جدول elcinema الحيّ.

المصدر: https://elcinema.com/tvguide/<channel_id>/ — صفحة القناة فيها بلوكات ليها
عناوين تواريخ صريحة («الجمعة 18 ديسمبر»)، وكل بلوك فيه سطور «HH:MM صباحًا/مساءً»
مكتوبة **بتوقيت نيويورك** مش القاهرة. الإثبات (١٥ ديسمبر ٢٠٢٦، القناة الأولى): النشرات
اسمها على ساعتها في القاهرة — «نشرة الثالثة» ٠٨:٠٠ ص ← ٠٣:٠٠ م، «نشرة السادسة»
١١:٠٠ ص ← ٠٦:٠٠ م، «نشرة التاسعة» ٠٢:٠٠ م ← ٠٩:٠٠ م، يعني فرق +٧ ثابت.

تصحيح b812 (١٨ ديسمبر): اليوم بقى بيتقرا من **عنوان التاريخ في الصفحة نفسها**، مش من
استنتاج «الساعة رجعت لورا». السبب: كل بلوك في elcinema بيبدأ بعد الضهر (٥ م / ٧ م) ويكمّل
بعد نص الليل، فالاستنتاج القديم كان بيدّي كل ميعاد تاريخ اليوم اللي قبله — فالمسلسل كان
بيظهر بمواعيد مختلفة في كل يوم وبميعادين متكررين على نفس الكارت.

عنوان البلوك = يوم العرض **بتوقيت القاهرة** (بلوك «الجمعة ١٨ ديسمبر» بيبدأ ٠٥:٠٠ م نيويورك
= ١٢:٠٠ ص الجمعة بالقاهرة، وأول برنامج فيه هو اللي بيتعرض دلوقتي). فالساعة بتتحوّل
بفرق المنطقتين وتتلف على ٢٤ ساعة جوّه نفس اليوم، واليوم مابيتغيّرش.

الاستخدام:
  python3 tools/schedule_section.py            # يكتب preview/schedule_section.json
  python3 tools/schedule_section.py --dry      # يطبع من غير كتابة
"""
import json, re, sys, html, urllib.request, datetime, os
from zoneinfo import ZoneInfo

UA = {'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/120 Safari/537.36'}
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PREV = os.path.join(ROOT, 'preview')
OUT = os.path.join(PREV, 'schedule_section.json')
CHANNELS = [(1156, 'نايل دراما'), (1336, 'ماسبيرو زمان')]
SRC_TZ = ZoneInfo('America/New_York')   # التوقيت اللي elcinema بتنشر بيه
TZ = ZoneInfo('Africa/Cairo')            # التوقيت اللي بنعرض بيه
BASE = 'https://apdallahmahmode-coder.github.io/cz-assets/p/'
FORMAT = 2                               # 2 = تواريخ من عنوان الصفحة (b812)

MONTHS = {'يناير': 1, 'فبراير': 2, 'مارس': 3, 'أبريل': 4, 'ابريل': 4, 'مايو': 5,
          'يونيو': 6, 'يوليو': 7, 'أغسطس': 8, 'اغسطس': 8, 'سبتمبر': 9,
          'أكتوبر': 10, 'اكتوبر': 10, 'نوفمبر': 11, 'ديسمبر': 12}

# المسلسلات اللي عبدالله حدّدها للقسم (بس). أي برنامج تاني في الجدول بيتشال.
KEEP_IDS = ['n145', 'n129', 's1654800', 's1235226', 'n16', 'n163', 's1011388']


def get(url):
    return urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=45).read().decode('utf-8', 'ignore')


def norm(s):
    s = str(s or '').lower()
    s = re.sub(r'[أإآ]', 'ا', s)
    s = re.sub(r'[ىي]', 'ي', s)
    s = re.sub(r'ة', 'ه', s)
    s = re.sub(r'[^0-9a-z\u0600-\u9fff]+', '', s)
    return s


def prev_file():
    try:
        return json.load(open(OUT, encoding='utf-8'))
    except Exception:
        return {}


def prev_keys():
    """عنوان → مفتاح العمل، من الملف السابق (عشان الاسم اللي فيلم ومسلسل مع بعض)."""
    m = {}
    for rows in (prev_file().get('days') or {}).values():
        for r in rows:
            k = norm(r.get('title'))
            if k and k not in m:
                m[k] = r.get('work_key')
    return m


def roster():
    """اللي بيتعرض: قائمة عبدالله + أي عمل ظاهر في الملف السابق (مايتشالش من غير طلبه)."""
    ids = set(KEEP_IDS)
    for rows in (prev_file().get('days') or {}).values():
        for r in rows:
            if r.get('work_key'):
                ids.add(r['work_key'])
    return ids


def catalogue():
    # السيريز بيتقرا الأول: «الرجل الآخر» فيلم ١٩٧٣ ومسلسل ١٩٩٩، والمطلوب المسلسل.
    idx = {}
    for f in ('series.json', 'films.json'):
        try:
            for x in json.load(open(os.path.join(PREV, f), encoding='utf-8')):
                k = norm(x.get('t'))
                if k and k not in idx:
                    idx[k] = x
        except Exception:
            pass
    return idx


def catalogue_by_id():
    d = {}
    for f in ('series.json', 'films.json'):
        try:
            for x in json.load(open(os.path.join(PREV, f), encoding='utf-8')):
                if x.get('i'):
                    d[x['i']] = x
        except Exception:
            pass
    return d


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
    """فرق القاهرة عن نيويورك في اليوم ده (٧ ساعات شتاءً وصيفًا، وبيتحسب مش ثابت)."""
    noon = datetime.time(12, 0)
    a = datetime.datetime.combine(day, noon, tzinfo=TZ).utcoffset()
    b = datetime.datetime.combine(day, noon, tzinfo=SRC_TZ).utcoffset()
    return int((a - b).total_seconds() // 60)


def rows_for(ch_id, now):
    """سطور القناة: (تاريخ البلوك من العنوان، الساعة كما هي مكتوبة، العنوان، المدة)."""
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
            dur = re.search(r'\[(\d+)\s*دقيقة\]', b)
            out.append({'day': day, 'hh': hh, 'mm': mm,
                        'title': html.unescape(w.group(2)).strip(),
                        'wid': w.group(1), 'dur': int(dur.group(1)) if dur else None})
    return out


def main():
    dry = '--dry' in sys.argv
    now = datetime.datetime.now(TZ)
    today = now.date()
    cat, BYID, PK, ROST = catalogue(), catalogue_by_id(), prev_keys(), roster()
    days = {}
    seen = set()
    for ch_id, ch_name in CHANNELS:
        try:
            rows = rows_for(ch_id, now)
        except Exception as e:
            print('!! %s: %s' % (ch_name, e))
            continue
        if not rows:
            print('!! %s: صفر صفوف' % ch_name)
            continue
        for r in rows:
            key = PK.get(norm(r['title']))
            x = BYID.get(key) if key else None
            if not x:
                x = cat.get(norm(r['title']))
            wid = x.get('i') if x else key
            if wid not in ROST:
                continue
            title = (x.get('t') if x else None) or r['title']
            # الساعة زي ما هي مكتوبة = نيويورك. بنزوّد فرق القاهرة وبنلف على ٢٤ ساعة
            # جوّه يوم البلوك نفسه (٥ م نيويورك = ١٢:٠٠ ص القاهرة في نفس اليوم).
            mins = (r['hh'] * 60 + r['mm'] + offset_minutes(r['day'])) % (24 * 60)
            start = datetime.datetime.combine(r['day'], datetime.time(mins // 60, mins % 60), tzinfo=TZ)
            if start.date() < today:
                continue
            end = start + datetime.timedelta(minutes=r['dur'] or 30)
            d = start.date().isoformat()
            k = (wid, ch_name, start.strftime('%Y-%m-%d %H:%M'))
            if k in seen:
                continue
            seen.add(k)
            bucket = days.setdefault(d, {}).setdefault((wid, ch_name), {
                'work_key': wid, 'title': title, 'channel': ch_name,
                'poster': BASE + wid + '.webp', 'times': []})
            bucket['times'].append({'start': start.strftime('%H:%M'), 'end': end.strftime('%H:%M')})
    if not days:
        sys.exit('ABORT: مفيش أي يوم للمسلسلات المطلوبة — المصدر اتغيّر أو الصفحة فاضية')
    out = {'v': FORMAT, 'updated': now.replace(microsecond=0).isoformat(), 'days': {}}
    for d in sorted(days):
        lst = []
        for v in days[d].values():
            v['times'].sort(key=lambda z: z['start'])
            lst.append(v)
        lst.sort(key=lambda v: v['times'][0]['start'])
        out['days'][d] = lst
    for d, lst in out['days'].items():
        print(d, len(lst))
        for v in lst:
            print('   %-10s %-14s %-12s %s' % (v['work_key'], v['title'][:14], v['channel'], [t['start'] for t in v['times']]))
    if dry:
        return
    json.dump(out, open(OUT, 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
    print('wrote preview/schedule_section.json')


if __name__ == '__main__':
    main()
