# HANDOVER — Cinemazika / Egyseries

**Last updated:** 2026-12-27 (Cairo time). This replaces the 2026-12-15 version, which described an
app inside `preview/`. That was wrong: the app lives at the repo root.

This document lets a developer or an AI agent continue the project without asking anyone.
Read it top to bottom before touching anything.

Live app: `https://apdallahmahmode-coder.github.io/Egyseries/` (repo root, served from `main`).

---

## 1. What this project is

Cinemazika is an Arabic cinema catalogue: Egyptian and foreign films, series, cartoons,
theatre, songs, albums and artists, plus reviews, ratings, user lists, favourites, accounts and a
community feed. It is a static web app on GitHub Pages: no server, no bundler, no framework.

Firebase (Auth + Firestore) is used only for per-user data (profile, library/favourites, reviews,
ratings, likes), the community feed, reports and admin tools. Everything else is JSON files
served by Pages.

---

## 2. Structure

| Path | What it is |
| --- | --- |
| `index.html` | The whole app shell. Script tags carry `?v=<BUILD>`. |
| `js/inline_01.js` … `js/inline_24.js` | Inline app code split into parts. `js/inline_01.js` holds `var BUILD=...`. |
| `social.js` | ES module: auth, profile, library and favourites sync, reviews, ratings, reports. |
| `fav-sync.js` | Pure functions for favourites sync (restore from server, pick items to push, retry delay). No Firebase, no DOM. Loaded before `social.js`. |
| `community.js` | Community feed (posts, comments, likes, reports). |
| `notifications.js`, `i18n.js`, `numerals.js`, `profile-public.js`, `list-store.js`, `singer_filters.js`, `cz-cache.js` | Supporting modules. |
| `sw.js` | Service worker. `VER` and the shell file list live here. |
| `firestore.rules` | Firestore security rules (see section 6). Not deployed automatically. |
| `*.json` (root) | Catalogue data: `data.json`, `albums_v10.json`, `songs.json`, `cartoons.json`, `now.json`, `schedule_section.json`, `recent.json`, `latest.json`, and others. |
| `preview/` | Compatibility copies of some data files for devices that still run the pre-18-Dec shell. `preview/index.html` redirects to the root app. **Do not delete. Do not edit these by hand;** see `preview/README-compat.txt`. |
| `tools/` | Python generators (`cinema_now.py`, `schedule_section.py`, `recent_gen.py`, ...). |
| `.github/workflows/daily-data.yml` | Regenerates `now.json`, `schedule_section.json`, `recent.json` twice a day (07:20 and 19:20 Cairo) and commits them straight to `main`. |
| `tests/fav-sync.test.js` | Node tests for `fav-sync.js`. Run: `node --test tests/fav-sync.test.js` (Node 18+). |

Data files are single-line minified JSON. `albums_v10.json` (~27 MB), `data.json` (~24 MB) and
`songs.json` (~11 MB) are already compact; there is no lossless size gain from re-serialising them.
Size reduction needs a format change (split files or a different shape), which is a separate task.

---

## 3. Data rules

- Catalogue facts live in the JSON files. User data lives in Firestore. Never mix them.
- Never invent data: no placeholder titles, no guessed years, no fabricated posters.
- Posters come from a real source only. A work with no real poster keeps its generated cover.
- The owner's personal name must not appear in data files, images or public pages. In code it
  appears only as «المالك» in comments.
- `now.json` (cinema «يعرض الآن») and `schedule_section.json` are rewritten by the daily workflow.
  Manual edits to them are overwritten on the next run. Fix the generator in `tools/` instead.

---

## 4. Build & deploy

There is no bundler. A release is a version bump plus a push.

1. **`BUILD`**: `js/inline_01.js`, line 5: `var BUILD='YYYY-MM-DD-HHMM';`. Bump it for any change to
   app code or data. (Older notes that said BUILD lives in `preview/index.html` are out of date.)
2. **`VER`**: `sw.js`: `var VER='cz2-YYYYMMDDHHMM';` (the BUILD digits without dashes). Bump on every
   release so browsers fetch the new service worker.
3. **Script cache busting**: every `<script src="...?v=">` in `index.html` carries the BUILD value.
   Bump the tags of any file you edited. A new script (like `fav-sync.js`) needs a tag and an entry
   in the `sw.js` shell list.
4. **JSON fetches** carry `?v=` + BUILD. `cz-cache.js` keys its cache by path plus the `v` param.
5. Commit with explicit paths (`git add <file> ...`), never `git add -A`. Author:
   `Egyseries <egyseries-app@users.noreply.github.com>`.
6. Push to `main`: GitHub Pages deploys automatically. A commit is live when the Actions run is
   `success` and the served file matches the committed one (compare md5 of `git show HEAD:index.html`
   with the served page).
7. Verify in a browser with the service worker unregistered, caches cleared and the `czcache`
   IndexedDB deleted. Otherwise the old build is served from the app's own cache.
8. If `main` moved (the daily workflow commits to it), fetch and rebase. Never `git reset --hard`.
   A real conflict in `index.html` or `js/inline_01.js` means stop and ask.

---

## 5. Favourites and library sync (how it works)

- Local store: `localStorage` key `cz_user_v1`. A favourite is an entry with `l: true`.
  Each entry has `ts` (local change time). The shelf reads favourites from this store.
- Server: `users/{uid}.lib` (map of items with `u` = server-side timestamp) and the mirror
  `users/{uid}.favs` (`film`, `series`, `song` id lists) written from the local store.
- On sign-in, `social.js` (`onUser`) loads the library. Items where the device is newer than the
  server are pushed (`pushNewer`). Items only on the server with no library entry are restored into
  the device (`restoreServerFavs`, using `fav-sync.js`). An item with a library entry is never
  resurrected from the mirror, so a removal on one device sticks.
- While the library is not loaded (or the read failed, e.g. quota 429), changes stay on the device
  and show «محفوظة على الجهاز بس». They upload once the library loads. Failed pushes retry with
  backoff (4 s, 8 s, … up to 2 min, at most 5 tries).

---

## 6. Owner setup (Firebase and admin)

- The owner is identified by Firebase Auth **uid**, not by email. The uid is hard-coded in:
  `firestore.rules` (`ownerUid()`), `social.js` (`ADMIN`), `community.js` (`ADMIN_UID`),
  `js/inline_23.js` (`OWNER_UID`), `js/inline_24.js` (`ADMIN`). All five must hold the same uid.
  If the owner account changes, update all five and redeploy the rules.
- The personal email that used to be in `firestore.rules` was removed. Nothing in the repo now
  contains the owner's email.
- Deploy the rules yourself, after review: `firebase deploy --only firestore:rules` from a machine
  with the Firebase CLI and project access. The repo does not deploy rules.
- Firestore quota: the free tier has a daily read/write limit. When it runs out, every cloud call
  returns 429 and the app stops calling Firebase for 10 minutes (`FS_COOL` in `social.js`).

---

## 7. Known risks and open items (2026-12-27)

- **Cartoons**: `cartoons.json` has 22 works and 1,591 episodes, each with a YouTube video id. The
  22 cartoon poster links were reported as dead in an earlier check; they were not re-checked in
  this pass. Not removed yet; the owner decides.
- **Now showing** (`now.json`): film entries with a release date from October to December 2026 and
  series entries are kept by the generator while the source still lists them. Undated «يعرض الآن»
  entries cannot be checked for end dates from the data. A cleanup rule belongs in `tools/cinema_now.py`.
- **Schedule** (`schedule_section.json`): a recurring list with no expiry field. It is refreshed by the
  daily workflow.
- **Firestore rules**: the new validation for posts, reviews, comments, reports and likes is written
  but not deployed, and not tested against the Firestore emulator. Check the app's write paths
  (reviews, reports, community posts) after deploy.
- **Merge conflicts**: the daily workflow and other automated commits change `now.json`,
  `schedule_section.json`, `recent.json` and the BUILD line on `main`. Expect conflicts on
  `js/inline_01.js` and `sw.js` when merging a release branch; resolve by taking the newest BUILD.
- **Quota**: favourites sync depends on the Firestore quota. A quota outage shows the
  «محفوظة على الجهاز بس» message and retries; it does not lose changes.
- One favourite song id (`cz_song_ffffffffffff`) has no catalogue record; it shows «أغنية مش في الكتالوج».

---

## 8. Running it locally

```bash
git clone https://github.com/apdallahmahmode-coder/Egyseries.git
cd Egyseries
python3 -m http.server 8080
# open http://localhost:8080/
```

Serve over HTTP, not `file://`: fetch and the service worker need it. Sign-in, reviews and the
community panel need Firebase. Unit tests: `node --test tests/fav-sync.test.js`.

---

## 9. Content rules (owner decisions, not negotiable)

- No documentaries and no short films.
- No source or credit lines anywhere.
- The owner's own posters win over any other poster for the same work.
- Black-and-white works stay black and white.
- No artist without a photo; never replace an existing photo with a different one.
- No song links (no YouTube or Spotify links on songs).
- No visual or textual copying from elcinema: own layout, own poster treatment, own copy.
- The owner's personal name must not appear in any public file, page, image or commit message.
- No paid services: everything runs on free tiers.
- Poster-first ordering applies inside the order the user chose; an explicit user sort is never overridden.

---

## 10. Accounts and repos

- GitHub user: `apdallahmahmode-coder`. Repo: `Egyseries` (app and JSON).
- Asset repos: `cz-assets` (`p/ a/ art/ foreign/ cinema/ sg/`), `cz-assets2` (`alb/`).
- Hosting: GitHub Pages on `main`.
- Firebase project: Firestore + Auth (email/password and Google).

No credentials belong in this file or in the repo. Tokens, passwords and keys are supplied at run time
by whoever operates the deployment.
