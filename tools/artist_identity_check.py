#!/usr/bin/env python3
"""Identity check for artist photo packages.

Criterion (the one that actually catches same-name people):
  a row PASSES when at least one work in our catalogue (same title + same year)
  is also listed in that person's elcinema filmography, AND the artist name is
  in that work's cast line in our catalogue.

The package manifest's own "identity_check" column is not used: it compares
against works the artist already has in the app, so a brand new key always
scores zero overlap even when the overlap is real.

Usage:
  python3 tools/artist_identity_check.py path/to/manifest.csv [--json out.json]

Needs network (fetches https://www.elcinema.com/person/<id>/?page=2).
"""
import csv, json, os, re, subprocess, sys, time
from collections import defaultdict

UA = ('Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 '
      '(KHTML, like Gecko) Chrome/120 Safari/537.36')
CACHE = '/tmp/elc_person_cache'


def pnorm(n):
    n = (n or '').strip()
    n = re.sub(r'[\u064B-\u0652\u0670\u0640]', '', n)
    for a, b in [('أ', 'ا'), ('إ', 'ا'), ('آ', 'ا'), ('ٱ', 'ا'),
                 ('ة', 'ه'), ('ى', 'ي'), ('ئ', 'ي'), ('ؤ', 'و')]:
        n = n.replace(a, b)
    return re.sub(r'\s+', ' ', n).strip()


def key_of(name):
    return pnorm(name).replace(' ', '')


def tnorm(t):
    t = pnorm(t)
    t = re.sub(r'[«»"\'()\[\]،,.!?:\-–—]', ' ', t)
    return re.sub(r'\s+', ' ', t).strip()


def load_catalogue(catalogue_dir='.'):
    """cast key -> [(title, year_int_or_None, work_id)]"""
    idx = defaultdict(list)
    for fn in ('films.json', 'series.json'):
        path = os.path.join(catalogue_dir, fn)
        if not os.path.exists(path):
            continue
        for rec in json.load(open(path, encoding='utf-8')):
            title, year = rec.get('t'), str(rec.get('y') or '')
            yi = int(year) if year.isdigit() else None
            for part in re.split(r'[،,؛;/]', rec.get('c') or ''):
                nm = part.strip()
                if nm:
                    idx[key_of(nm)].append((title, yi, rec.get('i')))
    return idx


def fetch_person(pid):
    os.makedirs(CACHE, exist_ok=True)
    path = os.path.join(CACHE, '%s.html' % pid)
    if os.path.exists(path) and os.path.getsize(path) > 5000:
        return open(path, encoding='utf-8', errors='ignore').read()
    subprocess.run(['curl', '-sL', '-m', '30', '-A', UA,
                    'https://www.elcinema.com/person/%s/?page=2' % pid,
                    '-o', path], capture_output=True)
    time.sleep(0.7)
    if os.path.exists(path):
        return open(path, encoding='utf-8', errors='ignore').read()
    return ''


def person_works(html):
    out = set()
    for _wid, title, year in re.findall(
            r'<a href="/work/(\d+)/">([^<]+)</a></li>\s*<li>(\d{4})', html):
        out.add((int(year), tnorm(title)))
    return out


def check(manifest_path, catalogue_dir='.'):
    cat = load_catalogue(catalogue_dir)
    rows = list(csv.DictReader(open(manifest_path, encoding='utf-8-sig')))
    results = []
    for r in rows:
        k = r.get('artist_key') or key_of(r.get('arabic_name', ''))
        pid_m = re.search(r'/person/(\d+)', r.get('source_page') or '')
        pid = pid_m.group(1) if pid_m else ''
        ours = cat.get(k, [])
        if not pid:
            results.append({'key': k, 'person_id': '', 'pass': False,
                            'reason': 'no elcinema person id', 'hits': []})
            continue
        if not ours:
            results.append({'key': k, 'person_id': pid, 'pass': False,
                            'reason': 'name not in any catalogue cast', 'hits': []})
            continue
        elc = person_works(fetch_person(pid))
        hits = [{'title': t, 'year': y, 'work': w} for t, y, w in ours
                if y is not None and (y, tnorm(t)) in elc]
        results.append({'key': k, 'person_id': pid, 'pass': bool(hits),
                        'reason': '' if hits else 'no work shared with the person filmography',
                        'elcinema_works': len(elc), 'our_works': len(ours), 'hits': hits})
    return results


def main():
    args = [a for a in sys.argv[1:] if not a.startswith('--')]
    if not args:
        print(__doc__)
        return 2
    res = check(args[0])
    if '--json' in sys.argv:
        out = sys.argv[sys.argv.index('--json') + 1]
        json.dump(res, open(out, 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
    ok = [r for r in res if r['pass']]
    bad = [r for r in res if not r['pass']]
    for r in res:
        ex = '; '.join('%s (%s)' % (h['title'], h['year']) for h in r['hits'][:3])
        print('%-28s %s  hits=%d  %s' % (r['key'], 'PASS' if r['pass'] else 'FAIL',
                                         len(r['hits']), ex or r['reason']))
    print('\n%d pass, %d fail, %d total' % (len(ok), len(bad), len(res)))
    return 0 if not bad else 1


if __name__ == '__main__':
    sys.exit(main())
