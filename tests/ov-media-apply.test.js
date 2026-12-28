const test = require("node:test");
const assert = require("node:assert/strict");
const M = require("../ov-media.js");

const U1 = "https://firebasestorage.googleapis.com/v0/b/cinemazika.firebasestorage.app/o/ov%2Fposters%2Fe1-1.webp?alt=media";
const U2 = "https://firebasestorage.googleapis.com/v0/b/cinemazika.firebasestorage.app/o/ov%2Fposters%2Fe2-2.webp?alt=media";
const POSTERS = { e1: U1 };

test("relative poster path is replaced", () => {
  assert.equal(M.applyPosterUrls("p/e1.webp", POSTERS), U1);
});

test("../p path is replaced", () => {
  assert.equal(M.applyPosterUrls("../p/e1.webp", POSTERS), U1);
});

test("absolute cz-assets url is replaced as a whole, no double prefix", () => {
  const abs = "https://apdallahmahmode-coder.github.io/cz-assets/p/e1.webp";
  assert.equal(M.applyPosterUrls(abs, POSTERS), U1);
});

test("markup containing the poster is replaced only where the path sits", () => {
  const html = '<img src="p/e1.webp" alt="x"><img data-o="https://apdallahmahmode-coder.github.io/cz-assets/p/e2.webp">';
  const out = M.applyPosterUrls(html, POSTERS);
  assert.equal(out, '<img src="' + U1 + '" alt="x"><img data-o="https://apdallahmahmode-coder.github.io/cz-assets/p/e2.webp">');
});

test("ids without an override are left alone", () => {
  assert.equal(M.applyPosterUrls("p/e9.webp", POSTERS), "p/e9.webp");
  assert.equal(M.applyPosterUrls("alb/x.webp", POSTERS), "alb/x.webp");
});

test("non-storage urls and inherited keys are ignored", () => {
  assert.equal(M.applyPosterUrls("p/e1.webp", { e1: "https://evil.example/x.webp" }), "p/e1.webp");
  assert.equal(M.applyPosterUrls("p/constructor.webp", {}), "p/constructor.webp");
  assert.equal(M.applyPosterUrls("p/toString.webp", {}), "p/toString.webp");
});

test("no posters or non-string input gives the same value back", () => {
  assert.equal(M.applyPosterUrls("p/e1.webp", null), "p/e1.webp");
  assert.equal(M.applyPosterUrls(undefined, POSTERS), undefined);
  assert.equal(M.applyPosterUrls(42, POSTERS), 42);
});

test("two posters in one string are both replaced", () => {
  assert.equal(M.applyPosterUrls("p/e1.webp|p/e2.webp", { e1: U1, e2: U2 }), U1 + "|" + U2);
});

test("artist pics: override is set and original is remembered", () => {
  const pics = { s1: "https://apdallahmahmode-coder.github.io/cz-assets/sg/s1.webp" };
  const originals = {};
  M.applyArtistPics(pics, originals, { s1: U1 });
  assert.equal(pics.s1, U1);
  assert.equal(originals.s1, "https://apdallahmahmode-coder.github.io/cz-assets/sg/s1.webp");
});

test("artist pics: removing the override restores the original value", () => {
  const pics = {}, originals = {};
  M.applyArtistPics(pics, originals, { s2: U2 });
  assert.equal(pics.s2, U2);
  assert.equal("s2" in originals, true);
  M.applyArtistPics(pics, originals, {});
  assert.equal("s2" in pics, false);
  assert.equal("s2" in originals, false);
});

test("artist pics: invalid url in the map is not applied", () => {
  const pics = {};
  M.applyArtistPics(pics, {}, { s3: "https://evil.example/a.webp" });
  assert.equal("s3" in pics, false);
});

test("artist id is read from default and default-with-query paths", () => {
  assert.equal(M.artistIdFromSrc("sg/cz_singer_4a75.webp"), "cz_singer_4a75");
  assert.equal(M.artistIdFromSrc("https://apdallahmahmode-coder.github.io/cz-assets/sg/s1.webp"), "s1");
  assert.equal(M.artistIdFromSrc("https://example.com/sg/s1.webp?v=2"), "s1");
  assert.equal(M.artistIdFromSrc("art/s1.webp"), null);
  assert.equal(M.artistIdFromSrc(null), null);
});

test("cache is fresh only inside the ttl and never in the future", () => {
  const ttl = 30 * 60 * 1000;
  const now = 10 * ttl;
  assert.equal(M.cacheFresh({ t: now - 1000 }, now, ttl), true);
  assert.equal(M.cacheFresh({ t: now - ttl }, now, ttl), false);
  assert.equal(M.cacheFresh({ t: now + 5000 }, now, ttl), false);
  assert.equal(M.cacheFresh(null, now, ttl), false);
  assert.equal(M.cacheFresh({}, now, ttl), false);
});
