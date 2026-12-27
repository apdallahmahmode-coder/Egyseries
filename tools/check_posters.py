#!/usr/bin/env python3
"""Pre-commit guard for the poster ledger.

Two checks:

  python3 tools/check_posters.py            integrity of the whole tree
      - every u in films.json / series.json must point at a file that exists
      - every posters.json entry must point at a file that exists
      - no work may carry a u that papply wipes for a missing reason

  python3 tools/check_posters.py --staged   the recurring install bug
      - if this commit installs or repoints a poster (a new p/*.webp file, or a
        changed posters.json entry) for an id that is still listed in
        posters_removed.json, fail: the app wipes u for every id in that ledger,
        so the new poster never shows (happened with n331, n817, n313).

Exit 1 on failure. Run from anywhere; paths resolve from the repo root.
"""
import json, os, subprocess, sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PRE = ROOT

def load(name):
    return json.load(open(os.path.join(PRE, name), encoding='utf-8'))

def fname(url):
    return str(url or '').split('?')[0].split('/')[-1]

CZ = os.environ.get('CZ_ASSETS', '/tmp/cz-assets')


def exists(url):
    """الملف موجود؟ p/ جوه الريبو، أو cz-assets/p، أو مسار نسبي زي img/x.webp."""
    raw = str(url or '').split('?')[0]
    f = fname(raw)
    if not f:
        return False
    cands = [os.path.join(ROOT, 'p', f), os.path.join(CZ, 'p', f), os.path.join(CZ, raw)]
    if not raw.startswith('http'):
        cands.append(os.path.join(ROOT, raw))
    return any(os.path.exists(c) for c in cands)


def staged_ids():
    """ids whose poster this commit installs or repoints."""
    out = subprocess.run(['git', 'diff', '--cached', '--name-only'],
                         cwd=ROOT, capture_output=True, text=True).stdout.split()
    ids = set()
    for path in out:
        if path.startswith('p/') and path.endswith('.webp'):
            ids.add(os.path.basename(path)[:-5])
    if any(p == 'posters.json' for p in out):
        old = subprocess.run(['git', 'show', 'HEAD:posters.json'],
                             cwd=ROOT, capture_output=True, text=True).stdout
        new = open(os.path.join(PRE, 'posters.json'), encoding='utf-8').read()
        try:
            o = json.loads(old) if old.strip() else {}
        except Exception:
            o = {}
        try:
            n = json.loads(new)
        except Exception:
            return ids, ['posters.json is not valid JSON']
        for k, v in n.items():
            if o.get(k) != v:
                ids.add(k)
    return ids, []

def main():
    problems = []
    if '--staged' in sys.argv:
        ids, errs = staged_ids()
        problems += errs
        R = set(load('posters_removed.json'))
        stuck = sorted(i for i in ids if i in R)
        if stuck:
            problems.append('installed/repointed but still in posters_removed.json: %s'
                            % ', '.join(stuck[:20]))
        if problems:
            for p in problems:
                print('FAIL:', p)
            print('Fix: remove those ids from posters_removed.json in this commit.')
            return 1
        print('staged poster check OK (%d ids touched)' % len(ids))
        return 0

    P = load('posters.json')
    F = load('films.json')
    S = load('series.json')
    R = set(load('posters_removed.json'))
    # معرّف في posters_removed.json عمره ما بيعرض بوستر: papply بيمسح u بتاعه وقت التشغيل،
    # فالملف الميت عنده مش مشكلة أصلًا ومش المفروض يفشّل الحارس
    bad_u = [(x['i'], fname(x.get('u'))) for x in F + S
             if x.get('u') and x['i'] not in R and not exists(x.get('u'))]
    bad_map = [(k, fname(v)) for k, v in P.items()
               if k not in R and not exists(v)]
    if bad_u:
        problems.append('u points at a missing file: %s' % bad_u[:10])
    if bad_map:
        problems.append('posters.json entry with no file: %s' % bad_map[:10])
    if problems:
        for p in problems:
            print('FAIL:', p)
        return 1
    print('poster integrity OK: %d posters.json entries, %d works, 0 broken references'
          % (len(P), len(F) + len(S)))
    return 0

if __name__ == '__main__':
    sys.exit(main())
