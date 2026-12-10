#!/usr/bin/env python3
"""Remove (or restore) documentary films and short films from the Cinemazika preview data.

Usage, from the repo root:
    python3 tools/remove_docs_shorts.py --apply            # remove
    python3 tools/remove_docs_shorts.py --restore ARCHIVE  # put them back

Reads the id list from the JSON file given by --ids (default: the attached
removed-ids-2026-12-10.json). Every file it touches is written with the same
key order and separators as before, so the diff is only the removed rows.

Poster image files under preview/p/ are never touched.
"""
import json, sys, os, argparse

BASE = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'preview')
BASE = os.path.normpath(BASE)


def load(name):
    with open(os.path.join(BASE, name), encoding='utf-8') as f:
        return json.load(f)


def save(name, obj, indent=None):
    with open(os.path.join(BASE, name), 'w', encoding='utf-8') as f:
        json.dump(obj, f, ensure_ascii=False, indent=indent, separators=(',', ':') if indent is None else None)


def apply(ids_path):
    ids = json.load(open(ids_path, encoding='utf-8'))
    kill = set()
    for v in ids.values():
        if isinstance(v, list):
            kill |= set(v)
    report = {}

    for name in ('films.json', 'series.json'):
        arr = load(name)
        before = len(arr)
        arr = [r for r in arr if r.get('i') not in kill]
        report[name] = (before, len(arr))
        save(name, arr)

    for name in ('genres.json', 'pdim.json', 'posters.json', 'film_totals.json', 'runtime.json'):
        d = load(name)
        before = len(d)
        for k in list(d):
            if k in kill:
                del d[k]
        report[name] = (before, len(d))
        save(name, d)

    d = load('countries.json')
    before = len(d.get('m', {}))
    for k in list(d.get('m', {})):
        if k in kill:
            del d['m'][k]
    report['countries.json (map)'] = (before, len(d.get('m', {})))
    save('countries.json', d)

    d = load('recent.json')
    before = len(d)
    d = [x for x in d if x.get('i') not in kill]
    report['recent.json'] = (before, len(d))
    save('recent.json', d)

    d = load('hidden_ids.json')
    before = len(d)
    d = [x for x in d if x not in kill]
    report['hidden_ids.json'] = (before, len(d))
    save('hidden_ids.json', d)

    d = load('crew_index.json')
    before = sum(len(x.get('w', [])) for x in d)
    for x in d:
        if 'w' in x:
            x['w'] = [w for w in x['w'] if w not in kill]
    after = sum(len(x.get('w', [])) for x in d)
    report['crew_index.json (work links)'] = (before, after)
    save('crew_index.json', d)

    d = load('lists.json')
    before = sum(len(l.get('items', [])) for l in d)
    for l in d:
        if 'items' in l:
            l['items'] = [it for it in l['items'] if it.get('i') not in kill]
    after = sum(len(l.get('items', [])) for l in d)
    report['lists.json (items)'] = (before, after)
    save('lists.json', d)

    d = load('awards.json')
    before = sum(len(v.get('awards', [])) for v in d.values())
    for v in d.values():
        if 'awards' in v:
            v['awards'] = [a for a in v['awards'] if a.get('work_id') not in kill]
    after = sum(len(v.get('awards', [])) for v in d.values())
    report['awards.json (entries)'] = (before, after)
    save('awards.json', d)

    d = load('schedule_section.json')
    before = sum(len(v) for v in d.get('days', {}).values())
    for day in list(d.get('days', {})):
        d['days'][day] = [x for x in d['days'][day] if x.get('work_key') not in kill]
        if not d['days'][day]:
            del d['days'][day]
    after = sum(len(v) for v in d.get('days', {}).values())
    report['schedule_section.json (slots)'] = (before, after)
    save('schedule_section.json', d, indent=1)

    print('REMOVED', len(kill), 'works')
    for k, (b, a) in report.items():
        print('  %-34s %6d -> %6d  (-%d)' % (k, b, a, b - a))
    return kill


def restore(archive_path):
    arch = json.load(open(archive_path, encoding='utf-8'))
    recs = {x['id']: x['record'] for x in arch['documentaries'] + arch['shorts']}
    print('restoring', len(recs), 'records')
    for name in ('films.json', 'series.json'):
        arr = load(name)
        have = {r['i'] for r in arr}
        add = [r for r in recs.values() if r.get('k') == ('film' if name == 'films.json' else 'series') and r['i'] not in have]
        arr.extend(add)
        save(name, arr)
        print(' ', name, len(arr), '(+%d)' % len(add))
    print('  indexes: run the removal script indexes are rebuilt from films/series on the app side;')
    print('  genres/pdim/posters entries for the restored ids are in the archive if you need them.')


if __name__ == '__main__':
    ap = argparse.ArgumentParser()
    ap.add_argument('--apply', action='store_true')
    ap.add_argument('--ids', default='removed-ids-2026-12-10.json')
    ap.add_argument('--restore', metavar='ARCHIVE')
    a = ap.parse_args()
    if a.restore:
        restore(a.restore)
    elif a.apply:
        apply(a.ids)
    else:
        ap.print_help()
