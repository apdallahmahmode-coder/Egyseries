#!/usr/bin/env python3
"""يولّد recent.json («أحدث الإضافات») من الكتالوج.

الكتالوج مفيهوش تاريخ إضافة حقيقي (dd قيمته 1 في كل الصفوف)، فالطريقة:
ملف حالة data/recent_state.json بيمسك تاريخ أول مرة شاف فيها المولّد كل id.
- أول تشغيل: كل الأعمال الموجودة بتاخد تاريخ recent.json الحالي (خط أساس)،
  عشان الرف ما يقولش إن حاجة اتضافت النهاردة وهي قديمة.
- من تاني تشغيل: أي id جديد بس هو اللي بياخد تاريخ النهاردة.

الرف بياخد 60 صف، 15 من كل بادئة (e/f/s/n) عشان ميبقاش نوع واحد.
"""
import json, os, re, datetime, collections

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
os.chdir(ROOT)

TODAY = datetime.date.today().isoformat()
KEEP_DAYS = 60
RAIL = 60
PER_PREFIX = 15
PRI = {'e': 0, 'f': 1, 's': 2, 'n': 3, 'tt': 4}


def num(i):
    m = re.match(r'^([a-z]+)(\d+)$', i or '')
    return (m.group(1), int(m.group(2))) if m else ((i or ''), 0)


def load(p):
    with open(p, encoding='utf-8') as f:
        return json.load(f)


works = []
for p in ('films.json', 'films_2.json', 'series.json', 'series_2.json'):
    if os.path.exists(p):
        works += load(p)

ids = {}
for w in works:
    i = w.get('i')
    if not i or w.get('foreign') is True:
        continue
    if not (w.get('t') or '').strip():
        continue
    ids.setdefault(i, w)

state_path = 'data/recent_state.json'
old = load('recent.json') if os.path.exists('recent.json') else []

if os.path.exists(state_path):
    state = load(state_path)
    fresh = [i for i in ids if i not in state]
    for i in fresh:
        state[i] = TODAY
    print('new ids today:', len(fresh))
else:
    dates = collections.Counter(e.get('d') for e in old if e.get('d'))
    baseline = dates.most_common(1)[0][0] if dates else TODAY
    state = {i: baseline for i in ids}
    print('first run: baseline', baseline)
    fresh = []

for e in old:
    if e.get('i') in state and not fresh:
        state[e['i']] = e.get('d') or state[e['i']]

cut = (datetime.date.fromisoformat(TODAY) - datetime.timedelta(days=KEEP_DAYS)).isoformat()
state = {i: d for i, d in state.items() if d >= cut and i in ids}

rows = [{'i': i, 'd': d, 'p': num(i)[0], 'n': num(i)[1]} for i, d in state.items()]
rows.sort(key=lambda r: (r['d'], -PRI.get(r['p'], 9), r['n']), reverse=True)

out, per = [], collections.Counter()
for r in rows:
    if per[r['p']] >= PER_PREFIX:
        continue
    per[r['p']] += 1
    out.append({'i': r['i'], 'd': r['d']})
    if len(out) >= RAIL:
        break

os.makedirs('data', exist_ok=True)
with open(state_path, 'w', encoding='utf-8') as f:
    json.dump(state, f, ensure_ascii=False, separators=(',', ':'), sort_keys=True)
with open('recent.json', 'w', encoding='utf-8') as f:
    json.dump(out, f, ensure_ascii=False, separators=(',', ':'))

print('state entries', len(state))
print('recent.json rows', len(out), dict(per))
