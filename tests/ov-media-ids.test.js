const test = require("node:test");
const assert = require("node:assert/strict");
const M = require("../ov-media.js");

test("normal work ids and singer ids are valid", () => {
  assert.equal(M.isValidId("e20162"), true);
  assert.equal(M.isValidId("f1000031"), true);
  assert.equal(M.isValidId("cz_singer_4a75435a3122"), true);
  assert.equal(M.isValidId("a-b_c"), true);
});

test("ids with slashes, dots, spaces or quotes are rejected", () => {
  for (const bad of ["", "../x", "a/b", "a.b", "a b", "a\"b", "a'b", "<img>", "a?x", null, undefined, 5]) {
    assert.equal(M.isValidId(bad), false, String(bad));
  }
});

test("ids longer than 80 characters are rejected", () => {
  assert.equal(M.isValidId("a".repeat(80)), true);
  assert.equal(M.isValidId("a".repeat(81)), false);
});

test("storage path for posters and artists", () => {
  assert.equal(M.storagePath("posters", "e20162", 1767000000000, "image/webp"), "ov/posters/e20162-1767000000000.webp");
  assert.equal(M.storagePath("artists", "cz_singer_1", 1767000000000, "image/jpeg"), "ov/artists/cz_singer_1-1767000000000.jpg");
});

test("storage path refuses bad kind, bad id and bad stamp", () => {
  assert.throws(() => M.storagePath("other", "e1", 1, "image/webp"));
  assert.throws(() => M.storagePath("posters", "../e1", 1, "image/webp"));
  assert.throws(() => M.storagePath("posters", "e1", "abc", "image/webp"));
});

test("download url encodes the path and is recognised as ours", () => {
  const path = "ov/posters/e20162-1767000000000.webp";
  const url = M.downloadUrl(path);
  assert.ok(url.startsWith("https://firebasestorage.googleapis.com/v0/b/cinemazika.firebasestorage.app/o/"));
  assert.ok(url.includes("ov%2Fposters%2Fe20162-1767000000000.webp"));
  assert.ok(url.endsWith("?alt=media"));
  assert.equal(M.isStorageUrl(url), true);
  assert.equal(M.isStorageUrl("https://evil.example/x.webp"), false);
  assert.equal(M.isStorageUrl(null), false);
});
