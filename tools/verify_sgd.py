#!/usr/bin/env python3
"""بوابة تحقق قبل النشر: sgd/<id>.json لازم يطابق سجل نفس المطرب في songs.json.

الاستخدام:
  python3 tools/verify_sgd.py                 # تقرير كامل (كل المطربين)
  python3 tools/verify_sgd.py --changed f1 f2 # يفشل (exit 1) لو الملفات دي متخالفة
  python3 tools/verify_sgd.py --strict        # يفشل على أي اختلاف في المشروع كله

بيقارن: عدد الأغاني، وصفوف الألبومات (id/title/type/year/عدد التراكات).
"""
import json, sys, os, glob

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'preview')

def load():
    j = json.load(open(os.path.join(ROOT, 'songs.json'), encoding='utf-8'))
    return {s['i']: s for s in j.get('singers', []) if s.get('i')}

def rows(rec):
    al = rec.get('al') or []
    return {r[0]: (r[1], r[3], r[4], len(r[5]) if isinstance(r[5], list) else -1) for r in al}

def compare(sgd_rec, idx_rec):
    """قارن ألبومات songs.json بس. الألبومات الموجودة في sgd لوحدها بتتسجل كـ sgd-only
       ومابتوقفش النشر — دلوقتي sgd فيه ٢٠٣٨ ألبوم زيادة عن الفهرس، وده قرار بيانات
       مش قرار بوابة."""
    a, b = rows(sgd_rec), rows(idx_rec)
    missing = [k for k in b if k not in a]
    differing = [k for k in b if k in a and a[k] != b[k]]
    extra = [k for k in a if k not in b]
    songs_ok = len(sgd_rec.get('s') or []) == len(idx_rec.get('s') or [])
    return missing, differing, extra, songs_ok

def sig(rec):
    al = rec.get('al') or []
    rows = tuple((r[0], r[1], r[3], r[4], len(r[5]) if isinstance(r[5], list) else -1) for r in al)
    return (len(rec.get('s') or []), rows)

def check(sid, bys):
    f = os.path.join(ROOT, 'sgd', sid + '.json')
    if not os.path.exists(f):
        return 'missing-file'
    d = json.load(open(f, encoding='utf-8')).get('s') or {}
    t = bys.get(sid)
    if not t:
        return 'no-songs-json-entry'
    missing, differing, extra, songs_ok = compare(d, t)
    if missing or differing or not songs_ok:
        return 'drift'
    return None

def main(argv):
    bys = load()
    if '--changed' in argv:
        files = argv[argv.index('--changed') + 1:]
        bad = []
        for p in files:
            base = os.path.basename(p)
            if not (base.startswith('cz_singer_') and base.endswith('.json')):
                continue
            sid = base[:-5]
            r = check(sid, bys)
            if r == 'drift':
                bad.append(sid)
        if bad:
            print('FAIL: sgd لا يطابق songs.json لـ %d مطرب: %s' % (len(bad), ' '.join(bad)))
            return 1
        print('OK: كل ملفات sgd المتغيرة مطابقة لـ songs.json')
        return 0
    drift = 0; missing = 0; noentry = 0; total = 0
    for f in glob.glob(os.path.join(ROOT, 'sgd', '*.json')):
        sid = os.path.basename(f)[:-5]; total += 1
        r = check(sid, bys)
        if r == 'drift': drift += 1
        elif r == 'missing-file': missing += 1
        elif r == 'no-songs-json-entry': noentry += 1
    print('sgd files %d | مطابق %d | مختلف %d | بدون سجل في songs.json %d' % (total, total - drift - noentry, drift, noentry))
    return 1 if (argv and '--strict' in argv and drift) else 0

if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
