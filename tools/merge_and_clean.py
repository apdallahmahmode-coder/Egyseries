#!/usr/bin/env python3
"""دمج المطربين المكررين + شيل ألبومات اللايف + شيل التراكات المكررة.

المدخلات (مانيفستات):
  manifest_singer_merge*.csv  singer_name,keep_id,drop_id,drop_song_ids,...
  manifest_live_remove2*.csv  singer,singer_id,album_id,title,year,n_tracks
  manifest_dup_tracks*.csv    album_id,track_title,duration,keep_order,remove_order
"""
import csv, glob, json, os, sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PREV = os.path.join(ROOT, 'preview')


def load(p):
    return json.load(open(p, encoding='utf-8'))


def dump(p, o):
    json.dump(o, open(p, 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))


def main():
    dry = '--dry' in sys.argv
    sd = load(os.path.join(PREV, 'songs.json'))
    singers = sd['singers']
    by_id = {s.get('i'): s for s in singers}
    report = {'merged': [], 'moved_songs': 0, 'removed_singers': 0, 'removed_albums': 0, 'removed_tracks': 0}

    # ---- 1) دمج المطربين ----
    for p in glob.glob('/downloads/manifest_singer_merge*.csv'):
        for x in csv.DictReader(open(p, encoding='utf-8')):
            keep, drop = x['keep_id'].strip(), x['drop_id'].strip()
            move = [t.strip() for t in (x.get('drop_song_ids') or '').split('|') if t.strip()]
            k = by_id.get(keep)
            d = by_id.get(drop)
            if not k or not d:
                report['merged'].append((x['singer_name'], keep, drop, 'MISSING keep/drop'))
                continue
            ks = k.get('s') or []
            have = {r[0] for r in ks if r}
            moved = 0
            for r in (d.get('s') or []):
                if r and r[0] in move and r[0] not in have:
                    ks.append(r); have.add(r[0]); moved += 1
            k['s'] = ks
            singers.remove(d)
            by_id.pop(drop, None)
            report['moved_songs'] += moved
            report['removed_singers'] += 1
            report['merged'].append((x['singer_name'], keep, drop, 'moved %d song(s)' % moved))
    if not dry:
        dump(os.path.join(PREV, 'songs.json'), sd)

    # ---- 2) شيل ألبومات اللايف ----
    sd = load(os.path.join(PREV, 'songs.json'))
    alb = load(os.path.join(PREV, 'albums_v10.json'))
    rm_ids = set()
    for p in glob.glob('/downloads/manifest_live_remove2*.csv'):
        for x in csv.DictReader(open(p, encoding='utf-8')):
            rm_ids.add(x['album_id'].strip())
    for s in sd['singers']:
        al = s.get('al') or []
        keep = [a for a in al if not (isinstance(a, list) and a and a[0] in rm_ids)]
        if len(keep) != len(al):
            report['removed_albums'] += len(al) - len(keep)
            s['al'] = keep
    before = len(alb['albums'])
    alb['albums'] = [a for a in alb['albums'] if a.get('album_id') not in rm_ids]
    report['removed_albums'] += before - len(alb['albums'])

    # ---- 3) شيل التراكات المكررة ----
    dups = {}
    for p in glob.glob('/downloads/manifest_dup_tracks*.csv'):
        for x in csv.DictReader(open(p, encoding='utf-8')):
            dups.setdefault(x['album_id'].strip(), []).append((x['track_title'].strip(), (x.get('duration') or '').strip()))
    byalb = {a.get('album_id'): a for a in alb['albums']}
    for aid, items in dups.items():
        a = byalb.get(aid)
        if not a:
            continue
        seen = set(); keeprows = []
        for t in (a.get('tracks') or []):
            key = ((t.get('title_ar') or t.get('title') or '').strip(), (t.get('duration') or '').strip())
            if key in seen and any(k == key for k in items):
                report['removed_tracks'] += 1
                continue
            seen.add(key); keeprows.append(t)
        a['tracks'] = keeprows
        a['n_tracks'] = len(keeprows)
    if not dry:
        dump(os.path.join(PREV, 'songs.json'), sd)
        dump(os.path.join(PREV, 'albums_v10.json'), alb)
    for row in report['merged']:
        print('merge:', row)
    print('moved_songs', report['moved_songs'], 'removed_singers', report['removed_singers'],
          'removed_albums', report['removed_albums'], 'removed_tracks', report['removed_tracks'])
    print('dry' if dry else 'written')


if __name__ == '__main__':
    main()
