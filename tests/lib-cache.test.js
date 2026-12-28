/* Unit tests for lib-cache.js (pure helpers only; the IndexedDB part needs a browser).
   Run: node --test tests/lib-cache.test.js */
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const L = require("../lib-cache.js");

const NOW = 1767000000000;
const DAY = 864e5;

test("makeRecord keeps the pulled map and flags", () => {
  const m = { a: { r: { s: 8 }, u: 5 } };
  const r = L.makeRecord("u1", m, true, false, NOW);
  assert.equal(r.uid, "u1");
  assert.equal(r.at, NOW);
  assert.deepEqual(r.map, m);
  assert.equal(r.complete, true);
  assert.equal(r.tooBig, false);
  assert.equal(r.migAt, 0);
  assert.equal(r.migFail, 0);
  const inc = L.makeRecord("u1", m, false, true, NOW);
  assert.equal(inc.complete, false);
  assert.equal(inc.tooBig, true);
  assert.deepEqual(L.makeRecord("u1", null, true, false, NOW).map, {});
});

test("pickUsable: same uid and fresh only", () => {
  const r = L.makeRecord("u1", { a: {} }, true, false, NOW);
  assert.equal(L.pickUsable(r, "u1", NOW + DAY), r);
  assert.equal(L.pickUsable(r, "u2", NOW + DAY), null, "other account never sees it");
  assert.equal(L.pickUsable(r, "u1", NOW + 8 * DAY), null, "older than a week = pull again");
  assert.equal(L.pickUsable(r, "u1", NOW - 1000), null, "device clock went back = ignore");
  assert.equal(L.pickUsable(null, "u1", NOW), null);
  assert.equal(L.pickUsable({ uid: "u1", at: NOW, map: [] }, "u1", NOW), null, "bad map shape");
  assert.equal(L.pickUsable({ uid: "u1", at: 0, map: {} }, "u1", NOW), null, "no timestamp");
  assert.equal(L.pickUsable(r, "", NOW), null);
});

test("needsProbe: empty library is trusted without a read", () => {
  assert.equal(L.needsProbe(L.makeRecord("u1", {}, true, false, NOW)), false);
  assert.equal(L.needsProbe(L.makeRecord("u1", { a: {} }, true, false, NOW)), true);
  assert.equal(L.needsProbe(null), false);
});

test("shouldRetryMigration: permanent failures stop, others wait 6h", () => {
  const r = L.makeRecord("u1", { a: {} }, true, false, NOW);
  assert.equal(L.shouldRetryMigration(r, NOW), true, "never tried");
  r.migAt = NOW; r.migFail = 400;
  assert.equal(L.shouldRetryMigration(r, NOW + 30 * DAY), false, "doc too big: never retry");
  r.migFail = 413;
  assert.equal(L.shouldRetryMigration(r, NOW + DAY), false);
  r.migFail = 403;
  assert.equal(L.shouldRetryMigration(r, NOW + DAY), false);
  r.migFail = 429;
  assert.equal(L.shouldRetryMigration(r, NOW + 60000), false, "too soon");
  assert.equal(L.shouldRetryMigration(r, NOW + 7 * 36e5), true, "after 6h");
  r.migFail = 0;
  assert.equal(L.shouldRetryMigration(r, NOW - 1000), true, "clock went back: allow");
  assert.equal(L.shouldRetryMigration(null, NOW), true);
});

test("udocRetryDelay: exactly two retries then stop", () => {
  assert.equal(L.udocRetryDelay(1), 2500);
  assert.equal(L.udocRetryDelay(2), 5000);
  assert.equal(L.udocRetryDelay(3), -1);
  assert.equal(L.udocRetryDelay(50), -1);
  assert.equal(L.udocRetryDelay(0), -1);
});

test("udoc retry loop is bounded (simulated always-failing read)", () => {
  /* mirrors onUser: counter only goes up during retries, reset on a fresh sign-in */
  let retry = 0, calls = 0;
  const attempt = () => {
    calls++;
    retry++;
    const w = L.udocRetryDelay(retry);
    if (w > 0) attempt();
  };
  attempt();
  assert.equal(calls, 3, "first try + 2 retries, then stop");
});

test("throttleOk: at most once per gap", () => {
  assert.equal(L.throttleOk(0, NOW, 180000), true, "first time");
  assert.equal(L.throttleOk(NOW, NOW + 60000, 180000), false);
  assert.equal(L.throttleOk(NOW, NOW + 180000, 180000), true);
  assert.equal(L.throttleOk(NOW, NOW - 5, 180000), true, "clock went back");
});

test("browser storage helpers fail soft without IndexedDB", async () => {
  assert.equal(await L.load("u1"), null);
  assert.equal(await L.load(""), null);
  assert.equal(await L.save(L.makeRecord("u1", {}, true, false, NOW)), null);
  assert.equal(await L.clear(), null);
});
