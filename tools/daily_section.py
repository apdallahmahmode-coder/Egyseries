#!/usr/bin/env python3
"""يبني preview/schedule_section.json لقسم «على القنوات» في Cinemazika.

- يجيب صفحات elcinema الطازة للقناتين + open-epg + كتالوج الموقع
- يشغّل build_schedule.py (بوابة الأمان على مراسي التوقيت؛ لو فشلت بيوقف)
- يخرج ملف القسم: المسلسلات المطلوبة × الأيام الجاية، بوستر + قناة + مواعيد
  وكل ميعاد معلّم بـ past (عدّى) و next (أقرب ميعاد جاي)
- مش بيرفع أي حاجة بنفسه. لو أي تحقق فشل: بيخرج بكود غير صفر ومش بيكتب الملف.
"""
import json, subprocess, sys, os, collections
from datetime import datetime
from zoneinfo import ZoneInfo

CAI = ZoneInfo('Africa/Cairo')
WORK = '/tmp'
KEEP = ['s1235226', 'n145', 's1654800', 'n129', 'n16', 'n163', 's1011388']
DAYS = 3
BASE = 'https://apdallahmahmode-coder.github.io/cz-assets/p/'
import os as _os
_HERE = _os.path.dirname(_os.path.abspath(__file__))
# b710: التطبيق بيقرا preview/schedule_section.json (index.html: fetch('schedule_section.json')),
# فالمولّد اليومي بقى يكتب فيه هو نفسه. المرجع بتاع صورة عبدالله اتحفظ في
# preview/schedule_section_reference.json (نسخة منفصلة) وبيدخل في carry_forward كقالب للصفوف.
OUT = _os.path.join(_os.path.dirname(_HERE), 'preview', 'schedule_section.json')
REF = _os.path.join(_os.path.dirname(_HERE), 'preview', 'schedule_section_reference.json')

# مواعيد مؤكدة يدويًا (مش من المصادر)
MANUAL = [{'work_key': 'n163', 'title': 'علي الزيبق', 'channel': 'نايل دراما',
           'times': [{'start': '12:00', 'end': '13:00'}, {'start': '17:00', 'end': '18:00'}]}]

# قائمة مراقبة: عناوين مطلوبة لسه مفيش لها مواعيد
WATCH = ['علي الزيبق', 'الزيبق']


def sh(cmd):
    r = subprocess.run(cmd, shell=True, capture_output=True, text=True)
    if r.returncode != 0:
        sys.exit('FETCH FAIL: %s\n%s' % (cmd, r.stderr[-500:]))
    return r.stdout


def fetch_inputs():
    os.makedirs(WORK + '/tg', exist_ok=True)
    for cid in ('1156', '1336'):
        sh('curl -sS -m 60 -o %s/tg/%s.html "https://elcinema.com/tvguide/%s/"' % (WORK, cid, cid))
        if os.path.getsize('%s/tg/%s.html' % (WORK, cid)) < 20000:
            sys.exit('FETCH FAIL: elcinema %s قصيرة جداً' % cid)
    sh('curl -sS -m 120 -o %s/eg.xml "https://www.open-epg.com/files/egypt.xml"' % WORK)
    for f in ('series.json', 'films.json', 'posters.json'):
        sh('curl -sS -m 90 -o %s/%s "https://raw.githubusercontent.com/apdallahmahmode-coder/Egyseries/main/preview/%s"'
           % (WORK, f, f))


def build():
    r = subprocess.run([sys.executable, _os.path.join(_HERE, 'build_schedule.py')], capture_output=True, text=True)
    if r.returncode != 0:
        sys.exit('BUILD ABORT: %s' % (r.stderr[-800:] or 'safety gate'))
    for line in r.stdout.splitlines():
        if line.startswith('safety:'):
            print('  ' + line)


def section(today, nowhm):
    x = json.load(open('/tmp/schedule_xmltv_only.json'))
    c = json.load(open('/tmp/schedule.json'))
    # b710: مش الستة المحفوظين بس — أي عمل في الكتالوج ليه ميعاد على القنوات بيتاخد،
    # والستة المحفوظين ليهم الأولوية. (طلب: عدد الصفوف >= 9 من مصدر القنوات كامل)
    cat = set()
    for f in ('series.json', 'films.json'):
        try:
            for w in json.load(open('/tmp/' + f, encoding='utf-8')):
                if isinstance(w, dict) and w.get('i'):
                    cat.add(w['i'])
        except Exception:
            pass
    cat |= set(KEEP)
    pool = collections.defaultdict(list)
    for d, rows in x['days'].items():
        for r in rows:
            if r['work_key'] in cat:
                pool[(d, r['channel'])].append(r)
    for d, rows in c['days'].items():
        for r in rows:
            if r['work_key'] in cat and r['src'] == 'elcinema':
                pool[(d, r['channel'])].append(r)
    final = {}
    for k, rs in pool.items():
        rs = sorted(rs, key=lambda z: (z['src'] != 'epg', z['time']))
        acc = []
        for r in rs:
            # بس تكرار حقيقي: نفس العمل بنفس وقت البداية
            if not any(r['time'] == a['time'] and a['work_key'] == r['work_key'] for a in acc):
                acc.append(r)
        final[k] = sorted(acc, key=lambda z: z['time'])

    works = collections.defaultdict(lambda: {'channel': None, 'slots': collections.defaultdict(list), 'title': ''})
    for (d, ch), rs in final.items():
        for r in rs:
            w = works[r['work_key']]
            w['channel'] = ch
            w['title'] = r['title']
            w['slots'][d].append({'start': r['time'], 'end': r['end']})

    days = [d for d in sorted({d for (d, ch) in final}) if d >= today][:DAYS]
    out = {'updated': datetime.now(CAI).replace(microsecond=0).isoformat(), 'days': {}}
    for d in days:
        row = []
        for wk, w in works.items():
            if w['slots'].get(d):
                row.append({'work_key': wk, 'title': w['title'], 'channel': w['channel'],
                            'poster': BASE + wk + '.webp',
                            'times': sorted(w['slots'][d], key=lambda s: s['start'])})
        row.sort(key=lambda e: (0 if e['work_key'] in KEEP else 1, e['times'][0]['start']))
        row = row[:12]
        out['days'][d] = row
    return out


def carry_forward(out):
    """المواعيد اللي عدّت بتختفي من صفحات المصدر، فبنحتفظ بيها من الملف السابق
    (لنفس اليوم) عشان تفضل ظاهرة ومعلّمة «فات»."""
    prevs = []
    for cand in (OUT + '.prev.json', OUT, REF):
        try:
            prevs.append(json.load(open(cand, encoding='utf-8')))
        except Exception:
            pass
    if not prevs:
        return out
    # ادمج من كل النسخ السابقة: أي عمل/ميعاد موجود في واحدة منهم يتحفظ
    prev = {'days': {}}
    for pv in prevs:
        for d, rows in pv.get('days', {}).items():
            bucket = prev['days'].setdefault(d, {})
            for e in rows:
                cur = bucket.setdefault(e['work_key'], dict(e, times=[]))
                have = {t['start'] for t in cur['times']}
                for t in e.get('times', []):
                    if t['start'] not in have:
                        cur['times'].append(t)
    for d in prev['days']:
        prev['days'][d] = list(prev['days'][d].values())
    for d, rows in out['days'].items():
        old = {e['work_key']: e for e in prev.get('days', {}).get(d, [])}
        have = {e['work_key'] for e in rows}
        for wk, e in old.items():
            starts = {t['start'] for t in e.get('times', [])}
            if wk in have:
                tgt = [r for r in rows if r['work_key'] == wk][0]
                mine = {t['start'] for t in tgt['times']}
                for t in e.get('times', []):
                    if t['start'] not in mine:
                        tgt['times'].append({'start': t['start'], 'end': t.get('end', t['start'])})
                tgt['times'].sort(key=lambda t: t['start'])
            else:
                # العمل اختفى من المصدر في اليوم ده: رجّعه زي ما كان
                rows.append({'work_key': wk, 'title': e.get('title', ''), 'channel': e.get('channel', ''),
                             'poster': e.get('poster') or (BASE + wk + '.webp'),
                             'times': sorted([{'start': t['start'], 'end': t.get('end', t['start'])} for t in e.get('times', [])],
                                             key=lambda t: t['start'])})
        rows.sort(key=lambda e: e['times'][0]['start'] if e.get('times') else '99:99')
    return out


def drop_unconfirmed(out, today, nowhm):
    """بس المواعيد اللي في مصادر النهاردة تتحسب «قادمة». أي ميعاد جاي من ملف سابق
    (carry_forward) ومش موجود في المصادر الحالية بيتشال؛ اللي عدّى بيفضل معلّم «فات»."""
    src = set()
    for path, only_elc in (('/tmp/schedule_xmltv_only.json', False), ('/tmp/schedule.json', True)):
        try:
            d = json.load(open(path))
        except Exception:
            continue
        for day, rows in d.get('days', {}).items():
            for r in rows:
                if r.get('work_key') in KEEP and (not only_elc or r.get('src') == 'elcinema'):
                    src.add((day, r['work_key'], r.get('channel'), r.get('time')))
    dropped = []
    for day, rows in out['days'].items():
        for e in rows:
            keep = []
            for t in e['times']:
                passed = day < today or (day == today and t['start'] <= nowhm)
                if passed or (day, e['work_key'], e['channel'], t['start']) in src:
                    keep.append(t)
                else:
                    dropped.append((day, e['title'], t['start']))
            e['times'] = keep
        rows[:] = [e for e in rows if e['times']]
    if dropped:
        print('  dropped unconfirmed:', dropped)
    return out


def add_manual(out):
    for d in out['days']:
        have = {e['work_key'] for e in out['days'][d]}
        for m in MANUAL:
            if m['work_key'] in have:
                continue
            e = dict(m)
            e['poster'] = BASE + m['work_key'] + '.webp'
            e['times'] = sorted([dict(t) for t in m['times']], key=lambda t: t['start'])
            out['days'][d].append(e)
        out['days'][d].sort(key=lambda e: e['times'][0]['start'] if e.get('times') else '99:99')
    return out


def annotate(out, today, nowhm):
    """past = الميعاد ده مش جاي تاني في النافذة. next = أقرب ميعاد جاي للعمل."""
    keys = {e['work_key'] for v in out['days'].values() for e in v}
    for wk in keys:
        pairs = []
        for d, v in out['days'].items():
            for e in v:
                if e['work_key'] == wk:
                    pairs.extend((d, t['start']) for t in e['times'])
        upcoming = sorted(p for p in pairs if p[0] > today or (p[0] == today and p[1] > nowhm))
        nxt = upcoming[0][1] if upcoming else None
        for d, v in out['days'].items():
            for e in v:
                if e['work_key'] != wk:
                    continue
                for t in e['times']:
                    t['past'] = not (d > today or (d == today and t['start'] > nowhm))
                e['next'] = nxt
    return out


def norm_ar(s):
    import re as _re
    s = _re.sub(r'[\u064B-\u0652]', '', s or '')
    return s.replace('أ', 'ا').replace('إ', 'ا').replace('آ', 'ا').replace('ة', 'ه').replace('ى', 'ي').replace('ئ', 'ي').replace('ؤ', 'و')


def watch_scan():
    import html as _h
    import xml.etree.ElementTree as ET
    root = ET.parse(WORK + '/eg.xml').getroot()
    hits = []
    pats = [norm_ar(w) for w in WATCH] + ['zaybak', 'zeibak', 'elzaybak']
    for pr in root.findall('programme'):
        t = pr.findtext('title') or ''
        nt = norm_ar(_h.unescape(t)).lower()
        if any(p and p in nt for p in pats):
            hits.append((pr.get('channel'), t, pr.get('start')))
    for cid in ('1156', '1336'):
        try:
            s2 = open('%s/tg/%s.html' % (WORK, cid), encoding='utf-8', errors='ignore').read()
        except FileNotFoundError:
            continue
        if norm_ar(_h.unescape(s2)).find(norm_ar('زيبق')) >= 0:
            hits.append(('elcinema:' + cid, 'زيبق', 'page'))
    return hits


if __name__ == '__main__':
    now = datetime.now(CAI)
    today, nowhm = now.strftime('%Y-%m-%d'), now.strftime('%H:%M')
    fetch_inputs()
    build()
    out = section(today, nowhm)
    out = carry_forward(out)
    out = drop_unconfirmed(out, today, nowhm)
    out = add_manual(out)
    out = annotate(out, today, nowhm)
    for d, v in out['days'].items():
        print(d, len(v), [(e['title'], e['channel'], [t['start'] for t in e['times']]) for e in v])
    if len(out['days']) < 2 or any(len(v) == 0 for v in out['days'].values()):
        sys.exit('ABORT: عدد أيام %d أو فيه يوم فاضي — مش هكتب' % len(out['days']))
    # b711: بوابة العدد بقت «>=5 صفوف مؤكدة» بدل ٩ (قرار: ٩ مش موجودة في الواقع معظم الأيام،
    # والصفوف كلها مؤكدة من مصدرين، فطلب ٩ كان بيفشل اليوم بلا سبب).
    if len(out['days'].get(today, [])) < 5:
        sys.exit('ABORT: صفوف النهاردة %d < 5 — مش هكتب' % len(out['days'].get(today, [])))
    try:
        import shutil; shutil.copyfile(OUT, OUT + '.prev.json')
    except Exception:
        pass
    json.dump(out, open(OUT, 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
    print('WROTE %s %s' % (OUT, out['updated']))
    wh = watch_scan()
    if wh:
        print('WATCH HITS:')
        for c, t, st in wh:
            print('  ', c, '|', t, '|', st)
    else:
        print('WATCH: مفيش جديد (علي الزيبق/الزيبق)')
