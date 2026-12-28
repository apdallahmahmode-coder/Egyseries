const test = require("node:test");
const assert = require("node:assert/strict");
const M = require("../ov-media.js");

const base = () => ({
  v: 5, ownerUid: "uid-owner",
  titles: { e1: "عنوان" }, descs: { e1: "قصة" }, why: { e1: "سبب" },
  singers: { s1: { n: "اسم", b: "نبذة" } },
  posters: { e1: "https://firebasestorage.googleapis.com/v0/b/x/o/a?alt=media" },
  artists: { s1: "https://firebasestorage.googleapis.com/v0/b/x/o/b?alt=media" },
});

test("setting a poster keeps every other map and field", () => {
  const src = base();
  const next = M.mergeEntry(src, "posters", "e2", "https://firebasestorage.googleapis.com/v0/b/x/o/c?alt=media");
  assert.equal(next.posters.e2, "https://firebasestorage.googleapis.com/v0/b/x/o/c?alt=media");
  assert.equal(next.posters.e1, src.posters.e1);
  assert.deepEqual(next.titles, src.titles);
  assert.deepEqual(next.descs, src.descs);
  assert.deepEqual(next.why, src.why);
  assert.deepEqual(next.singers, src.singers);
  assert.deepEqual(next.artists, src.artists);
  assert.equal(next.v, 5);
  assert.equal(next.ownerUid, "uid-owner");
});

test("empty value removes only that id", () => {
  const next = M.mergeEntry(base(), "titles", "e1", "");
  assert.equal(Object.prototype.hasOwnProperty.call(next.titles, "e1"), false);
  assert.equal(next.descs.e1, "قصة");
  const nullOne = M.mergeEntry(base(), "posters", "e1", null);
  assert.deepEqual(nullOne.posters, {});
});

test("empty singer object is removed, filled one is kept", () => {
  assert.equal("s1" in M.mergeEntry(base(), "singers", "s1", {}).singers, false);
  assert.deepEqual(M.mergeEntry(base(), "singers", "s1", { n: "جديد" }).singers.s1, { n: "جديد" });
});

test("merge never mutates the input document", () => {
  const src = base();
  const before = JSON.stringify(src);
  M.mergeEntry(src, "posters", "e1", "");
  M.mergeEntry(src, "titles", "e9", "x");
  assert.equal(JSON.stringify(src), before);
});

test("missing maps on an empty doc become empty objects", () => {
  const next = M.mergeEntry(null, "titles", "e1", "عنوان");
  assert.deepEqual(next.titles, { e1: "عنوان" });
  assert.deepEqual(next.posters, {});
  assert.deepEqual(next.artists, {});
});

test("unknown map and empty id are refused", () => {
  assert.throws(() => M.mergeEntry(base(), "users", "e1", "x"));
  assert.throws(() => M.mergeEntry(base(), "titles", "", "x"));
});

test("stampDoc keeps the first owner and sets a new time", () => {
  const s = M.stampDoc(base(), "someone-else", 999);
  assert.equal(s.ownerUid, "uid-owner");
  assert.equal(s.v, 999);
  const first = M.stampDoc(null, "uid-me", 1);
  assert.equal(first.ownerUid, "uid-me");
  assert.deepEqual(first.posters, {});
});
