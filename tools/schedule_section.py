#!/usr/bin/env python3
"""يبني preview/schedule_section.json لشريط «على القنوات» من جدول elcinema الحيّ.

المصدر: https://elcinema.com/tvguide/<channel_id>/ — صفحة القناة بترجّع دورة ٢٤ ساعة،
والوقت مكتوب «HH:MM صباحًا/مساءً» لكن **بتوقيت نيويورك** مش القاهرة. الإثبات (١٥ ديسمبر ٢٠٢٦،
٤ برامج على القناة الأولى، فرق +٧ ثابت): صباح الخير يا مصر ١٢:٠٠ ص ← ٠٧:٠٠ ص · نشرة الثالثة
٠٨:٠٠ ص ← ٠٣:٠٠ م · نشرة السادسة ١١:٠٠ ص ← ٠٦:٠٠ م · نشرة التاسعة ٠٢:٠٠ م ← ٠٩:٠٠ م،
ومصدرين مستقلين (open-epg وجدول ماسبيرو الرسمي) متفقين على نفس الفرق.

فبنقرا الوقت كـAmerica/New_York ونحوّله لـAfrica/Cairo بمنطقة زمنية حقيقية (zoneinfo) —
مش +٧ ثابت، عشان لو التوقيت الصيفي اختلف بين البلدين في يوم مايبقاش فيه غلط ساعة.

الاستخدام:
  python3 tools/schedule_section.py            # يكتب preview/schedule_section.json
  python3 tools/schedule_section.py --dry      # يطبع من غير كتابة
"""
import json, re, sys, html, urllib.request, datetime, os
from zoneinfo import ZoneInfo

UA = {'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/120 Safari/537.36'}
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PREV = os.path.join(ROOT, 'preview')
CHANNELS = [(1156, 'نايل دراما'), (1336, 'ماسبيرو زمان')]
SRC_TZ = ZoneInfo('America/New_York')   # التوقيت اللي elcinema بتنشر بيه
TZ = ZoneInfo('Africa/Cairo')            # التوقيت اللي بنعرض بيه


def get(url):
    return urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=45).read().decode('utf-8', 'ignore')


def norm(s):
    s = str(s or '').lower()
    s = re.sub(r'[أإآ]', 'ا', s)
    s = re.sub(r'[ىي]', 'ي', s)
    s = re.sub(r'ة', 'ه', s)
    s = re.sub(r'[^0-9a-z\u0600-\u9fff]+', '', s)
    return s


# المسلسلات اللي عبدالله حدّدها للقسم (بس). أي برنامج تاني في الجدول بيتشال.
KEEP = {norm(t) for t in ('وجه القمر', 'الحفار', 'الرجل الآخر', 'أولاد آدم', 'خيال الظل', 'علي الزيبق')}


def prev_keys():
    m = {}
    try:
        d = json.load(open(os.path.join(PREV, 'schedule_section.json'), encoding='utf-8'))
        for rows in (d.get('days') or {}).values():
            for r in rows:
                k = norm(r.get('title'))
                if k and k not in m:
                    m[k] = r.get('work_key')
    except Exception:
        pass
    return m


def catalogue():
    # RULE (١٥ ديسمبر): برامج الجدول مسلسلات، والاسم الواحد ممكن يبقى فيلم ومسلسل مع بعض
    # («الرجل الآخر» فيلم ١٩٧٣ ومسلسل ١٩٩٩). فالسيريز بيتقرا الأول عشان المطابقة ماتختارش
    # الفيلم بالغلط وتاخد بوستره.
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


def rows_for(ch_id):
    h = get('https://elcinema.com/tvguide/%d/' % ch_id)
    out = []
    for b in re.split(r'(?=<li>\d{1,2}:\d{2})', h):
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
        out.append({'t': (hh, mm), 'title': html.unescape(w.group(2)).strip(), 'wid': w.group(1),
                    'dur': int(dur.group(1)) if dur else None})
    return out


def main():
    dry = '--dry' in sys.argv
    cat = catalogue()
    BYID = catalogue_by_id()
    PK = prev_keys()
    now = datetime.datetime.now(TZ)
    days = {}
    for ch_id, ch_name in CHANNELS:
        try:
            rows = rows_for(ch_id)
        except Exception as e:
            print('!! %s: %s' % (ch_name, e))
            continue
        if not rows:
            print('!! %s: صفر صفوف' % ch_name)
            continue
        # أول صف: أقرب وقت مش بعد دلوقتي بكتر من ٢٤ ساعة — بنبدأ من تاريخ النهاردة ونقدّم لما الساعة ترجع لورا
        cur = datetime.datetime.now(SRC_TZ).date()   # يوم الجدول بتوقيت المصدر
        prev_min = None
        for r in rows:
            hh, mm = r['t']
            tmin = hh * 60 + mm
            if prev_min is not None and tmin < prev_min:
                cur = cur + datetime.timedelta(days=1)
            prev_min = tmin
            # RULE (١٥ ديسمبر، بطلب عبدالله): القسم بيعرض المسلسلات الستة المحددة بس.
            if norm(r['title']) not in KEEP:
                continue
            pk = PK.get(norm(r['title']))
            # لو عندنا مفتاح العمل من الملف السابق، السجل بتاعه هو الصح — مش سجل تاني
            # نفس اسمه بس نوعه مختلف (ده اللي كان بيخلّي كارت المسلسل ياخد بوستر الفيلم).
            x = BYID.get(pk) if pk else None
            if not x:
                x = cat.get(norm(r['title']))
            if not x:
                x = {'i': None, 't': r['title'], 'u': None}
            # الوقت زي ما هو مكتوب = نيويورك. بنحوّله للقاهرة بمنطقة زمنية حقيقية.
            start = datetime.datetime(cur.year, cur.month, cur.day, hh, mm, tzinfo=SRC_TZ).astimezone(TZ)
            end = start + datetime.timedelta(minutes=r['dur'] or 30)
            # مفتاح اليوم = يوم العرض بتوقيت القاهرة (ميعاد نيويورك ٢٣:٠٠ يبقى ٠٦:٠٠ تاني يوم)
            d = start.date().isoformat()
            days.setdefault(d, {})
            key = (x.get('i') or ('sch:' + norm(r['title'])), ch_name)
            days[d].setdefault(key, {'work_key': x.get('i'), 'title': x.get('t'), 'channel': ch_name,
                                     'poster': (x.get('u') if str(x.get('u') or '').startswith('http') else ('https://apdallahmahmode-coder.github.io/cz-assets/' + str(x.get('u')).lstrip('/'))) if x.get('u') else None,
                                     'times': []})
            days[d][key]['times'].append({'start': start.strftime('%H:%M'), 'end': end.strftime('%H:%M'),
                                          'past': start < now, '_s': start.isoformat()})
    nowiso = now.isoformat()
    nexts = {}
    for d, m in days.items():
        for k, v in m.items():
            for z in v['times']:
                if z['_s'] and z['_s'] > nowiso and (k not in nexts or z['_s'] < nexts[k]):
                    nexts[k] = z['_s']
    out = {'updated': now.replace(microsecond=0).isoformat(), 'days': {}}
    for d, m in sorted(days.items()):
        lst = []
        for k, v in m.items():
            v['times'].sort(key=lambda z: z['_s'])
            v['next'] = nexts[k][11:16] if k in nexts else None
            for z in v['times']:
                z.pop('_s', None)
            lst.append(v)
        lst.sort(key=lambda v: v['times'][0]['start'] if v['times'] else '99:99')
        out['days'][d] = lst
    for d, lst in out['days'].items():
        print(d, len(lst))
        for v in lst:
            print('   %-16s %-14s %s  next=%s' % (v['work_key'], v['title'][:14], [t['start'] for t in v['times']], v['next']))
    if dry:
        return
    json.dump(out, open(os.path.join(PREV, 'schedule_section.json'), 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
    print('wrote preview/schedule_section.json')


if __name__ == '__main__':
    main()
