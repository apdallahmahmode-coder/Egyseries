#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
ضغط صور موقع Egyseries — سكربت واحد، بيتشغّل مرة واحدة على نسخة الريبو.

    python3 compress_images.py /path/to/repo --dry-run      # قياس بس، مفيش كتابة ولا commit
    python3 compress_images.py /path/to/repo                # تنفيذ + commit كل ٥٠٠ ملف

محتاج Pillow بس (الريبو بيستخدمه أصلاً):  pip install pillow

القواعد (أول قاعدة تطابق المسار هي اللي بتتطبق):
    p/                       600px / q60    بوسترات مصرية
    preview/now/             600px / q60    بوسترات «يعرض الآن» على الرئيسية
    preview/foreign/posters/ 800px / q80    بوسترات أجنبية مرسومة
    preview/foreign/img/     400px / q80    صور شخصية أجنبية
    preview/a/               400px / q80    صور فنانين
    أكبر ٥٠ بوستر رئيسي     800px / q80    استثناء (HOME_TOP50 تحت)
    preview/sg/, preview/art/, actors/, pth/, preview/pl/, preview/tc/, أي .png
                             SKIP           مش بنلمسها

ضمانات:
  - نفس المسار ونفس اسم الملف بالظبط. مفيش أي json أو html بيتغيّر.
  - مفيش تكبير: الصورة اللي عرضها أصغر من الحد بتتساب بمقاسها، بيتغيّر الكواليتي بس.
  - لو الناتج مش أصغر من الأصل → الملف بيتساب زي ما هو (مفيش كتابة).
  - كل ملف بيتحقق قبل الكتابة: بيفتح، المقاس صح، النسبة زي الأصل، مش مقصوص/مقلوب/متغيّر لونه.
  - أي فشل في التحقق بيوقف السكربت فورًا (exit 2) قبل ما يكتب أي حاجة.
  - الإضافة للـcommit بالمسارات اللي غيّرها السكربت بس — مش `git add -A`، عشان ما يشفش شغل وكيل تاني.
  - سجل في .git/image_compress_state.json (خارج الشجرة) عشان إعادة التشغيل متضغطش ملف مرتين.

التحقق بعد الـpush (اختياري):
    python3 compress_images.py /path/to/repo --verify-raw
    بيتأكد إن كل ملف اتغيّر راجع ٢٠٠ من raw.githubusercontent.com بنفس الحجم بالظبط.
"""

import argparse
import hashlib
import io
import json
import os
import re
import subprocess
import sys
from concurrent.futures import ThreadPoolExecutor

try:
    from PIL import Image
except ImportError:
    sys.exit('محتاج Pillow: pip install pillow')

# ---------------------------------------------------------------- القواعد
SKIP = 'skip'
RULES = [
    ('p/',                      (600, 60, 'بوستر مصري')),
    ('preview/now/',            (600, 60, 'بوستر يعرض الآن')),
    ('preview/foreign/posters/', (800, 80, 'بوستر أجنبي مرسوم')),
    ('preview/foreign/img/',    (400, 80, 'صورة شخصية أجنبية')),
    ('preview/a/',              (400, 80, 'صورة فنان')),
    ('preview/sg/',             SKIP),
    ('preview/art/',            SKIP),
    ('actors/',                 SKIP),
    ('pth/',                    SKIP),
    ('preview/pl/',             SKIP),
    ('preview/tc/',             SKIP),
]
HOME_RULE = (800, 80, 'أكبر ٥٠ بوستر رئيسي')
IMAGE_EXT = ('.webp', '.jpg', '.jpeg', '.png')
TOP50_POOLS = ('p/', 'preview/foreign/posters/', 'preview/now/')
STATE_FILE = os.path.join('.git', 'image_compress_state.json')
GIT_ID = ['-c', 'user.name=Egyseries',
          '-c', 'user.email=egyseries-app@users.noreply.github.com']


def sha1_of(path):
    h = hashlib.sha1()
    with open(path, 'rb') as f:
        for chunk in iter(lambda: f.read(1 << 20), b''):
            h.update(chunk)
    return h.hexdigest()


def rule_for(rel):
    for prefix, rule in RULES:
        if rel.startswith(prefix):
            return rule
    return SKIP


def home_top50(root):
    """أكبر ٥٠ بوستر في الأماكن اللي الصفحة الرئيسية بتسحب منها،
    + أي مسار بوستر مكتوب inline في preview/index.html."""
    found = []
    for pool in TOP50_POOLS:
        base = os.path.join(root, pool)
        for dirpath, _, files in os.walk(base):
            for f in files:
                if f.lower().endswith(('.webp', '.jpg', '.jpeg')):
                    p = os.path.join(dirpath, f)
                    found.append((os.path.getsize(p), os.path.relpath(p, root).replace(os.sep, '/')))
    found.sort(reverse=True)
    top = {p for _, p in found[:50]}
    idx = os.path.join(root, 'preview', 'index.html')
    if os.path.exists(idx):
        html = open(idx, encoding='utf-8', errors='ignore').read()
        for m in re.findall(r'(?:p|posters)/[A-Za-z0-9_.-]+\.(?:webp|jpg|jpeg)', html):
            for cand in (m, 'preview/foreign/' + m, 'preview/' + m):
                if os.path.exists(os.path.join(root, cand)):
                    top.add(cand)
    return top


def encode_one(job):
    """job = (abs_path, rel, maxw, quality) -> (rel, bytes|None, w, h, reason)"""
    path, rel, maxw, q = job
    ext = os.path.splitext(rel)[1].lower()
    try:
        im = Image.open(path)
        im.load()
    except Exception as e:
        return (rel, None, 0, 0, 'مش قادر يفتح الأصل: %s' % e, b'', (0, 0))
    if getattr(im, 'n_frames', 1) > 1:
        return (rel, None, 0, 0, 'صورة متحركة (اتسابت)', b'', (0, 0))
    w, h = im.size
    if w < 32 or h < 32:
        return (rel, None, 0, 0, 'صغيرة أوي (اتسابت)', b'', (0, 0))
    nw, nh = w, h
    out = im
    if maxw and w > maxw:
        nw = maxw
        nh = max(1, round(h * maxw / w))
        out = out.resize((nw, nh), Image.LANCZOS)
    thumb = im.convert('RGB').resize((64, 64), Image.LANCZOS).tobytes()
    buf = io.BytesIO()
    try:
        if ext in ('.jpg', '.jpeg'):
            out.convert('RGB').save(buf, 'JPEG', quality=q, optimize=True, progressive=True)
        else:
            kw = dict(quality=q, method=6)
            if out.mode in ('RGBA', 'LA'):
                kw['alpha_quality'] = 100
            else:
                out = out.convert('RGB')
            out.save(buf, 'WEBP', **kw)
    except Exception as e:
        return (rel, None, 0, 0, 'فشل الترميز: %s' % e, b'', (0, 0))
    return (rel, buf.getvalue(), nw, nh, '', thumb, (w, h))


def check_output(data, nw, nh, src_thumb, src_size):
    """يرجّع نص المشكلة أو '' لو تمام."""
    try:
        im = Image.open(io.BytesIO(data))
        im.load()
    except Exception as e:
        return 'الناتج مش بيفتح: %s' % e
    if im.size != (nw, nh):
        return 'المقاس غلط: متوقع %s×%s وطلع %s×%s' % (nw, nh, im.size[0], im.size[1])
    b = im.convert('RGB')
    ratio_a = src_size[0] / float(src_size[1])
    ratio_b = b.size[0] / float(b.size[1])
    if abs(ratio_a - ratio_b) > 0.02 * max(ratio_a, ratio_b):
        return 'النسبة اتغيرت: %.4f → %.4f' % (ratio_a, ratio_b)
    # مقارنة بصرية سريعة: نفس الصورة ولا مقصوصة/مقلوبة/متغيرة؟
    b1 = src_thumb
    b2 = b.resize((64, 64), Image.LANCZOS).tobytes()
    diff = sum(abs(x - y) for x, y in zip(b1, b2)) / float(len(b1))
    if diff > 12:
        return 'الصورة اتغيّرت (فرق %.1f/255) — ممكن تكون مقصوصة أو مقلوبة' % diff
    return ''


def git(root, *args, check=True):
    return subprocess.run(['git'] + GIT_ID + list(args), cwd=root,
                          capture_output=True, text=True, check=False)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('repo')
    ap.add_argument('--dry-run', action='store_true', help='قياس بس، مفيش كتابة ولا commit')
    ap.add_argument('--batch', type=int, default=500, help='commit كل كام ملف (افتراضي ٥٠٠)')
    ap.add_argument('--limit', type=int, default=0, help='وقف بعد أول N ملف (للاختبار)')
    ap.add_argument('--sample', type=int, default=0, help='عيّنة عشوائية N ملف بس (للقياس السريع)')
    ap.add_argument('--only', default='', help='اقصر على مسار واحد، مثال: p/')
    ap.add_argument('--jobs', type=int, default=4)
    ap.add_argument('--verify-raw', action='store_true',
                    help='تحقق من الملفات المتغيّرة على raw.githubusercontent بعد الـpush')
    ap.add_argument('--branch', default='main')
    args = ap.parse_args()

    root = os.path.abspath(args.repo)
    if not os.path.isdir(os.path.join(root, '.git')):
        sys.exit('مش لاقي ريبو git في %s' % root)

    state_path = os.path.join(root, STATE_FILE)
    state = {}
    if os.path.exists(state_path):
        try:
            state = json.load(open(state_path))
        except Exception:
            state = {}

    # ---------------- وضع التحقق من الروابط ----------------
    if args.verify_raw:
        import urllib.request
        done = [p for p, h in state.items() if h]
        remote = subprocess.run(['git', 'remote', 'get-url', 'origin'], cwd=root,
                                capture_output=True, text=True).stdout.strip()
        m = re.search(r'github\.com[:/]+([^/]+)/([^/.]+)', remote)
        if not m:
            sys.exit('مش قادر أقرأ owner/repo من الـremote: %s' % remote)
        owner, repo = m.group(1), m.group(2)

        def check(rel):
            url = 'https://raw.githubusercontent.com/%s/%s/%s/%s' % (owner, repo, args.branch, rel)
            want = os.path.getsize(os.path.join(root, rel))
            try:
                req = urllib.request.Request(url, method='HEAD')
                with urllib.request.urlopen(req, timeout=30) as r:
                    got = int(r.headers.get('Content-Length') or -1)
                    return (rel, r.status == 200 and got == want, '%s / %s بايت' % (r.status, got))
            except Exception as e:
                return (rel, False, str(e))

        bad = []
        with ThreadPoolExecutor(max_workers=12) as ex:
            for i, (rel, ok, info) in enumerate(ex.map(check, done), 1):
                if not ok:
                    bad.append((rel, info))
                if i % 1000 == 0:
                    print('  اتحقق من %d/%d' % (i, len(done)), flush=True)
        print('\nاتحقق من %d ملف — فشل %d' % (len(done), len(bad)))
        for rel, info in bad[:50]:
            print('  ✗ %s  (%s)' % (rel, info))
        return 1 if bad else 0

    # ---------------- جمع الملفات ----------------
    top50 = home_top50(root)
    jobs = []
    for dirpath, dirnames, files in os.walk(root):
        if '.git' in dirpath.split(os.sep):
            continue
        for f in sorted(files):
            if os.path.splitext(f)[1].lower() not in IMAGE_EXT:
                continue
            full = os.path.join(dirpath, f)
            rel = os.path.relpath(full, root).replace(os.sep, '/')
            if args.only and not rel.startswith(args.only):
                continue
            if os.path.splitext(f)[1].lower() == '.png':
                continue                      # أيقونات — ممنوع نلمسها
            rule = HOME_RULE if rel in top50 else rule_for(rel)
            if rule is SKIP:
                continue
            if state.get(rel) == sha1_of(full):
                continue                      # اتعمل قبل كده
            jobs.append((full, rel, rule[0], rule[1]))
    jobs.sort(key=lambda j: j[1])

    if args.sample and len(jobs) > args.sample:
        import random
        random.seed(1)
        jobs = sorted(random.sample(jobs, args.sample), key=lambda j: j[1])
    if args.limit:
        jobs = jobs[:args.limit]

    print('ملفات محتاجة ضغط: %d' % len(jobs))
    if not jobs:
        print('مفيش حاجة تتضغط — كل حاجة معمولة قبل كده.')
        return 0

    # ---------------- التنفيذ ----------------
    before_total = after_total = 0
    changed = []
    skipped = []
    failed = []
    per_rule = {}
    batch_no = 0
    written_in_batch = 0

    def commit_batch():
        nonlocal batch_no, written_in_batch
        if not changed:
            return
        batch_no += 1
        paths = [p for p in changed]
        r = git(root, 'add', '--', *paths)
        if r.returncode != 0:
            sys.exit('git add فشل: %s' % r.stderr.strip())
        msg = 'ضغط الصور: دفعة %d (%d ملف)' % (batch_no, len(paths))
        r = git(root, 'commit', '-q', '-m', msg, '--', *paths)
        if r.returncode != 0:
            sys.exit('git commit فشل: %s' % r.stderr.strip())
        print('  ✓ commit دفعة %d — %d ملف' % (batch_no, len(paths)), flush=True)
        changed.clear()
        written_in_batch = 0

    pool = ThreadPoolExecutor(max_workers=max(1, args.jobs))
    for start in range(0, len(jobs), args.batch):
        chunk = jobs[start:start + args.batch]
        for job, res in zip(chunk, pool.map(encode_one, chunk)):
            full, rel, maxw, q = job
            rule = HOME_RULE if rel in top50 else rule_for(rel)
            label = rule[2] if rule is not SKIP else '—'
            r_rel, data, nw, nh, reason, src_thumb, src_size = res
            if data is None:
                skipped.append((rel, reason))
                continue
            orig = os.path.getsize(full)
            if len(data) >= orig:
                skipped.append((rel, 'الناتج مش أصغر (%d → %d بايت) — اتساب زي ما هو' % (orig, len(data))))
                continue
            problem = check_output(data, nw, nh, src_thumb, src_size)
            if problem:
                failed.append((rel, problem))
                print('\n!! فشل التحقق في %s: %s' % (rel, problem), flush=True)
                print('   السكربت وقف قبل أي كتابة لهذا الملف. الملفات اللي اتكتبت قبل كده في commits محفوظة.', flush=True)
                commit_batch()
                json.dump(state, open(state_path, 'w'))
                return 2
            if not args.dry_run:
                with open(full, 'wb') as f:
                    f.write(data)
                state[rel] = sha1_of(full)
                changed.append(rel)
                written_in_batch += 1
            before_total += orig
            after_total += len(data)
            v = per_rule.setdefault(label, [0, 0, 0])
            v[0] += 1
            v[1] += orig
            v[2] += len(data)
        done = min(start + len(chunk), len(jobs))
        print('  %d/%d  (%.1f → %.1f MiB)' % (done, len(jobs), before_total / 1048576,
                                              after_total / 1048576), flush=True)
        if not args.dry_run:
            commit_batch()
            json.dump(state, open(state_path, 'w'))

    pool.shutdown(wait=True)
    if not args.dry_run:
        commit_batch()
        json.dump(state, open(state_path, 'w'))

    # ---------------- التقرير ----------------
    mb = 1048576.0
    print('\n' + '=' * 78)
    print('%-26s %7s %11s %11s %9s' % ('القاعدة', 'ملفات', 'قبل MiB', 'بعد MiB', 'توفير'))
    print('-' * 78)
    for k, (n, b, a) in sorted(per_rule.items(), key=lambda x: -x[1][1]):
        print('%-26s %7d %11.1f %11.1f %8.0f%%' % (k, n, b / mb, a / mb, 100 - 100 * a / b))
    print('-' * 78)
    print('%-26s %7d %11.1f %11.1f %8.0f%%' % ('الإجمالي', sum(v[0] for v in per_rule.values()),
                                               before_total / mb, after_total / mb,
                                               (100 - 100 * after_total / before_total) if before_total else 0))
    print('=' * 78)
    print('اتغيّر فعليًا: %d ملف | اتساب: %d ملف | فشل: %d'
          % (len(state) if not args.dry_run else 0, len(skipped), len(failed)))
    if skipped:
        print('\nأول ١٥ ملف اتساب وليه:')
        for rel, why in skipped[:15]:
            print('  - %s: %s' % (rel, why))
    if failed:
        print('\nفشل:')
        for rel, why in failed:
            print('  ✗ %s: %s' % (rel, why))
    if args.dry_run:
        print('\n(dry-run — مفيش أي ملف اتكتب ومفيش أي commit)')
    else:
        print('\nمكتوب في السجل: %s' % STATE_FILE)
        print('الـpush مسؤوليتك: git push  (وبعد الـpush تقدر تشغّل --verify-raw)')
    return 0


if __name__ == '__main__':
    sys.exit(main())
