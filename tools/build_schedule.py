"""Cinemazika TV schedule builder v5
- source: open-epg egypt.xml (XMLTV) spine + elcinema tvguide pages (Arabic titles / work links)
- time model: open-epg raw values are calibrated per run against two official anchors;
              elcinema displayed times are America/New_York wall clock -> Africa/Cairo
- series only (مسلسل), safety checks, dropped-row stats, two outputs
"""
import re, json, sys, collections
import xml.etree.ElementTree as ET
from datetime import datetime, timedelta
from zoneinfo import ZoneInfo

CAI = ZoneInfo('Africa/Cairo')
NY = ZoneInfo('America/New_York')
import os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, '/tmp')
from parse_tg import parse as parse_elc

# anchors: (open-epg channel, title fragment, official Cairo hour)
# المرساة: «الستات مابيعرفوش يكدبوا» على CBC الساعة ١٥:٠٠ القاهرة.
# المصدر المستقل: خريطة برامج الفضائيات المصرية (egypodcast.com/249362، ٢٠٢٦-١٢-١٤) بتقول «cbc الساعة 3».
# القناة الأولى (EgyptianTV.eg) اتشالت من المراسي لأنها بقت بترجع صفر برامج في ملف الـEPG من ٢٠٢٦-١٢-١٦.
ANCHORS = [('CBC.eg', "Women Don't Know How to Lie", 15.0)]

CHANNELS = {
    'EgyptianTV.eg': 'القناة الأولى', 'MasperoZaman.eg': 'ماسبيرو زمان',
    'NileDrama.eg': 'نايل دراما', 'CBC.eg': 'CBC', 'CBCDrama.eg': 'CBC دراما',
    'DMC.eg': 'DMC', 'DMCDRAMA.eg': 'DMC دراما', 'ONE.eg': 'ON E', 'ONDrama.eg': 'ON دراما',
    'AlNaharTV.eg': 'النهار', 'AlNaharDrama.eg': 'النهار دراما',
    'AlKaheraWalNasTV.eg': 'القاهرة والناس', 'SadaElBalad.eg': 'صدى البلد',
    'SadaElBaladDrama.eg': 'صدى البلد دراما', 'Mehwar.eg': 'المحور', 'TeNTV.eg': 'TeN',
    'LDC.eg': 'LDC', 'Cima.eg': 'سيما', 'RotanaCinemaMasr.eg': 'روتانا سينما مصر',
    'RotanaDrama.eg': 'روتانا دراما', 'RotanaClassic.eg': 'روتانا كلاسيك',
    'AlSaeedah.eg': 'السعيدة', 'AlhayatTV.eg': 'الحياة', 'MBCMasr.eg': 'MBC مصر',
}
ELC2OPG = {'1101': 'EgyptianTV.eg', '1336': 'MasperoZaman.eg', '1156': 'NileDrama.eg',
 '1198': 'CBC.eg', '1199': 'CBCDrama.eg', '1290': 'DMC.eg', '1292': 'DMCDRAMA.eg',
 '1203': 'ONE.eg', '1134': 'ONDrama.eg', '1193': 'AlNaharTV.eg', '1223': 'AlNaharDrama.eg',
 '1174': 'AlKaheraWalNasTV.eg', '1226': 'SadaElBalad.eg', '1145': 'Mehwar.eg',
 '1246': 'LDC.eg', '1176': 'Cima.eg', '1148': 'RotanaCinemaMasr.eg',
 '1147': 'RotanaDrama.eg', '1217': 'RotanaClassic.eg', '1339': 'AlSaeedah.eg',
 '1137': 'AlhayatTV.eg', '1239': 'MBCMasr.eg'}

AR2LAT = {'ا':'a','أ':'a','إ':'a','آ':'a','ب':'b','ت':'t','ث':'th','ج':'g','ح':'h','خ':'kh',
 'د':'d','ذ':'dh','ر':'r','ز':'z','س':'s','ش':'sh','ص':'s','ض':'d','ط':'t','ظ':'z','ع':'a',
 'غ':'gh','ف':'f','ق':'q','ك':'k','ل':'l','م':'m','ن':'n','ه':'h','و':'w','ي':'y','ى':'a',
 'ة':'a','ء':'','ئ':'y','ؤ':'w'}
VOW = set('aeiouwy')
DIAC = re.compile(r'[\u064B-\u0652\u0670\u0640]')

def skel(s):
    if not s: return ''
    s = DIAC.sub('', s)
    s = re.sub(r'\bج\s*\d+\b', ' ', s)
    s = re.sub(r'الجزء\s*\S+', ' ', s)
    s = re.sub(r'\d+', ' ', s)
    o = [AR2LAT.get(c) or (c.lower() if c.isascii() and c.isalpha() else '') for c in s]
    t = re.sub(r'[^a-z]', '', ''.join(o))
    t = ''.join(c for c in t if c not in VOW)
    return re.sub(r'(.)\1+', r'\1', t)

def norm(s):
    if not s: return ''
    s = DIAC.sub('', s).replace('أ','ا').replace('إ','ا').replace('آ','ا')
    s = s.replace('ة','ه').replace('ى','ي').replace('ؤ','و').replace('ئ','ي')
    s = re.sub(r'\bج\s*\d+\b', ' ', s)
    s = re.sub(r'[^\u0600-\u06FF0-9a-zA-Z]+', ' ', s)
    return re.sub(r'\s+', ' ', s).strip().lower()

by_norm, by_skel = {}, {}
for f in ('series.json', 'films.json'):
    for it in json.load(open('/tmp/' + f)):
        rec = (it['i'], it.get('t') or '', it.get('y'), it.get('k'))
        n = norm(rec[1])
        if n:
            by_norm.setdefault(n, []).append(rec)
            by_norm.setdefault(re.sub(r'^ال', '', n), []).append(rec)
        k = skel(rec[1])
        if len(k) >= 4:
            by_skel.setdefault(k, []).append(rec)

# أسماء open-epg اللاتينية المعروفة → معرّف الكتالوج (تتخطى المطابقة التقريبية)
ALIAS = {
    'al hafaar': ('n129', 'الحفار', '1996'),
    'awalad adam': ('s1235226', 'أولاد آدم', '1986'),
    'wagh el qamar': ('n145', 'وجه القمر', '2000'),
    'al-ragol al-akhar': ('s1654800', 'الرجل الآخر', '1999'),
    'khayal al zell': ('n16', 'خيال الظل', '2000'),
}

def link(title, year=None, latin=False):
    a = ALIAS.get((title or '').strip().lower())
    if a:
        return (a[0], a[1], a[2], 'series')
    hits = by_skel.get(skel(title)) if latin else (by_norm.get(norm(title)) or by_norm.get(re.sub(r'^ال', '', norm(title))))
    if not hits: return None
    if year:
        for h in hits:
            if h[2] and str(year) == str(h[2]): return h
    return hits[0]

# ---------- elcinema ----------
elc = collections.defaultdict(list)
for cid, opg in ELC2OPG.items():
    try: rows = parse_elc('/tmp/tg/%s.html' % cid)
    except FileNotFoundError: continue
    cur_day = None; prev_min = None; wrap = 0
    for x in rows:
        m = re.search(r'(\d{1,2})', x['day'] or '')
        if not m or not x['time'] or not x['title']: continue
        d = int(m.group(1)); h, mi = map(int, x['time'].split(':'))
        ap = x['ampm'] or ''
        if 'صباح' in ap or ap == 'ص':
            if h == 12: h = 0
        elif h != 12:
            h += 12
        # بلوك اليوم في elcinema بيبدأ مساءً وبيكمّل بعد نص الليل: لو الوقت رجع لورا يبقى يوم جديد
        if d != cur_day:
            cur_day = d; prev_min = None; wrap = 0
        mins = h * 60 + mi
        if prev_min is not None and mins < prev_min - 60:
            wrap += 1
        prev_min = mins
        try: dt = (datetime(2026, 12, d, h, mi, tzinfo=NY) + timedelta(days=wrap)).astimezone(CAI)
        except ValueError: continue
        elc[opg].append(dict(dt=dt, title=x['title'], wid=x['work_id'], type=x['type'], year=x['year']))

def best_elc(ch, dt, window=1200):
    b = None
    for e in elc.get(ch, []):
        delta = abs((e['dt'] - dt).total_seconds())
        if delta <= window and (b is None or delta < b[0]):
            b = (delta, e)
    return b

# ---------- XMLTV + calibration ----------
root = ET.parse('/tmp/eg.xml').getroot()
progs = []
for p in root.findall('programme'):
    ch = p.get('channel')
    if ch not in CHANNELS: continue
    try:
        st = datetime.strptime(p.get('start').split(' ')[0], '%Y%m%d%H%M%S')
        en = datetime.strptime(p.get('stop').split(' ')[0], '%Y%m%d%H%M%S')
    except Exception:
        continue
    progs.append((ch, st, en, (p.findtext('title') or '').strip()))

offs = []
for ch, frag, target in ANCHORS:
    hits = [(st, t) for (c, st, en, t) in progs if c == ch and frag.lower() in t.lower()]
    if not hits:
        sys.exit('SAFETY ABORT: anchor not found: %s on %s' % (frag, ch))
    st = hits[0][0]
    offs.append(target - (st.hour + st.minute / 60.0))
if max(offs) - min(offs) > 0.5:
    sys.exit('SAFETY ABORT: anchors disagree: %s' % offs)
OFFSET = timedelta(hours=sum(offs) / len(offs))

def to_cairo(st):
    return (st + OFFSET).replace(tzinfo=CAI)

# safety check after applying
def check_anchor(frag, target, ch='CBC.eg'):
    hits = [to_cairo(st) for (c, st, en, t) in progs if c == ch and frag.lower() in t.lower()]
    if not hits: return 'missing'
    d = abs((hits[0].hour + hits[0].minute / 60.0) - target)
    return 'ok' if d < 0.5 else 'MISMATCH %.1fh' % d
chk1 = check_anchor("Women Don't Know How to Lie", 15.0, 'CBC.eg')
if chk1 != 'ok':
    sys.exit('SAFETY ABORT: post-check failed: %s' % chk1)

# ---------- build ----------
drop = collections.Counter()
rows = []
for ch, st, en, title in progs:
    cst, cen = to_cairo(st), to_cairo(en)
    if cen <= cst: drop['مدة صفر'] += 1; continue
    if not title: drop['عنوان فاضي'] += 1; continue
    b = best_elc(ch, cst)
    ar = b[1]['title'] if b else None
    etype = b[1]['type'] if b else None
    eyear = b[1]['year'] if b else None
    hit = link(ar, eyear) if ar else None
    if not hit: hit = link(title, latin=True)
    is_series = (hit[3] == 'series') if hit else (etype == 'مسلسل')
    if not is_series:
        drop['مش مسلسل'] += 1; continue
    rows.append(dict(ch=CHANNELS[ch], chid=ch, st=cst, en=cen, title=ar or title,
                     key=hit[0] if hit else None, ctitle=hit[1] if hit else None, src='epg'))

have = collections.defaultdict(list)
for x in rows: have[x['chid']].append(x['st'])
for chid, items in elc.items():
    if chid not in CHANNELS: continue
    for e in items:
        if e['type'] != 'مسلسل': continue
        if any(abs((h - e['dt']).total_seconds()) <= 1500 for h in have[chid]): continue
        hit = link(e['title'], e['year'])
        if not hit: continue
        if hit[3] != 'series': continue
        rows.append(dict(ch=CHANNELS[chid], chid=chid, st=e['dt'], en=e['dt'] + timedelta(hours=1),
                         title=hit[1], key=hit[0], ctitle=hit[1], src='elcinema'))
        have[chid].append(e['dt'])

seen, final = set(), []
for x in sorted(rows, key=lambda z: (z['st'], z['ch'])):
    k = (x['ch'], x['st'].strftime('%Y-%m-%d %H:%M'))
    if k in seen: continue
    seen.add(k); final.append(x)

def emit(path, subset, label):
    days = collections.defaultdict(list)
    for x in subset:
        days[x['st'].strftime('%Y-%m-%d')].append({
            'channel': x['ch'], 'time': x['st'].strftime('%H:%M'), 'title': x['ctitle'] or x['title'],
            'work_key': x['key'], 'episode': None, 'end': x['en'].strftime('%H:%M'), 'src': x['src']})
    for d in days: days[d].sort(key=lambda z: (z['time'], z['channel']))
    out = {'updated': datetime.now(CAI).replace(microsecond=0).isoformat(),
           'filter': 'series-only',
           'days': dict(sorted(days.items()))}
    json.dump(out, open(path, 'w'), ensure_ascii=False, indent=1)
    return out

combined = emit('/tmp/schedule.json', final, 'combined')
xmlonly = emit('/tmp/schedule_xmltv_only.json', [x for x in final if x['src'] == 'epg'], 'xmltv')

def stats(name, s):
    rws = [r for d in s['days'].values() for r in d]
    chs = collections.Counter(r['channel'] for r in rws)
    works = {r['work_key'] for r in rws if r['work_key']}
    print('\n== %s: %d سطر، %d قناة، %d مسلسل مختلف، مربوط %d (%.0f%%)'
          % (name, len(rws), len(chs), len(works), sum(1 for r in rws if r['work_key']),
             100.0 * sum(1 for r in rws if r['work_key']) / max(len(rws), 1)))
    print('   أيام:', {d: len(v) for d, v in s['days'].items()})
    return chs

print('XMLTV offset used: +%.1f h' % (OFFSET.total_seconds() / 3600))
print('safety: مرساة CBC «الستات مابيعرفوش يكدبوا»=%s' % chk1)
print('dropped:', dict(drop))
chs = stats('combined', combined)
stats('xmltv-only', xmlonly)
print('\n%-16s %5s %5s %6s' % ('channel', 'rows', 'days', 'per/day'))
for ch, n in chs.most_common():
    print('%-16s %5d %5d %6.1f' % (ch, n, len(combined['days']), n / max(len(combined['days']), 1)))
