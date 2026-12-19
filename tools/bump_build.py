#!/usr/bin/env python3
"""يرفع رقم الـBUILD على توقيت القاهرة (Africa/Cairo) — مش UTC ولا منطقة متقدمة.

بياخد الرقم الحالي من js/inline_01.js ويستبدله في كل مكان:
  - 32 توكن في index.html (وpreview/index.html لو فيه)
  - var BUILD في js/inline_01.js
  - VER في sw.js (cz2-YYYYMMDDHHMM)

الاستخدام: python3 tools/bump_build.py [--dry]
"""
import re, sys, pathlib, datetime
from zoneinfo import ZoneInfo

ROOT = pathlib.Path(__file__).resolve().parent.parent
now = datetime.datetime.now(ZoneInfo('Africa/Cairo'))
token = now.strftime('%Y-%m-%d-%H%M')
ver = 'cz2-' + now.strftime('%Y%m%d%H%M')

js1 = ROOT / 'js' / 'inline_01.js'
s1 = js1.read_text(encoding='utf-8')
m = re.search(r"var BUILD='([^']+)'", s1)
if not m:
    sys.exit('مش لاقي var BUILD في js/inline_01.js')
old = m.group(1)
if old == token:
    print('BUILD already %s' % token)
    sys.exit(0)

dry = '--dry' in sys.argv
changed = []
for rel in ('index.html', 'preview/index.html', 'js/inline_01.js'):
    p = ROOT / rel
    if not p.exists():
        continue
    s = p.read_text(encoding='utf-8')
    n = s.count(old)
    if not n:
        continue
    if not dry:
        p.write_text(s.replace(old, token), encoding='utf-8')
    changed.append((rel, n))

sw = ROOT / 'sw.js'
s = sw.read_text(encoding='utf-8')
m2 = re.search(r"var VER='([^']+)'", s)
if m2:
    if not dry:
        sw.write_text(s.replace(m2.group(1), ver), encoding='utf-8')
    changed.append(('sw.js', 1))

print('%s -> %s  (%s)' % (old, token, ', '.join('%s x%d' % c for c in changed)))
