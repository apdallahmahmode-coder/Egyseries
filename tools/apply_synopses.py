#!/usr/bin/env python3
"""b503: تركيب دفعة نبذات على الكاتالوج — قابل للتكرار مع كل دفعة جديدة.

الاستخدام:  python3 tools/apply_synopses.py /path/synopses.json

الشكل المتوقع: { "<work id>": {"line": "...", "story": "..."} }
- line  -> preview/why.json   (سطر «ليه تشوفه الليلة» في الهيرو)
- story -> حقل d في preview/films.json أو preview/series.json (قسم «القصة»)

مبدأ: **بس الأعمال اللي في الملف** — أي عمل تاني مايتلمسش. الملف بيدمج على اللي موجود
(الدفعات الجديدة بتكمّل القديمة)، وبيطبع إحصائية عشان تتأكد قبل الـcommit.
"""
import json, os, sys

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'preview')
def load(p):
    with open(os.path.join(ROOT, p), encoding='utf-8') as f: return json.load(f)
def save(p, obj):
    with open(os.path.join(ROOT, p), 'w', encoding='utf-8') as f:
        json.dump(obj, f, ensure_ascii=False, separators=(',', ':'))

def main(src_path):
    src = json.load(open(src_path, encoding='utf-8'))
    why = load('why.json')
    files = {m: load(m) for m in ('films.json', 'series.json')}
    index = {}
    for m, rows in files.items():
        for r in rows:
            if isinstance(r, dict) and r.get('i'): index[r['i']] = m
    lines = stories = 0
    missing = []
    for wid, rec in src.items():
        if not isinstance(rec, dict): continue
        if rec.get('line'): why[wid] = rec['line']; lines += 1
        st = rec.get('story')
        if st:
            m = index.get(wid)
            if not m: missing.append(wid); continue
            for r in files[m]:
                if isinstance(r, dict) and r.get('i') == wid: r['d'] = st; stories += 1; break
    save('why.json', why)
    for m in files: save(m, files[m])
    print('lines ->why.json:', lines, '| stories ->d:', stories,
          '| why.json total:', len(why), '| not in catalog:', len(missing), missing[:10])

if __name__ == '__main__':
    if len(sys.argv) < 2: sys.exit('usage: apply_synopses.py <synopses.json>')
    main(sys.argv[1])
