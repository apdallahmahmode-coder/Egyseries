# HANDOVER — Cinemazika / Egyseries

**Last updated:** 2026-12-15 (Cairo time)

This document is meant to let any developer or AI agent continue this project without
asking anyone. Read it top to bottom before touching anything.

Live app: `https://apdallahmahmode-coder.github.io/Egyseries/preview/`

---

## 1. What this project is

Cinemazika is an Arabic cinema catalogue: Egyptian and foreign films, series, cartoons,
theatre, songs, albums and artists, plus reviews, ratings, user lists and accounts.
It is a static web app served from GitHub Pages — no server, no build step, no framework.
Firebase is used only for per-user data (auth, reviews, ratings, lists, profile) and the
community feed. Everything else is JSON files on Pages.

Two surfaces exist:

- `preview/` — the current app (this is the one that matters).
- `/` (repo root `index.html`) — an older prototype kept for reference; do not develop here.

---

## 2. Structure

Repo `Egyseries` (the app + all JSON data). Assets live in two separate repos to stay under
the Pages size limit: `cz-assets` (`p/`, `a/`, `art/`, `foreign/`, `cinema/`, `sg/`) and
`cz-assets2` (`alb/`).

| Path | What it is |
| --- | --- |
| `preview/index.html` | The whole app shell: router, views, renderers, work pages, lists, ratings UI. ~925 KB, one file, inline scripts. **Most changes land here.** |
| `preview/films.json` | Egyptian films: `{i,t,y,d,c,...}`. Source of truth for film records. |
| `preview/series.json` | Egyptian series, same shape. |
| `preview/songs.json` | Singers + their songs: `{singers:[{i,a,e,y,s:[[songId,title,titleAlt,dur,albums,n],...]}]}`. |
| `preview/albums_v10.json` | Albums: 43,736 rows, tracks as **objects** `{order,title,artist,duration,title_ar,title_lat}`. Rows can repeat for the same `album_id` under different singers — any per-album edit must touch every row for that id. |
| `preview/posters.json` | Map `workId -> poster URL`. If a work is not in here it has no poster. |
| `preview/artist_ids.json` | Map `compactedArabicName -> Deezer artist id`. **URL slugs only** — nothing fetches Deezer with it. Additive changes only: never change an existing key (shared links `#/a/<id>` would break). |
| `preview/artists_extra.json` | Per-artist extras keyed by compacted name: `{bio,nationality,g,photo,w}`. `photo` points into `cz-assets` (`a/…`, `art/…`). |
| `preview/foreign/index.json` | Foreign catalogue: 16,477 rows `[qid, title, year, kind, popularity, countries, hasPosterFlag]`. `kind` is index **3** (`film`/`series`); poster flag is index **6**. |
| `preview/foreign/poster_ids.json` | Q-ids that have a poster file. |
| `preview/foreign/f/<n>.json`, `p/<n>.json` | Shards by `id % 64`: full work records (`po`, `ds`, `cast`, `dir`…) and people records. |
| `preview/anime/index.json` | Anime catalogue (1,020 entries) + `anime/f/`, `anime/p/` shards. |
| `preview/lists.json` | Editorial lists (`id,t,d,items[{i,t,y}]`). User lists are local + Firestore, not here. |
| `preview/schedule_section.json` | TV schedule («على القنوات»). Built by `tools/schedule_section.py` only: each day comes from elcinema's own date header, times are elcinema's America/New_York clock converted to Africa/Cairo. «فات»/«الجاي» are computed in the browser (`preview/js/inline_17.js`), not stored. |
| `preview/now.json` | «يعرض الآن» cinema rail (felcinema). |
| `preview/trending.json`, `trending_now.json` | Trending music rails. |
| `preview/sn/<0-63>.json` | Compact song-name index (`id -> [title, singerName, singerId]`) used by the favourites shelf. |
| `preview/social.js` | Firebase module: auth, reviews, ratings mirror, profile, library sync, likes. |
| `preview/community.js` | Community feed panel (posts, comments, reports, blocks). |
| `preview/notifications.js` | Notification bell. |
| `preview/cz-cache.js` | JSON cache layer (IndexedDB) that wraps `window.fetch` for `*.json`. |
| `preview/sw.js` | Service worker. `VER` must be bumped on every deploy. |
| `preview/legacy.json` | Old id → new id map; `wlid()` translates at read time. |
| `tools/` | Python generators (cinema_now, schedule_section, song_names, load_tracks, merge_and_clean). |

Rules of thumb for "source of truth": catalogue facts live in the JSON files above, never in
Firestore. User data lives in Firestore, never in the JSON files.

---

## 3. Data sources

- **Egyptian works, people, posters, TV schedule:** elcinema.com (`/now/`, `/tvguide/<channel>/`)
  and felcinema.com (`/area/cairo`, `/film/<slug>`, `/poster/<slug>` — posters are 460×690).
- **Music (albums, tracks, durations):** Deezer and iTunes lookup APIs, matched by explicit
  album/artist id. Every applied batch arrives as a CSV manifest
  (`album_id,singer,album,year,n,track_title,duration_sec`); the manifests are the audit trail.
- **Foreign works and people:** Wikidata Q-ids as the primary key, with UniFrance/TMDB-style
  metadata already merged into `foreign/index.json` and the shards.
- **Artist photos:** Deezer artist images, stored as 400×400 webp under `cz-assets/art/`.

**Hard data rules**

- Never invent data. No placeholder titles, no guessed years, no fabricated posters.
- Posters must come from a real source. A work with no real poster keeps its generated
  cover — never a fake photo.
- Never fill a missing field with a plausible guess; leave it out and note it.

---

## 4. Build & deploy

There is no bundler. A "build" is a version bump plus a push.

1. **`BUILD`** — `preview/index.html`, near the top: `var BUILD='YYYY-MM-DD bNNN';`.
   Bump it for **any** change to app code **or data**.
2. **`VER`** — `preview/sw.js`: `var VER='cz2-NNN';`. Bump on every deploy, or browsers keep
   serving the old service worker.
3. **Asset/script cache busting** — every `<script src="...">` in `preview/index.html` carries
   `?v=YYYY-MM-DD-N`. Bump the tag of any file you edited.
4. **JSON fetches must carry `?v=` + BUILD.** `cz-cache.js` keys its IndexedDB entries by
   path **plus** the `v` query param; a fetch without `?v=` serves a stale cached file.
   Check with: `grep "fetch('.*\.json" preview/index.html | grep -v "?v="`.
5. Commit with explicit paths (`git add preview/index.html preview/sw.js`), never `git add -A`.
   Author must be `Egyseries <egyseries-app@users.noreply.github.com>`. No credit/source lines
   anywhere, and the owner's name must never appear in any file, image or page.
6. Push to `main`. Pages deploys automatically (one Actions run per push, ~1 minute for the
   app repo, 4–7 minutes for the asset repos).
7. **A commit is not live until** the Actions run concludes `success` **and** the served file
   matches: `git show HEAD:preview/index.html | md5sum` vs
   `curl -s "https://apdallahmahmode-coder.github.io/Egyseries/preview/index.html?cb=$RANDOM" | md5sum`.
8. Verify in a browser with the service worker unregistered, caches cleared **and** the
   `czcache` IndexedDB deleted — otherwise the app serves the previous build from its own cache.
9. Never push two repos at the same moment. If `main` moved, `git fetch` + rebase; never
   `git reset --hard`. A real conflict in `index.html` means stop and ask.

---

## 5. Content rules (mandatory for anyone continuing)

These come from the owner and are not negotiable:

- No documentaries, no short films.
- No source/credit lines anywhere (no "source:", no "thanks to").
- The owner's own posters win over any other poster for the same work.
- Black-and-white works stay black and white — never colourise.
- No artist without a photo; never replace an existing photo with a different one.
- No song links (no YouTube/Spotify links on songs).
- No visual or textual similarity to elcinema: own layout, own poster treatment, own copy.
- The owner's real name must never appear in any public file, page, image or commit message.
- No paid services: everything must run on free tiers.
- Poster-first ordering: works that have a real poster come first **inside** the order the
  user chose; an explicit user sort is never overridden.

---

## 6. Status (2026-12-15)

**Live build:** `b440` — service worker `cz2-152`.

**Catalogue numbers**

- Egyptian films 5,127 · series 3,934 — 100% have posters.
- Songs: 1,453 singers; albums 43,736 rows (~84k distinct tracks).
- Foreign catalogue 16,477 works; 2,298 have a poster (13.9%) — the remaining 14,179 genuinely
  have no poster yet and are being filled batch by batch.
- Anime 1,020 · editorial lists 10 · articles 31.
- `artist_ids.json` 5,555 keys · `artists_extra.json` 12,032 keys · 805 artist photos.

**Working:** work pages (Egyptian/foreign/anime) with ratings and reviews, favourites shelf,
user lists (create, description, add/remove works), account page with profile photo, community
panel, TV schedule, cinema rail, search, dark UI at 390px.

**Known broken / open**

- Firebase free-tier daily quota is exhausted most days around the clock (`RESOURCE_EXHAUSTED`
  / HTTP 429). While it lasts, every cloud read and write fails: reviews under a work, community
  feed, profile sync. The app now shows an explicit message instead of a blank screen, and stops
  calling Firebase for 60 seconds after the first 429. Read reduction is in progress (see below).
- Read reduction done in `b435`: the user library moved from one Firestore document per work
  (up to 301 reads per app open) to a single `users/{uid}.lib` map read with the profile document.
  Still to do: gallery photos (80 reads per work page) should load only when the photos tab is
  opened; review-like state should be read once per review list.
- Foreign works with no poster render a letter tile — that is correct behaviour, not a bug.
- One favourite song id (`cz_song_ffffffffffff`) has no record in any catalogue file; it renders
  as «أغنية مش في الكتالوج».

---

## 7. Running it locally

No toolchain needed.

```bash
git clone https://github.com/apdallahmahmode-coder/Egyseries.git
cd Egyseries
python3 -m http.server 8080
# open http://localhost:8080/preview/
```

Serving over `file://` breaks fetch and the service worker. Most features work without
Firebase; sign-in, reviews and the community panel need it.

---

## 8. Accounts & repos

- GitHub user: `apdallahmahmode-coder`
- Repos: `Egyseries` (app + JSON), `cz-assets` (images: `p/ a/ art/ foreign/ cinema/ sg/`),
  `cz-assets2` (album covers: `alb/`)
- Hosting: GitHub Pages on `main` for all three.
- Firebase project: Firestore + Auth (email/password + Google) used for users, reviews,
  ratings, likes, reports, community posts and comments.

**No credentials belong in this file.** Tokens, passwords and keys are supplied at run time by
whoever operates the deployment; never commit them, never paste them into an issue or a page.

---

## 9. Quick reference

- Bump order for a normal change: `BUILD` → `sw.js VER` → `?v=` on edited scripts → push →
  wait for Actions `success` → md5 check → visual check at 390 px.
- Any change to `preview/*.js` needs its `<script src=...?v=` bumped in `preview/index.html`.
- Any change to a JSON file needs `BUILD` bumped (the cache key includes it).
- A failed Pages deploy gets one retry, then stop and report; never re-push in a loop.
