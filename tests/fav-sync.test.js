// Run with: node --test tests/fav-sync.test.js
const test = require("node:test");
const assert = require("node:assert/strict");
const F = require("../fav-sync.js");

test("server favourite with no library entry is restored on this device", () => {
  const r = F.planServerRestore({}, {}, { film: ["a1"], series: [], song: [] }, 1000);
  assert.deepEqual(r.restored, ["a1"]);
  assert.equal(r.store.a1.l, true);
  assert.equal(r.store.a1.ts, 1000);
});

test("favourite removed on another device (library entry l:false) is NOT resurrected", () => {
  const lib = { a1: { l: false, u: 5000 } };
  const r = F.planServerRestore({}, lib, { film: ["a1"] }, 1000);
  assert.deepEqual(r.restored, []);
  assert.equal(r.store.a1, undefined);
});

test("already-favourite local item is left alone", () => {
  const local = { s1: { l: true, ts: 77, r: 4 } };
  const r = F.planServerRestore(local, {}, { song: ["s1"] }, 1000);
  assert.deepEqual(r.restored, []);
  assert.equal(r.store.s1.ts, 77);
  assert.equal(r.store.s1.r, 4);
});

test("restore keeps existing rating/ts of a non-favourite local entry", () => {
  const local = { x: { l: false, r: 3, ts: 200 } };
  const r = F.planServerRestore(local, {}, { series: ["x"] }, 1000);
  assert.equal(r.store.x.l, true);
  assert.equal(r.store.x.r, 3);
  assert.equal(r.store.x.ts, 200);
});

test("planServerRestore does not mutate its input", () => {
  const local = {};
  F.planServerRestore(local, {}, { film: ["z"] }, 1);
  assert.deepEqual(local, {});
});

test("selectNewer picks only items newer than the server copy", () => {
  const local = { a: { ts: 300 }, b: { ts: 100 }, c: { ts: 50 } };
  const remote = { a: { u: 200 }, b: { u: 100 } };
  const r = F.selectNewer(local, remote, 200);
  assert.deepEqual(r.ids.sort(), ["a", "c"]);
  assert.equal(r.more, 0);
});

test("selectNewer respects the batch cap and reports the rest", () => {
  const local = {};
  for (let i = 0; i < 5; i++) local["id" + i] = { ts: 10 + i };
  const r = F.selectNewer(local, {}, 2);
  assert.equal(r.ids.length, 2);
  assert.equal(r.more, 3);
});

test("retryDelayMs doubles and stops at the cap", () => {
  assert.equal(F.retryDelayMs(0, 4000, 120000), 4000);
  assert.equal(F.retryDelayMs(1, 4000, 120000), 8000);
  assert.equal(F.retryDelayMs(2, 4000, 120000), 16000);
  assert.equal(F.retryDelayMs(20, 4000, 120000), 120000);
  assert.equal(F.retryDelayMs(-3, 4000, 120000), 4000);
});

test("favIdsFromMirror flattens and de-duplicates the three kinds", () => {
  assert.deepEqual(F.favIdsFromMirror({ film: ["1", "2"], series: ["2"], song: [] }), ["1", "2"]);
  assert.deepEqual(F.favIdsFromMirror(null), []);
});
