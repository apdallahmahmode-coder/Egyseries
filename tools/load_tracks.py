#!/usr/bin/env python3
"""يحمل تراكات الألبومات من مانيفستات CSV على preview/albums_v10.json.

الأعمدة: album_id,singer,album,year,n,track_title,duration_sec  (n = ترتيب التراك)
ألبومات list_no_tracks.csv بتتخطى تمامًا (مفيش تراكات ترجع).
التراكات بتترتب بـn وبتتكتب بنفس شكل التراكات الموجود في الملف
(order/title/artist/duration/raw/title_ar/title_lat).
"""
import csv, json, os, re, sys, glob

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PREV = os.path.join(ROOT, 'preview')
AR = re.compile(r'[\u0600-\u06ff]')


def fmt_dur(sec):
    try:
        s = int(float(sec))
    except Exception:
        return None
    if s <= 0:
        return None
    return '%d:%02d' % (s // 60, s % 60)


def main():
    files = sys.argv[1:]
    if not files:
        files = sorted(glob.glob('/downloads/manifest_tracks_batch*.csv'))
    skip = set()
    for p in glob.glob('/downloads/list_no_tracks*.csv'):
        with open(p, encoding='utf-8') as f:
            for x in csv.DictReader(f):
                aid = (x.get('album_id') or '').strip()
                if aid:
                    skip.add(aid)
    tracks = {}
    rows = 0
    for p in files:
        with open(p, encoding='utf-8') as f:
            for x in csv.DictReader(f):
                aid = (x.get('album_id') or '').strip()
                if not aid or aid in skip:
                    continue
                t = (x.get('track_title') or '').strip()
                if not t:
                    continue
                try:
                    n = int(float(x.get('n') or 0))
                except Exception:
                    n = 0
                tr = {'order': n, 'title': t, 'artist': (x.get('singer') or '').strip(),
                      'duration': fmt_dur(x.get('duration_sec')), 'raw': None,
                      'title_ar': t if AR.search(t) else None,
                      'title_lat': None if AR.search(t) else t}
                tracks.setdefault(aid, []).append(tr)
                rows += 1
    print('manifest rows used %d / albums %d / skipped %d' % (rows, len(tracks), len(skip)))

    p = os.path.join(PREV, 'albums_v10.json')
    d = json.load(open(p, encoding='utf-8'))
    filled = 0
    for a in d.get('albums') or []:
        aid = a.get('album_id')
        if aid in tracks:
            lst = sorted(tracks[aid], key=lambda z: (z['order'] or 0))
            a['tracks'] = lst
            a['n_tracks'] = len(lst)
            filled += 1
    print('albums filled %d / total %d' % (filled, len(d.get('albums') or [])))
    json.dump(d, open(p, 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
    print('wrote', p, os.path.getsize(p) // 1024, 'KB')


if __name__ == '__main__':
    main()
