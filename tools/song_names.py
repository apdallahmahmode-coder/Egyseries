#!/usr/bin/env python3
"""يبني فهرس أسماء أغاني مخفّف ومقسّم (preview/sn/<bucket>.json) من preview/songs.json.

الغرض: رف «أغانيّ المفضلة» يحلّ id الأغنية لاسمها ومطربها من غير ما يحمّل songs.json
(٧٤ ألف أغنية / ٨.٨ ميجا). كل bucket = int(hex-suffix, 16) % 64 — نفس الحساب في social.js.

شكل الصف: [الاسم المعروض (عربي، وإلا لاتيني), اسم المطرب, id المطرب]
"""
import json, os, sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = os.path.join(ROOT, 'preview', 'songs.json')
OUT = os.path.join(ROOT, 'preview', 'sn')
NB = 64


def disp(ar, lat):
    ar = (ar or '').strip()
    lat = (lat or '').strip()
    if ar:
        return ar
    if lat and not lat.startswith('cz_'):
        return lat
    return ''


def main():
    with open(SRC, encoding='utf-8') as f:
        d = json.load(f)
    buckets = [{} for _ in range(NB)]
    n = 0
    for sg in d.get('singers') or []:
        sname = sg.get('a') or sg.get('name') or ''
        sid = sg.get('i') or sg.get('id') or ''
        for r in sg.get('s') or []:
            if not r or not r[0]:
                continue
            sid_song = str(r[0])
            ar = r[2] if len(r) > 2 and isinstance(r[2], str) else ''
            lat = r[1] if isinstance(r[1], str) else ''
            nm = disp(ar, lat)
            if not nm:
                continue
            try:
                b = int(sid_song.split('_')[-1], 16) % NB
            except ValueError:
                b = abs(hash(sid_song)) % NB
            buckets[b][sid_song] = [nm, sname, sid]
            n += 1
    os.makedirs(OUT, exist_ok=True)
    total = 0
    for i, b in enumerate(buckets):
        p = os.path.join(OUT, '%d.json' % i)
        s = json.dumps(b, ensure_ascii=False, separators=(',', ':'))
        with open(p, 'w', encoding='utf-8') as f:
            f.write(s)
        total += len(s.encode())
    print('songs %d  files %d  bytes %d (%.2f MB)' % (n, NB, total, total / 1048576.0))


if __name__ == '__main__':
    main()
