import re, html, sys, json, collections

AR = re.compile(r'[\u0600-\u06FF]')
DAY = re.compile(r'<div class="\s*dates\s*">\s*([^<]+?)\s*</div>')
ITEM = re.compile(r'<div class="boxed-category-(\d+) padded-half">')
TIME = re.compile(r'<li>\s*(\d{1,2}:\d{2})\s*(صباحًا|مساءً|ص|م)\s*(?:<span class="subheader">\s*\[([^\]]*)\]\s*</span>)?', re.S)
TIME2 = re.compile(r'<li>\s*(\d{1,2}:\d{2})\s*(صباحًا|مساءً|ص|م)\s*<span class="subheader">\s*\[([^\]]*)\]', re.S)
WORK = re.compile(r'<a href="/work/(\d+)/">([^<]+)</a>')
TYPEYEAR = re.compile(r'<li>\s*(مسلسل|برنامج|فيلم|سهرة|مسرحية|مسلسل إذاعي|فيلم قصير|أغنية|كليب|حلقة|فيلم تلفزيوني|تمثيلية|مسلسل أجنبي|فيلم أجنبي|مسلسل كرتون|كرتون|أنيميشن)\s*(?:\((\d{4})\))?', re.S)
PLAIN_TITLE = re.compile(r'<li>([^<>]{2,90}?)</li>')
WORK_ID_IN_SLOT = re.compile(r'data-work-id="(\d+)"')

def parse(path):
    s = open(path, encoding='utf-8', errors='ignore').read()
    # only the schedule area: from first dates heading to end
    m0 = DAY.search(s)
    if not m0:
        return []
    start = m0.start()
    # build (pos, day) list
    days = [(m.start(), html.unescape(m.group(1)).strip()) for m in DAY.finditer(s)]
    items = [(m.start(), m.group(1)) for m in ITEM.finditer(s)]
    out = []
    for k, (pos, cat) in enumerate(items):
        end = items[k + 1][0] if k + 1 < len(items) else len(s)
        blk = s[pos:end]
        day = None
        for dpos, dname in days:
            if dpos < pos:
                day = dname
        tm = TIME2.search(blk) or TIME.search(blk)
        if not tm:
            continue
        time_s = tm.group(1)
        ampm = tm.group(2)
        dur = tm.group(3)
        w = WORK.search(blk)
        wid = w.group(1) if w else None
        wtitle = html.unescape(w.group(2)).strip() if w else None
        ty = TYPEYEAR.search(blk)
        typ = ty.group(1) if ty else None
        year = ty.group(2) if ty else None
        title = wtitle
        if not title:
            # plain-title layout: first li containing text and not the time line
            cands = [html.unescape(x).strip() for x in PLAIN_TITLE.findall(blk)]
            for c in cands:
                if re.match(r'^\d{1,2}:\d{2}', c):
                    continue
                if c in ('مفضل', 'ذكرني'):
                    continue
                title = c
                break
        out.append(dict(day=day, time=time_s, ampm=ampm, dur=dur, work_id=wid,
                        title=title, type=typ, year=year, cat=cat))
    return out

if __name__ == '__main__':
    for p in sys.argv[1:]:
        rows = parse(p)
        cats = collections.Counter(r['cat'] for r in rows)
        print(f"== {p}: {len(rows)} items, cats={dict(cats)}")
        for r in rows[:6]:
            print("   ", r['day'], '|', r['time'], r['ampm'], '|', r['type'], r['year'], '|', r['work_id'], '|', (r['title'] or '')[:45])
        print()
